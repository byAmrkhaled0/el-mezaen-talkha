import {workerPushNotification} from './worker-push.js';
import {requestDeviceNotificationPermission,showDeviceNotification} from './device-notifications.js';
import {verifyStaffStartup,needsMarketingGrantCheck} from './admin-startup.js';
import {assertDemoEmulator,connectLocalAuth,connectLocalFunctions,connectLocalStorage} from './firebase-local-emulators.js';
import {legacyCollectionError,legacyCollectionPage} from './legacy-admin-compat.js';
import {isOfflineMode,setDeviceOffline} from './offline-connectivity.js';
import {createOfflineStore} from './offline-pos-store.js';
import {createOfflinePos,OFFLINE_TTL,transientFailure} from './offline-pos.js';
import {createReadCoordinator} from './admin-read-coordinator.js';
import {recordLocalPerformance} from './local-performance.js';
import { configureLocalAppCheck } from './local-environment.js';
import { initializeApp } from "firebase/app";
import { getToken, initializeAppCheck, ReCaptchaEnterpriseProvider } from "firebase/app-check";
import { assertSameAdminSession, isAppCheckFailure, retryAuthenticatedCall } from "./admin-session.js";
import { connectAuthEmulator, browserPopupRedirectResolver, browserSessionPersistence, EmailAuthProvider, initializeAuth, onAuthStateChanged, reauthenticateWithCredential, setPersistence, signInWithEmailAndPassword, signOut, updatePassword } from "firebase/auth";
import { connectFunctionsEmulator, getFunctions, httpsCallable } from "firebase/functions";
import { connectStorageEmulator, getDownloadURL, getStorage, ref, uploadBytes, uploadBytesResumable } from "firebase/storage";

const config = globalThis.__FIREBASE_CONFIG__ || {};
export const configured = Boolean(config.projectId && !String(config.projectId).includes("YOUR_"));
let app;
let auth;
let functions;
let storage;
let appCheck;
let appCheckReadiness;
const FRONTEND_VERSION = "2.0.0";
let messagingModulePromise;
const loadMessaging = () => messagingModulePromise ||= import("firebase/messaging");

async function getActiveServiceWorker() {
  const registration = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
  return registration.active ? registration : navigator.serviceWorker.ready;
}

function assertBackendCompatibility(data) {
  const current = FRONTEND_VERSION.split(".").map(Number);
  const required = String(data?._meta?.minimumFrontendVersion || "0.0.0").split(".").map(Number);
  for (let index = 0; index < 3; index++) {
    if ((current[index] || 0) > (required[index] || 0)) return;
    if ((current[index] || 0) < (required[index] || 0)) throw new Error("نسخة لوحة الإدارة قديمة؛ حدّث الصفحة قبل تنفيذ أي عملية");
  }
}

if (configured) {
  if(globalThis.__USE_EMULATORS__)assertDemoEmulator(config);
  app = initializeApp(config);
  if (globalThis.__APP_CHECK_SITE_KEY__) {
    configureLocalAppCheck();
    appCheck = initializeAppCheck(app, { provider: new ReCaptchaEnterpriseProvider(globalThis.__APP_CHECK_SITE_KEY__), isTokenAutoRefreshEnabled: true });
  }
  // Staff identity belongs to this tab. Customer auth is initialized separately
  // in account.js and keeps its existing local persistence.
  auth = initializeAuth(app, { persistence: browserSessionPersistence });
  if(globalThis.__USE_EMULATORS__)connectLocalAuth(auth,connectAuthEmulator);
  functions = getFunctions(app, "europe-west1");
  storage = getStorage(app);
  if(globalThis.__USE_EMULATORS__)connectLocalStorage(storage,connectStorageEmulator);
  if (globalThis.__USE_EMULATORS__) connectLocalFunctions(functions,connectFunctionsEmulator);
}

const isLocalPreview = () => ["localhost", "127.0.0.1"].includes(globalThis.location?.hostname);
function appCheckError(error) {
  const message = isLocalPreview()
    ? "App Check غير مصرح لهذه البيئة المحلية. أضف Debug Token إلى Firebase Console ثم أعد المحاولة."
    : "تعذر التحقق من حماية التطبيق. أعد المحاولة بعد قليل.";
  return Object.assign(new Error(message, { cause: error }), { code: "app-check/unavailable" });
}

export async function ensureAdminAppCheckReady(forceRefresh = false) {
  if (!appCheck) return;
  if (forceRefresh) appCheckReadiness = null;
  appCheckReadiness ||= getToken(appCheck, forceRefresh).then(result => {
    if (!result?.token) throw new Error("App Check token unavailable");
    return true;
  }).catch(error => { appCheckReadiness = null; throw appCheckError(error); });
  return appCheckReadiness;
}

export async function login(email, password) {
  if (!configured) throw new Error("FIREBASE_NOT_CONFIGURED");
  const started=performance.now();let status='ok',errorCode='';
  try { await setPersistence(auth, browserSessionPersistence);return await signInWithEmailAndPassword(auth, email, password); }
  catch(error){status='error';errorCode=String(error?.code||error?.name||'Error').replace(/^auth\//,'').slice(0,48);throw error;}
  finally {recordLocalPerformance({kind:'auth',name:'staff-login',status,errorCode,durationMs:performance.now()-started});}
}

export function watchAuth(callback) {
  if (!configured) { callback(null); return () => {}; }
  return onAuthStateChanged(auth, callback);
}

export async function currentRole(user) {
  const token = await user.getIdTokenResult(true);
  return token.claims.role || null;
}

export async function currentAccess(user) {
  const started=performance.now();let status='ok',errorCode='';
  try {
  if(isOfflineMode()) {
    const cached=await offlineStore.get(`${config.projectId}:${user.uid}`,'access','current');
    if(!cached||Date.now()-cached.savedAt>OFFLINE_TTL)throw new Error('افتح الحساب بالإنترنت أولًا لتجهيز جلسة أوفلاين حديثة');
    return {...cached.access,offline:true};
  }

  let token;
  try {token=await verifyStaffStartup(user,async()=>{await ensureAdminAppCheckReady();});}
  catch(error){
    if(!transientFailure(error))throw error;
    const cached=await offlineStore.get(`${config.projectId}:${user.uid}`,'access','current');
    if(!cached||Date.now()-cached.savedAt>OFFLINE_TTL)throw error;
    setDeviceOffline(true);return {...cached.access,offline:true};
  }
  const role = token.claims.role || null;
  let permissions = Array.isArray(token.claims.permissions) ? token.claims.permissions : [];
  const branchIds = Array.isArray(token.claims.branchIds) ? token.claims.branchIds : [];
  if (needsMarketingGrantCheck(role,permissions)) {
    let grants = [];
    try {
      grants = (await httpsCallable(functions, "getOwnMarketingGrants", { timeout: 15000 })({})).data.grants || [];
    } catch { /* Optional marketing access fails closed; normal operations retain their claims. */ }
    permissions = permissions.filter(value => (role === "cashier" && ["offers", "campaigns", "gallery", "results", "hairMedia", "celebrities", "posts"].includes(value)) || (["manager","media"].includes(role) && ["offers","campaigns","gallery","results","hairMedia","celebrities","posts"].includes(value)) ? grants.includes(value) : true);
  }
  const access = { role, staffId: token.claims.staffId || null, permissions, branchIds,
    mustChangePassword: token.claims.mustChangePassword === true || token.claims.passwordChangePending === true };
  const previousAccess=await offlineStore.get(`${config.projectId}:${user.uid}`,'access','current').catch(()=>null);
  if(previousAccess&&JSON.stringify(previousAccess.access)!==JSON.stringify(access))await offlineStore.clearCached(`${config.projectId}:${user.uid}`);
  await offlineStore.put(`${config.projectId}:${user.uid}`,'access','current',{access,savedAt:Date.now()}).catch(()=>{});
  return access;
  } catch(error) {status='error';errorCode=String(error?.code||error?.name||'Error').replace(/^(auth|functions)\//,'').slice(0,48);throw error;}
  finally {recordLocalPerformance({kind:'auth',name:'staff-access-resolution',status,errorCode,durationMs:performance.now()-started});}
}

export async function logout() {
  coordinatedRead.reset();
  if (!auth) return;
  try {
    const { deleteToken, getMessaging, getToken, isSupported } = await loadMessaging();
    if (configured && "Notification" in globalThis && Notification.permission === "granted" && await isSupported()) {
      const messaging = getMessaging(app);
      const registration = await getActiveServiceWorker();
      const token = await getToken(messaging, { vapidKey: globalThis.__VAPID_KEY__, serviceWorkerRegistration: registration });
      if (token) await Promise.race([call("unregisterPushToken", { token }), new Promise(resolve => setTimeout(resolve, 3000))]);
      await deleteToken(messaging);
    }
  } catch (error) { console.debug("Push token logout cleanup was deferred", error?.message || error); }
  await signOut(auth);
}

async function call(name, data = {}, {probe=false} = {}) {
  if (!configured) throw new Error("FIREBASE_NOT_CONFIGURED");
  if (navigator.onLine === false || (!probe && isOfflineMode())) throw new Error("أنت غير متصل بالإنترنت؛ العملية تحتاج اتصالًا بالسيرفر");
  const started = performance.now();
  let appCheckMs = 0, networkMs = 0, status = 'ok', errorCode = '';
  try {
    const user = auth?.currentUser;
    const appCheckStarted = performance.now();
    await ensureAdminAppCheckReady();
    appCheckMs = performance.now() - appCheckStarted;
    assertSameAdminSession(auth, user);
    const invoke = httpsCallable(functions, name, { timeout: 30000 });
    const networkStarted = performance.now();
    let result;
    try { result = await retryAuthenticatedCall(invoke, data, auth, signOut, () => ensureAdminAppCheckReady(true)); }
    finally { networkMs = performance.now() - networkStarted; }
    assertSameAdminSession(auth, user);
    assertBackendCompatibility(result.data);
    if(probe)setDeviceOffline(false);
    return result.data;
  } catch (error) {
    status = 'error';
    errorCode = String(error?.code || error?.cause?.code || error?.name || 'Error').replace(/^functions\//, '').slice(0, 48);
    if(transientFailure(error))setDeviceOffline(true);
    if (isAppCheckFailure(error)) throw appCheckError(error);
    const code = String(error?.code || "").replace(/^functions\//, "");
    const original = String(error?.message || "");
    if (/[\u0600-\u06ff]/.test(original) && !/^Firebase:/.test(original)) throw new Error(original, { cause: error });
    const messages = {
      unauthenticated: "تعذر التحقق من طلب الإدارة. جلسة الدخول محفوظة؛ أعد المحاولة.",
      "unauthenticated-with-valid-auth": "تعذر التحقق من طلب الإدارة رغم صلاحية جلسة الدخول؛ أعد المحاولة أو تحقق من App Check.",
      "permission-denied": original.toLowerCase().includes("app check") ? "تعذر التحقق من حماية التطبيق؛ حدّث الصفحة ثم حاول مرة أخرى" : "لا تملك صلاحية تنفيذ هذه العملية",
      "invalid-argument": "راجع البيانات المدخلة ثم حاول مرة أخرى",
      "failed-precondition": original || "لا يمكن تنفيذ العملية بحالتها الحالية",
      "not-found": "السجل المطلوب غير موجود أو تم حذفه",
      "already-exists": "تم تسجيل هذه العملية من قبل",
      "resource-exhausted": "محاولات كثيرة؛ انتظر قليلًا ثم حاول مرة أخرى",
      unavailable: "الخدمة غير متاحة مؤقتًا؛ تحقق من الإنترنت وحاول مرة أخرى",
      "deadline-exceeded": "استغرقت العملية وقتًا أطول من اللازم؛ تحقق من النتيجة قبل إعادة المحاولة",
      internal: "حدث خطأ داخل الخادم؛ لم يتم تأكيد حفظ العملية"
    };
    throw new Error(messages[code] || "تعذر تنفيذ العملية الآن", { cause: error });
  } finally { recordLocalPerformance({kind:'callable',name,status,errorCode,appCheckMs,networkMs,durationMs:performance.now()-started}); }
}

// Share only concurrent reads; never cache successful business data or writes.
const coordinatedRead = createReadCoordinator(call, {identity: () => auth?.currentUser?.uid || 'anonymous'});
const offlineStore=createOfflineStore();
async function offlineShellReady() {
  const started=performance.now(), controller=navigator.serviceWorker?.controller;
  if(!controller){recordLocalPerformance({kind:'offline-shell',name:'OFFLINE_READY',status:'no-controller',durationMs:performance.now()-started});return false;}
  const ready=await new Promise(resolve=>{const channel=new MessageChannel();const timer=setTimeout(()=>{channel.port1.close();resolve(false);},4000);channel.port1.onmessage=event=>{clearTimeout(timer);channel.port1.close();resolve(event.data?.ready===true);};controller.postMessage({type:'OFFLINE_READY'},[channel.port2]);});
  recordLocalPerformance({kind:'offline-shell',name:'OFFLINE_READY',status:ready?'ready':'timeout-or-not-ready',durationMs:performance.now()-started});
  return ready;
}
export const offlineDesk=createOfflinePos({store:offlineStore,ready:offlineShellReady,identity:()=>auth?.currentUser?`${config.projectId}:${auth.currentUser.uid}`:null,invoke:payload=>call('syncOfflinePosOrder',payload,{probe:true}),changed:()=>window.dispatchEvent(new Event('offline-pos-changed'))});
export async function probeOfflineBackend(branchId){
  try{await call('getCashOperations',{branchId,includeReports:false},{probe:true});return true;}
  catch(error){return !transientFailure(error);}
}
const offlineReads=new Set(['getAdminDashboard','getCashierSnapshot','getBusinessDashboard','getCashOperations','getBookingCalendar','getPosOffers','getAdminCollection']);
const offlineCollections=new Set(['categories','services','packages','staff','inventoryItems','drinks','branches']);
async function readCall(name, data = {}) {
  const owner=auth?.currentUser?`${config.projectId}:${auth.currentUser.uid}`:null;
  const eligible=owner&&offlineReads.has(name)&&(name!=='getAdminCollection'||offlineCollections.has(data.collection)&&data.pageMode!=='search');
  const key=JSON.stringify([name,Object.fromEntries(Object.entries(data).sort(([a],[b])=>a.localeCompare(b)))]);
  if(isOfflineMode()&&eligible){
    const cached=await offlineStore.get(owner,'read',key);
    if(!cached||Date.now()-cached.savedAt>OFFLINE_TTL)throw new Error('لا توجد نسخة حديثة من بيانات القسم على الجهاز؛ افتحه أثناء الاتصال أولًا');
    return cached.value;
  }
  let value;
  try {value=await coordinatedRead(name,data);}
  catch(error){
    if(!eligible||!transientFailure(error))throw error;
    const cached=await offlineStore.get(owner,'read',key);
    if(!cached||Date.now()-cached.savedAt>OFFLINE_TTL)throw error;
    setDeviceOffline(true);return cached.value;
  }
  if(eligible&&JSON.stringify(value).length<1500000)await offlineStore.put(owner,'read',key,{value,savedAt:Date.now()}).catch(()=>{});
  return value;
}

export const getDashboard = (branchId = "all") => readCall("getAdminDashboard", { branchId });
export const getOwnerMobileHistory = options => readCall("getOwnerMobileHistory", options);
export const setBranchMonthlyTarget = payload => call("setBranchMonthlyTarget", payload);
export const getCashierSnapshot = (branchId = "all") => readCall("getCashierSnapshot", { branchId });
export const getPosOffers = branchId => readCall("getPosOffers", { branchId });
export const getBusinessDashboard = async (month, branchId = "all", scope) => {
  try { return await readCall("getBusinessDashboard", { month, branchId, ...(scope === undefined ? {} : { scope }) }); }
  catch (error) {
    // Older offline preparations only contain the full response. Read it locally
    // and project inventory; never fall back to an online financial request.
    if (scope !== "inventory" || !auth?.currentUser || !isOfflineMode()
        || /permission-denied|unauthenticated|invalid-argument|failed-precondition/.test(error.code || error.cause?.code || "")) throw error;
    const full = await readCall("getBusinessDashboard", { month, branchId });
    return { scope: "inventory", month: full.month, inventory: full.inventory,
      stats: Object.fromEntries(["inventoryValue", "productPurchaseCost", "productStockValue", "productLowStock", "lowStockCount"].map(key => [key, full.stats?.[key]])) };
  }
};
export const getServiceTargetsDashboard = (month, branchId = "all") => readCall("getServiceTargetsDashboard", { month, branchId });
export const upsertServiceTarget = payload => call("upsertServiceTarget", payload);
export const getCollection = (collection, limit = 100, cursor = "", branchId = "all", filters = {}) => collectionReadCompatible({ ...filters, collection, limit, cursor, branchId });
export const saveEntity = (collection, id, data) => call("adminUpsert", { collection, id, data });
export const deleteEntity = (collection, id) => call("adminDelete", { collection, id });
export const secureDeleteRecord = (kind, id, reason = "") => call("adminSecureDelete", { kind, id, reason });
export const changeBooking = (id, action, paymentMethod, reason = "", idempotencyKey = "", expected = {}) => call("updateBooking", { id, action, paymentMethod, reason, idempotencyKey, ...(Number.isFinite(expected.expectedTotal)?{expectedTotal:expected.expectedTotal,expectedOrderRevision:expected.expectedOrderRevision||0}:{}) });
export const rescheduleBooking = payload => call("rescheduleBooking", payload);
export const createPosOrder = payload => call("createPosOrder", payload);
export const createPosOrderAudited = payload => call("createPosOrderAudited", payload).catch(error => {
  const code = String(error?.cause?.code || error?.code || "").replace(/^functions\//, "");
  if (code === "not-found") throw new Error("خدمة تدقيق الخصم غير متاحة حاليًا. لم يتم تأكيد الفاتورة؛ احتفظ بالبيانات وراجع الفواتير قبل إعادة المحاولة.", { cause: error });
  throw error;
});
export const previewPosCoupon = payload => readCall("validateCoupon", payload);
export const getBookingCalendar = (from, to, branchId = "all", workspace = false) => readCall("getBookingCalendar", { from, to, branchId, ...(workspace ? {workspace:true} : {}) });
export const getCustomer360 = customerId => readCall("getCustomer360", { customerId });
export const rotateCustomerQr = payload => call("rotateCustomerQr", payload);
export const getCashOperations = (branchId, options = {}) => readCall("getCashOperations", { branchId, includeReports: options.includeReports === true, ...(options.payrollPreview === true ? { payrollPreview: true } : {}) });
export const openCashShift = payload => call("openCashShift", payload);
export const addCashMovement = payload => call("addCashMovement", payload);
export const closeCashShift = payload => call("closeCashShift", payload);
export const closeBusinessDay = payload => call("closeBusinessDay", payload);
export const getBusinessReport = payload => readCall("getBusinessReport", payload);
export const rebuildBusinessReport = payload => call("rebuildBusinessReport", payload);
export const getAuditEvents = payload => readCall("getAuditEvents", payload);
export const scanCustomerCode = code => call("scanCustomerCode", { code });
export const findCustomerByPhone = phone => call("findCustomerByPhone", { phone });
export const adjustCustomerWallet = payload => call("adjustCustomerWallet", payload);
export const createWhatsappCampaign = payload => call("createWhatsappCampaign", payload);
export const previewWhatsappCampaign = payload => readCall("previewWhatsappCampaign", payload);
export const updateWhatsappCampaignState = (campaignId, action) => call("updateWhatsappCampaignState", { campaignId, action });
export const getWhatsappCampaignRecipients = (campaignId, cursor) => readCall("getWhatsappCampaignRecipients", { campaignId, cursor });
export const getWhatsappCampaignStats = campaignId => readCall("getWhatsappCampaignStats", { campaignId });
export const getWhatsappCampaignOptions = () => readCall("getWhatsappCampaignOptions");
export const checkWhatsappMarketingRecipient = (customerId, offerId = "") => readCall("checkWhatsappMarketingRecipient", { customerId, offerId });
export const sendWhatsappReceipt = bookingId => call("sendWhatsappReceipt", { bookingId });
export const updateWhatsappConsent = (customerId, optedIn) => call("updateWhatsappConsent", { customerId, optedIn, source: "admin" });
export const recordExpense = payload => call("recordExpense", payload);
export const updateExpense = payload => call("updateExpense", payload);
export const recordPayrollPayment = payload => call("recordPayrollPayment", payload);
export const changeUserRole = (uid, email, role, permissions = [], branchIds = [], staffId = "") => call("setUserRole", { uid, email, role, permissions, branchIds, staffId });
export const createUserAccount = payload => call("createAdminUser", payload);
export const retryStaffActivation = uid => call("retryStaffActivation", {uid});
export const getAttendanceDashboard = (dateKey, branchId = "all", options = {}) => readCall("getAttendanceDashboard", { dateKey, branchId, ...(options.includeTasks === false ? { includeTasks: false } : {}) });
export const recordWorkerAttendance = payload => call("recordWorkerAttendance", payload);
export const getOwnStaffAttendance = () => readCall("getOwnStaffAttendance", {});
export const recordOwnStaffAttendance = payload => call("recordOwnStaffAttendance", payload);
export const getAttendanceMonth = payload => readCall('getAttendanceMonth',payload);
export const getAttendancePolicies = payload => readCall('getAttendancePolicies',payload);
export const setAttendancePolicy = payload => call('setAttendancePolicy',payload);
export const getWorkerWorkspace = (activeBranchId = "") => readCall("getWorkerWorkspace", { activeBranchId });
export const createWorkerTask = payload => call("createWorkerTask", payload);
export const updateWorkerTask = (taskId, status) => call("updateWorkerTask", { taskId, status });
export const notifyWorker = payload => call("notifyWorker", payload);
export const updateWorkerProfilePhoto = imageUrl => call("updateWorkerProfilePhoto", { imageUrl });

export async function verifyAdminPassword(password) {
  const user = auth?.currentUser;
  if (!user?.email || !password) throw new Error("ADMIN_PASSWORD_REQUIRED");
  await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, password));
  await user.getIdToken(true);
  return true;
}

export async function changeOwnPassword(currentPassword, newPassword) {
  const user = auth?.currentUser;
  if (!user?.email || !currentPassword || !newPassword || newPassword.length < 8) throw new Error("كلمة المرور الجديدة يجب أن تكون 8 أحرف على الأقل");
  await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, currentPassword));
  const token = await user.getIdTokenResult(true);
  const temporary = token.claims.mustChangePassword === true || token.claims.passwordChangePending === true;
  if (temporary) {
    const result = await call("recordPasswordChange", { newPassword });
    if (result?.mustChangePasswordCleared) { await logout(); return { mustChangePasswordCleared: true }; }
    throw new Error("لم يكتمل تغيير كلمة المرور المؤقتة؛ حاول مرة أخرى");
  }
  await updatePassword(user, newPassword);
  await user.getIdToken(true);
  await call("recordPasswordChange");
  return true;
}

export async function requestStaffPasswordRecovery(email) {
  const userEmail=String(email||'').trim();
  if(!configured||!userEmail||!/^\S+@\S+\.\S+$/.test(userEmail))throw new Error('اكتب البريد الإلكتروني المسجل بالحساب.');
  const user=auth;
  if(!user)throw new Error('خدمة تسجيل الدخول غير متاحة الآن.');
  const {sendPasswordResetEmail}=await import('firebase/auth');
  user.languageCode='ar';
  const origin=globalThis.location?.origin;
  if(!origin||!['https://el-mezaen-talkha.vercel.app','http://localhost:4203','http://localhost:4204','http://127.0.0.1:4203','http://127.0.0.1:4204'].includes(origin))throw new Error('رابط الاستعادة غير متاح لهذه البيئة.');
  await sendPasswordResetEmail(user,userEmail,{url:`${origin}/login/?passwordReset=1`,handleCodeInApp:false});
}

async function optimizeImage(file) {
  if (!globalThis.createImageBitmap || !["image/jpeg", "image/png", "image/webp", "image/avif"].includes(file.type)) return file;
  const bitmap = await createImageBitmap(file);
  const maxSide = 1600;
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  canvas.getContext("2d", { alpha: true }).drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  const blob = await new Promise((resolve, reject) => canvas.toBlob(value => value ? resolve(value) : reject(new Error("IMAGE_OPTIMIZATION_FAILED")), "image/webp", .82));
  if (blob.size >= file.size && scale === 1) return file;
  return new File([blob], `${file.name.replace(/\.[^.]+$/, "")}.webp`, { type: "image/webp" });
}

async function uploadMediaWithProgress(target, file, metadata, onProgress) {
  if (!onProgress) return uploadBytes(target, file, metadata);
  return new Promise((resolve, reject) => {
    const task = uploadBytesResumable(target, file, metadata);
    task.on("state_changed", snapshot => onProgress(Math.round(snapshot.bytesTransferred / snapshot.totalBytes * 100)), reject, () => resolve(task.snapshot));
  });
}

export async function uploadImage(file, folder = "content", onProgress = null) {
  if (!file || !["image/jpeg", "image/png", "image/webp", "image/avif"].includes(file.type) || file.size > 10 * 1024 * 1024) throw new Error("اختر صورة JPG أو PNG أو WebP أو AVIF بحد أقصى 10MB قبل الضغط");
  const optimized = await optimizeImage(file);
  if (optimized.size >= 5 * 1024 * 1024) throw new Error("تعذر ضغط الصورة لأقل من 5MB؛ اختر صورة أصغر");
  const safeName = optimized.name.replace(/[^a-zA-Z0-9._-]/g, "-");
  const target = ref(storage, `public/${folder}/${crypto.randomUUID()}-${safeName}`);
  await uploadMediaWithProgress(target, optimized, { contentType: optimized.type, cacheControl: "public,max-age=31536000,immutable" }, onProgress);
  return getDownloadURL(target);
}

export async function uploadPngFavicon(file,onProgress=null) {
 if(typeof globalThis.createImageBitmap!=='function')throw Error('هذا المتصفح لا يدعم تجهيز الأيقونة؛ استخدم متصفحًا حديثًا');
 if(!file||file.type!=='image/png'||file.size>10*1024*1024)throw Error('اختر أيقونة PNG أقل من 10MiB');
 const bitmap=await createImageBitmap(file),canvas=document.createElement('canvas');
 canvas.width=256;canvas.height=256;const context=canvas.getContext('2d',{alpha:true});
 const scale=Math.min(256/bitmap.width,256/bitmap.height);const w=Math.max(1,Math.round(bitmap.width*scale)),h=Math.max(1,Math.round(bitmap.height*scale));context.drawImage(bitmap,(256-w)/2,(256-h)/2,w,h);bitmap.close();
 const blob=await new Promise((resolve,reject)=>canvas.toBlob(x=>x?resolve(x):reject(Error('تعذر تجهيز PNG')),'image/png'));
 if(blob.size>=5*1024*1024)throw Error('الأيقونة يجب أن تكون أقل من 5MiB');
 const target=ref(storage,`public/branding/${crypto.randomUUID()}-favicon.png`);
 await uploadMediaWithProgress(target,blob,{contentType:'image/png',cacheControl:'public,max-age=31536000,immutable'},onProgress);return getDownloadURL(target);
}

export async function validateVideoFile(file) {
  const allowed = ["video/mp4", "video/webm"];
  if (!file) throw new Error("اختر فيديو من الجهاز");
  if (!allowed.includes(file.type)) throw new Error("الفيديو بصيغة MOV غير مناسب للموقع. حوّله إلى MP4 بترميز H.264 ثم أعد رفعه");
  if (file.size >= 30 * 1024 * 1024) throw new Error(`حجم الفيديو ${Math.ceil(file.size / 1024 / 1024)}MB؛ الحد الأقصى 30MB`);
  if (file.type === "video/mp4") {
    const metadata = new TextDecoder("latin1").decode(await file.arrayBuffer());
    const isH264 = metadata.includes("avc1") || metadata.includes("avc3");
    if (!isH264) throw new Error("ترميز الفيديو غير متوافق وقد يظهر شاشة سوداء. حوّله إلى MP4 بترميز H.264 (AVC) ثم أعد رفعه");
  }
  return true;
}

export async function uploadVideo(file, folder = "content", onProgress = null) {
  await validateVideoFile(file);
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "-");
  const target = ref(storage, `public/${folder}/videos/${crypto.randomUUID()}-${safeName}`);
  await uploadMediaWithProgress(target, file, { contentType: file.type, cacheControl: "public,max-age=31536000" }, onProgress);
  return getDownloadURL(target);
}

export async function createVideoPoster(file) {
  if (!file?.type?.startsWith("video/")) throw new Error("VIDEO_POSTER_INVALID_FILE");
  const url = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "metadata";
  video.src = url;
  try {
    await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error("VIDEO_PREVIEW_TIMEOUT")), 12000);
      video.addEventListener("loadedmetadata", () => { clearTimeout(timeout); resolve(); }, { once: true });
      video.addEventListener("error", () => { clearTimeout(timeout); reject(new Error("VIDEO_CODEC_UNSUPPORTED")); }, { once: true });
    });
    if (!video.videoWidth || !video.videoHeight) throw new Error("VIDEO_CODEC_UNSUPPORTED");
    const seekTo = Number.isFinite(video.duration) && video.duration > .2 ? Math.min(.35, video.duration / 3) : 0;
    if (seekTo) {
      await new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error("VIDEO_PREVIEW_TIMEOUT")), 8000);
        video.addEventListener("seeked", () => { clearTimeout(timeout); resolve(); }, { once: true });
        video.addEventListener("error", () => { clearTimeout(timeout); reject(new Error("VIDEO_CODEC_UNSUPPORTED")); }, { once: true });
        video.currentTime = seekTo;
      });
    }
    const maxWidth = 960;
    const scale = Math.min(1, maxWidth / video.videoWidth);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
    canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
    canvas.getContext("2d").drawImage(video, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((resolve, reject) => canvas.toBlob(value => value ? resolve(value) : reject(new Error("VIDEO_POSTER_FAILED")), "image/webp", .82));
    return new File([blob], `${file.name.replace(/\.[^.]+$/, "")}-poster.webp`, { type: "image/webp" });
  } finally {
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(url);
  }
}

export async function enablePush() {
  if(globalThis.__USE_EMULATORS__)throw new Error('تنبيهات الموقع متاحة هنا؛ إشعارات الجهاز تحتاج إعداد Firebase Messaging واختبارًا منفصلًا خارج المحاكيات.');
  if (!configured || !globalThis.__VAPID_KEY__ || !("Notification" in globalThis) || !("serviceWorker" in navigator)) throw new Error("PUSH_NOT_CONFIGURED");
  await requestDeviceNotificationPermission();
  const { getMessaging, getToken, isSupported } = await loadMessaging();
  if (!await isSupported()) throw new Error("PUSH_NOT_CONFIGURED");
  const registration = await getActiveServiceWorker();
  const token = await getToken(getMessaging(app), { vapidKey: globalThis.__VAPID_KEY__, serviceWorkerRegistration: registration });
  if (!token) throw new Error("PUSH_TOKEN_FAILED");
  await call("registerPushToken", { token, branchId:document.querySelector("#headerBranchFilter")?.value || "all" });
  return true;
}

export async function showAdminTestNotification() {
  if (globalThis.Notification?.permission !== 'granted') throw new Error('PUSH_DENIED');
  await showDeviceNotification(await getActiveServiceWorker(), 'اختبار إشعارات مزين مصر', {
    body: 'تجربة عرض محلية على هذا الجهاز؛ وصول الحجوزات في الخلفية يُختبر بحجز تجريبي.',
    icon: '/assets/icon-192.png', tag: 'admin-notification-test'
  });
}

// Uses the existing staff Auth instance and session persistence.
export const requestWorkerAccess = () => call('registerWorkerAccess');
export const redeemWorkerInvitation = secret => call('redeemWorkerInvitation', { secret });
export const createWorkerInvitation = data => call('createWorkerInvitation', data);
export const manageAccessAccount = data => call('manageAccessAccount', data);
export async function staffGoogleLogin() {
  if (!configured) throw new Error('FIREBASE_NOT_CONFIGURED');
  const { GoogleAuthProvider, signInWithPopup, signInWithRedirect } = await import('firebase/auth');
  if (matchMedia('(pointer: coarse)').matches) return signInWithRedirect(auth, new GoogleAuthProvider(), browserPopupRedirectResolver);
  return signInWithPopup(auth, new GoogleAuthProvider(), browserPopupRedirectResolver);
}
export async function staffRedirectResult() {
  if (!configured) return null;
  const { getRedirectResult } = await import('firebase/auth');
  return getRedirectResult(auth, browserPopupRedirectResolver);
}
export async function staffPhoneLogin(phone, elementId) {
  if (!configured) throw new Error('FIREBASE_NOT_CONFIGURED');
  const [{ RecaptchaVerifier, signInWithPhoneNumber }, { normalizePhone }] = await Promise.all([import('firebase/auth'), import('../functions/src/core.js')]);
  const verifier = new RecaptchaVerifier(auth, elementId, { size: 'normal' });
  try { return await signInWithPhoneNumber(auth, '+2' + normalizePhone(phone), verifier); }
  finally { verifier.clear(); }
}
export const markWorkerNotificationRead = id => call('markWorkerNotificationRead', { id });
export const acceptWorkerAssignment = bookingId => call('acceptWorkerAssignment', { bookingId });
export async function watchWorkerPush(callback) {
  if (!configured || globalThis.__USE_EMULATORS__ || !globalThis.__FIREBASE_CONFIG__?.messagingSenderId) return () => {};
  try {
    const { getMessaging, onMessage, isSupported } = await loadMessaging();
    if (!await isSupported()) return () => {};
    return onMessage(getMessaging(app),payload=>{try{Promise.resolve(callback(payload)).catch(()=>{});}catch{}if(globalThis.Notification?.permission==='granted'&&!document.hidden){const notice=workerPushNotification(payload,location.origin);void getActiveServiceWorker().then(registration=>registration.showNotification(notice.title,notice.options)).catch(()=>{});}});
  } catch { return () => {}; /* Optional push availability never blocks the worker account. */ }
}

export function invalidateBookingReads() {
  for(const name of ['getAdminDashboard','getCashierSnapshot','getBookingCalendar','getAdminCollection']) coordinatedRead.invalidate(name);
}
export async function watchBookingInbox(callback,onStatus=()=>{}) {
  if(!configured||globalThis.__USE_EMULATORS__||!auth?.currentUser)return ()=>{};
  const user=auth.currentUser;
  try{
    await ensureAdminAppCheckReady();
    const {getFirestore,doc,onSnapshot}=await import('firebase/firestore');
    if(auth.currentUser?.uid!==user.uid)return ()=>{};
    let initial=true;
    return onSnapshot(doc(getFirestore(app),'users',user.uid),snapshot=>{
      if(auth.currentUser?.uid!==user.uid)return;
      onStatus('connected');callback({signals:snapshot.data()?.bookingInboxSignals||{},initial});initial=false;
    },()=>onStatus('error'));
  }catch{onStatus('error');return ()=>{};}
}

export const getAccessAccountCenter = (data = {}) => readCall('getAccessAccountCenter', data);

export async function loginWorkerUsername(username, password) {
  const name = String(username || '').trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9._-]{2,31}$/.test(name)) throw new Error('INVALID_WORKER_USERNAME');
  const result = await login(`${name}@workers.el-mezaen.invalid`, password);
  const token = await result.user.getIdTokenResult(true);
  if (token.claims.role !== 'worker') { await logout(); throw new Error('INVALID_WORKER_ACCOUNT'); }
  return result;
}
export async function changeOwnWorkerPassword(currentPassword, newPassword) {
  const user = auth?.currentUser;
  if (!user?.email) throw new Error('سجل الدخول أولًا');
  await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, currentPassword));
  await user.getIdToken(true);
  await call('changeWorkerPassword', {newPassword});
  await logout();
}

export const getWorkerLeaderboard = (month, branchId) => readCall("getWorkerLeaderboard", {month, branchId});

export const getWorkerRequests = payload => readCall("getWorkerRequests", payload);
export const submitWorkerRequest = payload => call("submitWorkerRequest", payload);
export const updateWorkerRequest = payload => call("updateWorkerRequest", payload);
export const getWorkerAdvancePolicy = staffId => readCall("getWorkerAdvancePolicy", { staffId });
export const setWorkerAdvancePolicy = payload => call("setWorkerAdvancePolicy", payload);

export const checkWorkerLeaveConflicts = payload => readCall("checkWorkerLeaveConflicts", payload);
export const activateWorkerLeave = payload => call("activateWorkerLeave", payload);

export const getReadyWorkerAdvances = payload => readCall('getReadyWorkerAdvances', payload);
export const disburseWorkerAdvance = payload => call('disburseWorkerAdvance', payload);
export const getWorkerAdvanceBalance = payload => readCall('getWorkerAdvanceBalance', payload);

export const getMonthlyTargetProgress = data => readCall('getMonthlyTargetProgress',data);
export const setWorkerMonthlyTarget = data => call('setWorkerMonthlyTarget',data);

export const getAdminBusinessInsights=data=>call('getAdminBusinessInsights',data);
export const adminBusinessAssistant=data=>call('adminBusinessAssistant',data);
export const prepareAdminTargetAction=data=>call('prepareAdminTargetAction',data);
export const confirmAdminTargetAction=data=>call('confirmAdminTargetAction',data);

export const getTargetAchievementNotifications=data=>readCall('getTargetAchievementNotifications',data);
export const markTargetAchievementNotificationsRead=ids=>call('markTargetAchievementNotificationsRead',{ids});

export const getCashHandover=data=>readCall('getCashHandover',data);
export const acceptCashHandover=data=>call('acceptCashHandover',data);
export const resolveCashHandover=data=>call('resolveCashHandover',data);
export const getWorkerAvailability=data=>readCall('getWorkerAvailability',data);
export const setWorkerAvailability=data=>call('setWorkerAvailability',data);
export const cancelWorkerAvailability=data=>call('cancelWorkerAvailability',data);

export const getWorkerServiceSessions=data=>readCall('getWorkerServiceSessions',data);
export const startWorkerService=data=>call('startWorkerService',data);
export const extendWorkerService=data=>call('extendWorkerService',data);
export const finishWorkerService=data=>call('finishWorkerService',data);
export const getCashHandoverHistory=data=>readCall('getCashHandoverHistory',data);

export const getBranchWorkRequests=payload=>readCall('getBranchWorkRequests',payload);
export const submitBranchWorkRequest=payload=>call('submitBranchWorkRequest',payload);
export const updateBranchWorkRequest=payload=>call('updateBranchWorkRequest',payload);

export const listBranchWorkerAccounts=data=>readCall('listBranchWorkerAccounts',data);
export const createBranchWorkerAccount=data=>call('createBranchWorkerAccount',data);

export const getBookingPage=async ({strictWorkspace=false,...options})=>{
 if(strictWorkspace){
  const result=await readCall('getAdminCollection',{...options,collection:'bookings'});
  if(!Array.isArray(result.items)||result.take!==options.take||result.compatibility||result.hasMore&&!result.nextCursor)throw Error('تعذر التحقق من صفحة سجل الحجوزات.');
  return result;
 }
 if(options.transactionScope==='currentShift'){
  const result=await readCall('getAdminCollection',{...options,collection:'bookings'});
  if(result.transactionScope!=='currentShift'||result.take!==25||result.compatibility)throw Object.assign(Error('فلتر الوردية يحتاج إصدار الخادم المتوافق'),{code:'SHIFT_SCOPE_UNSUPPORTED'});
  return result;
 }
 if(options.createdDate!==undefined){
  const result=await readCall('getAdminCollection',{...options,collection:'bookings'});
  if(result.createdDate!==options.createdDate||result.take!==25||result.compatibility)throw Error('حدّث وظائف القائمة أولًا؛ لا يمكن عرض سجل تاريخي غير مكتمل.');
  return result;
 }
 return collectionReadCompatible({...options,collection:'bookings'});
};

let legacyBackendUntil=0;
async function collectionReadCompatible(data){
 const newMode=['bookings','posCatalog','posCustomers'].includes(data.collection);
 const fallback=()=>legacyCollectionPage(data,{collection:(collection,limit,cursor,branchId)=>readCall('getAdminCollection',{collection,limit,cursor,branchId}),offers:branchId=>readCall('getPosOffers',{branchId}),snapshot:branchId=>readCall('getCashierSnapshot',{branchId})});
 if(newMode&&Date.now()<legacyBackendUntil)return fallback();
 try{const result=await readCall('getAdminCollection',data);if(data.pageMode==='search'&&!Number.isFinite(result.take))return fallback();return result;}catch(error){if(!newMode||!legacyCollectionError(error))throw error;legacyBackendUntil=Date.now()+60000;return fallback();}
}

async function additionCall(endpoint,payload){const result=await call(endpoint,{...payload,scope:'orderAdditions'});if(result.contract!=='orderAdditions.v1')throw Error('حدّث وظائف طلبات الإضافات على Firebase أولًا');return result;}
export const getOrderAdditions=payload=>additionCall('getWorkerRequests',payload);
export const submitOrderAddition=payload=>additionCall('submitWorkerRequest',payload);
export const decideOrderAddition=payload=>additionCall('updateWorkerRequest',payload);

export const getBranchBookingCatalog = options => readCall('getCatalog',{...options,mode:'page',take:25});
export const getBranchBookingSlots = options => readCall('getAvailableSlots',options);
export const createBranchBooking = options => call('createBooking',{...options,bookingOrigin:'branch'});

export const previewPosOrder = options => call('createPosOrder',{...options,previewOnly:true,idempotencyKey:crypto.randomUUID()});

export const getWorkerBookingHistory = data=>readCall('getWorkerWorkspace',{...data,view:'history'});

export const getAdminHistory = options => readCall("getAdminHistory", options);
