import {createStaffRateLimiter} from './staff-rate-limit.js';
import {liveCustomerIdentity} from './customer-session.js';
import {customerRecordPage,adminRecordPage} from './record-history.js';
import {workerHistoryPage} from './worker-history.js';
import {manualAttendanceHandler} from './manual-attendance.js';
import {readDetailedDay,rollupDetails} from './report-details.js';
import {transferredBookingMetadata} from './booking-assignment.js';
import {busyAtTime} from './timed-availability.js';
import {parsePosCustomerIntake} from './pos-customer-intake.js';
import {orderAdditionHandlers} from './order-additions.js';
import {posCatalogPages} from './pos-catalog-pages.js';
import {adminSearchPages} from './admin-search-pages.js';
import {bookingCreationShiftKey,bookingPages} from './booking-pages.js';
import {parsePage,publicCatalogPaging} from './cursor-pagination.js';
import {bookingPresence,checkBookingPresence,presentForBooking,workerDecisionAllowed,workerBookingVisible,appointmentDuration} from './booking-readiness.js';
import {offlinePosProtocol} from './offline-pos-protocol.js';
import {monthLedgerPages} from './month-ledger-pages.js';
import {staffSelfAttendanceHandlers} from './staff-self-attendance.js';
import {attendanceShiftEngine} from './attendance-shift-engine.js';
import {backgroundRetry} from './background-retry.js';
import {branchWorkerAccountHandlers} from './branch-worker-accounts.js';
import {parseCustomerProfile,publicCustomerProfile} from './customer-profile.js';
import {receiptActor} from './receipt-actor.js';
import {branchRequestHandlers} from './branch-requests.js';
import {workerServiceHandlers,activeServiceLeaves,liveServiceLeave} from './worker-services.js';
import {cashHandoverHandlers,assertDrawerActor,sumCashShiftDayTotals} from './cash-handover.js';
import {workerAvailabilityHandlers} from './worker-availability.js';
import {withoutPublicTargetFields} from './public-target-fields.js';
import {projectPublicCatalogDocument} from './public-catalog-fields.js';
import {createTargetAchievementHandlers,affectedTargetScopes} from './target-achievements.js';
import {assertInitialTarget,rejectGenericTargetFields} from './target-policy.js';
import {createAdminAdvisor,createTargetDraftStore,generateAdminAdvice} from './admin-advisor.js';
import {createMonthlyTargetHandlers} from './monthly-targets.js';
import { publicStaff } from './public-staff.js';
import {SITE_MEDIA_FIELDS, validateSiteMediaSettings} from './site-media-settings.js';
import {financialDayRef, sharedExpenseClosing, consolidatedDayClosing} from './financial-closing.js';
import {advanceHandlers} from './advance-posting.js';
import { payrollPosting } from './payroll-posting.js';
import { scheduling } from "./scheduling.js";
import { leaveIntegrationHandlers } from "./leave-integration.js";
import { workerRequestHandlers, requestReviewerAllowed } from "./worker-requests.js";
import { workerContext } from "./worker-context.js";
import { workerPushAllowed, deliverWorkerNotification, workerDeliveryStatus } from "./worker-notification-delivery.js";
import { assignedWorkerIds, createWorkerAssignmentAcceptance } from "./worker-assignment-acceptance.js";
import {operationalPushAllowed} from './operational-push.js';
import {publishBookingInboxSignal} from './booking-inbox-signals.js';
import {normalizeWorkerUsername, workerAuthEmail} from './worker-username.js';
import { readAccountPage } from "./account-center.js";
import { aiAgentHandlers } from './ai-agent.js';
import { cairoAppointmentMillis, reminderVersion, reminderEligible, isCurrentEvent, workerEventKey } from './worker-reminders.js';
import { workerAccessHandlers } from './worker-access.js';
import { createStaffPasswordChangeHandler } from './staff-password-change.js';
import { createHash, randomBytes } from "node:crypto";
import { initializeApp } from "firebase-admin/app";
import { AggregateField, FieldPath, FieldValue, getFirestore, Timestamp } from "firebase-admin/firestore";
import { getMessaging } from "firebase-admin/messaging";
import { getStorage } from "firebase-admin/storage";
import { getFunctions as getAdminFunctions } from "firebase-admin/functions";
import { HttpsError, onCall, onRequest } from "firebase-functions/v2/https";
import { onDocumentCreated, onDocumentWritten } from "firebase-functions/v2/firestore";
import { onTaskDispatched } from "firebase-functions/v2/tasks";
import { onSchedule } from "firebase-functions/v2/scheduler";
import { defineSecret } from "firebase-functions/params";
import { ALL_PERMISSIONS, ROLE_CAPABILITY_CEILINGS, ROLE_DEFAULT_PERMISSIONS, effectivePermissions, branchAllowed, allResourceBranchesAllowed, canManageSharedCatalog } from "./authorization.js";
import { branchMonthlyTargetSummary, buildAvailableSlots, calculateCoupon, calculateExpectedCash, calculatePayroll, calculateRevenueBreakdown, calculateRewards, calculateServiceTargetProgress, createSlotKeys, isDrinkAvailableAtBranch, isRecentAuthentication, isValidDateKey, minutes, nextMonthKey, normalizeExpenseInput, normalizeLineWorkers, normalizePhone, paymentTransition, priceItems, serviceTargetDocumentId, serviceTargetEntries, staffCanServeInterval, sumBranchMonthlyTargets, validateAppointment, validateAttendanceLocation } from "./core.js";
import { addDays, cairoDateKey, periodDays, reportId, reportPeriod, rollupDaily, weekStart } from "./reporting.js";
import { CAMPAIGN_STATES, campaignBranchAllowed, campaignComponents, campaignTemplate, eligibleRecipient, offerAtBranch, shouldApplyDeliveryStatus, verifyMetaSignature } from "./marketing.js";
import { ownerRange } from "./owner-mobile.js";
import { canonicalManagedStoragePath, isOwnManagedStaffPhoto } from "./managed-media.js";
import { isCurrentAdmin, replaceClaimsAndRevoke } from "./privilege-change.js";
import { acquireFinancialBarrierOperation, financialWritePath, getFinancialBarrierOperation, installFinancialWriteBarrier, markFinancialBarrierOperationCommitted, markFinancialBarrierOperationInDoubt, releaseFinancialBarrierOperation, runFinancialWrite } from "./financial-write-barrier.js";

initializeApp();
const db = getFirestore();
installFinancialWriteBarrier(db, { errorFactory: (code, message) => new HttpsError(code, message) });
const region = "europe-west1";
const processCampaignBatchResource = `locations/${region}/functions/processCampaignBatch`;
const API_VERSION = "2026-08-27";
const MIN_FRONTEND_VERSION = "2.0.0";
const whatsappAccessToken = defineSecret("WHATSAPP_ACCESS_TOKEN");
const whatsappPhoneNumberId = defineSecret("WHATSAPP_PHONE_NUMBER_ID");
const whatsappWebhookVerifyToken = defineSecret("WHATSAPP_WEBHOOK_VERIFY_TOKEN");
const whatsappAppSecret = defineSecret("WHATSAPP_APP_SECRET");
const runningInEmulator = process.env.FUNCTIONS_EMULATOR === "true" || Boolean(process.env.FIREBASE_EMULATOR_HUB);
// Production is secure by default. Local/emulator bypass is explicit and never inferred from missing config.
if (!runningInEmulator && process.env.ENFORCE_APP_CHECK !== undefined && process.env.ENFORCE_APP_CHECK !== "true") throw new Error("Production requires ENFORCE_APP_CHECK=true");
const enforcePublicAppCheck = process.env.ENFORCE_APP_CHECK == null ? !runningInEmulator : process.env.ENFORCE_APP_CHECK === "true";
const publicOptions = { region, cors: true, enforceAppCheck: enforcePublicAppCheck, memory: "512MiB", cpu: 1, concurrency: 80, maxInstances: 100, timeoutSeconds: 30 };
const catalogOptions = { ...publicOptions, minInstances: process.env.KEEP_CATALOG_WARM === "true" ? 1 : 0 };
const adminOptions = { region, cors: true, enforceAppCheck: enforcePublicAppCheck, memory: "512MiB", cpu: 1, concurrency: 40, maxInstances: 50, timeoutSeconds: 30 };
const whatsappOptions = { ...adminOptions, secrets: [whatsappAccessToken, whatsappPhoneNumberId] };
const whatsappWebhookOptions = { region, cors: false, memory: "256MiB", maxInstances: 20, timeoutSeconds: 15, secrets: [whatsappWebhookVerifyToken, whatsappAppSecret] };
const PUBLIC_COLLECTIONS = ["branches", "categories", "services", "packages", "staff", "offers", "content", "faqs", "translations", "reviews"];
const ADMIN_COLLECTIONS = ["branches", "categories", "services", "packages", "staff", "workerLeaves", "offers", "coupons", "content", "faqs", "holidays", "translations", "settings", "inventoryItems", "drinks", "reviews"];
const ADMIN_ROLES = ["admin", "manager", "cashier", "worker", "media"];
const COLLECTION_PERMISSIONS = { branches: "settings", categories: "services", services: "services", packages: "packages", staff: "staff", workerLeaves: "schedule", offers: "offers", coupons: "coupons", content: "posts", faqs: "faqs", holidays: "schedule", translations: "settings", settings: "settings", inventoryItems: "inventory", drinks: "drinks", reviews: "reviews", customers: "customers", walletTransactions: "rewards", campaigns: "campaigns", activityLogs: "activity", users: "users", revenueLedger: "revenue", expenses: "expenses", payrollPayments: "payroll", cashShifts: "pos", cashMovements: "pos", dailyClosings: "revenue" };
const EXPENSE_CATEGORIES = ["inventory", "electricity", "water", "rent", "salary", "maintenance", "tools", "marketing", "other"];
const INVENTORY_CATEGORIES = ["product", "supply"];
const DRINK_TYPES = ["hot", "cold", "soft-drink", "other"];
const PUBLIC_SETTING_KEYS = ["businessNameAr", "businessNameEn", "openingTime", "closingTime", "slotMinutes", "facebook", "instagram", "tiktok", "aboutAr", "aboutEn", "currency", "aiAgentEnabled", "heroImageUrl", "hairSystemImageUrl", "aboutImageUrl", "brandLogoUrl", "brandFaviconUrl"];
const CATALOG_CACHE_MS = Math.max(15_000, Math.min(300_000, Number(process.env.CATALOG_CACHE_MS || 60_000)));
let catalogCache = null;
let catalogCacheExpiresAt = 0;
let catalogLoadPromise = null;
let catalogCacheRevision = "";

export const health = onRequest({ region, cors: false, memory: "256MiB", maxInstances: 10, timeoutSeconds: 10 }, async (_request, response) => {
  try { await db.doc("settings/public").get(); response.set("Cache-Control", "no-store").status(200).json({ ready: true, apiVersion: API_VERSION, minimumFrontendVersion: MIN_FRONTEND_VERSION, version: process.env.K_REVISION || "local", environment: process.env.GCLOUD_PROJECT ? "production" : "local", appCheckEnforced: enforcePublicAppCheck, firestore: "ready", requiredConfigReady: true }); }
  catch { response.set("Cache-Control", "no-store").status(503).json({ ready: false, apiVersion: API_VERSION, version: process.env.K_REVISION || "local", firestore: "unavailable", requiredConfigReady: false }); }
});

const schedule = scheduling({ db, FieldValue, HttpsError });

const cleanDoc = snapshot => ({ id: snapshot.id, ...snapshot.data(), startAt: toIso(snapshot.data().startAt), endAt: toIso(snapshot.data().endAt), createdAt: toIso(snapshot.data().createdAt), updatedAt: toIso(snapshot.data().updatedAt), firstVisitAt: toIso(snapshot.data().firstVisitAt), lastVisitAt: toIso(snapshot.data().lastVisitAt), lastBookingAt: toIso(snapshot.data().lastBookingAt), paidAt: toIso(snapshot.data().paidAt), refundedAt: toIso(snapshot.data().refundedAt), finalizedAt: toIso(snapshot.data().finalizedAt), voidedAt: toIso(snapshot.data().voidedAt), openedAt: toIso(snapshot.data().openedAt), closedAt: toIso(snapshot.data().closedAt), checkInAt: toIso(snapshot.data().checkInAt), checkOutAt: toIso(snapshot.data().checkOutAt), dueAt: toIso(snapshot.data().dueAt), readAt: toIso(snapshot.data().readAt), completedAt: toIso(snapshot.data().completedAt) });
const toIso = value => value?.toDate ? value.toDate().toISOString() : value || null;
const hash = value => createHash("sha256").update(String(value)).digest("hex").slice(0, 32);
const bookingCode = branchCode => `MZ-${String(branchCode || "BR").replace(/[^A-Z0-9]/g, "").slice(0, 3) || "BR"}-${businessDateParts().dateKey.replaceAll("-", "")}-${randomBytes(3).toString("hex").toUpperCase()}`;
const structuredLog = (event, fields = {}) => console.info(JSON.stringify({ severity: "INFO", event, ...fields }));

function businessDateParts(date = new Date()) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(date).filter(part => part.type !== "literal").map(part => [part.type, part.value]));
  return { dateKey: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}`, month: `${parts.year}-${parts.month}` };
}

function businessDateExpiry(dateKey, daysAfter = 7) {
  const date = new Date(`${dateKey}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + daysAfter);
  return Timestamp.fromDate(date);
}

function postWorkerMonthlyRevenue(transaction, { workerId, branchId, dateKey, amount, now }) {
  if (!workerId || workerId === "none" || !Number.isFinite(Number(amount)) || Number(amount) === 0) return;
  const month = String(dateKey || "").slice(0, 7);
  if (!/^\d{4}-\d{2}$/.test(month)) return;
  transaction.set(db.doc(`workerMonthlyTotals/${month}_${workerId}`), {
    month,
    staffId: workerId,
    branchIds: FieldValue.arrayUnion(branchId),
    revenue: FieldValue.increment(Number(amount)),
    updatedAt: now
  }, { merge: true });
}

function postServiceMonthlyTargets(transaction, { items, branchId, dateKey, direction = 1, now }) {
  const month = String(dateKey || "").slice(0, 7);
  if (!/^\d{4}-\d{2}$/.test(month) || !/^[a-z0-9-]{2,40}$/.test(String(branchId || ""))) return [];
  const entries = serviceTargetEntries(items);
  for (const entry of entries) {
    const id = serviceTargetDocumentId({ month, branchId, kind: entry.kind, itemId: entry.itemId });
    transaction.set(db.doc(`serviceTargets/${id}`), {
      month,
      branchId,
      itemId: entry.itemId,
      kind: entry.kind,
      nameAr: entry.nameAr,
      nameEn: entry.nameEn,
      achievedCount: FieldValue.increment(entry.count * (direction < 0 ? -1 : 1)),
      updatedAt: now
    }, { merge: true });
  }
  return entries;
}

function normalizeDrinkOptions(value) {
  const options = (Array.isArray(value) ? value : [value]).flatMap(item => String(item || "").split(/[،,]/));
  return [...new Set(options.map(item => sanitizeText(item, 40)).filter(Boolean))].slice(0, 12);
}

function normalizeChoiceGroups(value) {
  let groups = value;
  if (typeof groups === "string") {
    try { groups = JSON.parse(groups); }
    catch { throw new HttpsError("invalid-argument", "صيغة اختيارات الباقة غير صحيحة"); }
  }
  if (!Array.isArray(groups)) return [];
  const seenGroups = new Set();
  return groups.slice(0, 10).map(group => {
    const id = sanitizeText(group?.id, 40).toLowerCase();
    if (!/^[a-z0-9-]{2,40}$/.test(id) || seenGroups.has(id)) throw new HttpsError("invalid-argument", "معرّف اختيار الباقة مكرر أو غير صالح");
    seenGroups.add(id);
    const seenOptions = new Set();
    const options = (Array.isArray(group?.options) ? group.options : []).slice(0, 12).map(entry => {
      const optionId = sanitizeText(entry?.id, 40).toLowerCase();
      const labelAr = sanitizeText(entry?.labelAr, 80);
      const serviceId = sanitizeText(entry?.serviceId, 100);
      if (!/^[a-z0-9-]{1,40}$/.test(optionId) || seenOptions.has(optionId) || !labelAr || !serviceId) throw new HttpsError("invalid-argument", "أحد بدائل الباقة غير صالح");
      seenOptions.add(optionId);
      return { id: optionId, labelAr, labelEn: sanitizeText(entry?.labelEn || labelAr, 80), serviceId };
    });
    if (options.length < 2) throw new HttpsError("invalid-argument", "كل مجموعة بدائل يجب أن تحتوي اختيارين على الأقل");
    return { id, labelAr: sanitizeText(group?.labelAr || id, 80), labelEn: sanitizeText(group?.labelEn || group?.labelAr || id, 80), required: group?.required !== false, minSelections: 1, maxSelections: 1, options };
  });
}

async function validatePackageReferences(record) {
  const branchIds = Array.isArray(record.branchIds) ? record.branchIds : [];
  if (branchIds.some(id => !/^[a-z0-9-]{2,40}$/.test(String(id)))) throw new HttpsError("invalid-argument", "نطاق فروع الباقة غير صحيح");
  if (!sanitizeText(record.nameAr, 100) || !Number.isFinite(Number(record.price)) || Number(record.price) < 0 || !Number.isFinite(Number(record.duration)) || Number(record.duration) <= 0) throw new HttpsError("invalid-argument", "اسم وسعر ومدة الباقة بيانات مطلوبة");
  if (Number(record.originalPrice || record.price) < Number(record.price)) throw new HttpsError("invalid-argument", "السعر قبل الخصم يجب ألا يقل عن السعر الحالي");
  const ids = [...new Set([...(Array.isArray(record.includedServiceIds) ? record.includedServiceIds : []), ...(Array.isArray(record.choiceGroups) ? record.choiceGroups.flatMap(group => group.options || []).map(option => option.serviceId) : [])].map(value => sanitizeText(value, 100)).filter(Boolean))];
  if (!ids.length) return;
  const snapshots = await db.getAll(...ids.map(id => db.doc(`services/${id}`)));
  const missing = snapshots.filter(snapshot => !snapshot.exists || snapshot.data()?.active === false).map(snapshot => snapshot.id);
  if (missing.length) throw new HttpsError("failed-precondition", `خدمات الباقة غير متاحة: ${missing.join(", ")}`);
  if (snapshots.some(snapshot => branchIds.some(branchId => !Array.isArray(snapshot.data()?.branchIds) || !snapshot.data().branchIds.includes(branchId)))) throw new HttpsError("failed-precondition", "خدمات الباقة لا تتاح في جميع فروعها");
}

function requestFingerprint(request, extra = "") {
  const forwarded = request.rawRequest?.headers?.["x-forwarded-for"];
  const ip = String(Array.isArray(forwarded) ? forwarded[0] : forwarded || request.rawRequest?.ip || "unknown").split(",")[0].trim();
  return hash(`${ip}|${extra}`);
}

async function enforceRateLimit(request, action, limit, windowMs, extra = "") {
  const bucket = Math.floor(Date.now() / windowMs);
  return consumeRateLimit(`${action}|${requestFingerprint(request, extra)}|${bucket}`, action, limit, windowMs, bucket);
}

async function consumeRateLimit(fingerprint, action, limit, windowMs, bucket = Math.floor(Date.now() / windowMs)) {
  const ref = db.doc(`rateLimits/${hash(fingerprint)}`);
  await db.runTransaction(async transaction => {
    const snapshot = await transaction.get(ref);
    const count = Number(snapshot.data()?.count || 0);
    if (count >= limit) throw new HttpsError("resource-exhausted", "محاولات كثيرة، حاول مرة أخرى لاحقًا");
    transaction.set(ref, { action, count: count + 1, expiresAt: Timestamp.fromMillis((bucket + 2) * windowMs), updatedAt: FieldValue.serverTimestamp() }, { merge: true });
  });
}

const enforceStaffRateLimit = createStaffRateLimiter({consume:consumeRateLimit,fail:(code,message)=>new HttpsError(code,message)});

async function enforceBookingRateLimits(request, phone) {
  const windowMs = 15 * 60 * 1000;
  const bucket = Math.floor(Date.now() / windowMs);
  await consumeRateLimit(`booking_ip|${requestFingerprint(request)}|${bucket}`, "booking_ip", 20, windowMs, bucket);
  await consumeRateLimit(`booking_phone|${hash(phone)}|${bucket}`, "booking_phone", 8, windowMs, bucket);
  await consumeRateLimit(`booking_ip_phone|${requestFingerprint(request, phone)}|${bucket}`, "booking_ip_phone", 5, windowMs, bucket);
}

function requireRole(request, roles = ADMIN_ROLES, { allowTemporaryPassword = false } = {}) {
  const role = request.auth?.token?.role;
  if (!request.auth || !roles.includes(role)) throw new HttpsError("permission-denied", "غير مصرح بالدخول");
  if (!allowTemporaryPassword && role !== 'worker'
      && (request.auth.token.mustChangePassword === true || request.auth.token.passwordChangePending === true))
    throw new HttpsError('failed-precondition','غيّر كلمة المرور المؤقتة قبل استخدام الحساب');
  return role;
}

function permissionsFor(request) {
  const role = requireRole(request);
  return effectivePermissions(role, request.auth?.token?.permissions);
}

function hasPermission(request, permission) { return permissionsFor(request).has(permission); }
const CONTENT_PERMISSIONS = { gallery: "gallery", result: "results", "hair-system": "hairMedia", celebrity: "celebrities", news: "posts" };
function contentPermission(type) {
  if (!Object.hasOwn(CONTENT_PERMISSIONS, type)) throw new HttpsError("invalid-argument", "نوع المحتوى غير صالح");
  return CONTENT_PERMISSIONS[type];
}
function branchesFor(request) {
  const role = requireRole(request);
  if (role === "admin") return [];
  const branches = [...new Set((Array.isArray(request.auth?.token?.branchIds) ? request.auth.token.branchIds : []).map(value => sanitizeText(value, 40).toLowerCase()).filter(value => /^[a-z0-9-]{2,40}$/.test(value)))];
  if (!branches.length) throw new HttpsError("permission-denied", "هذا الحساب غير مرتبط بفرع؛ اطلب من الأدمن تحديث صلاحياته ثم سجّل الدخول من جديد");
  return branches;
}
function selectedReadBranches(request) {
  const allowed = branchesFor(request);
  const branch = sanitizeText(request.data?.branchId || 'all', 40).toLowerCase();
  if (branch === 'all') return allowed;
  if (!['talkha', 'mashaya'].includes(branch)) throw new HttpsError('invalid-argument', 'نطاق الفرع غير صحيح');
  requireBranchAccess(request, branch);
  return [branch];
}
function canAccessBranch(request, branchId) {
  const role = requireRole(request);
  return branchAllowed(role, branchesFor(request), String(branchId || "").toLowerCase());
}
function auditActor(request) { return { actorUid: request.auth?.uid || null, actorRole: request.auth?.token?.role || "customer", actorName: sanitizeText(request.auth?.token?.name, 80) || null }; }
function requireBranchAccess(request, branchId) {
  if (!canAccessBranch(request, branchId)) throw new HttpsError("permission-denied", "هذا الحساب غير مصرح له بهذا الفرع");
}
async function requireMarketingGrant(request, capability) {
  await requireLiveStaff(request);
  requirePermission(request, capability);
  const role = request.auth.token.role;
  if (role === "admin" || (role === "manager" && capability === "offers")) return;
  const account = await db.doc(`users/${request.auth.uid}`).get();
  if (!account.exists || account.data()?.role !== role || !Array.isArray(account.data()?.permissions) || !account.data().permissions.includes(capability)
      || !Array.isArray(account.data()?.branchIds) || !branchesFor(request).every(id => account.data().branchIds.includes(id)))
    throw new HttpsError("permission-denied", "صلاحية التسويق الاختيارية لم تُمنح لهذا الحساب");
}
export const getOwnMarketingGrants = onCall(adminOptions, async request => {
  await requireLiveStaff(request);
  const role = requireRole(request, ["manager", "cashier", "media"]);
  const account = await db.doc(`users/${request.auth.uid}`).get();
  if (!account.exists || account.data()?.role !== role || !Array.isArray(account.data()?.branchIds)
      || !branchesFor(request).every(id => account.data().branchIds.includes(id))) return { grants: [] };
  return { grants: ["offers", "campaigns", "gallery", "results", "hairMedia", "celebrities", "posts"].filter(value => account.data()?.permissions?.includes(value) && permissionsFor(request).has(value)) };
});
function itemInAllowedBranch(item, allowedBranches) {
  if (!allowedBranches.length) return true;
  if (item.branchId) return item.branchId === "all" || allowedBranches.includes(String(item.branchId).toLowerCase());
  if (item.lastBranchId) return allowedBranches.includes(String(item.lastBranchId).toLowerCase());
  if (Array.isArray(item.branchIds) && item.branchIds.length) return item.branchIds.some(value => allowedBranches.includes(String(value).toLowerCase()));
  return false;
}

function invalidateCatalogCache() {
  catalogCache = null;
  catalogCacheExpiresAt = 0;
  catalogCacheRevision = "";
}

async function readCatalogRevision() {
  const snapshot = await db.doc("settings/catalogRevision").get();
  return snapshot.exists ? String(snapshot.data()?.version || snapshot.updateTime?.toMillis() || "") : "initial";
}

async function markCatalogChanged(batch = null) {
  const ref=db.doc("settings/catalogRevision");
  const revision={ version: `${Date.now()}-${randomBytes(6).toString("hex")}`, updatedAt: FieldValue.serverTimestamp() };
  if(batch) batch.set(ref,revision,{merge:true});
  else { invalidateCatalogCache(); await ref.set(revision,{merge:true}); }
}
function requirePermission(request, permission) {
  const role = requireRole(request);
  if (role !== "admin" && !permissionsFor(request).has(permission)) throw new HttpsError("permission-denied", "لا تملك صلاحية هذا القسم");
  return role;
}

async function requireLiveStaff(request) {
  const role=requireRole(request);
  if(role==='worker'){await linkedStaffId(request);return;}
  const {getAuth}=await import('firebase-admin/auth');
  let user;
  try { user=await getAuth().getUser(request.auth.uid); }
  catch { throw new HttpsError('permission-denied','الحساب غير متاح'); }
  const equal = (a,b) => JSON.stringify([...(a||[])].sort())===JSON.stringify([...(b||[])].sort());
  const profile=await db.doc(`users/${request.auth.uid}`).get();
  const account=profile.data();
  const sameList=(a,b)=>Array.isArray(a)&&Array.isArray(b)&&equal(a,b);
  if(!profile.exists || account?.role!==role || account?.active!==true
      || account?.accessOperation || account?.roleChangePending || account?.passwordChangeOperation
      || account?.passwordChangePending===true || user.customClaims?.passwordChangePending===true
      || account?.temporaryPasswordEnforcementVersion===1 && (account?.mustChangePassword!==true
        || user.customClaims?.mustChangePassword!==true || request.auth.token.mustChangePassword!==true)
      || role!=='admin' && (!sameList(account?.branchIds,user.customClaims?.branchIds)
        || !sameList(account?.permissions,user.customClaims?.permissions)
        || !sameList(user.customClaims?.branchIds,request.auth.token.branchIds)
        || !sameList(user.customClaims?.permissions,request.auth.token.permissions)))
    throw new HttpsError('permission-denied','الحساب غير فعال أو بيانات الصلاحيات غير مكتملة؛ تواصل مع الإدارة');
  if(!Number.isFinite(Number(request.auth.token.auth_time)) || user.disabled || user.customClaims?.role!==role
      || role!=='admin' && (!equal(user.customClaims?.branchIds,request.auth.token.branchIds) || !equal(user.customClaims?.permissions,request.auth.token.permissions))
      || user.tokensValidAfterTime && Number(request.auth.token.auth_time)*1000<Date.parse(user.tokensValidAfterTime))
    throw new HttpsError('permission-denied','صلاحيات الحساب تغيرت؛ سجل الدخول مجددًا');
  return {role,user,account};
}

async function requireLiveAdmin(request) {
  requireRole(request, ["admin"]);
  const live=await requireLiveStaff(request);
  const { getAuth } = await import("firebase-admin/auth");
  try {
    if (!await isCurrentAdmin(getAuth(), request.auth.uid, live?.user)) throw new HttpsError("permission-denied", "صلاحيات الحساب تغيرت؛ سجّل الدخول من جديد");
  } catch (error) {
    if (error instanceof HttpsError) throw error;
    console.error("Current admin authorization failed", { code: error.code });
    throw new HttpsError("unavailable", "تعذر التحقق من صلاحيات الحساب الحالية");
  }
}

function claimedStaffId(request) {
  return sanitizeText(request.auth?.token?.staffId, 100);
}

async function linkedStaffId(request) {
  if(request.workerValidatedStaffId)return request.workerValidatedStaffId;
  if (request.auth?.token?.role === "worker") {
    const { getAuth } = await import("firebase-admin/auth");
    const [live, account] = await Promise.all([getAuth().getUser(request.auth.uid), db.doc(`users/${request.auth.uid}`).get()]);
    if (!account.exists || account.data()?.role !== "worker" || account.data()?.staffId !== request.auth.token.staffId || account.data()?.accessOperation || account.data()?.roleChangePending || !Number.isFinite(Number(request.auth.token.auth_time)) || JSON.stringify([...(account.data()?.branchIds || [])].sort()) !== JSON.stringify([...(live.customClaims?.branchIds || [])].sort()) || live.customClaims?.mustChangePassword === true || account.data()?.mustChangePassword === true || live.disabled || live.customClaims?.role !== "worker" || account.data()?.active === false || live.customClaims?.staffId !== request.auth.token.staffId || JSON.stringify([...(live.customClaims?.branchIds || [])].sort()) !== JSON.stringify([...(request.auth.token.branchIds || [])].sort()) || (live.tokensValidAfterTime && Number(request.auth.token.auth_time) * 1000 < Date.parse(live.tokensValidAfterTime))) throw new HttpsError("permission-denied", "الحساب غير فعال أو الجلسة انتهت؛ سجل الدخول مجددًا", {workerRecovery:account.data()?.accessOperation?.action === "change-password"});
    request.workerAccount = account.data() || {};
  }
  const claimed = claimedStaffId(request);
  if (claimed) {request.workerValidatedStaffId=claimed;return claimed;}
  const profile = await db.doc(`users/${request.auth.uid}`).get();
  return sanitizeText(profile.data()?.staffId, 100);
}

async function sendWorkerPush(staffId, { title, body, type, entityId, branchId }, acceptedTokenHashes = []) {
  if(!['talkha','mashaya'].includes(branchId))return {attempted:0,sent:0,suppressed:true};
  const [users,staff]=await Promise.all([db.collection("users").where("staffId","==",staffId).limit(5).get(),db.doc(`staff/${staffId}`).get()]);
  const {getAuth}=await import('firebase-admin/auth');
  const identities=users.empty?[]:(await getAuth().getUsers(users.docs.map(doc=>({uid:doc.id})))).users;
  const live=new Map(identities.map(user=>[user.uid,user]));
  const snapshots=await Promise.all(users.docs.map(user=>db.collection('pushTokens').where('uid','==',user.id).limit(20).get()));
  const tokens=[...new Set(snapshots.flatMap((snapshot,index)=>snapshot.docs.filter(doc=>workerPushAllowed(live.get(users.docs[index].id),users.docs[index].data(),staff.data(),doc.data(),branchId)).map(doc=>doc.data().token)))].filter(token=>!acceptedTokenHashes.includes(hash(token)));
  if(!tokens.length)return {attempted:0,sent:0};
  const result=await getMessaging().sendEachForMulticast({tokens,notification:{title,body},webpush:{fcmOptions:{link:new URL(`/worker/?workerEvent=${encodeURIComponent(type)}&entity=${encodeURIComponent(entityId||"")}`,"https://el-mezaen-talkha.vercel.app").href},notification:{icon:"/assets/el-mezaen-logo.jpeg",badge:"/assets/el-mezaen-logo.jpeg",tag:`${type}_${entityId}`,renotify:true}},data:{type,entityId:String(entityId||""),staffId,branchId,link:`/worker/?workerEvent=${encodeURIComponent(type)}&entity=${encodeURIComponent(entityId||"")}`}});
  const permanent=new Set(['messaging/registration-token-not-registered','messaging/invalid-registration-token','messaging/invalid-argument','messaging/mismatched-credential']);
  await Promise.all(result.responses.map((row,index)=>!row.success&&['messaging/registration-token-not-registered','messaging/invalid-registration-token'].includes(row.error?.code)?db.doc(`pushTokens/${hash(tokens[index])}`).delete():Promise.resolve()));
  return {attempted:tokens.length,sent:result.successCount,acceptedTokenHashes:result.responses.flatMap((row,index)=>row.success?[hash(tokens[index])]:[]),retryable:result.responses.some(row=>!row.success&&!permanent.has(row.error?.code))};
}

function requireRecentAdmin(request) {
  requireRole(request, ["admin"]);
  if (!isRecentAuthentication(request.auth?.token?.auth_time)) throw new HttpsError("unauthenticated", "أعد إدخال باسورد الأدمن لتأكيد الحذف");
}

function sanitizeText(value, max = 200) { return String(value || "").trim().slice(0, max); }

function customerQrToken() { return `mzc_${randomBytes(24).toString("base64url")}`; }

async function applyRewards(transaction, { booking, customerRef, settings, now, reverse = false, redemption = null }) {
  if (!booking?.code || !customerRef) return;
  const guardRef = db.doc(`rewardGuards/${booking.code}`);
  const guard = await transaction.get(guardRef);
  const reward = guard.exists ? guard.data() : calculateRewards(booking.total, settings);
  if (!reverse && guard.exists) return;
  if (reverse && (!guard.exists || reward.reversed)) return;
  const points = Number(reward.points || 0);
  const cashback = Number(reward.cashback || 0);
  const redeemPoints = reverse ? -Math.max(0, Number(reward.redeemedPoints || 0)) : Math.max(0, Number(redemption?.points || 0)); const redeemCashback = reverse ? -Math.max(0, Number(reward.redeemedCashback || 0)) : Math.max(0, Number(redemption?.cashback || 0));
  if (!points && !cashback && !redeemPoints && !redeemCashback) {
    if (!reverse) transaction.create(guardRef, { bookingId: booking.code, customerId: customerRef.id, points: 0, cashback: 0, createdAt: now });
    return;
  }
  const factor = reverse ? -1 : 1;
  const transactionRef = db.doc(`walletTransactions/${booking.code}_${reverse ? "reversal" : "earned"}`);
  transaction.set(customerRef, { pointsBalance: FieldValue.increment(points * factor - redeemPoints), cashbackBalance: FieldValue.increment(cashback * factor - redeemCashback), walletUpdatedAt: now }, { merge: true });
  transaction.create(transactionRef, { customerId: customerRef.id, bookingId: booking.code, branchId: booking.branchId, type: reverse ? "REFUND_REVERSAL" : "REWARDS_EARNED", points: points * factor, cashback: cashback * factor, createdAt: now });
  if (!reverse && (redeemPoints || redeemCashback)) transaction.create(db.doc(`walletTransactions/${booking.code}_redeemed`), { customerId: customerRef.id, bookingId: booking.code, branchId: booking.branchId, type: "WALLET_REDEEMED", points: -redeemPoints, cashback: -redeemCashback, redemptionValue: Number(redemption.value || 0), createdAt: now });
  if (reverse) transaction.update(guardRef, { reversed: true, reversedAt: now });
  else transaction.create(guardRef, { bookingId: booking.code, customerId: customerRef.id, points, cashback, redeemedPoints: redeemPoints, redeemedCashback: redeemCashback, redemptionValue: Number(redemption?.value || 0), reversed: false, createdAt: now });
}

function validatePayloadSize(value, maxBytes = 32 * 1024) {
  let bytes = 0;
  try { bytes = Buffer.byteLength(JSON.stringify(value || {}), "utf8"); }
  catch { throw new HttpsError("invalid-argument", "بيانات الحفظ غير صالحة"); }
  if (bytes > maxBytes) throw new HttpsError("invalid-argument", "حجم البيانات أكبر من المسموح");
}

function managedStoragePath(value) {
  return canonicalManagedStoragePath(value, getStorage().bucket().name);
}

async function deleteManagedMedia(record, except = new Set()) {
  const paths = [...new Set([record?.imageUrl, record?.videoUrl, record?.beforeImageUrl, record?.afterImageUrl].map(managedStoragePath).filter(path => path && !except.has(path)))];
  // A URL can be referenced by another canonical record, including concurrently.
  // No bounded transactional reference proof exists: preserve objects, never scan/delete.
  if (paths.length) console.info("Managed media retained; reference safety unverified", { count: paths.length });
}

async function readSettings() {
  const snapshot = await db.doc("settings/public").get();
  return { openingTime: "11:00", closingTime: "23:00", slotMinutes: 15, loyaltyEnabled: false, walletRedemptionEnabled: false, whatsappCampaignsEnabled: false, whatsappReceiptsEnabled: false, cashDrawerEnabled: false, ...(snapshot.exists ? snapshot.data() : {}) };
}

async function readBranch(value) {
  const branchId = sanitizeText(value, 40).toLowerCase();
  if (!/^[a-z0-9-]{2,40}$/.test(branchId)) throw new HttpsError("invalid-argument", "اختر فرعًا صحيحًا");
  const snapshot = await db.doc(`branches/${branchId}`).get();
  if (!snapshot.exists || snapshot.data().active === false) throw new HttpsError("failed-precondition", "الفرع غير متاح للحجز حاليًا");
  return cleanDoc(snapshot);
}

const publicPages=publicCatalogPaging({db,HttpsError,projectStaff:publicStaff});
async function loadCatalog() {
  const [results, drinksSnapshot, publicSettings] = await Promise.all([
    Promise.all(PUBLIC_COLLECTIONS.map(name => name === "reviews" ? db.collection(name).where("active", "==", true).orderBy("createdAt", "desc").limit(3).get() : db.collection(name).where("active", "==", true).limit(500).get())),
    db.collection("drinks").limit(200).get(),
    readSettings()
  ]);
  const payload = Object.fromEntries(PUBLIC_COLLECTIONS.map((name, index) => [name, results[index].docs.filter(doc=>!['services','packages','offers','content','staff'].includes(name)||publicPages.visible(doc.data())).map(name === 'staff'?publicStaff:['services','packages','offers','content'].includes(name)?publicPages.project:['branches','categories','faqs','translations'].includes(name)?doc=>projectPublicCatalogDocument(name,doc):cleanDoc).filter(item => item.catalogVisible !== false).sort((a, b) => Number(a.sortOrder || 0) - Number(b.sortOrder || 0))]));
  payload.branches = (payload.branches || []).map(withoutPublicTargetFields);
  payload.reviews = (payload.reviews || []).map(item => ({ id: item.id, name: sanitizeText(item.name, 60), rating: Math.max(1, Math.min(5, Number(item.rating || 5))), comment: sanitizeText(item.comment, 500), featured: item.featured === true, verified: item.verified === true, adminReply: sanitizeText(item.adminReply, 500), createdAt: item.createdAt }));
  payload.drinks = drinksSnapshot.docs.flatMap(snapshot => {
    const item = snapshot.data();
    const price = Number(item.price || 0);
    if (item.active === false || !Number.isFinite(price) || price < 0 || !item.branchId) return [];
    const nameAr = sanitizeText(item.nameAr, 100);
    if (!nameAr) return [];
    const drinkBranch = sanitizeText(item.branchId, 40).toLowerCase();
    return [{ id: snapshot.id, nameAr, nameEn: sanitizeText(item.nameEn || item.nameAr, 100), type: DRINK_TYPES.includes(item.type) ? item.type : "other", price, drinkOptions: normalizeDrinkOptions(item.drinkOptions), branchId: drinkBranch, branchIds: drinkBranch === "all" ? [] : [drinkBranch], maxQty: 20, active: true, sortOrder: Number(item.sortOrder || 0) }];
  }).sort((a, b) => a.sortOrder - b.sortOrder);
  payload.settings = Object.fromEntries(PUBLIC_SETTING_KEYS.filter(key => publicSettings[key] != null).map(key => [key, publicSettings[key]]));
  payload._meta = { apiVersion: API_VERSION, minimumFrontendVersion: MIN_FRONTEND_VERSION };
  return payload;
}

export const getCatalog = onCall(catalogOptions, async (request={}) => {
  if(request.data?.mode==='page'){await enforceRateLimit(request,'catalog-pages',120,10*60*1000);return {...await publicPages.page(request.data),_meta:{apiVersion:API_VERSION,minimumFrontendVersion:MIN_FRONTEND_VERSION}};}
  if(request.data?.mode==='metadata'){
    const [branches,categories,settings]=await Promise.all([db.collection('branches').where('active','==',true).limit(10).get(),db.collection('categories').where('active','==',true).limit(100).get(),readSettings()]);
    return {branches:branches.docs.map(doc=>projectPublicCatalogDocument('branches',doc)).map(withoutPublicTargetFields),categories:categories.docs.map(doc=>projectPublicCatalogDocument('categories',doc)),settings:Object.fromEntries(PUBLIC_SETTING_KEYS.filter(key=>settings[key]!=null).map(key=>[key,settings[key]])),_meta:{apiVersion:API_VERSION,minimumFrontendVersion:MIN_FRONTEND_VERSION}};
  }
  if(request.data?.mode==='hydrate'){await enforceRateLimit(request,'catalog-hydrate',60,10*60*1000);return {...await publicPages.hydrate(request.data.ids||[]),_meta:{apiVersion:API_VERSION,minimumFrontendVersion:MIN_FRONTEND_VERSION}};}

  const revision = await readCatalogRevision();
  if (catalogCache && catalogCacheRevision === revision && Date.now() < catalogCacheExpiresAt) return catalogCache;
  catalogLoadPromise ||= loadCatalog().then(payload => {
    catalogCache = payload;
    catalogCacheRevision = revision;
    catalogCacheExpiresAt = Date.now() + CATALOG_CACHE_MS;
    return payload;
  }).finally(() => { catalogLoadPromise = null; });
  return await catalogLoadPromise;
});

export const getPublishedReviews = onCall(publicOptions, async request => {
  await enforceRateLimit(request, "published-reviews", 120, 10 * 60 * 1000);
  const pageSize = Math.max(6, Math.min(24, Math.floor(Number(request.data?.pageSize || 12))));
  const cursorId = sanitizeText(request.data?.cursor || "", 100);
  if (cursorId && !/^[A-Za-z0-9_-]{1,100}$/.test(cursorId)) throw new HttpsError("invalid-argument", "مؤشر الصفحة غير صحيح");
  let query = db.collection("reviews").where("active", "==", true).orderBy("createdAt", "desc");
  if (cursorId) {
    const cursor = await db.doc(`reviews/${cursorId}`).get();
    if (!cursor.exists || cursor.data()?.active !== true) throw new HttpsError("invalid-argument", "مؤشر الصفحة غير صحيح");
    query = query.startAfter(cursor);
  }
  const snapshot = await query.limit(pageSize + 1).get();
  const documents = snapshot.docs.slice(0, pageSize);
  const items = documents.map(cleanDoc).map(item => ({ id: item.id, name: sanitizeText(item.name, 60), rating: Math.max(1, Math.min(5, Number(item.rating || 5))), comment: sanitizeText(item.comment, 500), featured: item.featured === true, verified: item.verified === true, adminReply: sanitizeText(item.adminReply, 500), createdAt: item.createdAt }));
  return { items, nextCursor: snapshot.size > pageSize ? documents.at(-1)?.id || null : null, _meta: { apiVersion: API_VERSION, minimumFrontendVersion: MIN_FRONTEND_VERSION } };
});

function bookingCatalogErrorMessage(error) {
  const code = String(error?.message || "");
  if (code.startsWith("PACKAGE_SERVICE_UNAVAILABLE:")) return "إحدى خدمات الباقة لم تعد متاحة في الفرع المختار";
  const messages = {
    INVALID_ITEMS: "عناصر الحجز غير صحيحة",
    DUPLICATE_OR_INVALID_ITEM: "يوجد عنصر مكرر أو غير صحيح في الحجز",
    ITEM_UNAVAILABLE: "إحدى الخدمات أو الباقات غير متاحة حاليًا",
    ITEM_UNAVAILABLE_AT_BRANCH: "إحدى الخدمات أو الباقات غير متاحة في الفرع المختار",
    INVALID_ITEM_TYPE: "نوع أحد عناصر الحجز غير صحيح",
    ITEM_NOT_STARTED: "أحد العروض لم يبدأ بعد",
    ITEM_EXPIRED: "أحد العروض انتهى",
    INVALID_SERVER_PRICE: "تعذر التحقق من سعر أحد العناصر",
    PACKAGE_CHOICE_REQUIRED: "اختر البديل المطلوب داخل الباقة",
    INVALID_PACKAGE_CHOICE_GROUP: "اختيارات الباقة غير صحيحة",
    UNEXPECTED_PACKAGE_CHOICES: "اختيارات الباقة غير متوقعة",
    TOO_MANY_LINKED_SERVICES: "تعذر التحقق من الباقة حاليًا"
  };
  return messages[code] || "تعذر التحقق من الخدمات والباقات المختارة";
}

async function fetchPricedItems(lines, branchId = "", {publicOnly=false,transaction=null} = {}) {
  const refs = lines.map(line => {
    const collection = line.kind === "package" ? "packages" : line.kind === "offer" ? "offers" : "services";
    return db.collection(collection).doc(String(line.id));
  });
  const snapshots = await (transaction||db).getAll(...refs);
  if(publicOnly&&snapshots.some(doc=>!doc.exists||!publicPages.visible(doc.data())||doc.data().available===false))throw new Error('ITEM_UNAVAILABLE');

  const map = new Map(snapshots.flatMap((item, index) => {
    if (!item.exists) return [];
    const requestedKind = lines[index].kind;
    const data = item.data();
    const actualKind = requestedKind === "package" ? "package" : requestedKind === "offer" ? "offer" : data.type === "product" ? "product" : "service";
    return [[item.id, { ...data, id: item.id, kind: actualKind }]];
  }));
  const priced = priceItems(lines, map, new Date(), branchId);
  const linkedServiceIds = [...new Set(priced.filter(item => ["package", "offer"].includes(item.kind)).flatMap(item => item.serviceIds || []))];
  if (linkedServiceIds.length > 120) throw new Error("TOO_MANY_LINKED_SERVICES");
  const linkedSnapshots = [];
  for (let index = 0; index < linkedServiceIds.length; index += 100) {
    const chunk = linkedServiceIds.slice(index, index + 100);
    linkedSnapshots.push(...await (transaction||db).getAll(...chunk.map(id => db.doc(`services/${id}`))));
  }
  const unavailable = linkedSnapshots.filter(snapshot => {
    if (!snapshot.exists || snapshot.data()?.active === false || snapshot.data()?.catalogVisible === false) return true;
    const serviceBranches = snapshot.data()?.branchIds;
    return Boolean(branchId && (!Array.isArray(serviceBranches) || !serviceBranches.includes(branchId)));
  }).map(snapshot => snapshot.id);
  if (unavailable.length) throw new Error(`PACKAGE_SERVICE_UNAVAILABLE:${unavailable.join(",")}`);
  return priced;
}

function normalizeBookingLines(value) {
  return Array.isArray(value) ? value.slice(0, 30).map(line => ({
    id: sanitizeText(line?.id, 100),
    kind: sanitizeText(line?.kind, 20),
    qty: Math.max(1, Math.min(20, Math.floor(Number(line?.qty || 1)))),
    option: sanitizeText(line?.option, 40),
    choices: line?.choices && typeof line.choices === "object" && !Array.isArray(line.choices) ? Object.fromEntries(Object.entries(line.choices).slice(0, 10).map(([key, item]) => [sanitizeText(key, 40).toLowerCase(), sanitizeText(item, 40).toLowerCase()])) : {}
  })) : [];
}

function bookingCandidateLimit(duration) {
  return Math.max(1, Math.min(21, Math.floor(450 / Math.ceil(Math.max(5, Number(duration || 0)) / 5))));
}

async function loadBookingCandidates(branchId, requestedStaffId, duration, bookingDate) {
  if (requestedStaffId === "any") {
    const snapshot = await db.collection("staff").where("branchIds", "array-contains", branchId).where("active", "==", true).limit(50).get();
    const members = snapshot.docs.map(cleanDoc)
      .filter(member => member.available !== false && Array.isArray(member.branchIds) && member.branchIds.includes(branchId))
      .sort((a, b) => Number(a.sortOrder || 0) - Number(b.sortOrder || 0));
    const present = await bookingPresence(db, members, branchId, bookingDate);
    return present.slice(0, bookingCandidateLimit(duration));
  }
  const snapshot = await db.doc(`staff/${requestedStaffId}`).get();
  if (!snapshot.exists || snapshot.data()?.active === false || snapshot.data()?.available === false) return [];
  const member = cleanDoc(snapshot);
  return Array.isArray(member.branchIds) && member.branchIds.includes(branchId)
    ? bookingPresence(db, [member], branchId, bookingDate)
    : [];
}
async function loadActiveLeaves(dateKey, branchId, staffIds) {
  const ids=[...new Set(staffIds||[])];if(!ids.length||ids.length>21)throw new HttpsError('failed-precondition','حدد العمال المرشحين للحجز');
  const chunks=[];for(let i=0;i<ids.length;i+=10)chunks.push(ids.slice(i,i+10));
  const snapshots=await Promise.all(chunks.flatMap(chunk=>[branchId,'all'].map(id=>db.collection('workerLeaves').where('staffId','in',chunk).where('branchId','==',id).where('dateKey','==',dateKey).where('active','==',true).limit(1001).get())));
  if(snapshots.some(snapshot=>snapshot.size>1000))throw new HttpsError('failed-precondition','نتائج جدول العامل تجاوزت حد الفحص الآمن',{code:'SCHEDULE_QUERY_OVERFLOW'});
  return snapshots.flatMap(snapshot=>snapshot.docs.map(cleanDoc));
}

function activeBookingLockIds(snapshot, branchId) {
  const locks = new Set();
  snapshot.docs.forEach(document => {
    const booking = document.data() || {};
    if(booking.serviceStatus==='READY_FOR_CHECKOUT')return;
    if (Array.isArray(booking.lockIds) && booking.lockIds.length) {
      booking.lockIds.forEach(id => locks.add(String(id)));
      return;
    }
    if (!booking.staffId || booking.staffId === "none" || !booking.bookingDate || !booking.bookingTime) return;
    createSlotKeys(booking.staffId, booking.bookingDate, booking.bookingTime, Math.max(5, Number(booking.duration || 0)), 5, branchId).forEach(id => locks.add(id));
  });
  return locks;
}

function priceDrinkSnapshots(snapshots, lines, branchId) {
  return snapshots.map((snapshot, index) => {
    const source = snapshot.data() || {};
    const line = lines[index];
    if (!snapshot.exists || !isDrinkAvailableAtBranch(source, branchId)) throw new Error("DRINK_UNAVAILABLE");
    const nameAr = sanitizeText(source.nameAr, 100);
    if (!nameAr) throw new Error("DRINK_UNAVAILABLE");
    const unitPrice = Number(source.price || 0);
    if (!Number.isFinite(unitPrice) || unitPrice < 0) throw new Error("DRINK_PRICE");
    const drinkOptions = normalizeDrinkOptions(source.drinkOptions);
    const option = line.option || drinkOptions[0] || "";
    if (drinkOptions.length && !drinkOptions.includes(option)) throw new Error("DRINK_OPTION");
    const qty = Math.max(1, Math.min(20, Math.floor(Number(line.qty || 1))));
    return { id: snapshot.id, kind: "drink", category: "drink", type: DRINK_TYPES.includes(source.type) ? source.type : "other", nameAr, nameEn: sanitizeText(source.nameEn || nameAr, 100), option: option || null, qty, unitPrice, lineTotal: unitPrice * qty, duration: 0, staffRequired: false, ref: snapshot.ref };
  });
}

export const getAvailableSlots = onCall(publicOptions, async request => {
  const data = request.data || {};
  const branch = await readBranch(data.branchId);
  const branchId = branch.id;
  const bookingDate = sanitizeText(data.bookingDate, 10);
  const excludeBookingId = sanitizeText(data.excludeBookingId, 100);
  if (excludeBookingId) {
    const identity = await authenticatedCustomer(request);
    const original = await db.doc(`bookings/${excludeBookingId}`).get();
    if (!original.exists || original.data().phoneHash !== identity.customerId || original.data().branchId !== branchId || !["pending", "confirmed"].includes(original.data().status)) throw new HttpsError("not-found", "لم نجد حجزًا تابعًا لحسابك لإعادة الجدولة");
  }
  if (!isValidDateKey(bookingDate)) throw new HttpsError("invalid-argument", "اختر تاريخًا صحيحًا");
  const today = businessDateParts().dateKey;
  const maxDateValue = new Date(`${today}T12:00:00Z`);
  maxDateValue.setUTCDate(maxDateValue.getUTCDate() + 60);
  const maxDate = businessDateParts(maxDateValue).dateKey;
  if (bookingDate < today || bookingDate > maxDate) throw new HttpsError("failed-precondition", "التاريخ خارج فترة الحجز المتاحة");

  const rawLines = normalizeBookingLines(data.items);
  if (!rawLines.length || rawLines.some(line => !line.id || !["service", "package", "offer", "product"].includes(line.kind))) throw new HttpsError("invalid-argument", "عناصر الحجز غير صحيحة");
  if (new Set(rawLines.map(line => `${line.kind}:${line.id}`)).size !== rawLines.length) throw new HttpsError("invalid-argument", "لا تكرر نفس العنصر في الحجز");

  let pricedItems = [];
  try { pricedItems = await fetchPricedItems(rawLines, branchId,{publicOnly:true}); }
  catch (error) { throw new HttpsError("failed-precondition", bookingCatalogErrorMessage(error)); }
  const appointmentItems = pricedItems.filter(item => item.staffRequired);
  if (!appointmentItems.length) return { slots: [], productOnly: true, duration: 0, _meta: { apiVersion: API_VERSION, minimumFrontendVersion: MIN_FRONTEND_VERSION } };

  const duration = appointmentDuration(appointmentItems);
  const requestedStaffId = sanitizeText(data.staffId || "any", 80);
  const requestedServiceIds = [...new Set(appointmentItems.flatMap(item => Array.isArray(item.serviceIds) ? item.serviceIds : item.kind === "service" ? [item.id] : []))];
  const [settings, branchHoliday, globalHoliday] = await Promise.all([
    readSettings(),
    db.doc(`holidays/${branchId}_${bookingDate}`).get(),
    db.doc(`holidays/${bookingDate}`).get()
  ]);
  const combinedSettings = { ...settings, ...branch };
  if ([branchHoliday, globalHoliday].some(item => item.exists && item.data()?.closed !== false)) return { slots: [], reason: "branch_closed", productOnly: false, duration, _meta: { apiVersion: API_VERSION, minimumFrontendVersion: MIN_FRONTEND_VERSION } };

  const candidates = await loadBookingCandidates(branchId, requestedStaffId, duration, bookingDate);
  if (!candidates.length) return { slots: [], reason: bookingDate===today?"staff_not_present":"staff_unavailable", productOnly: false, duration, _meta: { apiVersion: API_VERSION, minimumFrontendVersion: MIN_FRONTEND_VERSION } };

  const [leaves, bookingSnapshot, serviceLeaves] = await Promise.all([
    loadActiveLeaves(bookingDate, branchId,candidates.map(member=>member.id)),
    db.collection("bookings").where("branchId", "==", branchId).where("bookingDate", "==", bookingDate).where("status", "in", ["pending", "confirmed", "arrived"]).limit(500).get(),
    activeServiceLeaves(db,bookingDate,businessDateParts(),HttpsError,candidates.map(member=>member.id))
  ]);
  leaves.push(...serviceLeaves);
  if (bookingSnapshot.size >= 500) throw new HttpsError("resource-exhausted", "تعذر حساب المواعيد المتاحة بأمان لهذا اليوم");
  const lockedIds = activeBookingLockIds({ docs: bookingSnapshot.docs.filter(item => item.id !== excludeBookingId) }, branchId);
  const nowMs=Date.now(),memberSlots=new Map();
  for(const member of candidates){
    const times=buildAvailableSlots({staff:[member],date:bookingDate,duration,openingTime:combinedSettings.openingTime,closingTime:combinedSettings.closingTime,slotMinutes:combinedSettings.slotMinutes,branchId,serviceIds:requestedServiceIds,leaves,lockedIds});
    memberSlots.set(member.id,times.filter(time=>{const end=minutes(time)+duration;return presentForBooking(member.bookingAttendance,member,branchId,bookingDate,nowMs,`${String(Math.floor(end/60)).padStart(2,'0')}:${String(end%60).padStart(2,'0')}`);}));
  }
  const slots=[...new Set([...memberSlots.values()].flat())].sort();
  const nextTime=slots[0]||null;
  const busyNow=bookingDate===today&&busyAtTime({staffId:requestedStaffId,time:businessDateParts().time,leaves,bookings:bookingSnapshot.docs.map(doc=>doc.data())});
  const availability=requestedStaffId!=='any'?{state:busyNow?'busy':'available',nextTime,waitMinutes:nextTime?Math.max(0,Math.ceil((cairoAppointmentMillis(bookingDate,nextTime)-nowMs)/60000)):null,estimated:true}:null;
  const staffBySlot=excludeBookingId?Object.fromEntries(slots.map(time=>[time,candidates.filter(member=>memberSlots.get(member.id).includes(time)).map(member=>({id:member.id,nameAr:member.nameAr||member.id}))])):undefined;
  return { slots, availability,serverNowMs:nowMs, ...(staffBySlot ? { staffBySlot } : {}), reason: slots.length ? null : "no_slots", productOnly: false, duration, candidateCount: candidates.length, _meta: { apiVersion: API_VERSION, minimumFrontendVersion: MIN_FRONTEND_VERSION } };
});

export const validateCoupon = onCall(publicOptions, async request => {
  await enforceRateLimit(request, "coupon", 30, 10 * 60 * 1000);
  const code = sanitizeText(request.data?.code, 30).toUpperCase();
  const phone = request.data?.phone ? normalizePhone(request.data.phone) : "01000000000";
  const itemIds = Array.isArray(request.data?.itemIds) ? request.data.itemIds.map(String).slice(0, 30) : [];
  const lines = Array.isArray(request.data?.items) ? request.data.items.slice(0, 30).map(item => ({ id: sanitizeText(item?.id, 100), kind: sanitizeText(item?.kind, 20), qty: Math.max(1, Math.min(20, Math.floor(Number(item?.qty || 1)))), choices: item?.choices || {} })) : itemIds.map(id => ({ id, kind: id.startsWith("package-") ? "package" : id.startsWith("offer-") ? "offer" : id.startsWith("product-") ? "product" : "service", qty: 1 }));
  if (!code || !lines.length || lines.some(line => !line.id || !["service", "product", "package", "offer"].includes(line.kind))) return { valid: false };
  const branchId = sanitizeText(request.data?.branchId, 40).toLowerCase();
  if (!branchId) return { valid: false };
  const [couponSnap, usageSnap] = await Promise.all([db.doc(`coupons/${code}`).get(), db.doc(`couponUsage/${code}_${hash(phone)}`).get()]);
  if (!couponSnap.exists) return { valid: false };
  const coupon = couponSnap.data();
  if (branchId && (!Array.isArray(coupon.branchIds) || !coupon.branchIds.includes(branchId))) return { valid: false };
  const prices = await fetchPricedItems(lines, branchId);
  const result = calculateCoupon(coupon, prices, { usageCount: Number(coupon.usageCount || 0), phoneUsageCount: Number(usageSnap.data()?.count || 0) });
  return result.valid ? { valid: true, code, discountType: coupon.type, discountValue: coupon.value, discountAmount: result.discountAmount, discountPercent: result.discountPercent } : { valid: false };
});

export const createBooking = onCall({ ...publicOptions, timeoutSeconds: 30 }, async request => {
  const data = request.data || {};
  const branchOperator = data.bookingOrigin === "branch";
  if(branchOperator){await requireLiveStaff(request);requireRole(request,["admin","manager","cashier"]);requirePermission(request,"bookings");}
  const branch = await readBranch(data.branchId);
  const branchId = branch.id;
  if(branchOperator)requireBranchAccess(request,branchId);
  const identity = request.auth && !request.auth.token.role ? await authenticatedCustomer(request) : null;
  let suppliedPhone;
  try { suppliedPhone = data.customer?.phone ? normalizePhone(data.customer.phone) : null; }
  catch { throw new HttpsError("invalid-argument", "رقم الهاتف غير صحيح"); }
  if (identity && suppliedPhone && suppliedPhone !== identity.phone) throw new HttpsError("invalid-argument", "رقم الحجز يجب أن يطابق رقم حسابك المسجل");
  const customer = {
    firstName: sanitizeText(data.customer?.firstName, 50),
    lastName: sanitizeText(data.customer?.lastName, 50),
    phone: identity?.phone || suppliedPhone,
    note: sanitizeText(data.customer?.note, 500)
  };
  if (!customer.phone) throw new HttpsError("invalid-argument", "رقم الهاتف مطلوب");
  if(branchOperator)await enforceRateLimit(request,"branch_booking_create",120,15*60*1000,request.auth.uid);else await enforceBookingRateLimits(request, customer.phone);
  if (!customer.firstName || (!branchOperator && !customer.lastName)) throw new HttpsError("invalid-argument", "بيانات العميل غير مكتملة");
  const clientRequestId = sanitizeText(data.clientRequestId, 80);
  if (!clientRequestId) throw new HttpsError("invalid-argument", "معرف الطلب مفقود");
  const branchFingerprint=branchOperator?hash(JSON.stringify({branchId,customer,staffId:data.staffId||"any",date:data.bookingDate,time:data.bookingTime,items:data.items})):null;
  const rawLines = normalizeBookingLines(data.items);
  if (!rawLines.length || rawLines.some(line => !line.id || !["service", "package", "offer", "product", "inventory", "drink"].includes(line.kind))) throw new HttpsError("invalid-argument", "عناصر الحجز غير صحيحة");
  if (new Set(rawLines.map(line => `${line.kind}:${line.id}`)).size !== rawLines.length) throw new HttpsError("invalid-argument", "لا تكرر نفس العنصر في الحجز");
  const catalogLines = rawLines.filter(line => !["inventory", "drink"].includes(line.kind));
  const inventoryLines = rawLines.filter(line => line.kind === "inventory");
  const drinkLines = rawLines.filter(line => line.kind === "drink");
  let pricedItems = [];
  if (catalogLines.length) {
    try { pricedItems = await fetchPricedItems(catalogLines, branchId,{publicOnly:true}); }
    catch (error) { throw new HttpsError("failed-precondition", bookingCatalogErrorMessage(error)); }
  }
  const appointmentItems = pricedItems.filter(item => item.staffRequired);
  const productOnly = appointmentItems.length === 0;
  if(branchOperator&&productOnly)throw new HttpsError("invalid-argument","الحجز يحتاج خدمة أو باقة؛ المنتجات من الفاتورة الجديدة");
  const duration = productOnly ? 0 : appointmentDuration(appointmentItems);
  const settings = { ...await readSettings(), ...branch };
  if (!productOnly) {
    try { validateAppointment({ date: data.bookingDate, time: data.bookingTime, duration, openingTime: settings.openingTime, closingTime: settings.closingTime }); }
    catch (error) { throw new HttpsError("failed-precondition", error.message); }
    const [branchHoliday, globalHoliday] = await Promise.all([db.doc(`holidays/${branchId}_${data.bookingDate}`).get(), db.doc(`holidays/${data.bookingDate}`).get()]);
    if ([branchHoliday, globalHoliday].some(item => item.exists && item.data()?.closed !== false)) throw new HttpsError("failed-precondition", "الفرع مغلق في هذا اليوم");
  }
  const requestedStaffId = productOnly ? "none" : sanitizeText(data.staffId || "any", 80);
  let candidates = [];
  if (!productOnly) {
    candidates = await loadBookingCandidates(branchId, requestedStaffId, duration, data.bookingDate);
    const leaves = []; // Canonical leave is rechecked under the scheduling guard inside the transaction.
    const day = new Date(`${data.bookingDate}T12:00:00Z`).getUTCDay();
    const appointmentStart = minutes(data.bookingTime);
    const appointmentEnd = appointmentStart + duration;
    const requestedServiceIds = [...new Set(appointmentItems.flatMap(item => Array.isArray(item.serviceIds) ? item.serviceIds : item.kind === "service" ? [item.id] : []))];
    candidates = candidates.filter(member => staffCanServeInterval(member, { branchId, day, start: appointmentStart, end: appointmentEnd, openingTime: settings.openingTime, closingTime: settings.closingTime, serviceIds: requestedServiceIds, leaves }));
  }
  const code = bookingCode(branch.code);
  const bookingRef = db.doc(`bookings/${code}`);
  const requestGuardRef = db.doc(`requestGuards/${hash(`${customer.phone}|${clientRequestId}`)}`);
  const duplicateRef = db.doc(`bookingGuards/${hash(`${branchId}|${customer.phone}|${data.bookingDate || "product"}|${data.bookingTime || clientRequestId}`)}`);
  const customerRef = db.doc(`customers/${hash(customer.phone)}`);
  const couponCode = sanitizeText(data.couponCode, 30).toUpperCase();
  const couponRef = couponCode ? db.doc(`coupons/${couponCode}`) : null;
  const couponUsageRef = couponCode ? db.doc(`couponUsage/${couponCode}_${hash(customer.phone)}`) : null;
  const inventoryRefs = inventoryLines.map(line => db.doc(`inventoryItems/${line.id}`));
  const drinkRefs = drinkLines.map(line => db.doc(`drinks/${line.id}`));

  try {
    return await db.runTransaction(async transaction => {
      const baseReads = await Promise.all([transaction.get(requestGuardRef), transaction.get(duplicateRef), couponRef ? transaction.get(couponRef) : null, couponUsageRef ? transaction.get(couponUsageRef) : null, transaction.get(customerRef)]);
      if (baseReads[0].exists) {
        const existingId = sanitizeText(baseReads[0].data()?.bookingId, 100);
        const existing = existingId ? await transaction.get(db.doc(`bookings/${existingId}`)) : null;
        if (existing?.exists) {
          const value = existing.data();
          if(branchOperator&&(value.branchId!==branchId||value.createdBy!==request.auth.uid||value.branchRequestFingerprint!==branchFingerprint))throw new HttpsError("already-exists","يوجد طلب سابق مختلف؛ راجع الحجز الموجود قبل المتابعة");
          return { ok: true, idempotent: true, bookingId: existing.id, bookingCode: value.code || existing.id, branchId: value.branchId, branchNameAr: value.branchNameAr, total: Number(value.total || 0), date: value.bookingDate || null, time: value.bookingTime || null, workerId: value.staffId || null, workerNameAr: value.staffNameAr || null, status: value.status };
        }
        throw new Error("DUPLICATE_REQUEST");
      }
      if (baseReads[1].exists) {
        const existingId = sanitizeText(baseReads[1].data()?.bookingId, 100);
        const existing = existingId ? await transaction.get(db.doc(`bookings/${existingId}`)) : null;
        if (existing?.exists) {
          const value = existing.data();
          if(branchOperator&&(value.branchId!==branchId||value.createdBy!==request.auth.uid||value.branchRequestFingerprint!==branchFingerprint))throw new HttpsError("already-exists","يوجد طلب سابق مختلف؛ راجع الحجز الموجود قبل المتابعة");
          return { ok: true, existing: true, errorCode: "BOOKING_ALREADY_EXISTS", bookingId: existing.id, bookingCode: value.code || existing.id, branchId: value.branchId, branchNameAr: value.branchNameAr, total: Number(value.total || 0), date: value.bookingDate || null, time: value.bookingTime || null, workerId: value.staffId || null, workerNameAr: value.staffNameAr || null, status: value.status };
        }
        throw new HttpsError("already-exists", "أنت حجزت بالفعل في هذا الموعد", { code: "BOOKING_ALREADY_EXISTS", bookingId: existingId || null });
      }
      if (!productOnly && !candidates.length) throw new HttpsError("failed-precondition", "لا يوجد عضو فريق متاح");
      if (!baseReads[4].exists) {
        const legacy = await transaction.get(db.collection("customers").where("phone", "in", [customer.phone, `2${customer.phone}`, `+2${customer.phone}`, customer.phone.slice(1)]).limit(10));
        if (legacy.docs.some(item => item.id !== customerRef.id)) throw new HttpsError("failed-precondition", "وجدنا سجل عميل قديم لهذا الرقم يحتاج مراجعة آمنة؛ تواصل مع الفرع لربط الحساب");
      }
      let assigned = null;
      let assignedLockRefs = [];
      let assignedSchedulingGuards = [];
      if (!productOnly) {
        for (const candidate of candidates) {
          const guards = await schedule.readGuards(transaction, [{ staffId: candidate.id, branchId, dateKey: data.bookingDate }]);
          const snapshot = await transaction.get(db.doc(`staff/${candidate.id}`));
          if (!snapshot?.exists) continue;
          const member = { ...snapshot.data(), id: snapshot.id };
          const end=minutes(data.bookingTime)+duration;
          if(!await checkBookingPresence(transaction,db,member,branchId,data.bookingDate,`${String(Math.floor(end/60)).padStart(2,'0')}:${String(end%60).padStart(2,'0')}`))continue;
          const leaves = await schedule.activeLeaves(transaction, { staffId: member.id, branchId, dateKey: data.bookingDate });
          const serviceLeave=await liveServiceLeave(transaction,db,member.id,data.bookingDate,businessDateParts());if(serviceLeave)leaves.push(serviceLeave);
          const requestedServiceIds = [...new Set(appointmentItems.flatMap(item => Array.isArray(item.serviceIds) ? item.serviceIds : item.kind === "service" ? [item.id] : []))];
          if (!staffCanServeInterval(member, { branchId, day: new Date(`${data.bookingDate}T12:00:00Z`).getUTCDay(), start: minutes(data.bookingTime), end: minutes(data.bookingTime) + duration, openingTime: settings.openingTime, closingTime: settings.closingTime, serviceIds: requestedServiceIds, leaves })) continue;
          const keys = createSlotKeys(member.id, data.bookingDate, data.bookingTime, duration, 5, branchId);
          const refs = keys.map(key => db.doc(`appointmentLocks/${key}`));
          const locks = refs.length ? await transaction.getAll(...refs) : [];
          if (locks.every(lock => !lock.exists)) { assigned = member; assignedLockRefs = refs; assignedSchedulingGuards = guards.filter(guard => guard.staffId === member.id); break; }
        }
        if (!assigned) throw new Error("SLOT_UNAVAILABLE");
      }
      const inventorySnapshots = inventoryRefs.length ? await transaction.getAll(...inventoryRefs) : [];
      const inventoryItems = inventorySnapshots.map((snapshot, index) => {
        const source = snapshot.data() || {};
        const line = inventoryLines[index];
        if (!snapshot.exists || source.active === false || source.category !== "drink" || source.branchId !== branchId) throw new Error("DRINK_UNAVAILABLE");
        if (Number(source.stockQty || 0) < line.qty) throw new Error("DRINK_STOCK");
        const unitPrice = Number(source.sellingPrice || 0);
        if (!Number.isFinite(unitPrice) || unitPrice < 0) throw new Error("DRINK_PRICE");
        const drinkOptions = normalizeDrinkOptions(source.drinkOptions);
        const option = line.option || drinkOptions[0] || "";
        if (drinkOptions.length && !drinkOptions.includes(option)) throw new Error("DRINK_OPTION");
        return { id: snapshot.id, kind: "inventory", category: "drink", nameAr: sanitizeText(source.nameAr, 100), nameEn: sanitizeText(source.nameEn || source.nameAr, 100), option: option || null, qty: line.qty, unitPrice, lineTotal: unitPrice * line.qty, duration: 0, staffRequired: false, ref: snapshot.ref };
      });
      const drinkSnapshots = drinkRefs.length ? await transaction.getAll(...drinkRefs) : [];
      const drinkItems = priceDrinkSnapshots(drinkSnapshots, drinkLines, branchId);
      const allPricedItems = [...pricedItems, ...inventoryItems, ...drinkItems];
      const couponData = baseReads[2]?.exists ? baseReads[2].data() : null;
      const coupon = couponData && Array.isArray(couponData.branchIds) && couponData.branchIds.includes(branchId) ? couponData : null;
      const couponResult = calculateCoupon(coupon, pricedItems, { usageCount: Number(coupon?.usageCount || 0), phoneUsageCount: Number(baseReads[3]?.data()?.count || 0) });
      const subtotal = allPricedItems.reduce((sum, item) => sum + item.lineTotal, 0);
      const discount = couponResult.valid ? couponResult.discountAmount : 0;
      const total = Math.max(0, subtotal - discount);
      const now = FieldValue.serverTimestamp();
      const publicItems = allPricedItems.map(({ ref, ...item }) => item);
      const record = {
        code,
        branchId,
        branchNameAr: branch.nameAr || branchId,
        branchNameEn: branch.nameEn || branch.nameAr || branchId,
        branchPhone: branch.phone || "",
        branchWhatsapp: branch.whatsapp || "",
        customer,
        customerName: `${customer.firstName} ${customer.lastName}`,
        partySize: Math.max(1, Math.min(10, Number(data.partySize || 1))),
        phone: customer.phone,
        phoneHash: hash(customer.phone),
        items: publicItems,
        itemIds: publicItems.map(item => item.id),
        serviceNamesAr: publicItems.map(item => `${item.nameAr}${item.option ? ` (${item.option})` : ""}`),
        staffId: assigned?.id || "none",
        staffPreference: data.staffId&&data.staffId!=="any"?"specific":"any",
        staffNameAr: assigned?.nameAr || assigned?.id || "لا يحتاج عضو فريق",
        staffNameEn: assigned?.nameEn || assigned?.nameAr || assigned?.id || "No staff required",
        bookingDate: productOnly ? null : data.bookingDate,
        bookingTime: productOnly ? null : data.bookingTime,
        duration,
        productOnly,
        subtotal,
        couponCode: couponResult.valid ? couponCode : null,
        discountPercent: couponResult.valid ? couponResult.discountPercent : 0,
        discountAmount: discount,
        total,
        status: branchOperator ? "confirmed" : "pending",
        ...(branchOperator?{createdBy:request.auth.uid,createdByRole:request.auth.token.role,branchRequestFingerprint:branchFingerprint,decisionBy:request.auth.uid,decisionRole:request.auth.token.role,decisionAt:now}:{}),
        paymentStatus: "unpaid",
        paymentMethod: null,
        source: branchOperator ? "branch" : "website",
        locale: data.locale === "en" ? "en" : "ar",
        duplicateGuardId: duplicateRef.id,
        lockIds: assignedLockRefs.map(ref => ref.id),
        createdAt: now,
        updatedAt: now
      };
      schedule.writeGuards(transaction, assignedSchedulingGuards);
      transaction.create(bookingRef, record);
      transaction.set(db.collection("activityLogs").doc(), { action: "booking-created", actorUid: request.auth?.uid || null, actorRole: branchOperator ? request.auth.token.role : "customer", branchId, entityType: "booking", entityId: code, requestId: clientRequestId || null, createdAt: now });
      transaction.create(requestGuardRef, { bookingId: code, createdAt: now, expiresAt: Timestamp.fromMillis(Date.now() + 24 * 60 * 60 * 1000) });
      transaction.create(duplicateRef, { bookingId: code, createdAt: now, expiresAt: productOnly ? Timestamp.fromMillis(Date.now() + 24 * 60 * 60 * 1000) : businessDateExpiry(data.bookingDate, 2) });
      transaction.set(customerRef, { firstName: customer.firstName, lastName: customer.lastName, phone: customer.phone, ...(identity ? { authUid: identity.uid } : {}), qrToken: baseReads[4].data()?.qrToken || customerQrToken(), lastBranchId: branchId, lastBookingAt: now, bookingCount: FieldValue.increment(1), ...(baseReads[4].exists ? {} : { firstVisitAt: now, firstVisitDateKey: businessDateParts().dateKey, createdAt: now }) }, { merge: true });
      if (assigned?.id) transaction.update(db.doc(`staff/${assigned.id}`), { bookingCount: FieldValue.increment(1), updatedAt: now });
      assignedLockRefs.forEach(ref => transaction.create(ref, { bookingId: code, branchId, staffId: assigned.id, date: data.bookingDate, time: data.bookingTime, createdAt: now, expiresAt: businessDateExpiry(data.bookingDate, 7) }));
      inventoryItems.forEach(item => {
        transaction.update(item.ref, { stockQty: FieldValue.increment(-item.qty), updatedAt: now });
        transaction.create(db.doc(`stockMovements/${code}_${item.id}`), { inventoryItemId: item.id, branchId, bookingId: code, quantity: -item.qty, type: "booking-sale", dateKey: businessDateParts().dateKey, createdAt: now, source: branchOperator ? "branch" : "website" });
      });
      if (couponResult.valid) {
        transaction.update(couponRef, { usageCount: FieldValue.increment(1), discountTotal: FieldValue.increment(discount), updatedAt: now });
        transaction.set(couponUsageRef, { code: couponCode, phoneHash: hash(customer.phone), count: FieldValue.increment(1), discountTotal: FieldValue.increment(discount), updatedAt: now }, { merge: true });
      }
      return { ok: true, bookingId: code, bookingCode: code, branchId, branchNameAr: branch.nameAr || branchId, subtotal, discountAmount: discount, discountPercent: couponResult.discountPercent || 0, total, date: record.bookingDate, time: record.bookingTime, staffId: assigned?.id || null, workerId: assigned?.id || null, staffNameAr: assigned?.nameAr || null, workerNameAr: assigned?.nameAr || null, status: record.status };
    });
  } catch (error) {
    if (error instanceof HttpsError) throw error;
    const messages = { DUPLICATE_REQUEST: "تم إرسال هذا الطلب من قبل", DUPLICATE_BOOKING: "يوجد حجز مطابق لهذا الرقم والموعد", SLOT_UNAVAILABLE: "الموعد غير متاح، اختر وقتًا آخر", DRINK_UNAVAILABLE: "أحد المشروبات غير متاح في هذا الفرع", DRINK_STOCK: "الكمية المطلوبة من أحد المشروبات غير متاحة", DRINK_PRICE: "سعر أحد المشروبات غير صحيح", DRINK_OPTION: "اختيار تحضير المشروب غير صحيح" };
    const code = ["DUPLICATE_REQUEST", "DUPLICATE_BOOKING"].includes(error.message) ? "already-exists" : "failed-precondition";
    throw new HttpsError(code, messages[error.message] || "تعذر إنشاء الحجز");
  }
});

export const rescheduleBooking = onCall(adminOptions, async request => {
  if(['admin','manager','cashier'].includes(request.auth?.token?.role))await requireLiveStaff(request);
  const customerIdentity = request.auth && !request.auth.token.role ? await authenticatedCustomer(request) : null;
  if (!customerIdentity) requirePermission(request, "bookings");
  const id = sanitizeText(request.data?.id, 100);
  const date = sanitizeText(request.data?.date, 10);
  const time = sanitizeText(request.data?.time, 5);
  const staffId = sanitizeText(request.data?.staffId, 100);
  const requestId = sanitizeText(request.data?.requestId, 100);
  if (!id || !staffId || !/^[A-Za-z0-9_-]{16,100}$/.test(requestId)) throw new HttpsError("invalid-argument", "بيانات إعادة الجدولة غير مكتملة");
  const bookingRef = db.doc(`bookings/${id}`);
  const bookingSnapshot = await bookingRef.get();
  if (!bookingSnapshot.exists) throw new HttpsError("not-found", "الحجز غير موجود");
  const current = bookingSnapshot.data();
  if (customerIdentity) {
    if (current.phoneHash !== customerIdentity.customerId) throw new HttpsError("not-found", "لم نجد حجزًا تابعًا لحسابك");
  } else requireBranchAccess(request, current.branchId);
  if (!['pending', 'confirmed'].includes(current.status) || current.productOnly) throw new HttpsError("failed-precondition", "هذا الحجز لا يقبل إعادة الجدولة");
  if(staffId!==current.staffId&&(current.paymentStatus==='paid'||current.financialPosted))throw new HttpsError('failed-precondition','لا يمكن تحويل شيك تم تحصيله');
  const [branch, staffSnapshot, settings, branchHoliday, globalHoliday] = await Promise.all([
    readBranch(current.branchId),
    db.doc(`staff/${staffId}`).get(),
    readSettings(),
    db.doc(`holidays/${current.branchId}_${date}`).get(),
    db.doc(`holidays/${date}`).get()
  ]);
  if (!staffSnapshot.exists || staffSnapshot.data().active === false || staffSnapshot.data().available === false) throw new HttpsError("failed-precondition", "العامل غير متاح");
  const staff = cleanDoc(staffSnapshot);
  if (!Array.isArray(staff.branchIds) || !staff.branchIds.includes(current.branchId)) throw new HttpsError("failed-precondition", "العامل غير متاح في هذا الفرع أو يحتاج تحديد فرعه من الإدارة");
  if ([branchHoliday, globalHoliday].some(item => item.exists && item.data()?.closed !== false)) throw new HttpsError("failed-precondition", "الفرع مغلق في اليوم المختار");
  const duration = Math.max(5, Number(current.duration || (current.items || []).reduce((sum, item) => sum + Number(item.duration || 0), 0)));
  const day = new Date(`${date}T12:00:00Z`).getUTCDay();
  const start = minutes(time);
  const end = start + duration;
  const combinedSettings = { ...settings, ...branch };
  try { validateAppointment({ date, time, duration, openingTime: combinedSettings.openingTime, closingTime: combinedSettings.closingTime }); }
  catch (error) { throw new HttpsError("failed-precondition", error.message); }
  if (Array.isArray(staff.workDays) && !staff.workDays.map(Number).includes(day)) throw new HttpsError("failed-precondition", "العامل خارج أيام عمله");
  const requestedServiceIds = [...new Set((current.items || []).filter(item => item.staffRequired !== false).flatMap(item => Array.isArray(item.serviceIds) ? item.serviceIds : item.kind === "service" && item.id ? [item.id] : []))];
  if (Array.isArray(staff.serviceIds) && staff.serviceIds.length && !requestedServiceIds.every(serviceId => staff.serviceIds.includes(serviceId))) throw new HttpsError("failed-precondition", "العامل غير مخصص لكل خدمات هذا الحجز");
  if (start < minutes(staff.shiftStart || combinedSettings.openingTime) || end > minutes(staff.shiftEnd || combinedSettings.closingTime)) throw new HttpsError("failed-precondition", "الموعد خارج شيفت العامل");
  // The authoritative leave check is inside the transaction below.
  if ((staff.breaks || []).some(value => { const [from, to] = String(value).split("-"); return from && to && start < minutes(to) && end > minutes(from); })) throw new HttpsError("failed-precondition", "الموعد يتعارض مع راحة العامل");
  const newKeys = createSlotKeys(staffId, date, time, duration, 5, current.branchId);
  const oldKeys = current.lockIds || [];
  const guardRef = db.doc(`rescheduleGuards/${hash(`${request.auth.uid}|${id}|${requestId}`)}`);
  const duplicateRef = db.doc(`bookingGuards/${hash(`${current.branchId}|${current.phone}|${date}|${time}`)}`);
  return db.runTransaction(async transaction => {
    const [guard, latest, duplicate] = await transaction.getAll(guardRef, bookingRef, duplicateRef);
    if (!latest.exists || (customerIdentity && latest.data().phoneHash !== customerIdentity.customerId)) throw new HttpsError("not-found", "الحجز غير موجود لحسابك");
    if (!customerIdentity) requireBranchAccess(request, latest.data().branchId);
    if (guard.exists) return { ok: true, idempotent: true, bookingId: id, bookingCode: latest.data()?.code || id, date: latest.data()?.bookingDate, time: latest.data()?.bookingTime, workerId: latest.data()?.staffId, workerNameAr: latest.data()?.staffNameAr, items:latest.data()?.items||[], workerIds:latest.data()?.workerIds||[], orderRevision:Number(latest.data()?.orderRevision||0) };
    // The proposed slots and assignment were computed from the preflight snapshot.
    if (!latest.updateTime.isEqual(bookingSnapshot.updateTime)) throw new HttpsError("failed-precondition", "تم تحديث الحجز. حدّث البيانات ثم أعد المحاولة");
    if (!['pending', 'confirmed'].includes(latest.data().status) || latest.data().bookingDate !== current.bookingDate || latest.data().bookingTime !== current.bookingTime || latest.data().staffId !== current.staffId) throw new HttpsError("failed-precondition", "تغير الحجز أثناء إعادة الجدولة؛ حدّث الصفحة");
    if (duplicate.exists && duplicate.data()?.bookingId !== id) throw new HttpsError("already-exists", "أنت حجزت بالفعل في هذا الموعد", { code: "BOOKING_ALREADY_EXISTS", bookingId: duplicate.data()?.bookingId });
    const schedulingGuards = await schedule.readGuards(transaction, [
      { staffId: latest.data().staffId, branchId: latest.data().branchId, dateKey: latest.data().bookingDate },
      { staffId, branchId: latest.data().branchId, dateKey: date }
    ]);
    const liveStaff = await transaction.get(db.doc(`staff/${staffId}`));
    if(!liveStaff.exists||!await checkBookingPresence(transaction,db,{...liveStaff.data(),id:staffId},current.branchId,date,`${String(Math.floor(end/60)).padStart(2,'0')}:${String(end%60).padStart(2,'0')}`))throw new HttpsError('failed-precondition','العامل لم يسجل حضوره أو الموعد خارج مدة حضوره');
    const activeLeaves = await schedule.activeLeaves(transaction, { staffId, branchId: latest.data().branchId, dateKey: date });
    const serviceLeave=await liveServiceLeave(transaction,db,staffId,date,businessDateParts());if(serviceLeave)activeLeaves.push(serviceLeave);
    if (!liveStaff.exists || !staffCanServeInterval({ ...liveStaff.data(), id: staffId }, { branchId: latest.data().branchId, day, start, end, openingTime: combinedSettings.openingTime, closingTime: combinedSettings.closingTime, serviceIds: requestedServiceIds, leaves: activeLeaves }))
      throw new HttpsError("failed-precondition", "العامل في إجازة أو غير متاح في هذا الوقت");
    const lockRefs = newKeys.map(key => db.doc(`appointmentLocks/${key}`));
    const locks = lockRefs.length ? await transaction.getAll(...lockRefs) : [];
    if (locks.some(lock => lock.exists && lock.data()?.bookingId !== id)) throw new HttpsError("failed-precondition", "الموعد غير متاح", { code: "SLOT_UNAVAILABLE" });
    let assignment={};if(staffId!==latest.data().staffId){try{assignment=transferredBookingMetadata(latest.data(),staff);}catch(error){throw new HttpsError('failed-precondition',error.message);}}
    const now = FieldValue.serverTimestamp();
    schedule.writeGuards(transaction, schedulingGuards);
    lockRefs.forEach((lockRef, index) => { if (!locks[index].exists) transaction.create(lockRef, { bookingId: id, branchId: current.branchId, staffId, date, time, createdAt: now, expiresAt: businessDateExpiry(date, 7) }); });
    oldKeys.filter(key => !newKeys.includes(key)).forEach(key => transaction.delete(db.doc(`appointmentLocks/${key}`)));
    if (current.duplicateGuardId && current.duplicateGuardId !== duplicateRef.id) transaction.delete(db.doc(`bookingGuards/${current.duplicateGuardId}`));
    transaction.set(duplicateRef, { bookingId: id, createdAt: now, expiresAt: businessDateExpiry(date, 2) });
    transaction.update(bookingRef, { ...assignment, bookingDate: date, bookingTime: time, staffId, staffNameAr: staff.nameAr || staffId, staffNameEn: staff.nameEn || staff.nameAr || staffId, lockIds: newKeys, duplicateGuardId: duplicateRef.id, rescheduledAt: now, rescheduledBy: request.auth.uid, updatedAt: now });
    transaction.create(guardRef, { bookingId: id, date, time, staffId, createdAt: now, expiresAt: Timestamp.fromMillis(Date.now() + 24 * 60 * 60 * 1000) });
    transaction.set(db.collection("activityLogs").doc(), { ...auditActor(request), action: "reschedule-booking", targetType: "booking", targetId: id, branchId: current.branchId, before: { date: current.bookingDate, time: current.bookingTime, staffId: current.staffId }, after: { date, time, staffId }, actorUid: request.auth.uid, requestId, createdAt: now });
    return { ok: true, bookingId: id, bookingCode: current.code || id, date, time, workerId: staffId, workerNameAr: staff.nameAr || staffId, ...assignment };
  });
});

export const submitReview = onCall(publicOptions, async request => {
  const name = sanitizeText(request.data?.name, 60);
  const comment = sanitizeText(request.data?.comment, 500);
  const bookingCodeValue = sanitizeText(request.data?.bookingCode, 40).toUpperCase();
  const rating = Math.max(1, Math.min(5, Math.round(Number(request.data?.rating || 5))));
  if (!name || !comment) throw new HttpsError("invalid-argument", "اكتب الاسم والتقييم قبل الإرسال");
  if (comment.length < 3) throw new HttpsError("invalid-argument", "اكتب تعليقًا أوضح من فضلك");
  let verifiedBooking = null;
  if (bookingCodeValue) {
    const booking = await db.doc(`bookings/${bookingCodeValue}`).get();
    if (!booking.exists) throw new HttpsError("not-found", "كود الحجز غير صحيح");
    verifiedBooking = booking.data();
  }
  await enforceRateLimit(request, "review_v2", 10, 60 * 60 * 1000, bookingCodeValue || name.toLowerCase());
  const ref = db.collection("reviews").doc();
  await ref.set({ name, comment, rating, bookingCode: bookingCodeValue || null, verified: Boolean(verifiedBooking), branchId: verifiedBooking?.branchId || null, status: "pending", active: false, createdAt: FieldValue.serverTimestamp() });
  return { ok: true, id: ref.id };
});

export const getCustomerBooking = onCall(publicOptions, async request => {
  const identity = await authenticatedCustomer(request);
  const code = sanitizeText(request.data?.code, 40).toUpperCase();
  if (request.data?.phone) {
    let supplied; try { supplied = normalizePhone(request.data.phone); } catch { throw new HttpsError("invalid-argument", "رقم الهاتف غير صحيح"); }
    if (supplied !== identity.phone) throw new HttpsError("invalid-argument", "استخدم رقم الهاتف المرتبط بحسابك");
  }
  await enforceRateLimit(request, "booking_lookup", 10, 15 * 60 * 1000, identity.uid);
  if (!/^MZ-[A-Z0-9-]{6,36}$/.test(code)) throw new HttpsError("invalid-argument", "كود الحجز غير صحيح");
  const snapshot = await db.doc(`bookings/${code}`).get();
  if (!snapshot.exists || snapshot.data().phoneHash !== identity.customerId) throw new HttpsError("not-found", "لم نجد حجزًا تابعًا لحسابك بهذا الكود");
  const booking = cleanDoc(snapshot);
  return { booking: { code: booking.code, staffId: booking.staffId, items: (booking.items || []).filter(item => ["service", "package", "offer", "product"].includes(item.kind)).map(item => ({ id: item.id, kind: item.kind, qty: item.qty || 1, choices: Object.fromEntries((Array.isArray(item.choices) ? item.choices : []).map(choice => [choice.groupId, choice.optionId])) })), branchId: booking.branchId, branchNameAr: booking.branchNameAr, branchWhatsapp: booking.branchWhatsapp, serviceNamesAr: booking.serviceNamesAr || [], staffNameAr: booking.staffNameAr, bookingDate: booking.bookingDate, bookingTime: booking.bookingTime, subtotal: booking.subtotal, discountAmount: booking.discountAmount, couponCode: booking.couponCode, total: booking.total, status: booking.status, paymentStatus: booking.paymentStatus, canCancel: ["pending", "confirmed"].includes(booking.status) && booking.paymentStatus !== "paid" } };
});

export const cancelCustomerBooking = onCall(publicOptions, async request => {
  const identity = await authenticatedCustomer(request);
  const code = sanitizeText(request.data?.code, 40).toUpperCase();
  if (!/^MZ-[A-Z0-9-]{6,36}$/.test(code)) throw new HttpsError("invalid-argument", "كود الحجز غير صحيح");
  if (request.data?.phone) {
    let supplied; try { supplied = normalizePhone(request.data.phone); } catch { throw new HttpsError("invalid-argument", "رقم الهاتف غير صحيح"); }
    if (supplied !== identity.phone) throw new HttpsError("invalid-argument", "استخدم رقم الهاتف المرتبط بحسابك");
  }
  await enforceRateLimit(request, "booking_cancel", 5, 60 * 60 * 1000, identity.uid);
  const ref = db.doc(`bookings/${code}`);
  await db.runTransaction(async transaction => {
    const snapshot = await transaction.get(ref);
    if (!snapshot.exists || snapshot.data().phoneHash !== identity.customerId) throw new HttpsError("not-found", "لم نجد حجزًا تابعًا لحسابك بهذا الكود");
    const booking = snapshot.data();
    if (booking.status === "cancelled" && booking.cancellationSource === "customer") return;
    if (!["pending", "confirmed"].includes(booking.status)) throw new HttpsError("failed-precondition", "لا يمكن إلغاء هذا الحجز من الموقع");
    if (booking.paymentStatus === "paid") throw new HttpsError("failed-precondition", "الحجز مدفوع؛ تواصل مع الفرع لمعالجة الاسترداد قبل الإلغاء");
    const soldInventory = booking.inventoryReleased ? [] : (booking.items || []).filter(item => item.kind === "inventory" && item.id);
    const inventoryRefs = soldInventory.map(item => db.doc(`inventoryItems/${item.id}`));
    const inventorySnapshots = inventoryRefs.length ? await transaction.getAll(...inventoryRefs) : [];
    for (const lockId of booking.lockIds || []) transaction.delete(db.doc(`appointmentLocks/${lockId}`));
    if (booking.duplicateGuardId) transaction.delete(db.doc(`bookingGuards/${booking.duplicateGuardId}`));
    inventorySnapshots.forEach((inventory, index) => {
      if (inventory.exists) transaction.update(inventory.ref, { stockQty: FieldValue.increment(Math.max(1, Number(soldInventory[index].qty || 1))), updatedAt: FieldValue.serverTimestamp() });
      transaction.delete(db.doc(`stockMovements/${code}_${soldInventory[index].id}`));
    });
    transaction.update(ref, { status: "cancelled", cancellationSource: "customer", inventoryReleased: soldInventory.length ? true : Boolean(booking.inventoryReleased), updatedAt: FieldValue.serverTimestamp() });
    if (booking.phoneHash) transaction.set(db.doc(`customers/${booking.phoneHash}`), { cancellationCount: FieldValue.increment(1), updatedAt: FieldValue.serverTimestamp() }, { merge: true });
    transaction.set(db.collection("activityLogs").doc(), { action: "customer-cancel-booking", targetType: "booking", targetId: code, branchId: booking.branchId, actorUid: request.auth?.uid || null, actorRole: "customer", requestId: sanitizeText(request.data?.requestId, 100) || null, createdAt: FieldValue.serverTimestamp() });
  });
  return { ok: true };
});

function scopedQueries(collection, allowedBranches, configure = query => query) {
  return (allowedBranches.length ? allowedBranches : [null]).map(branchId => {
    let query = db.collection(collection);
    if (branchId) query = query.where("branchId", "==", branchId);
    return configure(query);
  });
}
function scopedArrayQueries(collection, allowedBranches, configure = query => query) {
  return (allowedBranches.length ? allowedBranches : [null]).map(branchId => configure(branchId ? db.collection(collection).where("branchIds", "array-contains", branchId) : db.collection(collection)));
}
async function scopedRows(queries) {
  const snapshots = await Promise.all(queries.map(query => query.get()));
  return [...new Map(snapshots.flatMap(snapshot => snapshot.docs.map(document => [document.id, cleanDoc(document)]))).values()];
}

async function aggregateScoped(collection, allowedBranches, configure = query => query, fields = {}, includeCount = true) {
  const aggregations = includeCount ? { count: AggregateField.count(), ...fields } : fields;
  const results = await Promise.all(scopedQueries(collection, allowedBranches, configure).map(query => query.aggregate(aggregations).get()));
  return results.reduce((total, snapshot) => {
    const data = snapshot.data();
    if (includeCount) total.count += Number(data.count || 0);
    Object.keys(fields).forEach(key => { total[key] = Number(total[key] || 0) + Number(data[key] || 0); });
    return total;
  }, includeCount ? { count: 0 } : {});
}

export const getAdminHistory = onCall(adminOptions, async request => {
  await requireLiveStaff(request);
  const kind = request.data?.kind;
  requirePermission(request, kind === 'revenue' ? 'revenue' : 'bookings');
  const claimed = branchesFor(request);
  if (request.auth.token.role !== 'admin' && !claimed.length) throw new HttpsError('permission-denied','الحساب غير مرتبط بفرع');
  const branch = String(request.data?.branchId || 'all').toLowerCase();
  if (!['all','talkha','mashaya'].includes(branch)) throw new HttpsError('invalid-argument','فرع غير صالح');
  if (branch !== 'all' && claimed.length && !claimed.includes(branch)) throw new HttpsError('permission-denied','هذا الحساب غير مصرح له بهذا الفرع');
  const branches = branch === 'all' ? (claimed.length ? claimed : ['talkha','mashaya']) : [branch];
  return adminRecordPage({db,FieldPath,Timestamp,uid:request.auth.uid,branches,data:request.data || {},cleanDoc,fail:()=>new HttpsError('invalid-argument','فلاتر أو صفحة السجل غير صحيحة؛ حدّث السجل')});
});

// Mobile history uses the same canonical ledgers as Dashboard and reports.
// Page rows never contribute to totals. Each branch query is bounded to 20.
export const getOwnerMobileHistory = onCall(adminOptions, async request => {
  await requireLiveStaff(request);
  requireRole(request, ["admin"]);
  const kind = sanitizeText(request.data?.kind, 12);
  if (!["sales", "expenses"].includes(kind)) throw new HttpsError("invalid-argument", "اختر سجلًا صحيحًا");
  const requestedBranch = sanitizeText(request.data?.branchId || "all", 40).toLowerCase();
  if (!["all", "talkha", "mashaya"].includes(requestedBranch)) throw new HttpsError("invalid-argument", "فرع غير صالح");
  const branches = requestedBranch === "all" ? ["talkha", "mashaya"] : [requestedBranch];
  let period;
  try { period = ownerRange(sanitizeText(request.data?.period || "month", 20), new Date(), sanitizeText(request.data?.from, 10), sanitizeText(request.data?.to, 10)); }
  catch { throw new HttpsError("invalid-argument", "نطاق التاريخ غير صحيح"); }
  const cursor = request.data?.cursor;
  if (cursor && (!/^\d{4}-\d{2}-\d{2}$/.test(cursor.dateKey || "") || !/^[A-Za-z0-9_-]{1,100}$/.test(cursor.id || ""))) throw new HttpsError("invalid-argument", "مؤشر الصفحة غير صالح");
  const category = sanitizeText(request.data?.category || "all", 30);
  const categories = ["inventory", "electricity", "water", "rent", "maintenance", "tools", "salary", "marketing", "other"];
  if (kind === "expenses" && !["all", ...categories].includes(category)) throw new HttpsError("invalid-argument", "تصنيف غير صالح");
  const filters = kind === "sales" ? {
    staffId: sanitizeText(request.data?.staffId || "all", 100),
    paymentMethod: sanitizeText(request.data?.paymentMethod || "all", 40),
    source: sanitizeText(request.data?.source || "all", 30),
    type: sanitizeText(request.data?.type || "all", 20),
    bookingCode: sanitizeText(request.data?.bookingCode || "", 100)
  } : {};
  if (kind === "sales" && (!/^(all|cash|card|vodafone_cash|instapay|other)$/.test(filters.paymentMethod)
    || !/^(all|pos|website)$/.test(filters.source) || !/^(all|payment|refund)$/.test(filters.type)
    || !/^(all|[A-Za-z0-9_-]{1,100})$/.test(filters.staffId)
    || (filters.bookingCode && !/^[A-Za-z0-9_-]{1,100}$/.test(filters.bookingCode))))
    throw new HttpsError("invalid-argument", "فلتر المبيعات غير صالح");
  const collection = kind === "sales" ? "revenueLedger" : "expenses";
  const configure = (query, branchId) => {
    query = query.where("branchId", "==", branchId);
    if (period.from) query = query.where("dateKey", ">=", period.from);
    query = query.where("dateKey", "<=", period.to);
    if (kind === "expenses" && category !== "all") query = query.where("category", "==", category);
    if (kind === "sales") for (const [field, value] of Object.entries(filters)) {
      if (value && value !== "all") query = query.where(field, "==", value);
    }
    return query;
  };
  const [pages, summaries] = await Promise.all([
    Promise.all(branches.map(id => {
      let query = configure(db.collection(collection), id).orderBy("dateKey", "desc").orderBy(FieldPath.documentId(), "desc");
      if (cursor) query = query.startAfter(cursor.dateKey, cursor.id);
      return query.limit(21).get();
    })),
    Promise.all(branches.map(id => configure(db.collection(collection), id).orderBy("dateKey", "desc").aggregate({ count: AggregateField.count(), amount: AggregateField.sum("amount") }).get()))
  ]);
  const rows = pages.flatMap(page => page.docs.map(cleanDoc)).sort((a, b) => String(b.dateKey).localeCompare(String(a.dateKey)) || b.id.localeCompare(a.id));
  const pageRows = rows.slice(0, 20);
  const bookingRefs = kind === "sales" ? [...new Set(pageRows.map(row => row.bookingId).filter(id => /^[A-Za-z0-9_-]{1,100}$/.test(id)))].map(id => db.doc(`bookings/${id}`)) : [];
  const bookings = new Map((bookingRefs.length ? await db.getAll(...bookingRefs) : []).filter(snapshot => snapshot.exists).map(snapshot => [snapshot.id, snapshot.data()]));
  const items = pageRows.map(item => kind === "sales"
    ? { id: item.id, bookingCode: item.bookingCode || item.bookingId || "", customerName: bookings.get(item.bookingId)?.customerName || "", itemNames: bookings.get(item.bookingId)?.serviceNamesAr || [], amount: item.amount, paymentMethod: item.paymentMethod, source: item.source || "", type: item.type, staffId: item.staffId || "", dateKey: item.dateKey, createdAt: item.createdAt, branchId: item.branchId }
    : { id: item.id, category: item.category, amount: item.amount, dateKey: item.dateKey, description: item.description || item.notes || "", branchId: item.branchId, createdAt: item.createdAt });
  const totals = summaries.reduce((sum, snapshot) => ({ count: sum.count + Number(snapshot.data().count || 0), amount: sum.amount + Number(snapshot.data().amount || 0) }), { count: 0, amount: 0 });
  const nextCursor = rows.length > 20 ? { dateKey: items.at(-1).dateKey, id: items.at(-1).id } : null;
  let categoryTotals = null;
  if (kind === "expenses") {
    const result = await Promise.all(categories.map(async name => {
      const parts = await Promise.all(branches.map(id => {
        let query = db.collection("expenses").where("branchId", "==", id).where("category", "==", name);
        if (period.from) query = query.where("dateKey", ">=", period.from);
        return query.where("dateKey", "<=", period.to).orderBy("dateKey", "desc").aggregate({ count: AggregateField.count(), amount: AggregateField.sum("amount") }).get();
      }));
      return [name, parts.reduce((sum, snap) => ({ count: sum.count + Number(snap.data().count || 0), amount: sum.amount + Number(snap.data().amount || 0) }), { count: 0, amount: 0 })];
    }));
    categoryTotals = Object.fromEntries(result);
  }
  return { items, totals, categoryTotals, nextCursor, period, branchId: requestedBranch };
});

async function sumCashShifts(allowedBranches, businessDate) {
  const snapshots = await Promise.all(scopedQueries("cashShifts", allowedBranches, query => query.where("businessDate", "==", businessDate)).map(query => query.get()));
  const shifts = new Map();
  snapshots.forEach(snapshot => snapshot.docs.forEach(document => shifts.set(document.id, document.data())));
  return sumCashShiftDayTotals([...shifts.values()]);
}

async function countNewCustomers(allowedBranches, dateKey) {
  const snapshots = await Promise.all((allowedBranches.length ? allowedBranches : [null]).map(branchId => {
    let query = db.collection("customers").where("firstVisitDateKey", "==", dateKey);
    if (branchId) query = query.where("lastBranchId", "==", branchId);
    return query.count().get();
  }));
  return snapshots.reduce((sum, snapshot) => sum + Number(snapshot.data().count || 0), 0);
}

async function recentScoped(collection, allowedBranches, pageSize) {
  const snapshots = await Promise.all(scopedQueries(collection, allowedBranches, query => query.orderBy("createdAt", "desc").limit(pageSize)).map(query => query.get()));
  const unique = new Map();
  snapshots.forEach(snapshot => snapshot.docs.forEach(document => unique.set(document.id, cleanDoc(document))));
  return [...unique.values()].sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || ""))).slice(0, pageSize);
}

export const getAdminDashboard = onCall(adminOptions, async request => {
  await requireLiveStaff(request);
  await enforceStaffRateLimit(request, 'operational-read', 120, 60 * 1000);
  const access = permissionsFor(request);
  if (!["dashboard", "bookings", "revenue", "expenses", "pos"].some(value => access.has(value))) throw new HttpsError("permission-denied", "لا تملك صلاحية لوحة المتابعة");
  const canBookings = access.has("dashboard") || access.has("bookings") || access.has("pos");
  const canDailyRevenue = access.has("dashboard") || access.has("revenue") || access.has("pos");
  const canRevenue = access.has("revenue");
  const canViewTarget = canRevenue || access.has("dashboard");
  const canExpenses = access.has("expenses");
  const claimedBranches = branchesFor(request);
  if (request.auth.token.role !== "admin" && !claimedBranches.length) throw new HttpsError("permission-denied", "الحساب غير مرتبط بفرع");
  const requestedBranch = sanitizeText(request.data?.branchId || "all", 40).toLowerCase();
  if (requestedBranch !== "all" && !["talkha", "mashaya"].includes(requestedBranch)) throw new HttpsError("invalid-argument", "اختر نطاق فرع صحيحًا");
  if (requestedBranch !== "all" && claimedBranches.length && !claimedBranches.includes(requestedBranch)) throw new HttpsError("permission-denied", "هذا الحساب غير مصرح له بهذا الفرع");
  const allowedBranches = requestedBranch === "all" ? claimedBranches : [requestedBranch];
  const dashboardBranchIds = allowedBranches.length ? allowedBranches : ["talkha", "mashaya"];
  const today = businessDateParts().dateKey;
  const month = today.slice(0, 7);
  const nextMonth = nextMonthKey(month);
  const zero = Promise.resolve({ count: 0, amount: 0 });
  const [bookings, ledger, expenses, allBookings, todayAll, todayPos, unpaid, paid, completed, cancelled, noShow, upcoming, revenueToday, revenueTotal, expenseToday, expenseMonth, expenseTotal,
    cashToday, openShifts, cashTotals, inventorySnapshots, newCustomersToday, branchSnapshots, branchMonthRevenue, ownerMonthPayments, ownerNewCustomers] = await Promise.all([
    canBookings ? recentScoped("bookings", allowedBranches, 140) : [],
    canRevenue ? recentScoped("revenueLedger", allowedBranches, 80) : [],
    canExpenses ? recentScoped("expenses", allowedBranches, 80) : [],
    canBookings ? aggregateScoped("bookings", allowedBranches) : zero,
    canBookings ? aggregateScoped("bookings", allowedBranches, query => query.where("bookingDate", "==", today)) : zero,
    canBookings ? aggregateScoped("bookings", allowedBranches, query => query.where("bookingDate", "==", today).where("source", "==", "pos")) : zero,
    canBookings ? aggregateScoped("bookings", allowedBranches, query => query.where("paymentStatus", "==", "unpaid")) : zero,
    canBookings ? aggregateScoped("bookings", allowedBranches, query => query.where("paymentStatus", "==", "paid")) : zero,
    canBookings ? aggregateScoped("bookings", allowedBranches, query => query.where("bookingDate", "==", today).where("status", "==", "completed")) : zero,
    canBookings ? aggregateScoped("bookings", allowedBranches, query => query.where("bookingDate", "==", today).where("status", "==", "cancelled")) : zero,
    canBookings ? aggregateScoped("bookings", allowedBranches, query => query.where("bookingDate", "==", today).where("status", "==", "no_show")) : zero,
    canBookings ? aggregateScoped("bookings", allowedBranches, query => query.where("status", "in", ["pending", "confirmed", "arrived"]).where("bookingDate", ">=", today)) : zero,
    canDailyRevenue ? aggregateScoped("revenueLedger", allowedBranches, query => query.where("dateKey", "==", today), { amount: AggregateField.sum("amount") }) : zero,
    canRevenue ? aggregateScoped("revenueLedger", allowedBranches, query => query, { amount: AggregateField.sum("amount") }) : zero,
    canExpenses ? aggregateScoped("expenses", allowedBranches, query => query.where("dateKey", "==", today), { amount: AggregateField.sum("amount") }) : zero,
    canExpenses ? aggregateScoped("expenses", allowedBranches, query => query.where("dateKey", ">=", `${month}-01`).where("dateKey", "<", `${nextMonth}-01`), { amount: AggregateField.sum("amount") }) : zero,
    canExpenses ? aggregateScoped("expenses", allowedBranches, query => query, { amount: AggregateField.sum("amount") }) : zero,
    canDailyRevenue ? aggregateScoped("revenueLedger", allowedBranches, query => query.where("dateKey", "==", today).where("paymentMethod", "==", "cash"), { amount: AggregateField.sum("amount") }) : zero,
    hasPermission(request, "pos") ? aggregateScoped("cashShifts", allowedBranches, query => query.where("status", "==", "OPEN")) : zero,
    hasPermission(request, "pos") ? sumCashShifts(allowedBranches, today) : zero,
    hasPermission(request, "inventory") ? Promise.all(scopedQueries("inventoryItems", allowedBranches, query => query.limit(500)).map(query => query.get())) : [],
    canBookings ? countNewCustomers(allowedBranches, today) : 0,
    canViewTarget ? Promise.all(dashboardBranchIds.map(branchId => db.doc(`branches/${branchId}`).get())) : [],
    canViewTarget ? Promise.all(dashboardBranchIds.map(branchId => aggregateScoped("revenueLedger", [branchId], query => query.where("dateKey", ">=", `${month}-01`).where("dateKey", "<", `${nextMonth}-01`), { amount: AggregateField.sum("amount") }))) : [],
    request.auth.token.role === "admin" ? aggregateScoped("revenueLedger", allowedBranches, query => query.where("type", "==", "payment").where("dateKey", ">=", `${month}-01`).where("dateKey", "<", `${nextMonth}-01`)) : zero,
    request.auth.token.role === "admin" ? Promise.all((allowedBranches.length ? allowedBranches : [null]).map(branchId => {
      let query = db.collection("customers").where("firstVisitDateKey", ">=", `${month}-01`).where("firstVisitDateKey", "<", `${nextMonth}-01`);
      if (branchId) query = query.where("lastBranchId", "==", branchId);
      return query.count().get();
    })) : []
  ]);
  const monthlyTargetByBranch = Object.fromEntries(branchSnapshots.flatMap((snapshot, index) => {
    if (!snapshot.exists || snapshot.data().active === false) return [];
    return [[dashboardBranchIds[index], branchMonthlyTargetSummary(snapshot.data(), month, branchMonthRevenue[index]?.amount)]];
  }));
  const monthlyRevenueTarget = sumBranchMonthlyTargets(monthlyTargetByBranch, dashboardBranchIds);
  const monthRevenue = branchMonthRevenue.reduce((sum, entry) => sum + Number(entry.amount || 0), 0);
  const inventoryItems = inventorySnapshots.flatMap(snapshot => snapshot.docs.map(cleanDoc));
  const lowStockCount = inventoryItems.filter(item => item.active !== false && Number(item.stockQty || 0) <= Number(item.minStock || 0)).length;
  return {
    _meta: { apiVersion: API_VERSION, minimumFrontendVersion: MIN_FRONTEND_VERSION },
    bookings,
    ledger,
    expenses,
    stats: {
      bookingCount: allBookings.count,
      todayBookings: Math.max(0, todayAll.count - todayPos.count),
      ordersToday: todayPos.count,
      walkInsToday: todayPos.count,
      completedToday: completed.count,
      cancelledToday: cancelled.count,
      noShowToday: noShow.count,
      upcomingBookings: upcoming.count,
      openOrders: unpaid.count,
      openShifts: openShifts.count,
      lowStockCount,
      newCustomersToday,
      unpaidCount: unpaid.count,
      paidCount: paid.count,
      todayRevenue: revenueToday.amount,
      cashSalesToday: cashToday.amount,
      otherPaymentsToday: revenueToday.amount - cashToday.amount,
      expectedCash: calculateExpectedCash(cashTotals),
      monthRevenue: canRevenue ? monthRevenue : 0,
      ownerMonthTransactions: request.auth.token.role === "admin" ? ownerMonthPayments.count : null,
      ownerNewCustomers: request.auth.token.role === "admin" ? ownerNewCustomers.reduce((sum, snapshot) => sum + Number(snapshot.data().count || 0), 0) : null,
      targetMonth: month,
      monthlyRevenueTarget,
      monthlyTargetByBranch,
      totalRevenue: revenueTotal.amount,
      todayExpenses: expenseToday.amount,
      monthExpenses: expenseMonth.amount,
      totalExpenses: expenseTotal.amount,
      monthNetProfit: (canRevenue ? monthRevenue : 0) - expenseMonth.amount,
      totalNetProfit: revenueTotal.amount - expenseTotal.amount,
      lastCollected: ledger.find(item => item.type === "payment")?.amount || 0
    }
  };
});

export const setBranchMonthlyTarget = onCall(adminOptions, async request => {
  requireRole(request, ["admin"]);
  await requireLiveStaff(request);
  const branchId = sanitizeText(request.data?.branchId, 40).toLowerCase();
  const month = sanitizeText(request.data?.month, 7);
  const targetAmount = Number(request.data?.targetAmount);
  if (!["talkha", "mashaya"].includes(branchId) || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || !Number.isFinite(targetAmount) || targetAmount < 0 || targetAmount > 1_000_000_000) throw new HttpsError("invalid-argument", "بيانات هدف الفرع غير صحيحة");
  const branchRef = db.doc(`branches/${branchId}`);
  const branch = await branchRef.get();
  if (!branch.exists || branch.data()?.active === false) throw new HttpsError("not-found", "الفرع غير متاح");
  const now = FieldValue.serverTimestamp();
  await db.runTransaction(async transaction => {
    const latest=await transaction.get(branchRef);
    if(!latest.exists||latest.data().active===false)throw new HttpsError("not-found","الفرع غير متاح");
    try{assertInitialTarget(month,latest.data().monthlyRevenueTargets?.[month]);}catch(e){throw new HttpsError(e.code,e.message);}
    transaction.update(branchRef, { [`monthlyRevenueTargets.${month}`]: { targetAmount, updatedAt: now, updatedBy: request.auth.uid }, updatedAt: now });
    transaction.set(db.collection("activityLogs").doc(), { ...auditActor(request), action: "set-branch-monthly-target", targetType: "branch", targetId: branchId, branchId, month, targetAmount, actorUid: request.auth.uid, createdAt: now });
  });
  return { ok: true, branchId, month, targetAmount };
});

export const getCashierSnapshot = onCall(adminOptions, async request => {
  await requireLiveStaff(request);
  await enforceStaffRateLimit(request, 'operational-read', 120, 60 * 1000);
  const access = permissionsFor(request);
  if (!["dashboard", "bookings", "pos"].some(value => access.has(value))) throw new HttpsError("permission-denied", "لا تملك صلاحية شاشة الكاشير");
  const today = businessDateParts().dateKey;
  const branchId = sanitizeText(request.data?.branchId || "all", 40).toLowerCase();
  if (branchId !== "all" && !["talkha", "mashaya"].includes(branchId)) throw new HttpsError("invalid-argument", "اختر نطاق فرع صحيحًا");
  if (branchId !== "all") requireBranchAccess(request, branchId);
  const allowedBranches = branchId === "all" ? branchesFor(request) : [branchId];
  const activeQueries = scopedQueries("bookings", allowedBranches, query => query.where("status", "in", ["pending", "confirmed", "arrived"]).orderBy("createdAt", "desc").limit(120));
  const todayQueries = scopedQueries("bookings", allowedBranches, query => query.where("bookingDate", "==", today).orderBy("bookingTime", "desc").limit(160));
  const recentQueries = scopedQueries("bookings", allowedBranches, query => query.orderBy("createdAt", "desc").limit(180));
  // Legacy POS receipts lacked createdAt. Keep the recent seven business dates
  // readable without backfilling historical documents or widening branch scope.
  const recentFrom = businessDateParts(new Date(new Date(today+'T12:00:00Z').getTime()-6*86400000)).dateKey;
  const legacyRecentQueries = scopedQueries("bookings", allowedBranches, query => query.where("bookingDate", ">=", recentFrom).where("bookingDate", "<=", today).orderBy("bookingDate", "desc").limit(180));
  const [snapshots, collectedToday] = await Promise.all([
    Promise.all([...activeQueries, ...todayQueries, ...recentQueries, ...legacyRecentQueries].map(query => query.get())),
    aggregateScoped("revenueLedger", allowedBranches, query => query.where("dateKey", "==", today), { amount: AggregateField.sum("amount") })
  ]);
  const unique = new Map();
  snapshots.forEach(snapshot => snapshot.docs.forEach(document => unique.set(document.id, cleanDoc(document))));
  const rows = [...unique.values()].filter(item => itemInAllowedBranch(item, allowedBranches));
  const active = rows.filter(item => item.source !== "pos" && ["pending", "confirmed", "arrived"].includes(item.status)).sort((a, b) => String(a.bookingDate || "").localeCompare(String(b.bookingDate || "")) || String(a.bookingTime || "").localeCompare(String(b.bookingTime || ""))).slice(0, 120);
  const recent = [...rows].sort((a, b) => String(b.createdAt || `${b.bookingDate || ""}T${b.bookingTime || ""}`).localeCompare(String(a.createdAt || `${a.bookingDate || ""}T${a.bookingTime || ""}`)));
  const recentReceipts = recent.filter(item => item.source === "pos").slice(0, 60);
  const recentBookings = recent.filter(item => item.source !== "pos").slice(0, 100);
  const bookings = [...new Map([...recentReceipts, ...active, ...recentBookings].map(item => [item.id, item])).values()];
  const todayItems = rows.filter(item => item.bookingDate === today);
  const paidToday = todayItems.filter(item => item.paymentStatus === "paid");
  return {
    _meta: { apiVersion: API_VERSION, minimumFrontendVersion: MIN_FRONTEND_VERSION },
    bookings,
    stats: {
      bookingCount: bookings.length,
      todayBookings: todayItems.filter(item => item.source !== "pos").length,
      unpaidCount: bookings.filter(item => item.paymentStatus === "unpaid").length,
      paidCount: paidToday.length,
      todayRevenue: collectedToday.amount,
      ledgerTransactions: collectedToday.count,
      lastCollected: paidToday.sort((a, b) => String(b.paidAt || b.createdAt || "").localeCompare(String(a.paidAt || a.createdAt || "")))[0]?.total || 0
    }
  };
});

// POS can sell an active offer without acquiring the separate capability to
// manage offers. The server scopes the query and returns only checkout fields.
export const getPosOffers = onCall(adminOptions, async request => {
  await requireLiveStaff(request);
  requirePermission(request, "pos");
  const branchId = sanitizeText(request.data?.branchId, 40).toLowerCase();
  if (!["talkha", "mashaya"].includes(branchId)) throw new HttpsError("invalid-argument", "حدد فرع البيع");
  requireBranchAccess(request, branchId);
  const snapshot = await db.collection("offers")
    .where("branchIds", "array-contains", branchId)
    .where("active", "==", true).limit(100).get();
  return { items: snapshot.docs.filter(doc => offerAtBranch(doc.data(), branchId))
    .map(doc => ({ id: doc.id, nameAr: doc.data().nameAr || "", newPrice: Number(doc.data().newPrice || 0),
      branchIds: [branchId], active: true, status: doc.data().status || "active",
      choiceGroups: Array.isArray(doc.data().choiceGroups) ? doc.data().choiceGroups : [] })) };
});

function scopedPayrollPayment(item,request){
  if(request.auth.token.role==='admin')return item;
  const permitted=branchesFor(request);
  if((item.advanceAttributionBranchIds||[]).some(branch=>!permitted.includes(branch))){const {advanceAllocations,remainingAdvance,advanceBalanceVersion,advanceAttributionBranchIds,...visible}=item;return visible;}
  return item;
}

const readPosCatalogPage=posCatalogPages({db,HttpsError,offerAtBranch});
const readAdminSearchPage=adminSearchPages({db,HttpsError});
const readBookingPage=bookingPages({db,HttpsError,Timestamp,cleanDoc,normalizePhone});
async function readCurrentShiftForTransactions(request, branches) {
  requireCashPermission(request);
  if (branches.length !== 1 || request.data?.branchId === 'all') throw new HttpsError('invalid-argument', 'اختر فرعًا واحدًا لعرض الوردية');
  return db.runTransaction(tx => ledgerShiftInTransaction(tx, branches[0], false, request, true));
}
export const getAdminCollection = onCall(adminOptions, async request => {
  await requireLiveStaff(request);
  const role = requireRole(request);
  const collection = sanitizeText(request.data?.collection, 40);
  if(collection==='posCustomers'){requireRole(request,['admin','manager','cashier']);requirePermission(request,'pos');const branchId=request.data?.branchId;if(!['talkha','mashaya'].includes(branchId))throw new HttpsError('invalid-argument','حدد الفرع');requireBranchAccess(request,branchId);const page=await readAdminSearchPage(request.data,{collection:'customers',branches:[branchId],globalRead:false,branchField:'lastBranchId'});const {docs,...meta}=page;return {...meta,items:docs.map(doc=>({id:doc.id,firstName:doc.data().firstName||'',lastName:doc.data().lastName||'',phone:doc.data().phone||'',fromRecent:true}))};}
  if(collection==='posCatalog'){requireRole(request,['admin','manager','cashier']);requirePermission(request,'pos');const branchId=request.data?.branchId;if(!['talkha','mashaya'].includes(branchId))throw new HttpsError('invalid-argument','حدد الفرع');requireBranchAccess(request,branchId);return await readPosCatalogPage(request.data,branchId);}
  if(collection==='bookings'){
    requireRole(request,['admin','manager','cashier']);
    requirePermission(request,'bookings');
    const branches=selectedReadBranches(request);
    const shift=request.data?.transactionScope==='currentShift' ? await readCurrentShiftForTransactions(request,branches) : null;
    return readBookingPage(request.data,branches,{uid:request.auth.uid,role,authTime:request.auth.token.auth_time,permissions:[...permissionsFor(request)].sort(),branches:[...branchesFor(request)].sort()},shift?.ref.id);
  }

  const allowed = [...ADMIN_COLLECTIONS, "customers", "walletTransactions", "campaigns", "activityLogs", "users", "revenueLedger", "expenses", "payrollPayments"];
  if (!allowed.includes(collection)) throw new HttpsError("invalid-argument", "قسم غير صالح");
  const permission = COLLECTION_PERMISSIONS[collection];
  if (["offers", "campaigns"].includes(collection) && hasPermission(request, permission)) await requireMarketingGrant(request, permission);
  const posReadable = hasPermission(request, "pos") && ["categories", "services", "packages", "staff", "drinks", "inventoryItems"].includes(collection);
  const operationsReadable = (hasPermission(request, "revenue") || hasPermission(request, "payroll")) && ["services", "staff"].includes(collection);
  const scheduleReadable = hasPermission(request, "schedule") && collection === "settings";
  const siteMediaReadable=collection==='settings'&&role==='media'&&hasPermission(request,'siteMedia');
  const contentReadable = collection === "content" && ["gallery", "results", "hairMedia", "celebrities", "posts"].some(value => hasPermission(request, value));
  const cashierContentGrants = collection === "content" && role === "cashier"
    ? await db.doc(`users/${request.auth.uid}`).get().then(account => account.data()?.role === "cashier"
      && Array.isArray(account.data()?.branchIds) && branchesFor(request).every(id => account.data().branchIds.includes(id))
      ? account.data().permissions || [] : []) : null;
  if (collection === "content" && role === "cashier" && !["gallery", "results", "hairMedia", "celebrities", "posts"].some(permission => cashierContentGrants.includes(permission) && hasPermission(request, permission))) throw new HttpsError("permission-denied", "لا تملك صلاحية إدارة المحتوى");
  if (role !== "admin" && permission && !hasPermission(request, permission) && !posReadable && !operationsReadable && !scheduleReadable && !contentReadable && !siteMediaReadable) throw new HttpsError("permission-denied", "لا تملك صلاحية هذا القسم");
  if (collection === "settings") {
    const snapshot = await db.doc("settings/public").get();
    return { items: snapshot.exists ? [siteMediaReadable?{id:snapshot.id,...Object.fromEntries(Object.keys(SITE_MEDIA_FIELDS).map(key=>[key,snapshot.data()[key]||'']))}:cleanDoc(snapshot)] : [] };
  }
  let parsedPage;try{parsedPage=parsePage({...request.data,limit:request.data?.limit??100},200);}catch{throw new HttpsError('invalid-argument','حجم الصفحة غير صحيح أو مؤشر الصفحة مفقود');}
  const pageSize=parsedPage.take;
  const cursor = sanitizeText(request.data?.cursor, 200);
  const sharedCatalogReadable=canManageSharedCatalog(role,permissionsFor(request),collection);
  const allowedBranches = sharedCatalogReadable?[]:["users", "branches", "settings", "categories", "translations"].includes(collection) ? branchesFor(request) : selectedReadBranches(request);
  if (role !== "admin" && ["users", "activityLogs", "settings", "translations", "branches", "categories"].includes(collection) && !posReadable) throw new HttpsError("permission-denied", "هذا القسم يتطلب صلاحية الأدمن الرئيسي");
  // Query by the canonical branch field before returning rows; a page of global
  // documents followed by an in-memory filter can starve or expose a branch.
  const field = ["services", "packages", "offers", "staff", "content", "faqs", "coupons"].includes(collection) ? "branchIds" : collection === "customers" ? "lastBranchId" : "branchId";
  const allowedContentTypes = collection === "content" && role !== "admin" ? Object.keys(CONTENT_PERMISSIONS).filter(type => hasPermission(request, CONTENT_PERMISSIONS[type]) && (!cashierContentGrants || cashierContentGrants.includes(CONTENT_PERMISSIONS[type]))) : [];
  const queryBranches = collection === "drinks" && allowedBranches.length ? [...allowedBranches, "all"] : allowedBranches;
  const queries = sharedCatalogReadable || (role === "admin" && !allowedBranches.length) || collection === "categories"
    ? [db.collection(collection).orderBy("__name__").limit(pageSize)]
    : queryBranches.map(branchId => {
      let query = db.collection(collection).where(field, field === "branchIds" ? "array-contains" : "==", branchId);
      if (collection === "content" && role !== "admin") query = query.where("type", "in", allowedContentTypes);
      return query.orderBy("__name__").limit(pageSize);
    });
  const searchPage=request.data?.pageMode==='search'?await readAdminSearchPage(request.data,{collection,branches:queryBranches,globalRead:sharedCatalogReadable||(role==='admin'&&!allowedBranches.length)||collection==='categories',branchField:field,contentTypes:allowedContentTypes}):null;
  const snapshots = searchPage?[{docs:searchPage.docs,size:searchPage.docs.length}]:await Promise.all(queries.map(query => (cursor ? query.startAfter(cursor) : query).get()));
  let items = [...new Map(snapshots.flatMap(snapshot => snapshot.docs.map(document => [document.id, cleanDoc(document)]))) .values()].sort((a, b) => a.id.localeCompare(b.id)).slice(0, pageSize);
  if(collection === "payrollPayments")items=items.map(item=>scopedPayrollPayment(item,request));
  if (role !== "admin" && collection === "customers") items = items.map(item => ({ id: item.id, firstName: item.firstName, lastName: item.lastName, phone: item.phone, lastBranchId: item.lastBranchId, whatsappOptIn: item.whatsappOptIn }));
  if ((posReadable || operationsReadable) && !hasPermission(request, permission)) {
    if (collection === "staff") items = items.map(({ baseSalary, monthlyTarget, targetBonusPercent, revenueTotal, ...item }) => item);
    if (collection === "inventoryItems") items = items.map(({ costPrice, minStock, ...item }) => item);
  }
  if (role !== "admin" && collection === "content") items = items.filter(item => CONTENT_PERMISSIONS[item.type] && hasPermission(request, CONTENT_PERMISSIONS[item.type]) && (!cashierContentGrants || cashierContentGrants.includes(CONTENT_PERMISSIONS[item.type])));
  const nextCursor=searchPage?searchPage.nextCursor:snapshots.some(snapshot=>snapshot.size===pageSize)?items.at(-1)?.id||null:null;
  return {items,nextCursor,take:pageSize,skip:parsedPage.skip,hasMore:Boolean(nextCursor)};
});

function normalizeAdminPayload(collection, raw) {
  const payload = { ...raw };
  delete payload.id;
  delete payload.createdAt;
  delete payload.updatedAt;
  ["price", "originalPrice", "oldPrice", "newPrice", "duration", "sortOrder", "slotMinutes", "value", "maxDiscount", "minSubtotal", "totalUsageLimit", "perPhoneLimit", "baseSalary", "monthlyTarget", "monthlyRevenueTarget", "targetBonusPercent", "costPrice", "sellingPrice", "stockQty", "minStock", "rating", "pointsRate", "cashbackPercent", "rewardsMinimumSpend", "minimumRedemption", "maximumRedemptionPercent", "latitude", "longitude", "attendanceRadiusMeters"].forEach(key => { if (key in payload) payload[key] = Number(payload[key] || 0); });
  ["active", "available", "showCountdown", "startsFrom", "closed", "featured", "loyaltyEnabled", "walletRedemptionEnabled", "customerQrEnabled", "cashDrawerEnabled", "whatsappReceiptsEnabled", "whatsappCampaignsEnabled", "aiAgentEnabled"].forEach(key => { if (key in payload) payload[key] = payload[key] === true || payload[key] === "true" || payload[key] === 1 || payload[key] === "1"; });
  ["branchIds", "serviceIds", "includedServiceIds", "linkedPackageIds", "applicableItemIds", "workDays", "breaks", "whatsappTestCustomerIds", "includedItemsAr", "includedItemsEn", "actions", "keywords"].forEach(key => { if (typeof payload[key] === "string") payload[key] = payload[key].split(/[\n،,]/).map(item => item.trim()).filter(Boolean); });
  if (["services", "packages", "offers", "staff", "content", "faqs"].includes(collection)) {
    payload.branchIds = [...new Set((Array.isArray(payload.branchIds) ? payload.branchIds : []).map(value => sanitizeText(value, 40).toLowerCase()).filter(value => ["talkha", "mashaya"].includes(value)))];
    if (!payload.branchIds.length) throw new HttpsError("invalid-argument", "حدد فرعًا واحدًا على الأقل لهذا السجل");
  }
  if ("choiceGroups" in payload) payload.choiceGroups = normalizeChoiceGroups(payload.choiceGroups);
  if (Array.isArray(payload.workDays)) payload.workDays = payload.workDays.map(Number).filter(day => Number.isInteger(day) && day >= 0 && day <= 6);
  ["startAt", "endAt"].forEach(key => { if (payload[key]) { const value = new Date(payload[key]); if (!Number.isFinite(value.getTime())) throw new HttpsError("invalid-argument", "تاريخ العرض غير صحيح"); payload[key] = Timestamp.fromDate(value); } else if (key in payload) payload[key] = null; });
  if (collection === "coupons") payload.code = sanitizeText(payload.code || raw.id, 30).toUpperCase();
  if (collection === "branches") {
    payload.code = sanitizeText(payload.code, 3).toUpperCase();
    if (("latitude" in payload && (!Number.isFinite(payload.latitude) || payload.latitude < -90 || payload.latitude > 90)) || ("longitude" in payload && (!Number.isFinite(payload.longitude) || payload.longitude < -180 || payload.longitude > 180))) throw new HttpsError("invalid-argument", "إحداثيات الفرع غير صحيحة");
    if ("attendanceRadiusMeters" in payload && (payload.attendanceRadiusMeters < 25 || payload.attendanceRadiusMeters > 1000)) throw new HttpsError("invalid-argument", "نطاق الحضور يجب أن يكون بين 25 و1000 متر");
    if ("monthlyRevenueTarget" in payload && payload.monthlyRevenueTarget < 0) throw new HttpsError("invalid-argument", "هدف مبيعات الفرع لا يمكن أن يكون سالبًا");
  }
  if (collection === "inventoryItems") {
    if ("category" in payload) payload.category = INVENTORY_CATEGORIES.includes(payload.category) ? payload.category : "product";
    if ("branchId" in payload) payload.branchId = sanitizeText(payload.branchId || "talkha", 40).toLowerCase();
    if ("nameAr" in payload) payload.nameAr = sanitizeText(payload.nameAr, 100);
    if ("unit" in payload) payload.unit = sanitizeText(payload.unit || "قطعة", 30);
    if (("nameAr" in payload && !payload.nameAr) || ("sellingPrice" in payload && payload.sellingPrice < 0) || ("costPrice" in payload && payload.costPrice < 0) || ("stockQty" in payload && payload.stockQty < 0)) throw new HttpsError("invalid-argument", "بيانات الصنف غير صحيحة");
  }
  if (collection === "drinks") {
    if ("nameAr" in payload) payload.nameAr = sanitizeText(payload.nameAr, 100);
    if ("nameEn" in payload) payload.nameEn = sanitizeText(payload.nameEn || payload.nameAr, 100);
    if ("type" in payload) payload.type = DRINK_TYPES.includes(payload.type) ? payload.type : "other";
    if ("branchId" in payload) payload.branchId = sanitizeText(payload.branchId || "talkha", 40).toLowerCase();
    if ("drinkOptions" in payload) payload.drinkOptions = normalizeDrinkOptions(payload.drinkOptions);
    if (("nameAr" in payload && !payload.nameAr) || ("price" in payload && payload.price < 0) || ("branchId" in payload && !/^[a-z0-9-]{2,40}$/.test(payload.branchId))) throw new HttpsError("invalid-argument", "بيانات المشروب غير صحيحة");
  }
  if(collection==='services'&&payload.type==='product')payload.duration=0;
  if(['services','packages'].includes(collection)&&payload.type!=='product'&&'duration' in payload&&(!Number.isSafeInteger(payload.duration)||payload.duration<5||payload.duration>480||payload.duration%5!==0))throw new HttpsError('invalid-argument','مدة الخدمة من 5 إلى 480 دقيقة، بمضاعفات 5');
  if (collection === "offers") {
    if (!Number.isFinite(payload.newPrice) || payload.newPrice < 0 || !Number.isFinite(payload.oldPrice) || payload.oldPrice < payload.newPrice) throw new HttpsError("invalid-argument", "سعر العرض غير صحيح");
    if (payload.startAt && payload.endAt && payload.startAt.toMillis() >= payload.endAt.toMillis()) throw new HttpsError("invalid-argument", "نهاية العرض يجب أن تكون بعد بدايته");
  }
  if (collection === "content") {
    contentPermission(payload.type);
    payload.titleAr = sanitizeText(payload.titleAr, 160);
    payload.bodyAr = sanitizeText(payload.bodyAr, 2000);
    if (!payload.titleAr) throw new HttpsError("invalid-argument", "عنوان المحتوى مطلوب");
    if ("status" in payload) {
      if (!["draft", "published", "hidden"].includes(payload.status)) throw new HttpsError("invalid-argument", "حالة النشر غير صالحة");
      payload.active = payload.status === "published";
    } else if ("active" in payload) payload.status = payload.active ? "published" : "hidden";
    if (payload.beforeImageUrl || payload.afterImageUrl) {
      if (payload.type !== "result" || !payload.beforeImageUrl || !payload.afterImageUrl) throw new HttpsError("invalid-argument", "صور قبل وبعد مطلوبة معًا لنتيجة العمل");
    }
  }
  if (collection === "settings" && "whatsappMarketingTemplates" in payload) {
    const templates = payload.whatsappMarketingTemplates;
    if (!Array.isArray(templates) || templates.length > 10 || templates.some(value => !campaignTemplate({ whatsappMarketingTemplates: [value] }, value?.name))) throw new HttpsError("invalid-argument", "إعدادات قوالب واتساب غير صالحة");
  }
  if (collection === "reviews") {
    if ("name" in payload) payload.name = sanitizeText(payload.name, 60);
    if ("comment" in payload) payload.comment = sanitizeText(payload.comment, 500);
    if ("adminReply" in payload) payload.adminReply = sanitizeText(payload.adminReply, 500);
    if ("rating" in payload) payload.rating = Math.max(1, Math.min(5, Math.round(Number(payload.rating || 5))));
    if ("status" in payload) {
      payload.status = ["pending", "published", "rejected"].includes(payload.status) ? payload.status : "pending";
      payload.active = payload.status === "published";
    } else if ("active" in payload) payload.status = payload.active ? "published" : "pending";
  }
  if (collection === "faqs") {
    payload.questionAr = sanitizeText(payload.questionAr, 180);
    payload.questionEn = sanitizeText(payload.questionEn || payload.questionAr, 180);
    payload.answerAr = sanitizeText(payload.answerAr, 1000);
    payload.answerEn = sanitizeText(payload.answerEn || payload.answerAr, 1000);
    payload.actions = (Array.isArray(payload.actions) ? payload.actions : []).map(value => sanitizeText(value, 20)).filter(value => ["book", "services", "hair", "branch", "whatsapp", "manage"].includes(value));
    payload.keywords = (Array.isArray(payload.keywords) ? payload.keywords : []).map(value => sanitizeText(value, 40)).filter(Boolean).slice(0, 20);
    if (!payload.questionAr || !payload.answerAr) throw new HttpsError("invalid-argument", "السؤال والإجابة مطلوبان");
  }
  if (collection === "workerLeaves") {
    payload.staffId = sanitizeText(payload.staffId, 100);
    payload.branchId = sanitizeText(payload.branchId || "all", 40).toLowerCase();
    payload.dateKey = sanitizeText(payload.dateKey, 10);
    payload.startTime = sanitizeText(payload.startTime || "00:00", 5);
    payload.endTime = sanitizeText(payload.endTime || "23:59", 5);
    payload.reason = sanitizeText(payload.reason, 200);
    try {
      if (!payload.staffId || !/^\d{4}-\d{2}-\d{2}$/.test(payload.dateKey) || minutes(payload.startTime) >= minutes(payload.endTime)) throw new Error("INVALID_WORKER_LEAVE");
    } catch { throw new HttpsError("invalid-argument", "بيانات إجازة العامل أو الوقت غير صحيحة"); }
  }
  return payload;
}

export const adminUpsert = onCall(adminOptions, async request => {
  await requireLiveStaff(request);
  const collection = sanitizeText(request.data?.collection, 40);
  if (collection === "branches") requireRole(request, ["admin"]);
  const raw = request.data?.data || {};
  try{rejectGenericTargetFields(collection,raw);}catch(e){throw new HttpsError(e.code,e.message);}
  validatePayloadSize(raw);
  const mediaSettings=collection==='settings'&&request.auth.token.role==='media'&&hasPermission(request,'siteMedia');
  if(mediaSettings&&(!Object.keys(raw).length||Object.keys(raw).some(key=>!Object.hasOwn(SITE_MEDIA_FIELDS,key))))throw new HttpsError('permission-denied','حساب الميديا يعدّل صور الموقع والهوية فقط، وليس إعدادات التشغيل');
  if (collection === "content") requireRole(request); // Type permission is checked against the existing document below.
  else if(!mediaSettings)requirePermission(request, COLLECTION_PERMISSIONS[collection] || "settings");
  if (collection === "offers") await requireMarketingGrant(request, "offers");
  if (!ADMIN_COLLECTIONS.includes(collection)) throw new HttpsError("invalid-argument", "قسم غير صالح");
  const sharedCatalog=canManageSharedCatalog(request.auth.token.role,permissionsFor(request),collection);
  if(sharedCatalog){
    if(raw.branchId||raw.branchIds&&(!Array.isArray(raw.branchIds)&&typeof raw.branchIds!=='string'))throw new HttpsError('invalid-argument','نطاق الكتالوج غير صحيح');
    const requested=typeof raw.branchIds==='string'?raw.branchIds.split(',').map(s=>s.trim()):raw.branchIds;
    if(requested?.some(id=>!['talkha','mashaya'].includes(id)))throw new HttpsError('invalid-argument','نطاق الكتالوج غير صحيح');
    raw.branchIds=['talkha','mashaya'];
  }
  if (request.auth.token.role !== "admin"&&!sharedCatalog&&!mediaSettings) {
    const allowedBranches = branchesFor(request);
    if (raw.branchId) requireBranchAccess(request, raw.branchId);
    if (typeof raw.branchIds === "string") raw.branchIds = raw.branchIds.split(",").map(value => value.trim()).filter(Boolean);
    if (["settings", "branches", "categories", "translations"].includes(collection)) throw new HttpsError("permission-denied", "هذا القسم يتطلب صلاحية الأدمن الرئيسي");
    if (Array.isArray(raw.branchIds) && !raw.branchIds.length) throw new HttpsError("invalid-argument", "حدد نطاق الفرع صراحة");
    if (Array.isArray(raw.branchIds) && !raw.branchIds.every(value => allowedBranches.includes(String(value).toLowerCase()))) throw new HttpsError("permission-denied", "لا يمكنك تعديل نطاق فرع آخر");
  }
  let id = sanitizeText(request.data?.id || raw.id, 100);
  if (collection === "settings") id = "public";
  if (collection === "coupons") id = sanitizeText(raw.code || id, 30).toUpperCase();
  if (collection === "branches") id = sanitizeText(raw.id || id, 40).toLowerCase();
  if (collection === "branches" && !/^[a-z0-9-]{2,40}$/.test(id)) throw new HttpsError("invalid-argument", "معرّف الفرع غير صالح");
  if (collection === "holidays") {
    const holidayBranch = sanitizeText(raw.branchId, 40).toLowerCase();
    const holidayDate = sanitizeText(raw.date, 10);
    if (!/^[a-z0-9-]{2,40}$/.test(holidayBranch) || !/^\d{4}-\d{2}-\d{2}$/.test(holidayDate)) throw new HttpsError("invalid-argument", "بيانات إجازة الفرع غير صحيحة");
    id = `${holidayBranch}_${holidayDate}`;
  }
  if (collection === "workerLeaves" && !id) id = `${sanitizeText(raw.staffId, 100)}_${sanitizeText(raw.dateKey, 10)}_${sanitizeText(raw.startTime || "00:00", 5).replace(":", "")}`;
  if (!id) id = db.collection(collection).doc().id;
  const ref = db.collection(collection).doc(id);
  if (collection === "workerLeaves") return schedule.mutateManual(ref, raw, row => {
    if (request.auth.token.role !== "admin" && !allResourceBranchesAllowed(request.auth.token.role, branchesFor(request), row)) throw new HttpsError("permission-denied", "هذا السجل تابع لفرع آخر");
  }, auditActor(request), row => normalizeAdminPayload(collection, row));
  const before = await ref.get();
  if (collection === "content") requirePermission(request, contentPermission(raw.type || before.data()?.type));
  if (collection === "content" && request.auth.token.role === "cashier") await requireMarketingGrant(request, contentPermission(raw.type || before.data()?.type));
  if (request.auth.token.role !== "admin" && !sharedCatalog && !mediaSettings && before.exists && !allResourceBranchesAllowed(request.auth.token.role, branchesFor(request), before.data())) throw new HttpsError("permission-denied", "هذا السجل تابع لفرع آخر");
  if (collection === "content" && before.exists) {
    requirePermission(request, contentPermission(before.data()?.type));
    if (request.auth.token.role === "cashier") await requireMarketingGrant(request, contentPermission(before.data()?.type));
  }
  const offerBase = collection === "offers" && before.exists ? {
    ...before.data(),
    startAt: before.data().startAt?.toDate?.()?.toISOString() || null,
    endAt: before.data().endAt?.toDate?.()?.toISOString() || null
  } : {};
  const contentBase = collection === "content" && before.exists ? before.data() : {};
  const normalizedRaw = collection === "content" && before.exists && "active" in raw && !("status" in raw)
    ? { ...raw, status: raw.active ? "published" : "hidden" } : raw;
  const payload = normalizeAdminPayload(collection, { ...offerBase, ...contentBase, ...normalizedRaw });
  if (collection === "content") {
    // New media must be under a path constrained by both type and branch in Storage rules.
    for (const field of ["imageUrl", "videoUrl", "beforeImageUrl", "afterImageUrl"]) {
      const value = payload[field];
      if (!value || value === before.data()?.[field]) continue;
      const path = managedStoragePath(value);
      if (!path || (request.auth.token.role !== "admin" && !payload.branchIds.some(id => path.startsWith(`public/content/${payload.type}/${id}/`))))
        throw new HttpsError("invalid-argument", "ارفع الوسائط إلى مساحة المحتوى والفرع المصرح بهما");
    }
  }
  if (collection === 'settings') {
    try { await validateSiteMediaSettings(payload, before.data(), {role:request.auth.token.role,canEditSiteMedia:mediaSettings,bucket:getStorage().bucket().name,metadata:async path=>(await getStorage().bucket().file(path).getMetadata())[0]}); }
    catch { throw new HttpsError('invalid-argument','اختر صورة معتمدة؛ أيقونة الموقع يجب أن تكون PNG، والصور أقل من 5MiB'); }
  }
  const mediaFields = collection === 'settings' ? Object.keys(SITE_MEDIA_FIELDS) : ['services','branches'].includes(collection) ? ['imageUrl'] : [];
  for (const field of mediaFields) {
    const value=payload[field];if(!value || value === before.data()?.[field])continue;
    const path=managedStoragePath(value),folder=collection === 'settings'?SITE_MEDIA_FIELDS[field]:collection;
    if((!sharedCatalog&&!mediaSettings&&request.auth.token.role !== 'admin') || !path.startsWith(`public/${folder}/`))throw new HttpsError('invalid-argument','ارفع الصورة من مساحة الوسائط المعتمدة');
  }
  if (collection === "offers" && payload.imageUrl && payload.imageUrl !== before.data()?.imageUrl && !managedStoragePath(payload.imageUrl)) throw new HttpsError("invalid-argument", "ارفع صورة العرض عبر مساحة التخزين المعتمدة");
  if (request.auth.token.role !== "admin" && !sharedCatalog && !mediaSettings && !allResourceBranchesAllowed(request.auth.token.role, branchesFor(request), { ...(before.exists ? before.data() : {}), ...payload })) throw new HttpsError("permission-denied", "حدد فرعًا مصرحًا له بالسجل");
  if (collection === "packages") await validatePackageReferences({ ...(before.exists ? before.data() : {}), ...payload });
  if (collection === "offers") {
    const services = [...new Set(payload.includedServiceIds || before.data()?.includedServiceIds || [])];
    const packages = [...new Set(payload.linkedPackageIds || before.data()?.linkedPackageIds || [])];
    if (services.length + packages.length > 30 || [...services, ...packages].some(value => !/^[A-Za-z0-9_-]{1,100}$/.test(value))) throw new HttpsError("invalid-argument", "العناصر المرتبطة بالعرض غير صحيحة");
    const linked = services.length + packages.length ? await db.getAll(...services.map(id => db.doc(`services/${id}`)), ...packages.map(id => db.doc(`packages/${id}`))) : [];
    if (linked.some(document => !document.exists || document.data()?.active === false || !payload.branchIds.every(branch => document.data()?.branchIds?.includes(branch)))) throw new HttpsError("failed-precondition", "الخدمات أو الباقات المرتبطة ليست متاحة في فروع العرض");
  }
  if(collection === "settings" && Object.keys(payload).some(key=>PUBLIC_SETTING_KEYS.includes(key))) {
    // Public settings, audit and revision are one atomic commit. No new collections.
    const batch=db.batch();
    batch.set(ref,{...payload,updatedAt:FieldValue.serverTimestamp(),...(before.exists?{}:{createdAt:FieldValue.serverTimestamp()})},{merge:true});
    batch.set(db.collection("activityLogs").doc(),{...auditActor(request),action:before.exists?"update":"create",collection,entityId:id,userId:request.auth.uid,userEmail:request.auth.token.email||"",createdAt:FieldValue.serverTimestamp()});
    await markCatalogChanged(batch);
    await batch.commit();
    invalidateCatalogCache();
    return {ok:true,id};
  }
  const nextRecord = { ...payload, updatedAt: FieldValue.serverTimestamp(), ...(before.exists ? {} : { createdAt: FieldValue.serverTimestamp() }) };
  if (financialWritePath(ref)) await runFinancialWrite(db, ref, (transaction, target) => transaction.set(target, nextRecord, { merge: true }));
  else await ref.set(nextRecord, { merge: true });
  await db.collection("activityLogs").add({ ...auditActor(request), action: collection === "offers" ? (before.exists ? (payload.active === false || payload.status === "stopped" ? "offer-disabled" : "offer-updated") : "offer-created") : collection === "content" ? (before.exists ? (payload.active !== before.data()?.active ? payload.active ? "content-publish" : "content-hide" : "content-update") : "content-create") : before.exists ? "update" : "create", collection, entityId: id, type: collection === "content" ? payload.type : null, branchId: payload.branchId || before.data()?.branchId || null, branchIds: payload.branchIds || before.data()?.branchIds || [], userId: request.auth.uid, userEmail: request.auth.token.email || "", createdAt: FieldValue.serverTimestamp() });
  if ([...PUBLIC_COLLECTIONS, "drinks"].includes(collection) || collection === "settings" && Object.keys(payload).some(key => PUBLIC_SETTING_KEYS.includes(key))) await markCatalogChanged();
  if (before.exists && ["content", "staff", "packages", "offers"].includes(collection)) {
    const keep = new Set([payload.imageUrl, payload.videoUrl, payload.beforeImageUrl, payload.afterImageUrl].map(managedStoragePath).filter(Boolean));
    const activeCampaign = collection === "offers" && payload.imageUrl !== before.data()?.imageUrl
      ? await db.collection("campaigns").where("offerId", "==", id).where("state", "in", ["QUEUED", "SENDING", "PAUSED"]).limit(1).get()
      : null;
    if (!activeCampaign || activeCampaign.empty) await deleteManagedMedia(before.data(), keep);
  }
  return { ok: true, id };
});

export const adminDelete = onCall(adminOptions, async request => {
  await requireLiveStaff(request);
  const role = requireRole(request);
  const collection = sanitizeText(request.data?.collection, 40);
  const id = sanitizeText(request.data?.id, 100);
  if (!ADMIN_COLLECTIONS.includes(collection) || ["settings", "branches"].includes(collection) || !id) throw new HttpsError("invalid-argument", "طلب حذف غير صالح");
  if (collection === "workerLeaves") {
    requirePermission(request, "schedule");
    return schedule.mutateManual(db.collection(collection).doc(id), null, row => {
      if (role !== "admin" && !allResourceBranchesAllowed(role, branchesFor(request), row)) throw new HttpsError("permission-denied", "هذا السجل تابع لفرع آخر");
    }, auditActor(request));
  }
  const target = await db.collection(collection).doc(id).get();
  if (role !== "admin" && (!target.exists || !allResourceBranchesAllowed(role, branchesFor(request), target.data()))) throw new HttpsError("permission-denied", "هذا السجل تابع لفرع آخر");
  if (collection === "content") {
    requirePermission(request, contentPermission(target.data()?.type));
    if (role === "cashier") await requireMarketingGrant(request, contentPermission(target.data()?.type));
  } else requirePermission(request, COLLECTION_PERMISSIONS[collection] || "settings");
  if (collection === "offers") await requireMarketingGrant(request, "offers");
  const targetRef = db.collection(collection).doc(id);
  if (financialWritePath(targetRef)) await runFinancialWrite(db, targetRef, (transaction, target) => transaction.delete(target));
  else await targetRef.delete();
  await db.collection("activityLogs").add({ ...auditActor(request), action: collection === "content" ? "content-delete" : "delete", collection, entityId: id, type: collection === "content" ? target.data()?.type : null, branchId: target.data()?.branchId || null, branchIds: target.data()?.branchIds || [], userId: request.auth.uid, userEmail: request.auth.token.email || "", createdAt: FieldValue.serverTimestamp() });
  if ([...PUBLIC_COLLECTIONS, "drinks"].includes(collection) || collection === "settings") await markCatalogChanged();
  if (target.exists && ["content", "staff", "packages", "offers"].includes(collection)) await deleteManagedMedia(target.data());
  return { ok: true };
});

export const getBusinessDashboard = onCall(adminOptions, async request => {
  await requireLiveStaff(request);
  const scope = request.data?.scope === undefined ? "full" : request.data.scope;
  if (!["full", "inventory"].includes(scope)) throw new HttpsError("invalid-argument", "نطاق البيانات غير صالح");
  const inventoryOnly = scope === "inventory";
  if (inventoryOnly) requirePermission(request, "inventory");
  if(request.auth.token.role==='media')throw new HttpsError('permission-denied','حساب الميديا لا يفتح بيانات التشغيل والحسابات');
  const access = permissionsFor(request);
  if (!["pos", "expenses", "inventory", "drinks", "payroll", "reviews"].some(value => access.has(value))) throw new HttpsError("permission-denied", "لا تملك صلاحية بيانات التشغيل");
  const currentMonth = businessDateParts().month;
  const month = sanitizeText(request.data?.month || currentMonth, 7);
  if (!isValidDateKey(`${month}-01`)) throw new HttpsError("invalid-argument", "الشهر غير صحيح");
  const nextMonth = nextMonthKey(month);
  const allowedBranches = selectedReadBranches(request);
  const canReadPayroll = !inventoryOnly && access.has("payroll");
  const canReadExpenses = !inventoryOnly && access.has("expenses");
  const canReadInventory = access.has("inventory");
  const canReadDrinks = !inventoryOnly && (access.has("drinks") || access.has("pos"));
  const canReadFinancialTotals = canReadExpenses || canReadPayroll;
  const monthRange = query => query.where("dateKey", ">=", `${month}-01`).where("dateKey", "<", `${nextMonth}-01`);
  const sumMonth = (collection, configure, field = "amount") =>
    aggregateScoped(collection, allowedBranches, configure, { amount: AggregateField.sum(field) }, false);
  const noAmount = { amount: 0 };

  const [
    staffRows, rawLedger, expenseRows, inventoryRows, drinkRows, payrollRows, reviewRows,
    monthRevenueAggregate, monthExpenseAggregate, productPurchaseAggregate, drinkRevenueAggregate
  ] = await Promise.all([
    canReadPayroll ? scopedRows(scopedArrayQueries("staff", allowedBranches, query => query.limit(200))) : [],
    canReadPayroll ? db.runTransaction(async tx => {
      const queries = scopedQueries("revenueLedger", allowedBranches, query => monthRange(query)
        .orderBy("dateKey").orderBy(FieldPath.documentId())
        .select("dateKey", "staffId", "amount", "workerBreakdown", "revenueBreakdown", "bookingId", "bookingCode"));
      const rows = [];
      for (const query of queries) rows.push(...await monthLedgerPages(tx, query));
      return rows;
    }, { readOnly: true }) : [],
    canReadExpenses ? scopedRows(scopedQueries("expenses", allowedBranches, query => monthRange(query).limit(2000))) : [],
    canReadExpenses || canReadInventory || access.has("pos") ? scopedRows(scopedQueries("inventoryItems", allowedBranches, query => query.limit(500))) : [],
    canReadDrinks ? scopedRows(scopedQueries("drinks", allowedBranches.length ? [...allowedBranches, "all"] : [], query => query.limit(300))) : [],
    canReadPayroll ? scopedRows(scopedQueries("payrollPayments", allowedBranches, query => query.where("month", "==", month).limit(300))) : [],
    !inventoryOnly && access.has("reviews") ? scopedRows(scopedQueries("reviews", allowedBranches, query => query.limit(500))) : [],
    canReadFinancialTotals ? sumMonth("revenueLedger", monthRange) : noAmount,
    canReadFinancialTotals ? sumMonth("expenses", monthRange) : noAmount,
    canReadInventory || canReadExpenses ? sumMonth("expenses", query => monthRange(query.where("category", "==", "inventory"))) : noAmount,
    !inventoryOnly && access.has("drinks") ? sumMonth("revenueLedger", monthRange, "revenueBreakdown.drinks") : noAmount
  ]);
  const legacyBookingIds = [...new Set(rawLedger.filter(item => !item.revenueBreakdown)
    .map(item => item.bookingId || item.bookingCode).filter(Boolean))];
  const legacyBookingSnapshots = [];
  for (let offset = 0; offset < legacyBookingIds.length; offset += 300) {
    const refs = legacyBookingIds.slice(offset, offset + 300).map(id => db.doc(`bookings/${id}`));
    legacyBookingSnapshots.push(...await db.getAll(...refs, { fieldMask: ["branchId", "items"] }));
  }
  const bookings = new Map(legacyBookingSnapshots.filter(snapshot => snapshot.exists).map(snapshot => [snapshot.id, cleanDoc(snapshot)]).filter(([, item]) => itemInAllowedBranch(item, allowedBranches)));
  const ledger = rawLedger.map(item => {
    const booking = bookings.get(item.bookingId || item.bookingCode);
    const breakdown = item.revenueBreakdown || calculateRevenueBreakdown(booking?.items || [], item.amount);
    return { ...item, revenueBreakdown: breakdown };
  });
  const inventory = inventoryRows.filter(item => item.category !== "drink").sort((a, b) => String(a.nameAr || "").localeCompare(String(b.nameAr || ""), "ar"));
  const drinks = drinkRows.sort((a, b) => Number(a.sortOrder || 0) - Number(b.sortOrder || 0) || String(a.nameAr || "").localeCompare(String(b.nameAr || ""), "ar"));
  const inventoryById = new Map(inventory.map(item => [item.id, item]));
  const expenses = expenseRows.filter(item => String(item.dateKey || "").startsWith(month)).map(item => ({ ...item, inventoryCategory: item.inventoryCategory || inventoryById.get(item.inventoryItemId)?.category || null })).sort((a, b) => String(b.dateKey || "").localeCompare(String(a.dateKey || "")));
  const payrollPayments = new Map(payrollRows.map(item => [item.staffId, scopedPayrollPayment(item,request)]));
  // Attribute the same ledger rows once. The previous per-worker reduce scanned
  // the complete monthly ledger for every staff member (O(staff × ledger)).
  const revenueByStaff = new Map(staffRows.map(staff => [staff.id, 0]));
  for (const item of ledger) {
    const allocations = item.workerBreakdown && typeof item.workerBreakdown === "object" ? item.workerBreakdown : null;
    if (allocations) for (const [staffId, amount] of Object.entries(allocations)) {
      if (amount != null && revenueByStaff.has(staffId)) revenueByStaff.set(staffId, revenueByStaff.get(staffId) + Number(amount));
    }
    if (item.staffId && revenueByStaff.has(item.staffId) && allocations?.[item.staffId] == null) {
      revenueByStaff.set(item.staffId, revenueByStaff.get(item.staffId) + Number(item.revenueBreakdown?.services || item.amount || 0));
    }
  }
  const payroll = staffRows.map(staff => {
    const revenue = revenueByStaff.get(staff.id) ?? 0;
    return { ...staff, ...calculatePayroll({ ...staff, revenue }), payment: payrollPayments.get(staff.id) || null };
  }).sort((a, b) => Number(a.sortOrder || 0) - Number(b.sortOrder || 0));
  const grossRevenue = monthRevenueAggregate.amount;
  const totalExpenses = monthExpenseAggregate.amount;
  const reviews = reviewRows.sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
  const productPurchaseCost = productPurchaseAggregate.amount;
  const drinkRevenue = drinkRevenueAggregate.amount;
  const posOnly = access.has("pos") && !access.has("inventory");
  const result = {
    month,
    payroll: access.has("payroll") ? payroll : [],
    expenses: access.has("expenses") ? expenses : [],
    inventory: access.has("inventory") ? inventory : posOnly ? inventory.map(({ costPrice, minStock, ...item }) => item) : [],
    drinks: access.has("drinks") || access.has("pos") ? drinks : [],
    reviews: access.has("reviews") ? reviews : [],
    stats: {
      grossRevenue: access.has("expenses") || access.has("payroll") ? grossRevenue : 0,
      totalExpenses: access.has("expenses") || access.has("payroll") ? totalExpenses : 0,
      netProfit: access.has("expenses") ? grossRevenue - totalExpenses : 0,
      inventoryValue: access.has("inventory") ? inventory.reduce((sum, item) => sum + Number(item.costPrice || 0) * Number(item.stockQty || 0), 0) : 0,
      productPurchaseCost: access.has("inventory") || access.has("expenses") ? productPurchaseCost : 0,
      drinkRevenue: access.has("drinks") ? drinkRevenue : 0,
      drinkCount: drinks.filter(item => item.active !== false).length,
      productStockValue: access.has("inventory") ? inventory.reduce((sum, item) => sum + Number(item.costPrice || 0) * Number(item.stockQty || 0), 0) : 0,
      productLowStock: access.has("inventory") ? inventory.filter(item => item.active !== false && Number(item.stockQty || 0) <= Number(item.minStock || 0)).length : 0,
      lowStockCount: access.has("inventory") ? inventory.filter(item => item.active !== false && Number(item.stockQty || 0) <= Number(item.minStock || 0)).length : 0,
      pendingReviews: access.has("reviews") ? reviews.filter(item => item.active !== true).length : 0
    }
  };
  if (inventoryOnly) return {
    scope: "inventory", month, inventory: result.inventory,
    stats: Object.fromEntries(["inventoryValue", "productPurchaseCost", "productStockValue", "productLowStock", "lowStockCount"].map(key => [key, result.stats[key]]))
  };
  return result;
});

// One complete, projected month/branch read shared by every displayed worker.
// A read-only transaction holds a consistent revision across cursor pages.
function monthLedgerQuery(branchId, month) {
  return db.collection('revenueLedger').where('branchId','==',branchId)
    .where('dateKey','>=',month+'-01').where('dateKey','<',nextMonthKey(month)+'-01')
    .orderBy('dateKey').orderBy(FieldPath.documentId())
    .select('branchId','dateKey','amount','staffId','workerBreakdown','revenueBreakdown');
}
async function monthlyAttributedLedger(allowedBranches, month) {
  return db.runTransaction(async tx => {
    const rows=[];
    for (const branchId of [...new Set(allowedBranches.length ? allowedBranches : ['talkha','mashaya'])]) rows.push(...await monthLedgerPages(tx,monthLedgerQuery(branchId,month)));
    return rows;
  }, {readOnly:true});
}
function attributedWorkerRevenue(ledger, staffId, branches) {
  return ledger.filter(entry => branches.includes(entry.branchId)).reduce((total, entry) => {
    const attributed = entry.workerBreakdown?.[staffId];
    // Legacy fallback requires the explicit canonical staffId; never infer ownership.
    const amount = attributed ?? (entry.staffId === staffId ? entry.revenueBreakdown?.services ?? entry.amount ?? 0 : 0);
    return total + (Number.isFinite(Number(amount)) ? Number(amount) : 0);
  }, 0);
}

export const getWorkerLeaderboard = onCall(adminOptions, async request => {
  await requireLiveStaff(request);
  const access = permissionsFor(request);
  if (!access.has('dashboard') && !access.has('payroll')) throw new HttpsError('permission-denied', 'لا تملك صلاحية أداء الفريق');
  const allowed = selectedReadBranches(request);
  const month = sanitizeText(request.data?.month || businessDateParts().month, 7);
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new HttpsError('invalid-argument', 'الشهر غير صحيح');
  const start = `${month}-01`, end = `${nextMonthKey(month)}-01`;
  const staff = await scopedRows(scopedArrayQueries('staff', allowed, q => q.limit(501)));
  if (staff.length > 500) throw new HttpsError('resource-exhausted', 'يلزم ترقيم صفحات الفريق لهذا الحجم؛ لا نعرض ترتيبًا ناقصًا');
  if (!staff.length) return {month,branchId:request.data?.branchId||'all',rows:[],metric:'server-attributed-net-ledger',legacyNote:'Exact workerBreakdown; legacy fallback only for explicit staffId. Tasks never create revenue.'};
  // Complete projected counters, shared across the team instead of one query per worker.
  const readCounters=queries=>db.runTransaction(async tx=>{
    const rows=[];for(const query of queries)rows.push(...await monthLedgerPages(tx,query));return rows;
  },{readOnly:true});
  const [ledger, completedBookings, completedTasks] = await Promise.all([
    monthlyAttributedLedger(allowed, month),
    readCounters(scopedQueries('bookings',allowed,q=>q.where('status','==','completed').where('bookingDate','>=',start).where('bookingDate','<',end).orderBy('bookingDate').orderBy(FieldPath.documentId()).select('staffId','bookingDate'))),
    readCounters(scopedQueries('workerTasks',allowed,q=>q.where('status','==','DONE').where('completedAt','>=',Timestamp.fromMillis(cairoAppointmentMillis(start,"00:00"))).where('completedAt','<',Timestamp.fromMillis(cairoAppointmentMillis(end,"00:00"))).orderBy('completedAt').orderBy(FieldPath.documentId()).select('assigneeStaffId','completedAt')))
  ]);
  const bookingCounts = new Map(), taskCounts = new Map();
  for (const row of completedBookings) bookingCounts.set(row.staffId, (bookingCounts.get(row.staffId) || 0) + 1);
  for (const row of completedTasks) taskCounts.set(row.assigneeStaffId, (taskCounts.get(row.assigneeStaffId) || 0) + 1);
  const rows = staff.map(worker => {
    const configured=allowed.filter(b=>worker.branchIds?.includes(b)).map(b=>worker.monthlyTargets?.[month]?.[b]);
    const target = configured.some(x=>x!=null)?configured.reduce((n,x)=>n+Math.max(0,Number(x?.targetAmount)||0),0):0;
    const achieved = attributedWorkerRevenue(ledger, worker.id, allowed.length ? allowed : worker.branchIds || []);
    return {staffId:worker.id,...(request.auth.token.role==='admin'?{linkedUid:worker.userUid||null}:{}),name:worker.nameAr||worker.id,branchIds:worker.branchIds||[],active:worker.active!==false,target,achieved,achievementPercent:target>0?achieved/target*100:null,completedBookings:bookingCounts.get(worker.id)||0,completedTasks:taskCounts.get(worker.id)||0};
  });
  rows.sort((a,b)=>(b.achievementPercent??-1)-(a.achievementPercent??-1)||b.achieved-a.achieved||b.completedTasks-a.completedTasks||a.staffId.localeCompare(b.staffId));
  return {month,branchId:request.data?.branchId||'all',rows:rows.map((row,index)=>({...row,rank:index+1})),metric:'server-attributed-net-ledger',legacyNote:'Exact workerBreakdown; legacy fallback only for explicit staffId. Tasks never create revenue.'};
});

export const getServiceTargetsDashboard = onCall(adminOptions, async request => {
  await requireLiveStaff(request);
  if (!hasPermission(request, "payroll") && !hasPermission(request, "dashboard")) throw new HttpsError("permission-denied", "لا تملك صلاحية عرض الأهداف");
  const month = sanitizeText(request.data?.month || businessDateParts().month, 7);
  const branchId = sanitizeText(request.data?.branchId || "all", 40).toLowerCase();
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || (branchId !== "all" && !/^[a-z0-9-]{2,40}$/.test(branchId))) throw new HttpsError("invalid-argument", "الشهر أو الفرع غير صحيح");
  if (branchId !== "all") requireBranchAccess(request, branchId);
  const allowedBranches = branchesFor(request);
  const targets = (await scopedRows(scopedQueries("serviceTargets", branchId === "all" ? allowedBranches : [branchId], query => query.where("month", "==", month).limit(500))))
    .filter(item => (branchId === "all" || item.branchId === branchId) && itemInAllowedBranch(item, allowedBranches) && Number(item.targetCount || 0) > 0)
    .map(item => ({ ...item, ...calculateServiceTargetProgress(item.targetCount, item.achievedCount) }))
    .sort((a, b) => String(a.branchId || "").localeCompare(String(b.branchId || "")) || String(a.nameAr || "").localeCompare(String(b.nameAr || ""), "ar"));
  return { month, branchId, targets, _meta: { apiVersion: API_VERSION, minimumFrontendVersion: MIN_FRONTEND_VERSION } };
});

export const upsertServiceTarget = onCall(adminOptions, async request => {
  await requireLiveStaff(request);
  requireRole(request, ["admin"]);
  const month = sanitizeText(request.data?.month, 7);
  const branchId = sanitizeText(request.data?.branchId, 40).toLowerCase();
  const kind = sanitizeText(request.data?.kind, 20).toLowerCase();
  const itemId = sanitizeText(request.data?.itemId, 100);
  const targetCount = Math.floor(Number(request.data?.targetCount));
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || !/^[a-z0-9-]{2,40}$/.test(branchId) || !["service", "package", "offer"].includes(kind) || !/^[A-Za-z0-9_-]{1,100}$/.test(itemId) || !Number.isInteger(targetCount) || targetCount < 0 || targetCount > 1_000_000) throw new HttpsError("invalid-argument", "بيانات تارجت الخدمة غير صحيحة");
  const collection = kind === "package" ? "packages" : kind === "offer" ? "offers" : "services";
  const [branch, itemSnapshot] = await Promise.all([readBranch(branchId), db.doc(`${collection}/${itemId}`).get()]);
  if (!itemSnapshot.exists || itemSnapshot.data()?.active === false) throw new HttpsError("not-found", "الخدمة أو الباقة غير موجودة");
  const item = itemSnapshot.data();
  if (!Array.isArray(item.branchIds) || !item.branchIds.includes(branch.id)) throw new HttpsError("failed-precondition", "العنصر غير متاح في هذا الفرع");
  const id = serviceTargetDocumentId({ month, branchId, kind, itemId });
  const ref = db.doc(`serviceTargets/${id}`);
  const now = FieldValue.serverTimestamp();
  await db.runTransaction(async transaction => {
    const existing = await transaction.get(ref);
    transaction.set(ref, {
      month,
      branchId,
      itemId,
      kind,
      nameAr: sanitizeText(item.nameAr, 120),
      nameEn: sanitizeText(item.nameEn || item.nameAr, 120),
      targetCount,
      achievedCount: Math.max(0, Number(existing.data()?.achievedCount || 0)),
      active: targetCount > 0,
      createdAt: existing.data()?.createdAt || now,
      updatedAt: now,
      updatedBy: request.auth.uid
    }, { merge: true });
    transaction.set(db.collection("activityLogs").doc(), { ...auditActor(request), action: "upsert-service-target", targetType: "serviceTarget", targetId: id, branchId, month, itemId, kind, targetCount, actorUid: request.auth.uid, createdAt: now });
  });
  return { ok: true, id, ...calculateServiceTargetProgress(targetCount, 0) };
});

export const getAttendanceDashboard = onCall(adminOptions, async request => {
  await requireLiveStaff(request);
  requireRole(request, ["admin", "manager", "cashier"]);
  if (request.auth.token.role === "cashier") requirePermission(request, "teamOperations");
  else requirePermission(request, "attendance");
  const dateKey = sanitizeText(request.data?.dateKey || businessDateParts().dateKey, 10);
  const requestedBranch = sanitizeText(request.data?.branchId || "all", 40).toLowerCase();
  const includeTasks = request.data?.includeTasks;
  if (includeTasks !== undefined && typeof includeTasks !== "boolean") throw new HttpsError("invalid-argument", "includeTasks must be boolean");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey) || (requestedBranch !== "all" && !/^[a-z0-9-]{2,40}$/.test(requestedBranch))) throw new HttpsError("invalid-argument", "التاريخ أو الفرع غير صحيح");
  if (request.auth.token.role === "cashier" && dateKey !== businessDateParts().dateKey) throw new HttpsError("permission-denied", "الكاشير يرى حالة الفريق الحالية فقط");
  if (requestedBranch !== "all") requireBranchAccess(request, requestedBranch);
  const allowedBranches = branchesFor(request);
  if (request.auth.token.role !== "admin" && !allowedBranches.length) throw new HttpsError("permission-denied", "الحساب غير مرتبط بفرع");
  const branchIds = requestedBranch !== "all" ? [requestedBranch] : allowedBranches.length ? allowedBranches : ["talkha", "mashaya"];
  const [attendanceSnapshots, taskSnapshots, staffRows] = await Promise.all([
    Promise.all(branchIds.map(branchId => db.collection("attendanceDays").where("branchId", "==", branchId).where("dateKey", "==", dateKey).limit(1000).get())),
    includeTasks === false ? Promise.resolve([]) : Promise.all(branchIds.map(branchId => db.collection("workerTasks").where("branchId", "==", branchId).limit(250).get())),
    scopedRows(scopedArrayQueries("staff", branchIds, query => query.where("active", "==", true).limit(500)))
  ]);
  const attendance = new Map(attendanceSnapshots.flatMap(snapshot => snapshot.docs).map(document => [document.id, cleanDoc(document)]));
  const staff = staffRows.filter(member => member.available !== false);
  const rows = staff.map(member => {
    const record = attendance.get(`${dateKey}_${member.id}`);
    return { staffId: member.id, nameAr: member.nameAr || member.id, imageUrl: member.imageUrl || "", branchIds: member.branchIds, hasLinkedAccount: Boolean(member.userUid), status: record?.status || "ABSENT", attendance: record || null };
  }).sort((a, b) => Number(Boolean(b.attendance)) - Number(Boolean(a.attendance)) || String(a.nameAr).localeCompare(String(b.nameAr), "ar"));
  // Managers/cashiers have personal account records, not bookable service-worker profiles.
  for (const record of attendance.values()) {
    if (['cashier','manager'].includes(record.accountRole) && record.userId && !rows.some(row=>row.staffId===record.staffId)) {
      const visibleAttendance={branchId:record.branchId,dateKey:record.dateKey,status:record.status,checkInTime:record.checkInTime||'',checkOutTime:record.checkOutTime||'',locationEvidence:{distanceMeters:record.locationEvidence?.distanceMeters,...(record.locationEvidence?.method==='MANUAL'?{method:'MANUAL'}:{})}};
      rows.push({staffId:record.staffId,nameAr:record.staffNameAr||'فريق المزين',imageUrl:'',branchIds:[record.branchId],accountRole:record.accountRole,status:record.status,attendance:visibleAttendance});
    }
  }
  const tasks = taskSnapshots.flatMap(snapshot => snapshot.docs.map(cleanDoc)).filter(item => !["DONE", "CANCELLED"].includes(item.status)).sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || ""))).slice(0, 200);
  return { dateKey, branchId: requestedBranch, rows, tasks, presentCount: rows.filter(item => item.status === "PRESENT").length, _meta: { apiVersion: API_VERSION, minimumFrontendVersion: MIN_FRONTEND_VERSION } };
});

async function sendAttendanceShiftPush(note){
  const {getAuth}=await import('firebase-admin/auth');
  const [profile,tokens,live]=await Promise.all([db.doc(`users/${note.uid}`).get(),db.collection('pushTokens').where('uid','==',note.uid).limit(20).get(),getAuth().getUser(note.uid).catch(()=>null)]);
  if(!live||live.disabled||live.customClaims?.role!==note.role||!live.customClaims?.branchIds?.includes(note.branchId)||profile.data()?.active!==true||!profile.data().branchIds?.includes(note.branchId))return {retryable:false};
  const values=[...new Set(tokens.docs.filter(d=>d.data().role===note.role&&d.data().branchIds?.includes(note.branchId)).map(d=>d.data().token).filter(Boolean))];
  if(!values.length)return {retryable:false};
  const result=await getMessaging().sendEachForMulticast({tokens:values,notification:{title:note.title,body:note.body},webpush:{fcmOptions:{link:new URL(note.link,"https://el-mezaen-talkha.vercel.app").href},notification:{tag:`attendance_${note.id}`,icon:'/assets/el-mezaen-mark-v2.webp'}},data:{type:'attendance_completed',link:note.link,entityId:note.id}});
  const terminal=new Set(['messaging/registration-token-not-registered','messaging/invalid-registration-token','messaging/mismatched-credential','messaging/invalid-argument']);
  return {retryable:result.responses.some(r=>!r.success&&!terminal.has(r.error?.code))};
}
const attendanceEngine=attendanceShiftEngine({db,Timestamp,FieldValue,HttpsError,hash,requireLiveAdmin,requireLiveStaff,linkedStaffId,requirePermission,sendPush:sendAttendanceShiftPush});
const selfAttendance = staffSelfAttendanceHandlers({db,requireLiveStaff,requireRole,requireBranchAccess,branchesFor,rateLimit:enforceRateLimit,businessDateParts,FieldValue,HttpsError,hash,engine:attendanceEngine});
export const getAttendanceMonth = onCall(adminOptions, attendanceEngine.month);
export const getAttendancePolicies = onCall(adminOptions, attendanceEngine.policies);
export const setAttendancePolicy = onCall(adminOptions, attendanceEngine.setPolicy);
export const finishAttendanceShifts = onSchedule({region,schedule:"* * * * *",timeZone:"Africa/Cairo",timeoutSeconds:120,maxInstances:1},()=>attendanceEngine.sweep());
export const getOwnStaffAttendance = onCall(adminOptions, selfAttendance.read);
const recordManualAttendance=manualAttendanceHandler({db,Timestamp,engine:attendanceEngine,hash,FieldValue,HttpsError,requireLiveStaff,requireRole,requirePermission,requireBranchAccess,businessDateParts,getUser:async uid=>(await import('firebase-admin/auth')).getAuth().getUser(uid)});
export const recordOwnStaffAttendance = onCall(adminOptions, async request=>{if(request.data?.method==='manual'){await enforceRateLimit(request,'branch_manual_attendance',60,15*60*1000,request.auth?.uid||'anonymous');return recordManualAttendance(request);}return selfAttendance.record(request);});

export const recordWorkerAttendance = onCall(adminOptions, async request => {
  requireRole(request, ["worker"]);
  requirePermission(request, "attendance");
  return selfAttendance.record(request);
});

export const getWorkerWorkspace = onCall(adminOptions, async request => {
  requireRole(request, ["worker"]);
  const staffId = await linkedStaffId(request);
  if (!staffId) throw new HttpsError("failed-precondition", "حساب العامل غير مرتبط بسجل فريق العمل");
  const { dateKey, month } = businessDateParts();
  const staffSnapshot = await db.doc(`staff/${staffId}`).get();
  if (!staffSnapshot.exists || staffSnapshot.data()?.active === false) throw new HttpsError("permission-denied", "حساب العامل غير فعال");
  const staff = cleanDoc(staffSnapshot);
  if (staff.userUid !== request.auth.uid) throw new HttpsError("permission-denied", "تغير ربط سجل العامل");
  let context;
  try { context = workerContext(branchesFor(request), staff.branchIds, request.data?.activeBranchId ?? ""); }
  catch { throw new HttpsError("permission-denied", "اختر فرعًا مصرحًا به لحسابك وسجل العامل"); }
  if(request.data?.view==='history')return workerHistoryPage({db,FieldPath,branchId:context.activeBranchId,staffId,uid:request.auth.uid,data:request.data,HttpsError});
  const allowedBranches = [context.activeBranchId];
  const activeAttendance = await attendanceEngine.settle(request.auth.uid);
  const scopedAttendance = activeAttendance && itemInAllowedBranch(activeAttendance, context.authorizedBranchIds)
    ? attendanceEngine.project(activeAttendance)
    : null;
  const [attendanceSnapshot, bookings, tasks, notifications, scopedLedger, activeServiceState] = await Promise.all([
    scopedAttendance ? null : db.doc(`attendanceDays/${dateKey}_${staffId}`).get(),
    scopedRows([...scopedQueries("bookings", allowedBranches, query => query.where("staffId", "==", staffId).where("bookingDate", ">=", dateKey).orderBy("bookingDate").limit(60)),...scopedQueries("bookings",allowedBranches,query=>query.where("workerIds","array-contains",staffId).where("bookingDate",">=",dateKey).orderBy("bookingDate").limit(60))]),
    scopedRows(scopedQueries("workerTasks", allowedBranches, query => query.where("assigneeStaffId", "==", staffId).orderBy("createdAt", "desc").limit(80))),
    scopedRows(scopedQueries("workerNotifications", allowedBranches, query => query.where("staffId", "==", staffId).orderBy("createdAt", "desc").limit(30))),
    monthlyAttributedLedger(allowedBranches, month),
    db.doc(`workerServiceState/${staffId}`).get()
  ]);
  const activeId=activeServiceState.exists?activeServiceState.data().activeSessionId:null;
  const activeService=activeId?await db.doc('workerServiceSessions/'+activeId).get():null;
  const activeBookingId=activeService?.exists&&activeService.data().staffId===staffId&&activeService.data().branchId===context.activeBranchId&&activeService.data().active===true?activeService.data().bookingId||null:null;
  if(activeBookingId&&!bookings.some(row=>row.id===activeBookingId)){const pinned=await db.doc('bookings/'+activeBookingId).get();if(pinned.exists&&pinned.data().branchId===context.activeBranchId&&(pinned.data().staffId===staffId||pinned.data().items?.some(line=>line.workerId===staffId)))bookings.push(cleanDoc(pinned));}
  const revenue = attributedWorkerRevenue(scopedLedger, staffId, allowedBranches);
  const target = Math.max(0, Number(staff.monthlyTargets?.[month]?.[context.activeBranchId]?.targetAmount || 0));
  return {
    staff,
    ...context,
    account: {username:request.workerAccount?.username || null},
    serverNowMs:Date.now(),
    // One attendance record per worker/day remains authoritative across contexts.
    attendance: scopedAttendance ?? (attendanceSnapshot?.exists && itemInAllowedBranch(attendanceSnapshot.data(), context.authorizedBranchIds) ? cleanDoc(attendanceSnapshot) : null),
    activeBookingId,
    activeService:activeService?.exists&&activeService.data().active===true&&activeService.data().staffId===staffId&&activeService.data().branchId===context.activeBranchId?serviceOperations.project(activeService.id,activeService.data()):null,
    bookings: bookings.filter(item => workerBookingVisible(item)&&!["cancelled", "rejected"].includes(item.status)),
    tasks,
    notifications:notifications.filter(note=>!(note.type==='booking'&&note.bookingStatus==='pending')),
    target: { month, target, achieved: revenue, remaining: Math.max(0, target - revenue), progressPercent: target ? Math.min(100, Math.round(revenue / target * 100)) : 0 },
    dateKey,
    _meta: { apiVersion: API_VERSION, minimumFrontendVersion: MIN_FRONTEND_VERSION }
  };
});

export const updateWorkerProfilePhoto = onCall(adminOptions, async request => {
  await requireLiveStaff(request);
  requireRole(request, ["worker"]);
  const staffId = await linkedStaffId(request);
  const imageUrl = sanitizeText(request.data?.imageUrl, 1200);
  if (!staffId || !imageUrl) throw new HttpsError("invalid-argument", "صورة العامل غير صحيحة");
  if (!isOwnManagedStaffPhoto(imageUrl, getStorage().bucket().name, staffId)) throw new HttpsError("permission-denied", "الصورة ليست ضمن مساحة تخزين العامل المعتمدة");
  const ref = db.doc(`staff/${staffId}`);
  await db.runTransaction(async transaction => {
    const snapshot = await transaction.get(ref);
    if (!snapshot.exists || snapshot.data()?.active === false) throw new HttpsError("not-found", "العامل غير موجود");
    if (snapshot.data().userUid !== request.auth.uid || !branchesFor(request).every(id => snapshot.data().branchIds?.includes(id))) throw new HttpsError("permission-denied", "تغير ربط العامل أو فروع حسابه");
    transaction.set(ref, { imageUrl, updatedAt: FieldValue.serverTimestamp(), updatedBy: request.auth.uid }, { merge: true });
  });
  await markCatalogChanged();
  return { ok: true, imageUrl };
});

export const createWorkerTask = onCall(adminOptions, async request => {
  await requireLiveStaff(request);
  const role = requireRole(request, ["admin", "manager", "cashier"]);
  requirePermission(request, role === "cashier" ? "teamOperations" : "tasks");
  await enforceRateLimit(request, "create_worker_task", 100, 15 * 60 * 1000, request.auth.uid);
  if(request.data?.serviceId||request.data?.durationMinutes!=null||request.data?.queueBooking===true){
    const result=await serviceOperations.queue(request);
    await deliverWorkerNotification({db,ref:db.doc(`workerNotifications/task_${result.taskId}`),send:(note,accepted)=>sendWorkerPush(note.staffId,{...note,type:'worker_task'},accepted)});
    return result;
  }
  const branchId = sanitizeText(request.data?.branchId, 40).toLowerCase();
  const assigneeStaffId = sanitizeText(request.data?.staffId, 100);
  const title = sanitizeText(request.data?.title, 120);
  const details = sanitizeText(request.data?.details, 600);
  const priority = sanitizeText(request.data?.priority || "normal", 20).toLowerCase();
  const bookingId = sanitizeText(request.data?.bookingId, 100);
  const idempotencyKey = sanitizeText(request.data?.idempotencyKey, 100);
  if (!branchId || !assigneeStaffId || !title || !["low", "normal", "high", "urgent"].includes(priority) || !/^[A-Za-z0-9_-]{16,100}$/.test(idempotencyKey)) throw new HttpsError("invalid-argument", "بيانات المهمة غير مكتملة");
  requireBranchAccess(request, branchId);
  const dueDate = request.data?.dueAt ? new Date(request.data.dueAt) : null;
  if (dueDate && !Number.isFinite(dueDate.getTime())) throw new HttpsError("invalid-argument", "موعد المهمة غير صحيح");
  const [staffSnapshot, bookingSnapshot] = await Promise.all([db.doc(`staff/${assigneeStaffId}`).get(), bookingId ? db.doc(`bookings/${bookingId}`).get() : Promise.resolve(null)]);
  if (!staffSnapshot.exists || staffSnapshot.data()?.active === false || !Array.isArray(staffSnapshot.data()?.branchIds) || !staffSnapshot.data().branchIds.includes(branchId)) throw new HttpsError("failed-precondition", "العامل غير متاح في هذا الفرع");
  if (bookingId && (!bookingSnapshot?.exists || bookingSnapshot.data()?.branchId !== branchId)) throw new HttpsError("failed-precondition", "الحجز غير موجود في هذا الفرع");
  const taskId = hash(`${request.auth.uid}|${idempotencyKey}`);
  const ref = db.doc(`workerTasks/${taskId}`);
  const now = FieldValue.serverTimestamp();
  let created = false;
  await db.runTransaction(async transaction => {
    created = false;
    const current = await transaction.get(ref);
    const linked=bookingId?await transaction.get(db.doc('bookings/'+bookingId)):null;
    if(bookingId&&(!linked?.exists||linked.data().branchId!==branchId||!(linked.data().staffId===staffId||linked.data().items?.some(item=>item.workerId===staffId))))throw new HttpsError('failed-precondition','تغير إسناد الشيك؛ حدّث الصفحة');
    if (current.exists) return;
    if(linked)transaction.update(linked.ref,{workerIds:FieldValue.arrayUnion(staffId)});
    created = true;
    transaction.create(ref, { branchId, assigneeStaffId, assigneeNameAr: sanitizeText(staffSnapshot.data()?.nameAr, 100), title, details, priority, bookingId: bookingId || null, dueAt: dueDate ? Timestamp.fromDate(dueDate) : null, status: "NEW", createdBy: request.auth.uid, createdByName: sanitizeText(request.auth.token.name || request.auth.token.email, 100), createdAt: now, updatedAt: now });
    transaction.create(db.doc(`workerNotifications/task_${taskId}`),{staffId:assigneeStaffId,branchId,type:'task',entityId:taskId,title:'مهمة جديدة',body:title,read:false,createdAt:now});
    transaction.set(db.collection("activityLogs").doc(), { ...auditActor(request), action: "create-worker-task", collection: "workerTasks", entityId: taskId, staffId: assigneeStaffId, branchId, bookingId: bookingId || null, userId: request.auth.uid, createdAt: now });
  });
  await deliverWorkerNotification({db,ref:db.doc(`workerNotifications/task_${taskId}`),send:(note,accepted)=>sendWorkerPush(note.staffId,{...note,type:'worker_task'},accepted)});

  return { ok: true, taskId, idempotent: !created };
});

export const updateWorkerTask = onCall(adminOptions, async request => {
  await requireLiveStaff(request);
  const role = requireRole(request);
  const taskId = sanitizeText(request.data?.taskId, 100);
  const status = sanitizeText(request.data?.status, 30).toUpperCase();
  if (!taskId || !["SEEN", "IN_PROGRESS", "DONE", "CANCELLED"].includes(status)) throw new HttpsError("invalid-argument", "حالة المهمة غير صحيحة");
  const ref = db.doc(`workerTasks/${taskId}`);
  const staffId = role === "worker" ? await linkedStaffId(request) : null;
  if (role !== "worker") requirePermission(request, role === "cashier" ? "teamOperations" : "tasks");
  const transitions = { NEW: ["SEEN", "IN_PROGRESS", "CANCELLED"], SEEN: ["IN_PROGRESS", "CANCELLED"], IN_PROGRESS: ["DONE", "CANCELLED"], DONE: [], CANCELLED: [] };
  if(['IN_PROGRESS','DONE','CANCELLED'].includes(status)){
    const timed=await ref.get();
    if(timed.data()?.serviceSessionId)return serviceOperations.transitionTask(request,taskId,status);
  }
  const transitionId=randomBytes(12).toString("hex");
  return db.runTransaction(async transaction => {
    const snapshot = await transaction.get(ref);
    if (!snapshot.exists) throw new HttpsError("not-found", "المهمة غير موجودة");
    const task = snapshot.data();
    requireBranchAccess(request, task.branchId);
    if (role === "worker" && (!staffId || task.assigneeStaffId !== staffId || status === "CANCELLED")) throw new HttpsError("permission-denied", "لا يمكنك تعديل هذه المهمة");
    if (task.status === status) return { ok: true, idempotent: true, status };
    if (!transitions[task.status || "NEW"]?.includes(status)) throw new HttpsError("failed-precondition", "لا يمكن الانتقال إلى هذه الحالة");
    const now = FieldValue.serverTimestamp();
    transaction.update(ref, { status, notificationTransitionId:transitionId, ...(status === "SEEN" ? { readAt: now } : {}), ...(status === "DONE" ? { completedAt: now } : {}), updatedAt: now, updatedBy: request.auth.uid });
    transaction.set(db.doc(`workerNotifications/task_update_${taskId}_${transitionId}`), { staffId: task.assigneeStaffId, branchId: task.branchId, type: "task", entityId: taskId, title: "تم تحديث المهمة", body: `${task.title} • ${status}`, read: false, createdAt: now });
    transaction.set(db.collection("activityLogs").doc(), { ...auditActor(request), action: "update-worker-task", collection: "workerTasks", entityId: taskId, staffId: task.assigneeStaffId, branchId: task.branchId, status, userId: request.auth.uid, createdAt: now });
    return { ok: true, idempotent: false, status };
  });
});

export const notifyWorker = onCall(adminOptions, async request => {
  await requireLiveStaff(request);
  requireRole(request, ["admin", "manager", "cashier"]);
  if (!hasPermission(request, "teamOperations") && !hasPermission(request, "tasks") && !hasPermission(request, "bookings")) throw new HttpsError("permission-denied", "لا تملك صلاحية تنبيه العامل");
  await enforceRateLimit(request, "notify_worker", 120, 15 * 60 * 1000, request.auth.uid);
  const staffId = sanitizeText(request.data?.staffId, 100);
  const branchId = sanitizeText(request.data?.branchId, 40).toLowerCase();
  const bookingId = sanitizeText(request.data?.bookingId, 100);
  const message = sanitizeText(request.data?.message || "عندك ميعاد الآن", 240);
  const idempotencyKey = sanitizeText(request.data?.idempotencyKey, 100);
  if (!staffId || !branchId || !message || !/^[A-Za-z0-9_-]{16,100}$/.test(idempotencyKey)) throw new HttpsError("invalid-argument", "طلب التنبيه غير صحيح");
  requireBranchAccess(request, branchId);
  const [staffSnapshot, bookingSnapshot] = await Promise.all([db.doc(`staff/${staffId}`).get(), bookingId ? db.doc(`bookings/${bookingId}`).get() : Promise.resolve(null)]);
  if (!staffSnapshot.exists || staffSnapshot.data()?.active === false || !Array.isArray(staffSnapshot.data()?.branchIds) || !staffSnapshot.data().branchIds.includes(branchId)) throw new HttpsError("failed-precondition", "العامل غير متاح في هذا الفرع");
  if (bookingId && (!bookingSnapshot?.exists || bookingSnapshot.data()?.branchId !== branchId || !(bookingSnapshot.data()?.staffId===staffId||bookingSnapshot.data()?.workerIds?.includes(staffId)||bookingSnapshot.data()?.items?.some(item=>item.workerId===staffId)))) throw new HttpsError("failed-precondition", "الحجز غير مرتبط بهذا العامل");
  const proposedNotificationId = hash(`${request.auth.uid}|${idempotencyKey}`);
  const currentNotification=bookingSnapshot?.data()?.workerNotificationStatus?.[staffId];
  const sameAssignment=bookingSnapshot?.exists&&Number(bookingSnapshot.data()?.orderRevision||0)===Number(bookingSnapshot.data()?.workerNotificationStatus?.[staffId]?.assignmentRevision);
  if(bookingId&&sameAssignment&&['PENDING_DELIVERY','ACKNOWLEDGED','ACCEPTED'].includes(currentNotification?.status))return {ok:true,notificationId:currentNotification.notificationId,idempotent:true,assignmentRevision:Number(assignmentVersion),delivery:{state:currentNotification.status,status:currentNotification.status,receiptConfirmed:currentNotification.status==='ACKNOWLEDGED'||currentNotification.status==='ACCEPTED'}};
  const notificationId=bookingId&&sameAssignment&&currentNotification?.status==='FAILED'?currentNotification.notificationId:proposedNotificationId;
  const ref = db.doc(`workerNotifications/${notificationId}`);
  const bookingRef = bookingId ? db.doc(`bookings/${bookingId}`) : null;
  const assignmentVersion = bookingSnapshot?.exists ? Number(bookingSnapshot.data()?.orderRevision || 0) : null;
  let created = false,shouldDeliver=true;
  await db.runTransaction(async transaction => {
    created = false;shouldDeliver=true;
    const current = await transaction.get(ref);
    const liveBooking = bookingRef ? await transaction.get(bookingRef) : null;
    if (liveBooking && (!liveBooking.exists || liveBooking.data()?.branchId !== branchId || Number(liveBooking.data()?.orderRevision || 0) !== assignmentVersion || !(liveBooking.data()?.staffId === staffId || liveBooking.data()?.workerIds?.includes(staffId) || liveBooking.data()?.items?.some(item => item.workerId === staffId)))) throw new HttpsError('failed-precondition', 'تم تغيير إسناد الطلب؛ حدّث القائمة قبل التنبيه');
    if (current.exists) {
      const prior=current.data(),attempts=Number(prior.workerPush?.attempts||0);
      const liveStatus=liveBooking?.data()?.workerNotificationStatus?.[staffId];
      if(!bookingRef||!sameAssignment||liveStatus?.notificationId!==notificationId||liveStatus?.assignmentRevision!==assignmentVersion||liveStatus?.status!=='FAILED'||attempts>=8){shouldDeliver=false;return;}
      transaction.update(ref,{workerPush:{...(prior.workerPush||{}),state:'RETRY',leaseUntil:Timestamp.fromMillis(0)}});
      created=true;
      return;
    }
    created = true;
    const now = FieldValue.serverTimestamp();
    transaction.create(ref, { staffId, staffNameAr: sanitizeText(staffSnapshot.data()?.nameAr, 100), branchId, bookingId: bookingId || null, assignmentRevision: assignmentVersion, type: "alert", entityId: bookingId || notificationId, title: `تنبيه ${sanitizeText(staffSnapshot.data()?.nameAr, 80)}`, body: message, read: false, createdBy: request.auth.uid, createdAt: now });
    if (liveBooking) transaction.update(bookingRef, { [`workerNotificationStatus.${staffId}`]: { notificationId, assignmentRevision: assignmentVersion, status: 'PENDING_DELIVERY', ...(liveBooking.data()?.workerNotificationStatus?.[staffId]?.sourceRevision?{sourceRevision:liveBooking.data().workerNotificationStatus[staffId].sourceRevision}:{}), updatedAt: now } });
    transaction.set(db.collection("activityLogs").doc(), { ...auditActor(request), action: "notify-worker", collection: "workerNotifications", entityId: notificationId, staffId, branchId, bookingId: bookingId || null, userId: request.auth.uid, createdAt: now });
  });
  if(!shouldDeliver){const prior=(await ref.get()).data();return {ok:true,notificationId,idempotent:true,assignmentRevision:assignmentVersion,delivery:{attempted:prior?.workerPush?.attempted||0,sent:prior?.workerPush?.accepted||0,state:prior?.workerPush?.state||'UNKNOWN',status:currentNotification?.status||'UNKNOWN',receiptConfirmed:Boolean(prior?.readAt||prior?.read)}};}
  let pushState='UNKNOWN';
  try { pushState=await deliverWorkerNotification({db,ref,send:(note,accepted)=>sendWorkerPush(note.staffId,{...note,type:"worker_alert"},accepted)}); }
  catch { /* Notification delivery is independent from an already committed order. */ }
  const note=(await ref.get()).data();
  const deliveryState=note.workerPush?.state||pushState;
  const visibleStatus=workerDeliveryStatus(deliveryState);
  if(bookingRef)await persistWorkerNotificationStatus({bookingId,branchId,staffId,assignmentRevision:assignmentVersion,notificationId,status:visibleStatus});
  const delivery={attempted:note.workerPush?.attempted||0,sent:note.workerPush?.accepted||0,state:deliveryState,status:visibleStatus,receiptConfirmed:Boolean(note.readAt||note.read)};
  return { ok: true, notificationId, idempotent: !created, assignmentRevision: assignmentVersion, delivery };
});

function cashAmount(value, label = "المبلغ") {
  const amount = Math.round(Number(value || 0) * 100) / 100;
  if (!Number.isFinite(amount) || amount < 0 || amount > 10_000_000) throw new HttpsError("invalid-argument", `${label} غير صحيح`);
  return amount;
}

function requireCashPermission(request, type = "read") {
  requireRole(request);
  if (!hasPermission(request, "pos") && !hasPermission(request, "revenue") && !(type === "out" && hasPermission(request, "expenses"))) throw new HttpsError("permission-denied", "لا تملك صلاحية درج الكاش");
}

// Resolve the branch's current shift inside the financial write transaction.
// Reading both documents makes a concurrent close/open retry this transaction;
// a client-supplied shiftId is never used for attribution.
async function ledgerShiftInTransaction(transaction, branchId, cashRequired = false, request = null, optional = false, requiredBusinessDate = null) {
  const state = await transaction.get(db.doc(`cashShiftState/${branchId}`));
  if(optional && (state.data()?.pendingHandoverId || state.data()?.status !== "OPEN")) return null;
  if(state.data()?.pendingHandoverId) throw new HttpsError("failed-precondition", "تسليم العهدة في انتظار الاستلام؛ أكمل التسليم أولًا");
  if (state.data()?.status === "CLOSING") throw new HttpsError("failed-precondition", "إغلاق الوردية جارٍ؛ أعد المحاولة بعد اكتماله");
  const shiftId = sanitizeText(state.data()?.openShiftId, 100);
  if (!shiftId || state.data()?.status !== "OPEN") {
    if (requiredBusinessDate) throw new HttpsError("failed-precondition", "افتح وردية اليوم للفرع قبل إنشاء أي شيك POS");
    if (cashRequired) throw new HttpsError("failed-precondition", "افتح وردية الكاش قبل العملية النقدية");
    return null;
  }
  const ref = db.doc(`cashShifts/${shiftId}`);
  const snapshot = await transaction.get(ref);
  if (!snapshot.exists || snapshot.data()?.status !== "OPEN" || snapshot.data()?.branchId !== branchId) {
    if(optional)return null;
    throw new HttpsError("failed-precondition", "وردية الكاش غير مفتوحة لهذا الفرع");
  }
  if (requiredBusinessDate && snapshot.data()?.businessDate !== requiredBusinessDate) {
    throw new HttpsError("failed-precondition", "الوردية المفتوحة تخص يوم عمل سابق أو تاريخها غير مكتمل؛ راجعها وأغلقها بالتسوية قبل فتح وردية اليوم");
  }
  if(optional && request?.auth?.token?.role==="cashier" && snapshot.data().cashierUid!==request.auth.uid)return null;
  if(request)assertDrawerActor(request,snapshot.data(),HttpsError);
  return { ref, snapshot };
}

export const openCashShift = onCall(adminOptions, async request => {
  await requireLiveStaff(request);
  requireCashPermission(request);
  const branch = await readBranch(request.data?.branchId);
  requireBranchAccess(request, branch.id);
  const openingCash = cashAmount(request.data?.openingCash, "رصيد البداية");
  const idempotencyKey = sanitizeText(request.data?.idempotencyKey, 100);
  if (!/^[A-Za-z0-9_-]{16,100}$/.test(idempotencyKey)) throw new HttpsError("invalid-argument", "تعذر تأمين فتح الوردية");
  const shiftRef = db.doc(`cashShifts/shift_${hash(`${branch.id}|${request.auth.uid}|${idempotencyKey}`)}`);
  const stateRef = db.doc(`cashShiftState/${branch.id}`);
  return db.runTransaction(async transaction => {
    const { dateKey } = businessDateParts();
    const [state, existing, closing] = await transaction.getAll(stateRef, shiftRef, db.doc(`dailyClosings/${branch.id}_${dateKey}`));
    if (existing.exists) {
      const prior = existing.data();
      if (prior?.status === "OPEN" && prior.businessDate !== dateKey) {
        throw new HttpsError("failed-precondition", "توجد وردية مفتوحة من يوم عمل سابق؛ راجعها وأغلقها بالتسوية قبل فتح وردية اليوم");
      }
      if (prior?.status === "OPEN" && (state.data()?.status !== "OPEN" || state.data()?.openShiftId !== existing.id)) {
        throw new HttpsError("failed-precondition", "حالة الوردية تغيّرت؛ حدّث الصفحة وتحقق من الوردية المفتوحة قبل المتابعة");
      }
      return { ok: true, idempotent: true, shift: cleanDoc(existing) };
    }
    if(state.data()?.pendingHandoverId)throw new HttpsError("failed-precondition","استلم العهدة المعلقة قبل فتح وردية جديدة");
    if (state.data()?.openShiftId) {
      const openShiftId = sanitizeText(state.data()?.openShiftId, 100);
      if (openShiftId) {
        const priorShift = await transaction.get(db.doc(`cashShifts/${openShiftId}`));
        const prior = priorShift.data();
        if (priorShift.exists && prior?.status === "OPEN" && prior.branchId === branch.id && prior.businessDate !== dateKey) {
          throw new HttpsError("failed-precondition", "توجد وردية مفتوحة من يوم عمل سابق؛ راجعها وأغلقها بالتسوية قبل فتح وردية اليوم");
        }
      }
      throw new HttpsError("already-exists", "توجد وردية مفتوحة بالفعل لهذا الفرع");
    }
    if (closing.exists) throw new HttpsError("failed-precondition", "تم إغلاق يوم الفرع");
    if (businessDateParts().dateKey !== dateKey) throw new HttpsError("failed-precondition", "تغيّر يوم العمل أثناء فتح الوردية؛ حدّث الصفحة وحاول مرة أخرى");
    const now = FieldValue.serverTimestamp();
    const record = { branchId: branch.id, businessDate: dateKey, cashierUid: request.auth.uid, cashierName: request.auth.token.name || request.auth.token.email || request.auth.uid, openingCash, cashSales: 0, cashIn: 0, cashOut: 0, cashRefunds: 0, expectedCash: openingCash, status: "OPEN", openedAt: now, openedBy: request.auth.uid, createdAt: now, updatedAt: now };
    transaction.create(shiftRef, record);
    transaction.set(stateRef, { branchId: branch.id, openShiftId: shiftRef.id, businessDate: dateKey, status: "OPEN", updatedAt: now });
    transaction.set(db.collection("activityLogs").doc(), { ...auditActor(request), action: "open-cash-shift", targetType: "cashShift", targetId: shiftRef.id, branchId: branch.id, amount: openingCash, actorUid: request.auth.uid, requestId: idempotencyKey, createdAt: now });
    return { ok: true, shiftId: shiftRef.id, shift: { id: shiftRef.id, ...record, openedAt: new Date().toISOString(), createdAt: new Date().toISOString() } };
  });
});

export const addCashMovement = onCall(adminOptions, async request => {
  await requireLiveStaff(request);
  const type = sanitizeText(request.data?.type, 20).toUpperCase();
  if (!['CASH_IN', 'CASH_OUT'].includes(type)) throw new HttpsError("invalid-argument", "نوع حركة الدرج غير صحيح");
  requireCashPermission(request, type === "CASH_OUT" ? "out" : "in");
  const branch = await readBranch(request.data?.branchId);
  requireBranchAccess(request, branch.id);
  const amount = cashAmount(request.data?.amount);
  const reason = sanitizeText(request.data?.reason, 200);
  const category = sanitizeText(request.data?.category, 60);
  const note = sanitizeText(request.data?.note, 300);
  const isAdvance = type === "CASH_OUT" && category === "advance";
  if (isAdvance) throw new HttpsError("failed-precondition", "صرف السلف متاح فقط من طلب معتمد عبر تأكيد الكاشير");
  const staffId = sanitizeText(request.data?.staffId, 100);
  const idempotencyKey = sanitizeText(request.data?.idempotencyKey, 100);
  if (!amount || !reason || !/^[A-Za-z0-9_-]{16,100}$/.test(idempotencyKey)) throw new HttpsError("invalid-argument", "المبلغ والسبب مطلوبان");
  if ((isAdvance && !staffId) || (!isAdvance && staffId)) throw new HttpsError("invalid-argument", "حدد الموظف للسلفة فقط");
  const stateRef = db.doc(`cashShiftState/${branch.id}`);
  const movementRef = db.doc(`cashMovements/movement_${hash(`${request.auth.uid}|${idempotencyKey}`)}`);
  const { dateKey } = businessDateParts();
  return db.runTransaction(async transaction => {
    const staffRef = isAdvance ? db.doc(`staff/${staffId}`) : null;
    const [state, existing, closing, staff] = await transaction.getAll(stateRef, movementRef, db.doc(`dailyClosings/${branch.id}_${dateKey}`), ...(staffRef ? [staffRef] : []));
    if (existing.exists) return { ok: true, idempotent: true, movementId: movementRef.id };
    if (isAdvance && (!staff?.exists || staff.data()?.active === false || !Array.isArray(staff.data()?.branchIds) || !staff.data().branchIds.includes(branch.id))) throw new HttpsError("failed-precondition", "الموظف غير نشط أو لا يتبع هذا الفرع");
    const shiftId = sanitizeText(state.data()?.openShiftId, 100);
    if (!shiftId || state.data()?.status !== "OPEN") throw new HttpsError("failed-precondition", "لا توجد وردية كاش مفتوحة");
    if (closing.exists) throw new HttpsError("failed-precondition", "تم إغلاق يوم الفرع");
    const shiftRef = db.doc(`cashShifts/${shiftId}`);
    const shift = await transaction.get(shiftRef);
    if (!shift.exists || shift.data().status !== "OPEN" || shift.data().branchId !== branch.id) throw new HttpsError("failed-precondition", "وردية الكاش غير مفتوحة لهذا الفرع");
    assertDrawerActor(request,shift.data(),HttpsError);
    const now = FieldValue.serverTimestamp();
    const incrementField = type === "CASH_IN" ? "cashIn" : "cashOut";
    const next = { ...shift.data(), [incrementField]: Number(shift.data()[incrementField] || 0) + amount };
    transaction.create(movementRef, { type, amount, reason, category: type === "CASH_OUT" ? category || "other" : null, note, ...(isAdvance ? { staffId, staffNameAr: staff.data().nameAr || staffId } : {}), branchId: branch.id, shiftId, businessDate: dateKey, actorUid: request.auth.uid, actorName: request.auth.token.name || request.auth.token.email || request.auth.uid, createdAt: now });
    transaction.update(shiftRef, { [incrementField]: FieldValue.increment(amount), expectedCash: calculateExpectedCash(next), updatedAt: now });
    transaction.set(db.collection("activityLogs").doc(), { ...auditActor(request), action: isAdvance ? "employee-advance" : type === "CASH_IN" ? "cash-in" : "cash-out", targetType: "cashMovement", targetId: movementRef.id, branchId: branch.id, ...(isAdvance ? { staffId } : {}), amount, reason, actorUid: request.auth.uid, requestId: idempotencyKey, createdAt: now });
    return { ok: true, movementId: movementRef.id, expectedCash: calculateExpectedCash(next) };
  });
});

// The same ledger attribution powers the live snapshot and the immutable close
// report. Direct shiftId is authoritative; the time window is legacy-only.
async function summarizeShiftFinance(branchId, shiftId, since, cutoff) {
  const scope = [branchId];
  const windowQuery = query => query.where("createdAt", ">=", since).where("createdAt", "<=", cutoff);
  const methods = [null, "cash", "card", "vodafone_cash", "instapay", "other", "refund"];
  const summary = method => aggregateScoped("revenueLedger", scope, query => {
    let selected = query.where("shiftId", "==", shiftId);
    if (method === "refund") selected = selected.where("type", "==", "refund");
    else if (method) selected = selected.where("paymentMethod", "==", method);
    return selected;
  }, { amount: AggregateField.sum("amount") });
  const [direct, legacyRows, directExpenses, legacyExpenses, advances, payrollCash] = await Promise.all([
    Promise.all(methods.map(summary)),
    windowQuery(db.collection("revenueLedger").where("branchId", "==", branchId))
      .orderBy("createdAt", "desc").select("shiftId", "type", "amount", "paymentMethod").get(),
    aggregateScoped("expenses", scope, query => query.where("shiftId", "==", shiftId), { amount: AggregateField.sum("amount") }),
    windowQuery(db.collection("expenses").where("branchId", "==", branchId))
      .orderBy("createdAt", "desc").select("shiftId", "amount").get(),
    aggregateScoped("cashMovements", scope, query => query.where("shiftId", "==", shiftId).where("category", "==", "advance"), { amount: AggregateField.sum("amount") }),
    aggregateScoped("cashMovements", scope, query => query.where("shiftId", "==", shiftId).where("category", "==", "salary"), { amount: AggregateField.sum("amount") })
  ]);
  const legacy = methods.map(() => ({ count: 0, amount: 0 }));
  for (const row of legacyRows.docs) {
    const entry = row.data();
    if (entry.shiftId) continue;
    for (let index = 0; index < methods.length; index++) {
      const method = methods[index];
      if (method === "refund" ? entry.type !== "refund" : method && entry.paymentMethod !== method) continue;
      legacy[index].count++;
      legacy[index].amount += Number(entry.amount || 0);
    }
  }
  const amount = index => Number(direct[index].amount || 0) + legacy[index].amount;
  const directCount = direct[0].count;
  const legacyCount = legacy[0].count;
  const refunds = Math.abs(amount(6));
  const refundCount = direct[6].count + legacy[6].count;
  const grossRevenue = amount(0) + refunds;
  return {
    grossRevenue, netCollected: amount(0), cash: amount(1), card: amount(2),
    transfer: amount(3) + amount(4), other: amount(5), refunds,
    expenses: Number(directExpenses.amount || 0) + legacyExpenses.docs.reduce((sum, row) => sum + (row.data().shiftId ? 0 : Number(row.data().amount || 0)), 0),
    advances: Number(advances.amount || 0), payrollCashPaid: Number(payrollCash.amount || 0), transactions: directCount + legacyCount,
    averageTicket: directCount + legacyCount - refundCount ? grossRevenue / (directCount + legacyCount - refundCount) : 0,
    snapshotCutoff: toIso(cutoff), directShiftAttributed: directCount, legacyTimeAttributed: legacyCount,
    attributionMode: directCount && legacyCount ? "mixed" : directCount ? "direct" : "legacy"
  };
}

export const closeCashShift = onCall(adminOptions, async request => {
  await requireLiveStaff(request);
  requireCashPermission(request);
  const branch = await readBranch(request.data?.branchId);
  requireBranchAccess(request, branch.id);
  const handoverToUid=request.data?.handoverToUid||null;
  if(handoverToUid){requireRole(request,["admin","cashier"]);await handovers.liveRecipient(handoverToUid,branch.id);}
  const actualCash = cashAmount(request.data?.actualCash, "الرصيد الفعلي");
  const reason = sanitizeText(request.data?.reason, 300);
  const idempotencyKey = sanitizeText(request.data?.idempotencyKey, 100);
  if (!/^[A-Za-z0-9_-]{16,100}$/.test(idempotencyKey)) throw new HttpsError("invalid-argument", "تعذر تأمين إغلاق الوردية");
  const stateRef = db.doc(`cashShiftState/${branch.id}`);
  // Seal the branch shift before aggregating. Financial writers read both state
  // and shift in their own transaction, so a payment either commits before this
  // seal and is included, or retries and cannot attach to the closing shift.
  const sealed = await db.runTransaction(async transaction => {
    const state = await transaction.get(stateRef);
    const shiftId = sanitizeText(state.data()?.openShiftId, 100);
    if (!shiftId) {
      if (state.data()?.lastCloseRequestId === idempotencyKey) {
        const prior = await transaction.get(db.doc(`cashShifts/${state.data()?.lastClosedShiftId}`));
        assertDrawerActor(request,prior.data()||{},HttpsError);
        return { completed: { ok: true, idempotent: true, shiftId: prior.id, report: prior.data()?.report || null } };
      }
      throw new HttpsError("failed-precondition", "لا توجد وردية مفتوحة");
    }
    const shiftRef = db.doc(`cashShifts/${shiftId}`);
    const shift = await transaction.get(shiftRef);
    if (!shift.exists || shift.data().branchId !== branch.id) throw new HttpsError("failed-precondition", "الوردية لا تتبع هذا الفرع");
    assertDrawerActor(request,shift.data(),HttpsError);
    if (state.data()?.status === "CLOSING" && shift.data().status === "CLOSING") {
      if (shift.data().closingBy !== request.auth.uid && request.auth.token.role !== "admin") throw new HttpsError("permission-denied", "إغلاق الوردية قيد التنفيذ بواسطة مستخدم آخر");
      if((shift.data().closingHandoverTo?.uid||null)!==handoverToUid)throw new HttpsError("failed-precondition","التسليم قيد الإغلاق لمستلم مختلف");
      if (Number(shift.data().closingActualCash) !== actualCash || shift.data().closingReason !== (reason || "")) throw new HttpsError("failed-precondition", "إغلاق الوردية قيد التنفيذ بقيم مختلفة");
      return { shiftId };
    }
    if (state.data()?.status !== "OPEN" || shift.data().status !== "OPEN") throw new HttpsError("failed-precondition", "الوردية مغلقة أو قيد الإغلاق");
    const handoverTo=handoverToUid?await handovers.validateRecipient(transaction,handoverToUid,branch.id,shift.data().cashierUid):null;
    const expectedCash = calculateExpectedCash(shift.data());
    const variance = Math.round((actualCash - expectedCash) * 100) / 100;
    if (variance !== 0 && !reason) throw new HttpsError("invalid-argument", "سبب العجز أو الزيادة مطلوب");
    const now = FieldValue.serverTimestamp();
    transaction.update(shiftRef, { status: "CLOSING", closingBy: request.auth.uid, closingRequestId: idempotencyKey, closingActualCash: actualCash, closingReason: reason || "", closingCutoff: now, closingHandoverTo:handoverTo, updatedAt: now });
    transaction.update(stateRef, { status: "CLOSING", updatedAt: now });
    return { shiftId };
  });
  if (sealed.completed) return sealed.completed;
  const shiftRef = db.doc(`cashShifts/${sealed.shiftId}`);
  const candidate = await shiftRef.get();
  if (!candidate.exists || candidate.data()?.status !== "CLOSING" || candidate.data()?.branchId !== branch.id) throw new HttpsError("aborted", "تغيرت الوردية أثناء الإغلاق؛ أعد المحاولة");
  const ledgerSnapshot = await summarizeShiftFinance(branch.id, sealed.shiftId, candidate.data().openedAt, candidate.data().closingCutoff);
  return db.runTransaction(async transaction => {
    const [state, shift] = await transaction.getAll(stateRef, shiftRef);
    if (!state.data()?.openShiftId && state.data()?.lastClosedShiftId === sealed.shiftId && state.data()?.lastCloseRequestId === candidate.data().closingRequestId) return { ok: true, idempotent: true, shiftId: sealed.shiftId, report: shift.data()?.report || null };
    if (state.data()?.status !== "CLOSING" || state.data()?.openShiftId !== sealed.shiftId || shift.data()?.status !== "CLOSING" || shift.data()?.closingRequestId !== candidate.data().closingRequestId) throw new HttpsError("aborted", "تغيرت الوردية أثناء الإغلاق؛ أعد المحاولة");
    const expectedCash = calculateExpectedCash(shift.data());
    const variance = Math.round((actualCash - expectedCash) * 100) / 100;
    const now = FieldValue.serverTimestamp();
    const report = { type: "shift", branchId: branch.id, branchName: branch.nameAr || branch.id, shiftId: sealed.shiftId, cashierUid: shift.data().cashierUid, cashierName: shift.data().cashierName, businessDate: shift.data().businessDate, openedAt: toIso(shift.data().openedAt), closedAt: new Date().toISOString(), openingCash: Number(shift.data().openingCash || 0), ...ledgerSnapshot, cashIn: Number(shift.data().cashIn || 0), cashOut: Number(shift.data().cashOut || 0), cashSalesInDrawer: Number(shift.data().cashSales || 0), expectedCash, actualCash, variance, notes: reason || "", closedBy: request.auth.uid, sourceVersion: 2 };
    const handoverId=shift.data().closingHandoverTo?handovers.writePending(transaction,{shiftId:sealed.shiftId,branchId:branch.id,fromUid:shift.data().cashierUid,fromName:shift.data().cashierName,to:shift.data().closingHandoverTo,amount:actualCash,now}):null;
    transaction.update(shiftRef, { status: "CLOSED", expectedCash, actualCash, variance, report, closeReason: reason || null, ...(handoverId?{handoverId}:{}), closedAt: now, closedBy: request.auth.uid, updatedAt: now });
    transaction.set(stateRef, { branchId: branch.id, openShiftId: null, status: handoverId?"HANDOVER_PENDING":"CLOSED", pendingHandoverId:handoverId, lastClosedShiftId: sealed.shiftId, lastCloseRequestId: candidate.data().closingRequestId, updatedAt: now });
    transaction.set(db.collection("activityLogs").doc(), { ...auditActor(request), action: "close-cash-shift", targetType: "cashShift", targetId: sealed.shiftId, branchId: branch.id, expectedCash, actualCash, variance, reason: reason || null, actorUid: request.auth.uid, requestId: candidate.data().closingRequestId, createdAt: now });
    return { ok: true, shiftId: sealed.shiftId, expectedCash, actualCash, variance, report, handoverId };
  });
});

export const getCashOperations = onCall(adminOptions, async request => {
  await requireLiveStaff(request);
  requireCashPermission(request);
  const branch = await readBranch(request.data?.branchId);
  requireBranchAccess(request, branch.id);
  const state = await db.doc(`cashShiftState/${branch.id}`).get();
  if (request.data?.payrollPreview === true) {
    requirePermission(request, "payroll");
    const openId = sanitizeText(state.data()?.openShiftId, 100);
    const open = openId ? await db.doc(`cashShifts/${openId}`).get() : null;
    const record = open?.data();
    const shift = open?.exists && record.branchId === branch.id ? { id: open.id, branchId: record.branchId, status: record.status, businessDate: record.businessDate, cashierUid: record.cashierUid, cashierName: record.cashierName || "" } : null;
    return { state: state.exists ? cleanDoc(state) : null, shift };
  }
  const shiftId = sanitizeText(state.data()?.openShiftId || state.data()?.lastClosedShiftId, 100);
  const includeReports = request.data?.includeReports === true;
  const [shift, movements, priorReports] = await Promise.all([
    shiftId ? db.doc(`cashShifts/${shiftId}`).get() : null,
    db.collection("cashMovements").where("branchId", "==", branch.id).orderBy("createdAt", "desc").limit(50).get(),
    includeReports ? db.collection("cashShifts").where("branchId", "==", branch.id).where("cashierUid", "==", request.auth.uid).where("status", "==", "CLOSED").orderBy("closedAt", "desc").limit(20).get() : null
  ]);
  const visibleShift = shift?.exists && shift.data().branchId === branch.id ? cleanDoc(shift) : null;
  if (visibleShift && request.auth.token.role === "cashier" && visibleShift.cashierUid !== request.auth.uid) delete visibleShift.report;
  const live = visibleShift?.status === "OPEN" && state.data()?.status === "OPEN"
    ? await summarizeShiftFinance(branch.id, visibleShift.id, shift.data().openedAt, Timestamp.now()) : null;
  const snapshot = live ? { shiftId: visibleShift.id, branchId: branch.id, openedAt: visibleShift.openedAt,
    openingCash: Number(visibleShift.openingCash || 0), cashSales: Number(visibleShift.cashSales || 0),
    cardSales: live.card, transferSales: live.transfer, otherSales: live.other,
    cashIn: Number(visibleShift.cashIn || 0), cashOut: Number(visibleShift.cashOut || 0),
    expenses: live.expenses, advances: live.advances, payrollCashPaid: live.payrollCashPaid, refunds: live.refunds,
    grossRevenue: live.grossRevenue, netRevenue: live.netCollected, transactionsCount: live.transactions,
    completedBookings: null, expectedCash: Number(visibleShift.expectedCash || 0), averageTicket: live.averageTicket,
    attributionMode: live.attributionMode, legacyTimeAttributed: live.legacyTimeAttributed } : null;
  return { state: state.exists ? cleanDoc(state) : null, shift: visibleShift, snapshot, movements: movements.docs.map(cleanDoc), ...(includeReports ? { recentReports: priorReports.docs.map(doc => ({ shiftId: doc.id, branchId: doc.data().branchId, businessDate: doc.data().businessDate, closedAt: toIso(doc.data().closedAt), cashierName: doc.data().cashierName, hasReport: Boolean(doc.data().report) })) } : {}) };
});

export const getBookingCalendar = onCall(adminOptions, async request => {
  await requireLiveStaff(request);
  if (!hasPermission(request, "bookings") && !hasPermission(request, "schedule")) throw new HttpsError("permission-denied", "لا تملك صلاحية تقويم الحجوزات");
  const from = sanitizeText(request.data?.from || businessDateParts().dateKey, 10);
  const to = sanitizeText(request.data?.to || from, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) throw new HttpsError("invalid-argument", "نطاق التقويم غير صحيح");
  const span = (new Date(`${to}T12:00:00Z`) - new Date(`${from}T12:00:00Z`)) / 86400000;
  if (span < 0 || span > 7) throw new HttpsError("invalid-argument", "حمّل يومًا أو أسبوعًا واحدًا فقط");
  const claimedBranches = branchesFor(request);
  const requestedBranch = sanitizeText(request.data?.branchId || "all", 40).toLowerCase();
  if (requestedBranch !== "all" && !["talkha", "mashaya"].includes(requestedBranch)) throw new HttpsError("invalid-argument", "نطاق الفرع غير صحيح");
  if (requestedBranch !== "all" && claimedBranches.length && !claimedBranches.includes(requestedBranch)) throw new HttpsError("permission-denied", "هذا الفرع خارج صلاحيات الحساب");
  const allowedBranches = requestedBranch === "all" ? claimedBranches : [requestedBranch];
  const workspace = request.data?.workspace === true;
  const ids = allowedBranches.length ? allowedBranches : ["talkha", "mashaya"];
  const [snapshots, rosters, configs] = await Promise.all([
    Promise.all(scopedQueries("bookings", allowedBranches, query => query.where("bookingDate", ">=", from).where("bookingDate", "<=", to).orderBy("bookingDate", "asc").orderBy("bookingTime", "asc").limit(500)).map(query => query.get())),
    workspace ? Promise.all(scopedArrayQueries("staff", ids, query => query.where("active", "==", true).limit(101)).map(query => query.get())) : [],
    workspace ? db.getAll(...ids.map(id => db.doc(`branches/${id}`))) : []
  ]);
  const unique = new Map();
  snapshots.forEach(snapshot => snapshot.docs.forEach(document => unique.set(document.id, cleanDoc(document))));
  const bookings = [...unique.values()].filter(item => item.source !== "pos");
  if (workspace) {
    const staff = [...new Map(rosters.flatMap(snapshot => snapshot.docs.slice(0, 100)).map(document => [document.id, document])).values()].map(document => {
      const member = document.data();
      return {id:document.id,nameAr:member.nameAr || document.id,branchIds:(member.branchIds || []).filter(id=>ids.includes(id)),
        shiftStart:member.shiftStart || null,shiftEnd:member.shiftEnd || null,workDays:Array.isArray(member.workDays)?member.workDays:null,available:member.available!==false};
    });
    const schedule = configs.filter(document=>document.exists).map(document=>{
      const value=document.data();
      return {id:document.id,openingTime:value.openingTime || null,closingTime:value.closingTime || null,active:value.active!==false};
    });
    return {from,to,bookings,staff,schedule,rosterLimited:rosters.some(snapshot=>snapshot.size>100),
      bookingsLimited:snapshots.some(snapshot=>snapshot.size>=500)};
  }
  const staffIds = [...new Set(bookings.map(item => item.staffId).filter(id => id && id !== "none"))];
  const staffSnapshots = staffIds.length ? await db.getAll(...staffIds.map(id => db.doc(`staff/${id}`))) : [];
  return { from, to, bookings, staff: staffSnapshots.filter(item => item.exists).map(item => ({ id: item.id, nameAr: item.data()?.nameAr || "", nameEn: item.data()?.nameEn || "", imageUrl: item.data()?.imageUrl || "", branchIds: (item.data()?.branchIds || []).filter(branchId => !claimedBranches.length || claimedBranches.includes(branchId)) })) };
});

export const getCustomer360 = onCall(adminOptions, async request => {
  await requireLiveStaff(request);
  requirePermission(request, "customers");
  const customerId = sanitizeText(request.data?.customerId, 100);
  const customerSnapshot = await db.doc(`customers/${customerId}`).get();
  if (!customerSnapshot.exists) throw new HttpsError("not-found", "العميل غير موجود");
  const customer = cleanDoc(customerSnapshot);
  const allowedBranches = branchesFor(request);
  const bookings = (await scopedRows(scopedQueries("bookings", allowedBranches, query => query.where("phoneHash", "==", customerId).orderBy("createdAt", "desc").limit(30))))
    .sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || ""))).slice(0, 30);
  if (allowedBranches.length && !bookings.length) throw new HttpsError("permission-denied", "لا توجد معاملات لهذا العميل في فروع الحساب");
  const wallet = hasPermission(request, "rewards") ? (await scopedRows(scopedQueries("walletTransactions", allowedBranches, query => query.where("customerId", "==", customerId).orderBy("createdAt", "desc").limit(12)))).slice(0, 12) : [];
  const completed = bookings.filter(item => item.status === "completed");
  const branchCustomer = allowedBranches.length ? { id: customer.id, firstName: customer.firstName, lastName: customer.lastName, phone: customer.phone, whatsappOptIn: customer.whatsappOptIn, pointsBalance: 0, cashbackBalance: 0 } : customer;
  const spent = bookings.filter(item => item.paymentStatus === "paid").reduce((sum, item) => sum + Number(item.total || 0), 0);
  return {
    customer: branchCustomer,
    overview: {
      totalVisits: allowedBranches.length ? bookings.length : Number(customer.bookingCount || bookings.length),
      completedVisits: allowedBranches.length ? completed.length : Number(customer.completedVisits || completed.length),
      cancellations: allowedBranches.length ? bookings.filter(item => item.status === "cancelled").length : Number(customer.cancellationCount || 0),
      noShows: allowedBranches.length ? bookings.filter(item => item.status === "no_show").length : Number(customer.noShowCount || 0),
      totalSpent: allowedBranches.length ? spent : Number(customer.totalSpent || 0),
      averageTicket: completed.length ? spent / completed.length : 0,
      favoriteWorkerId: allowedBranches.length ? null : customer.favoriteStaffId || customer.favoriteWorkerId || null,
      preferredBranch: allowedBranches.length ? allowedBranches[0] : customer.lastBranchId || null
    },
    upcoming: bookings.filter(item => ["pending", "confirmed", "arrived"].includes(item.status)).slice(0, 10),
    bookingHistory: bookings.filter(item => item.source !== "pos").slice(0, 12),
    orders: bookings.filter(item => item.source === "pos").slice(0, 12),
    wallet
  };
});

const closeSharedExpenseDay = sharedExpenseClosing({db, FieldValue, HttpsError, requireLiveAdmin, businessDateParts, isValidDateKey, aggregateScoped, AggregateField, cleanDoc});
export const closeBusinessDay = onCall(adminOptions, async request => {
  if (request.data?.branchId === "all") return closeSharedExpenseDay(request);
  await requireLiveStaff(request);
  const access = permissionsFor(request);
  if (request.auth.token.role !== "admin" && !(access.has("revenue") && access.has("expenses"))) throw new HttpsError("permission-denied", "إغلاق اليوم يحتاج صلاحية الإيرادات والمصروفات");
  const branch = await readBranch(request.data?.branchId);
  requireBranchAccess(request, branch.id);
  const businessDate = sanitizeText(request.data?.businessDate || businessDateParts().dateKey, 10);
  const actualCash = cashAmount(request.data?.actualCash, "الرصيد الفعلي");
  const reason = sanitizeText(request.data?.reason, 300);
  const idempotencyKey = sanitizeText(request.data?.idempotencyKey, 100);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(businessDate) || businessDate > businessDateParts().dateKey || !/^[A-Za-z0-9_-]{16,100}$/.test(idempotencyKey)) throw new HttpsError("invalid-argument", "بيانات إغلاق اليوم غير صحيحة");
  const stateRef = db.doc(`cashShiftState/${branch.id}`);
  const closingRef = db.doc(`dailyClosings/${branch.id}_${businessDate}`);
  const [stateBeforeAggregation, priorClosing] = await db.getAll(stateRef, closingRef);
  if (priorClosing.exists) return { ok: true, idempotent: true, closing: cleanDoc(priorClosing) };
  if(stateBeforeAggregation.data()?.pendingHandoverId)throw new HttpsError("failed-precondition","احسم تسليم العهدة قبل إغلاق اليوم");
  if (stateBeforeAggregation.data()?.openShiftId) throw new HttpsError("failed-precondition", "أغلق وردية الكاش أولًا");
  const scoped = [branch.id];
  const [gross, net, refunds, cashNet, expenses, shifts, orderCount, refundCount] = await Promise.all([
    aggregateScoped("revenueLedger", scoped, query => query.where("dateKey", "==", businessDate).where("type", "==", "payment"), { amount: AggregateField.sum("amount") }),
    aggregateScoped("revenueLedger", scoped, query => query.where("dateKey", "==", businessDate), { amount: AggregateField.sum("amount") }),
    aggregateScoped("revenueLedger", scoped, query => query.where("dateKey", "==", businessDate).where("type", "==", "refund"), { amount: AggregateField.sum("amount") }),
    aggregateScoped("revenueLedger", scoped, query => query.where("dateKey", "==", businessDate).where("paymentMethod", "==", "cash"), { amount: AggregateField.sum("amount") }),
    aggregateScoped("expenses", scoped, query => query.where("dateKey", "==", businessDate), { amount: AggregateField.sum("amount") }),
    sumCashShifts(scoped, businessDate),
    aggregateScoped("bookings", scoped, query => query.where("bookingDate", "==", businessDate).where("source", "==", "pos")),
    aggregateScoped("revenueLedger", scoped, query => query.where("dateKey", "==", businessDate).where("type", "==", "refund"))
  ]);
  const expectedCash = calculateExpectedCash(shifts);
  const variance = Math.round((actualCash - expectedCash) * 100) / 100;
  if (variance !== 0 && !reason) throw new HttpsError("invalid-argument", "سبب فرق الدرج مطلوب");
  return db.runTransaction(async transaction => {
    const [existing, state] = await transaction.getAll(closingRef, stateRef);
    if (existing.exists) return { ok: true, idempotent: true, closing: cleanDoc(existing) };
    if(state.data()?.pendingHandoverId)throw new HttpsError("failed-precondition","احسم تسليم العهدة قبل إغلاق اليوم");
    if (state.data()?.openShiftId) throw new HttpsError("failed-precondition", "أغلق وردية الكاش أولًا");
    // Any open/close cycle while aggregates load invalidates the snapshot.
    // Reject and let an explicit retry re-aggregate; never close stale cash totals.
    if (state.exists !== stateBeforeAggregation.exists || state.exists && !state.updateTime.isEqual(stateBeforeAggregation.updateTime)) throw new HttpsError("aborted", "تغيرت ورديات الفرع أثناء إعداد التقرير؛ أعد الإغلاق للحصول على أرقام حديثة");
    const now = FieldValue.serverTimestamp();
    const record = { branchId: branch.id, businessDate, grossSales: gross.amount, netSales: net.amount, cashSales: cashNet.amount, otherPayments: net.amount - cashNet.amount, expenses: expenses.amount, refunds: Math.abs(refunds.amount), cashIn: shifts.cashIn || 0, cashOut: shifts.cashOut || 0, expectedCash, actualCash, variance, ordersCount: orderCount.count, refundCount: refundCount.count, reason: reason || null, status: "CLOSED", closedBy: request.auth.uid, closedByName: request.auth.token.name || request.auth.token.email || request.auth.uid, closedAt: now, createdAt: now };
    transaction.create(closingRef, record);
    transaction.set(db.collection("activityLogs").doc(), { ...auditActor(request), action: "close-business-day", targetType: "dailyClosing", targetId: closingRef.id, branchId: branch.id, businessDate, expectedCash, actualCash, variance, reason: reason || null, actorUid: request.auth.uid, requestId: idempotencyKey, createdAt: now });
    return { ok: true, closingId: closingRef.id, closing: { id: closingRef.id, ...record, closedAt: new Date().toISOString() } };
  });
});

// Report snapshots deliberately contain aggregates only. Daily money is from
// revenueLedger and expenses, the same canonical collections used by Dashboard.
async function generateDailyReport(branchId, dateKey, actorUid = "scheduler", rebuild = false) {
  const period = reportPeriod("daily", dateKey);
  if (dateKey >= cairoDateKey()) throw new HttpsError("failed-precondition", "التقرير اليومي النهائي متاح بعد انتهاء يوم القاهرة");
  const ref = db.doc(`businessReports/${reportId("daily", branchId, dateKey)}`);
  if (!rebuild) { const existing = await ref.get(); if (existing.exists) return cleanDoc(existing); }
  const scope = [branchId];
  const revenue = (configure, fields = { amount: AggregateField.sum("amount") }) => aggregateScoped("revenueLedger", scope, query => configure(query.where("dateKey", "==", dateKey)), fields);
  const bookingCount = status => aggregateScoped("bookings", scope, query => {
    const dated = query.where("bookingDate", "==", dateKey);
    return status ? dated.where("status", "==", status) : dated;
  });
  const [net, gross, refunds, cash, card, voda, insta, other, expenses, advances, bookings, completed, cancelled, noShow, shifts, attendance, monthToDate] = await Promise.all([
    revenue(query => query), revenue(query => query.where("type", "==", "payment")), revenue(query => query.where("type", "==", "refund")),
    ...["cash", "card", "vodafone_cash", "instapay", "other"].map(method => revenue(query => query.where("paymentMethod", "==", method))),
    aggregateScoped("expenses", scope, query => query.where("dateKey", "==", dateKey), { amount: AggregateField.sum("amount") }),
    aggregateScoped("cashMovements", scope, query => query.where("businessDate", "==", dateKey).where("category", "==", "advance"), { amount: AggregateField.sum("amount") }),
    bookingCount(), bookingCount("completed"), bookingCount("cancelled"), bookingCount("no_show"),
    aggregateScoped("cashShifts", scope, query => query.where("businessDate", "==", dateKey), { cashIn: AggregateField.sum("cashIn"), cashOut: AggregateField.sum("cashOut") }),
    aggregateScoped("attendanceDays", scope, query => query.where("dateKey", "==", dateKey)),
    aggregateScoped("revenueLedger", scope, query => query.where("dateKey", ">=", `${dateKey.slice(0, 7)}-01`).where("dateKey", "<=", dateKey), { amount: AggregateField.sum("amount") })
  ]);
  const totals = { grossRevenue: gross.amount, netRevenue: net.amount, refunds: Math.abs(refunds.amount), cash: cash.amount, card: card.amount, transfer: voda.amount + insta.amount, other: other.amount, wallet: null, expenses: expenses.amount, advances: advances.amount, cashIn: shifts.cashIn, cashOut: shifts.cashOut, transactions: gross.count, bookings: bookings.count, completed: completed.count, cancelled: cancelled.count, noShow: noShow.count, averageTicket: gross.count ? gross.amount / gross.count : 0 };
  const branch = await readBranch(branchId);
  const targetAmount = branch.monthlyRevenueTargets?.[dateKey.slice(0, 7)]?.targetAmount;
  const target = targetAmount == null ? null : { amount: Number(targetAmount), actual: monthToDate.amount, remaining: Math.max(0, Number(targetAmount) - monthToDate.amount), percent: Number(targetAmount) > 0 ? Math.round(monthToDate.amount / Number(targetAmount) * 100) : 0 };
  const details=await readDetailedDay(db,branchId,dateKey);
  if(details.available&&Math.abs(details.ledgerNet-totals.netRevenue)>.011){details.available=false;details.reason="source_changed";}
  const record = { type: "daily", branchId, branchName: branch.nameAr || branchId, periodKey: dateKey, periodStart: period.start, periodEnd: period.end, totals, details, attendance: { checkedIn: attendance.count }, target, sourceVersion: 2, generatedBy: actorUid, generatedAt: FieldValue.serverTimestamp() };
  await db.runTransaction(async transaction => {
    const before = await transaction.get(ref);
    if (before.exists && !rebuild) return;
    transaction.set(ref, { ...record, createdAt: before.data()?.createdAt || FieldValue.serverTimestamp() });
    if (rebuild) transaction.set(db.collection("activityLogs").doc(), { action: "report-rebuilt", actorUid, actorRole: "admin", branchId, entityType: "businessReport", entityId: ref.id, createdAt: FieldValue.serverTimestamp() });
  });
  return cleanDoc(await ref.get());
}

async function generatePeriodReport(type, branchId, key, actorUid = "scheduler", rebuild = false) {
  const period = reportPeriod(type, key);
  if (period.end >= cairoDateKey()) throw new HttpsError("failed-precondition", "الفترة لم تنته بعد بتوقيت القاهرة");
  const ref = db.doc(`businessReports/${reportId(type, branchId, key)}`);
  if (!rebuild) { const existing = await ref.get(); if (existing.exists) return cleanDoc(existing); }
  const dates = periodDays(period);
  const dailyRefs = dates.map(date => db.doc(`businessReports/${reportId("daily", branchId, date)}`));
  const [snapshots, branch] = await Promise.all([db.getAll(...dailyRefs), readBranch(branchId)]);
  const daily = snapshots.map(snapshot => snapshot.data());
  const missing = dates.filter((_, index) => !daily[index]);
  if (rebuild && missing.length) {
    throw new HttpsError("failed-precondition", `أنشئ التقارير اليومية الناقصة أولًا: ${missing.slice(0, 5).join("، ")}`);
  }
  const failedDates = [];
  for (let offset = 0; offset < missing.length; offset += 3) {
    const batch = missing.slice(offset, offset + 3);
    const results = await Promise.allSettled(batch.map(date => generateDailyReport(branchId, date, actorUid)));
    results.forEach((result, index) => {
      const date = batch[index];
      if (result.status === "fulfilled") daily[dates.indexOf(date)] = result.value;
      else failedDates.push(date);
    });
  }
  if (failedDates.length) {
    throw new HttpsError("failed-precondition", "تعذر إنشاء بعض التقارير اليومية", { failedDates });
  }
  const amount = type === "monthly" ? branch.monthlyRevenueTargets?.[key]?.targetAmount ?? null : null;
  const rollup = rollupDaily(daily, period, amount);
  const details=rollupDetails(daily);
  if(type==="monthly"&&details.available&&details.workers.length){
    const ids=details.workers.map(worker=>worker.id).filter(id=>typeof id==='string'&&!id.includes('/')&&id!=='.'&&id!=='..');
    const people=new Map();for(let i=0;i<ids.length;i+=50)for(const doc of await db.getAll(...ids.slice(i,i+50).map(id=>db.doc('staff/'+id))))if(doc.exists)people.set(doc.id,doc.data());
    for(const worker of details.workers){const amount=people.get(worker.id)?.monthlyTargets?.[key]?.[branchId]?.targetAmount;worker.targetAmount=typeof amount==='number'&&Number.isFinite(amount)&&amount>=0?amount:null;}
  }
  const record = { type, branchId, branchName: branch.nameAr || branchId, periodKey: key, periodStart: period.start, periodEnd: period.end, ...rollup, details, sourceVersion: 2, generatedBy: actorUid, generatedAt: FieldValue.serverTimestamp() };
  await db.runTransaction(async transaction => {
    const before = await transaction.get(ref);
    if (before.exists && !rebuild) return;
    transaction.set(ref, { ...record, createdAt: before.data()?.createdAt || FieldValue.serverTimestamp() });
    if (rebuild) transaction.set(db.collection("activityLogs").doc(), { action: "report-rebuilt", actorUid, actorRole: "admin", branchId, entityType: "businessReport", entityId: ref.id, createdAt: FieldValue.serverTimestamp() });
  });
  return cleanDoc(await ref.get());
}

function reportAccess(request, branchId, type) {
  const role = requireRole(request);
  if (role === "worker" || (role !== "admin" && !["manager", "cashier"].includes(role))) throw new HttpsError("permission-denied", "لا تملك صلاحية التقارير");
  if (role === "cashier") {
    if (!hasPermission(request, "pos")) throw new HttpsError("permission-denied", "لا تملك صلاحية التقارير");
    if (!["talkha", "mashaya"].includes(branchId) || branchId !== branchesFor(request)[0]) {
      throw new HttpsError("permission-denied", "تقارير الكاشير متاحة لفرعه فقط");
    }
  }
  if (role === "manager" && !hasPermission(request, type === "shift" ? "pos" : "revenue")) throw new HttpsError("permission-denied", "لا تملك صلاحية التقارير");
  requireBranchAccess(request, branchId);
}

export const getBusinessReport = onCall(adminOptions, async request => {
  await requireLiveStaff(request);
  const type = sanitizeText(request.data?.type, 10);
  const branchId = sanitizeText(request.data?.branchId, 40).toLowerCase();
  if (type === "shift") {
    const id = sanitizeText(request.data?.shiftId, 100);
    if (!/^shift_[a-f0-9]{32}$/.test(id)) throw new HttpsError("invalid-argument", "معرف الوردية غير صالح");
    const snapshot = await db.doc(`cashShifts/${id}`).get();
    if (!snapshot.exists || !snapshot.data()?.branchId) throw new HttpsError("not-found", "تقرير الوردية غير موجود");
    reportAccess(request, snapshot.data().branchId, type);
    if (request.auth.token.role === "cashier" && snapshot.data().cashierUid !== request.auth.uid) throw new HttpsError("permission-denied", "هذه وردية حساب آخر");
    if (!snapshot.data().report) throw new HttpsError("not-found", "لا يوجد تقرير محفوظ لهذه الوردية");
    return { report: snapshot.data().report };
  }
  const key = sanitizeText(request.data?.periodKey, 10);
  try { reportPeriod(type, key); } catch { throw new HttpsError("invalid-argument", "الفترة غير صحيحة"); }
  const ids = branchId === "all" && request.auth?.token?.role === "admin" ? ["talkha", "mashaya"] : [branchId];
  const snapshots = await Promise.all(ids.map(async id => {
    reportAccess(request, id, type);
    const snapshot = await db.doc(`businessReports/${reportId(type, id, key)}`).get();
    if (snapshot.exists && snapshot.data()?.branchId !== id) {
      if (request.auth.token.role !== "admin") throw new HttpsError("permission-denied", "التقرير بلا ملكية فرع مؤكدة");
      return null;
    }
    return snapshot;
  }));
  const reports = snapshots.filter(snapshot => snapshot?.exists).map(cleanDoc);
  const missingBranches = ids.filter((id, index) => !snapshots[index]?.exists);
  let combined = ids.length > 1 && !missingBranches.length ? {
    type, branchId: "all", branchName: "كل الفروع", periodStart: reports[0].periodStart, periodEnd: reports[0].periodEnd,
    totals: Object.fromEntries(Object.keys(reports[0].totals).filter(field => field !== "averageTicket" && reports.every(report => typeof report.totals?.[field] === "number")).map(field => [field, reports.reduce((sum, report) => sum + report.totals[field], 0)])),
    target: reports.every(report => report.target) ? { amount: reports.reduce((sum, report) => sum + report.target.amount, 0), actual: reports.reduce((sum, report) => sum + report.target.actual, 0) } : null
  } : null;
  if (combined) {
    combined.totals.averageTicket = combined.totals.transactions ? combined.totals.grossRevenue / combined.totals.transactions : 0;
    if (combined.target) { combined.target.remaining = Math.max(0, combined.target.amount - combined.target.actual); combined.target.percent = combined.target.amount > 0 ? Math.round(combined.target.actual / combined.target.amount * 100) : 0; }
  }
  const financialClosing = type === "daily" && branchId === "all" && request.auth.token.role === "admin" ? await consolidatedDayClosing(db, key, cleanDoc) : null;
  if (financialClosing?.status === "FINAL") combined = {
    type:"daily", branchId:"all", branchName:"كل الفروع والمصروفات المشتركة", status:"FINAL", closingContract:"shared-expenses-v1",
    periodStart:key, periodEnd:key, generatedAt:financialClosing.sharedClosing.closedAt,
    totals:{grossRevenue:financialClosing.grossSales, netRevenue:financialClosing.netSales,
      cash:financialClosing.cashSales, refunds:financialClosing.refunds, expenses:financialClosing.expenses,
      sharedExpenses:financialClosing.sharedExpenses, netProfit:financialClosing.netProfit,
      cashIn:financialClosing.cashIn, cashOut:financialClosing.cashOut}
  };
  return { reports, combined, missingBranches, ...(financialClosing ? { financialClosing } : {}) };
});

export const rebuildBusinessReport = onCall(adminOptions, async request => {
  await requireLiveStaff(request);
  requireRole(request, ["admin"]);
  const branchId = sanitizeText(request.data?.branchId, 40).toLowerCase();
  const type = sanitizeText(request.data?.type, 10);
  const key = sanitizeText(request.data?.periodKey, 10);
  if (!["talkha", "mashaya"].includes(branchId) || !["daily", "weekly", "monthly"].includes(type)) throw new HttpsError("invalid-argument", "حدد فرعًا ونوع تقرير صحيحين");
  try { reportPeriod(type, key); } catch { throw new HttpsError("invalid-argument", "الفترة غير صحيحة"); }
  const report = type === "daily" ? await generateDailyReport(branchId, key, request.auth.uid, true) : await generatePeriodReport(type, branchId, key, request.auth.uid, true);
  return { report };
});

export const scheduledBusinessReports = onSchedule({
  schedule: "10 2 * * *", timeZone: "Africa/Cairo", region, memory: "512MiB", maxInstances: 1, timeoutSeconds: 540
}, async () => {
  const today = cairoDateKey();
  const yesterday = addDays(today, -1);
  const previousWeek = addDays(weekStart(today), -7);
  const previousMonth = addDays(`${today.slice(0, 7)}-01`, -1).slice(0, 7);
  for (const branchId of ["talkha", "mashaya"]) {
    const attempt = async (type, key, work) => {
      try { await work(); }
      catch (error) {
        const failedDates = error.details?.failedDates || (type === "daily" ? [key] : []);
        const entityId = reportId(type, branchId, key);
        const code = error.code || "internal";
        console.error("scheduledBusinessReports", { branchId, type, key, code, failedDates });
        try {
          await db.doc(`activityLogs/report_failed_${entityId}`).set({
            action: "report-generation-failed", actorUid: "scheduler", actorName: "التقارير التلقائية",
            branchId, entityType: "businessReport", entityId, failedDates, code,
            createdAt: FieldValue.serverTimestamp()
          });
        } catch (auditError) {
          console.error("scheduledBusinessReports audit", { entityId, code: auditError.code || "internal" });
        }
      }
    };
    await attempt("daily", yesterday, () => generateDailyReport(branchId, yesterday));
    await attempt("weekly", previousWeek, () => generatePeriodReport("weekly", branchId, previousWeek));
    await attempt("monthly", previousMonth, () => generatePeriodReport("monthly", branchId, previousMonth));
  }
});

export const getAuditEvents = onCall(adminOptions, async request => {
  await requireLiveStaff(request);
  requireRole(request, ["admin"]);
  const limit = Math.max(1, Math.min(100, Number(request.data?.limit || 50)));
  const cursor = sanitizeText(request.data?.cursor, 100);
  const filter = {
    branchId: sanitizeText(request.data?.branchId, 40), actorUid: sanitizeText(request.data?.actorUid, 128),
    role: sanitizeText(request.data?.role, 30), action: sanitizeText(request.data?.action, 80),
    entityType: sanitizeText(request.data?.entityType, 50), date: sanitizeText(request.data?.date, 10)
  };
  if (filter.branchId && !["talkha", "mashaya", "all"].includes(filter.branchId)) throw new HttpsError("invalid-argument", "الفرع غير صحيح");
  if (filter.date && !isValidDateKey(filter.date)) throw new HttpsError("invalid-argument", "التاريخ غير صحيح");
  let query = db.collection("activityLogs").orderBy("createdAt", "desc");
  if (filter.branchId && filter.branchId !== "all") query = db.collection("activityLogs").where("branchId", "==", filter.branchId).orderBy("createdAt", "desc");
  if (cursor) {
    const prior = await db.doc(`activityLogs/${cursor}`).get();
    if (!prior.exists) throw new HttpsError("invalid-argument", "صفحة السجل غير موجودة");
    query = query.startAfter(prior);
  }
  const page = await query.limit(limit).get();
  const matches = page.docs.map(cleanDoc).filter(item => {
    const actor = item.actorUid || item.userId || "";
    const entity = item.entityType || item.targetType || item.collection || "";
    return (!filter.actorUid || actor === filter.actorUid) && (!filter.role || item.actorRole === filter.role) && (!filter.action || item.action === filter.action) && (!filter.entityType || entity === filter.entityType) && (!filter.date || cairoDateKey(new Date(item.createdAt)) === filter.date);
  });
  return { items: matches, nextCursor: page.size === limit ? page.docs.at(-1).id : null, scanned: page.size };
});

const staffPasswordAuth = {
  getUser: async (...args) => (await import('firebase-admin/auth')).getAuth().getUser(...args),
  updateUser: async (...args) => (await import('firebase-admin/auth')).getAuth().updateUser(...args),
  revokeRefreshTokens: async (...args) => (await import('firebase-admin/auth')).getAuth().revokeRefreshTokens(...args),
  setCustomUserClaims: async (...args) => (await import('firebase-admin/auth')).getAuth().setCustomUserClaims(...args),
};
const recordPasswordChangeHandler = createStaffPasswordChangeHandler({
  db, auth: staffPasswordAuth, FieldValue, HttpsError, requireRole, isRecentAuthentication,
  rateLimit: enforceStaffRateLimit, requireAppCheck: enforcePublicAppCheck,
});
export const recordPasswordChange = onCall(adminOptions, recordPasswordChangeHandler);
// Coordinate every expense aggregate mutation with its existing closing guard.
// Physical guards are branch-wide; shared accounting guards are date-specific.
async function expenseGuardsInTransaction(transaction, scopes) {
  const closingRefs = new Map(), guardRefs = new Map();
  for (const { branchId, dateKey } of scopes) {
    if (!["talkha", "mashaya", "all"].includes(branchId) || !isValidDateKey(dateKey))
      throw new HttpsError("failed-precondition", "هوية المصروف المالية غير صالحة؛ يلزم مراجعة الإدارة");
    const closing = db.doc(`dailyClosings/${branchId}_${dateKey}`);
    const guard = financialDayRef(db, branchId, dateKey);
    closingRefs.set(closing.path, closing);
    guardRefs.set(guard.path, guard);
  }
  const snapshots = await transaction.getAll(...closingRefs.values(), ...guardRefs.values());
  if (snapshots.some(snapshot => closingRefs.has(snapshot.ref.path) && snapshot.exists ||
      guardRefs.has(snapshot.ref.path) && (snapshot.data()?.status === "CLOSING" ||
        snapshot.ref.path.startsWith("settings/") && snapshot.data()?.status === "CLOSED")))
    throw new HttpsError("failed-precondition", "اليوم المالي مغلق أو يجري إقفاله؛ لا يمكن تغيير المصروف");
  return [...guardRefs.values()];
}

function writeExpenseGuards(transaction, guards, now) {
  for (const guard of guards)
    transaction.set(guard, { financialPostingVersion: FieldValue.increment(1), updatedAt: now }, { merge: true });
}

export const recordExpense = onCall(adminOptions, async request => {
  await requireLiveStaff(request);
  requirePermission(request, "expenses");
  let input;
  try { input = normalizeExpenseInput(request.data, { defaultDate: businessDateParts().dateKey, categories: EXPENSE_CATEGORIES }); }
  catch (error) {
    const messages = { INVALID_EXPENSE_AMOUNT: "قيمة المصروف يجب أن تكون أكبر من صفر", INVALID_EXPENSE_CATEGORY: "اختر تصنيفًا صحيحًا", INVALID_EXPENSE_DESCRIPTION: "اكتب بيان المصروف", INVALID_EXPENSE_BRANCH: "اختر فرعًا صحيحًا", INVALID_EXPENSE_DATE: "تاريخ المصروف غير صحيح", INVALID_STOCK_QUANTITY: "كمية المخزون غير صحيحة", INVALID_PAYMENT_METHOD: "طريقة الدفع غير صحيحة", INVALID_IDEMPOTENCY_KEY: "تعذر تأمين العملية؛ حدّث الصفحة وحاول مرة أخرى" };
    throw new HttpsError("invalid-argument", messages[error.message] || "بيانات المصروف غير صحيحة");
  }
  requireBranchAccess(request, input.branchId);
  if (input.dateKey > businessDateParts().dateKey) throw new HttpsError("invalid-argument", "لا يمكن تسجيل مصروف بتاريخ مستقبلي");
  const expenseRef = input.idempotencyKey ? db.doc(`expenses/expense_${hash(`${request.auth.uid}|${input.idempotencyKey}`)}`) : db.collection("expenses").doc();
  const inventoryRef = input.inventoryItemId ? db.doc(`inventoryItems/${input.inventoryItemId}`) : null;
  const activityRef = db.collection("activityLogs").doc();
  const settings = await readSettings();
  return db.runTransaction(async transaction => {
    const existingExpense = await transaction.get(expenseRef);
    if (existingExpense.exists) {
      if (existingExpense.data().createdBy !== request.auth.uid) throw new HttpsError("already-exists", "تعذر تأمين العملية؛ استخدم محاولة جديدة");
      return { ok: true, id: expenseRef.id, idempotent: true };
    }
    const inventorySnapshot = inventoryRef ? await transaction.get(inventoryRef) : null;
    if (inventoryRef && !inventorySnapshot.exists) throw new HttpsError("not-found", "صنف المخزون غير موجود");
    if (inventorySnapshot?.exists && inventorySnapshot.data().branchId !== input.branchId) throw new HttpsError("failed-precondition", "صنف المخزون تابع لفرع آخر");
    const closing = await transaction.get(db.doc(`dailyClosings/${input.branchId}_${input.dateKey}`));
    if (closing.exists) throw new HttpsError("failed-precondition", "تم إغلاق يوم الفرع؛ لا يمكن تسجيل مصروف عليه");
    const activeShift = await ledgerShiftInTransaction(transaction, input.branchId, input.paymentMethod === "cash" && settings.cashDrawerEnabled === true, request);
    const cashShiftRef = input.paymentMethod === "cash" && activeShift ? activeShift.ref : null;
    const cashShift = cashShiftRef ? activeShift.snapshot : null;
    const now = FieldValue.serverTimestamp();
    transaction.create(expenseRef, { ...input, ...(activeShift ? { shiftId: activeShift.ref.id } : {}), idempotencyKey: null, inventoryItemId: inventoryRef ? input.inventoryItemId : null, inventoryCategory: inventorySnapshot?.data()?.category || null, stockQuantity: inventoryRef ? input.stockQuantity : 0, cashMovementId: cashShiftRef ? `expense_${expenseRef.id}` : null, createdAt: now, createdBy: request.auth.uid, createdByEmail: request.auth.token.email || "", createdByName: request.auth.token.name || request.auth.token.email || request.auth.uid });
    if (inventorySnapshot?.exists && input.stockQuantity > 0) {
      const oldQuantity = Math.max(0, Number(inventorySnapshot.data().stockQty || 0));
      const oldCost = Math.max(0, Number(inventorySnapshot.data().costPrice || 0));
      const weightedCost = (oldQuantity * oldCost + input.amount) / (oldQuantity + input.stockQuantity);
      transaction.update(inventoryRef, { stockQty: FieldValue.increment(input.stockQuantity), costPrice: Math.round(weightedCost * 100) / 100, updatedAt: now });
      transaction.create(db.doc(`stockMovements/purchase_${expenseRef.id}`), { inventoryItemId: input.inventoryItemId, branchId: input.branchId, expenseId: expenseRef.id, quantity: input.stockQuantity, amount: input.amount, type: "purchase", dateKey: input.dateKey, createdAt: now, createdBy: request.auth.uid });
    }
    if (cashShiftRef && cashShift) {
      const nextShift = { ...cashShift.data(), cashOut: Number(cashShift.data().cashOut || 0) + input.amount };
      transaction.update(cashShiftRef, { cashOut: FieldValue.increment(input.amount), expectedCash: calculateExpectedCash(nextShift), updatedAt: now });
      transaction.create(db.doc(`cashMovements/expense_${expenseRef.id}`), { type: "CASH_OUT", amount: input.amount, reason: input.description, category: input.category, expenseId: expenseRef.id, branchId: input.branchId, shiftId: cashShiftRef.id, businessDate: input.dateKey, actorUid: request.auth.uid, createdAt: now });
    }
    // ledgerShiftInTransaction already read this physical coordination record.
    writeExpenseGuards(transaction, [financialDayRef(db, input.branchId, input.dateKey)], now);
    transaction.set(activityRef, { ...auditActor(request), action: input.kind === "purchase" ? "record-purchase" : "record-expense", collection: "expenses", entityId: expenseRef.id, branchId: input.branchId, amount: input.amount, userId: request.auth.uid, userEmail: request.auth.token.email || "", createdAt: now });
    return { ok: true, id: expenseRef.id };
  });
});

export const updateExpense = onCall(adminOptions, async request => {
  await requireLiveStaff(request);
  requirePermission(request, "expenses");
  const id = sanitizeText(request.data?.id, 100);
  if (!id) throw new HttpsError("invalid-argument", "المصروف المطلوب تعديله غير محدد");
  let input;
  try { input = normalizeExpenseInput(request.data, { defaultDate: businessDateParts().dateKey, categories: EXPENSE_CATEGORIES }); }
  catch { throw new HttpsError("invalid-argument", "راجع قيمة المصروف والبيان والتاريخ والفرع وطريقة الدفع"); }
  requireBranchAccess(request, input.branchId);
  if (input.dateKey > businessDateParts().dateKey) throw new HttpsError("invalid-argument", "لا يمكن تسجيل مصروف بتاريخ مستقبلي");
  const expenseRef = db.doc(`expenses/${id}`);
  const activityRef = db.collection("activityLogs").doc();
  return db.runTransaction(async transaction => {
    const snapshot = await transaction.get(expenseRef);
    if (!snapshot.exists) throw new HttpsError("not-found", "المصروف غير موجود");
    const before = snapshot.data();
    requireBranchAccess(request, before.branchId);
    if (before.payrollPaymentId) throw new HttpsError("failed-precondition", "مصروف الراتب يُعدّل من عملية صرف الراتب المرتبطة به");
    if (before.cashMovementId) throw new HttpsError("failed-precondition", "المصروف مرتبط بدرج الكاش؛ سجّل حركة عكسية ثم مصروفًا جديدًا بدل التعديل");
    const financialGuards = await expenseGuardsInTransaction(transaction, [before, input]);
    const oldRef = before.inventoryItemId ? db.doc(`inventoryItems/${before.inventoryItemId}`) : null;
    const newRef = input.inventoryItemId ? db.doc(`inventoryItems/${input.inventoryItemId}`) : null;
    const refs = [...new Map([oldRef, newRef].filter(Boolean).map(ref => [ref.path, ref])).values()];
    const inventorySnapshots = refs.length ? await transaction.getAll(...refs) : [];
    const inventoryByPath = new Map(inventorySnapshots.map(item => [item.ref.path, item]));
    if (newRef && !inventoryByPath.get(newRef.path)?.exists) throw new HttpsError("not-found", "صنف المخزون غير موجود");
    if (newRef && inventoryByPath.get(newRef.path).data().branchId !== input.branchId) throw new HttpsError("failed-precondition", "صنف المخزون تابع لفرع آخر");
    const now = FieldValue.serverTimestamp();
    writeExpenseGuards(transaction, financialGuards, now);
    for (const ref of refs) {
      const item = inventoryByPath.get(ref.path);
      if (!item?.exists) continue;
      const oldQty = oldRef?.path === ref.path ? Math.max(0, Number(before.stockQuantity || 0)) : 0;
      const newQty = newRef?.path === ref.path ? input.stockQuantity : 0;
      const currentQty = Math.max(0, Number(item.data().stockQty || 0));
      const nextQty = currentQty - oldQty + newQty;
      if (nextQty < 0) throw new HttpsError("failed-precondition", "لا يمكن تعديل الكمية بعد بيع جزء من المخزون؛ احذف العملية وأعد تسجيلها بعد مراجعة الرصيد");
      const currentAsset = currentQty * Math.max(0, Number(item.data().costPrice || 0));
      const nextAsset = Math.max(0, currentAsset - (oldQty ? Number(before.amount || 0) : 0) + (newQty ? input.amount : 0));
      transaction.update(ref, { stockQty: nextQty, ...(nextQty > 0 ? { costPrice: Math.round(nextAsset / nextQty * 100) / 100 } : {}), updatedAt: now });
    }
    transaction.set(expenseRef, { ...input, idempotencyKey: null, inventoryItemId: newRef ? input.inventoryItemId : null, inventoryCategory: newRef ? inventoryByPath.get(newRef.path).data().category || null : null, stockQuantity: newRef ? input.stockQuantity : 0, updatedAt: now, updatedBy: request.auth.uid, updatedByEmail: request.auth.token.email || "" }, { merge: true });
    transaction.delete(db.doc(`stockMovements/purchase_${id}`));
    if (newRef && input.stockQuantity > 0) transaction.set(db.doc(`stockMovements/purchase_${id}`), { inventoryItemId: input.inventoryItemId, branchId: input.branchId, expenseId: id, quantity: input.stockQuantity, amount: input.amount, type: "purchase", dateKey: input.dateKey, updatedAt: now, createdBy: before.createdBy || request.auth.uid });
    transaction.set(activityRef, { ...auditActor(request), action: "update-expense", collection: "expenses", entityId: id, branchId: input.branchId, before: { amount: before.amount || 0, category: before.category || "other", branchId: before.branchId || "" }, after: { amount: input.amount, category: input.category, branchId: input.branchId }, userId: request.auth.uid, userEmail: request.auth.token.email || "", createdAt: now });
    return { ok: true, id };
  });
});

const createPosOrderHandler = async request => {
  await requireLiveStaff(request);
  requirePermission(request, "pos");
  const operationStarted = Date.now();
  await enforceRateLimit(request, "pos_finalize", 120, 15 * 60 * 1000, request.auth.uid);
  const idempotencyKey = sanitizeText(request.data?.idempotencyKey, 100);
  if (!/^[A-Za-z0-9_-]{16,100}$/.test(idempotencyKey)) throw new HttpsError("invalid-argument", "تعذر تأمين الطلب؛ حدّث الصفحة وحاول مرة أخرى");
  const branch = await readBranch(request.data?.branchId);
  requireBranchAccess(request, branch.id);
  // OFFLINE_POS_BEGIN: validate immutable retry before catalog checks.
  const offlineProtocol = offlinePosProtocol({HttpsError});
  const offlineOrder = offlineProtocol.parse(request.data);
  if (offlineOrder) {
    const prior = await db.doc(`posOrderGuards/${hash(`${request.auth.uid}|${idempotencyKey}`)}`).get();
    if (prior.exists) {
      offlineProtocol.match(offlineOrder, prior.data());
      const receipt = await db.doc(`bookings/${sanitizeText(prior.data().bookingCode,100)}`).get();
      return {ok:true,bookingCode:prior.data().bookingCode,total:prior.data().total,paymentStatus:prior.data().paymentStatus,idempotent:true,receipt:receipt.exists?cleanDoc(receipt):null};
    }
  }
  // OFFLINE_POS_END

  const customer = {
    firstName: sanitizeText(request.data?.customer?.firstName, 50),
    lastName: sanitizeText(request.data?.customer?.lastName, 50),
    phone: ""
  };
  try { customer.phone = normalizePhone(request.data?.customer?.phone); }
  catch { throw new HttpsError("invalid-argument", "رقم هاتف العميل غير صحيح"); }
  if (!customer.firstName) throw new HttpsError("invalid-argument", "اكتب اسم العميل");
  let customerIntake;
  try { customerIntake=parsePosCustomerIntake(request.data?.customer?.intake); }
  catch(error) { throw new HttpsError("invalid-argument",error.message); }
  const rawLines = Array.isArray(request.data?.items) ? request.data.items.slice(0, 40) : [];
  if (!rawLines.length || rawLines.some(line => !sanitizeText(line?.id, 100) || !["service", "package", "offer", "product", "inventory", "drink"].includes(sanitizeText(line?.kind, 20)))) throw new HttpsError("invalid-argument", "عناصر الشيك غير صحيحة");
  const catalogLines = rawLines.filter(line => !["inventory", "drink"].includes(line.kind));
  const inventoryLines = rawLines.filter(line => line.kind === "inventory");
  const drinkLines = rawLines.filter(line => line.kind === "drink");
  if (new Set(inventoryLines.map(line => sanitizeText(line.id, 100))).size !== inventoryLines.length) throw new HttpsError("invalid-argument", "لا تكرر نفس صنف المخزون في الطلب");
  if (new Set(drinkLines.map(line => sanitizeText(line.id, 100))).size !== drinkLines.length) throw new HttpsError("invalid-argument", "لا تكرر نفس المشروب في الطلب");
  let catalogItems = [];
  if (catalogLines.length) {
    try { catalogItems = await fetchPricedItems(catalogLines, branch.id); }
    catch (error) { throw new HttpsError("failed-precondition", error.message); }
  }
  const legacyStaffId = sanitizeText(request.data?.staffId || "none", 100);
  const requestedWorkerIds = [...new Set(rawLines.map(line => sanitizeText(line.workerId || legacyStaffId, 100)).filter(id => id && id !== "none"))];
  const staffSnapshots = requestedWorkerIds.length ? await db.getAll(...requestedWorkerIds.map(id => db.doc(`staff/${id}`))) : [];
  const workers = new Map(staffSnapshots.map(snapshot => [snapshot.id, cleanDoc(snapshot)]));
  for (const workerId of requestedWorkerIds) {
    const worker = workers.get(workerId);
    if (!worker || worker.active === false || !Array.isArray(worker.branchIds) || !worker.branchIds.includes(branch.id)) throw new HttpsError("failed-precondition", "أحد العمال غير متاح في الفرع المختار أو يحتاج تحديد فرعه من الإدارة");
  }
  const method = sanitizeText(request.data?.paymentMethod || "cash", 30);
  if (!["cash", "card", "vodafone_cash", "instapay", "other"].includes(method)) throw new HttpsError("invalid-argument", "طريقة الدفع غير صحيحة");
  const paid = request.data?.paid !== false;
  const code = bookingCode(branch.code);
  const bookingRef = db.doc(`bookings/${code}`);
  const customerRef = db.doc(`customers/${hash(customer.phone)}`);
  const ledgerRef = db.doc(`revenueLedger/payment_${code}`);
  const couponCode = sanitizeText(request.data?.couponCode, 30).toUpperCase();
  if (couponCode && !/^[A-Z0-9_-]{2,30}$/.test(couponCode)) throw new HttpsError("invalid-argument", "كود الخصم غير صحيح");
  const couponRef = couponCode ? db.doc(`coupons/${couponCode}`) : null;
  const couponUsageRef = couponCode ? db.doc(`couponUsage/${couponCode}_${hash(customer.phone)}`) : null;
  const inventoryRefs = inventoryLines.map(line => db.doc(`inventoryItems/${sanitizeText(line.id, 100)}`));
  const drinkRefs = drinkLines.map(line => db.doc(`drinks/${sanitizeText(line.id, 100)}`));
  const activityRef = db.collection("activityLogs").doc();
  const idempotencyRef = db.doc(`posOrderGuards/${hash(`${request.auth.uid}|${idempotencyKey}`)}`);
  const settings = await readSettings();
  return db.runTransaction(async transaction => {
    const { dateKey, time } = businessDateParts();
    const existingGuard = await transaction.get(idempotencyRef);
    if (existingGuard.exists) {
      if (offlineOrder) offlineProtocol.match(offlineOrder, existingGuard.data());
      const existingCode = sanitizeText(existingGuard.data().bookingCode, 100);
      const existingReceipt = existingCode ? await transaction.get(db.doc(`bookings/${existingCode}`)) : null;
      return { ok: true, bookingCode: existingCode, total: existingGuard.data().total, paymentStatus: existingGuard.data().paymentStatus, idempotent: true, receipt: existingReceipt?.exists ? cleanDoc(existingReceipt) : null };
    }
    const [couponSnapshot, couponUsageSnapshot] = couponRef ? await transaction.getAll(couponRef, couponUsageRef) : [null, null];
    const inventorySnapshots = inventoryRefs.length ? await transaction.getAll(...inventoryRefs) : [];
    const inventoryItems = inventorySnapshots.map((snapshot, index) => {
      if (!snapshot.exists || snapshot.data().active === false || snapshot.data().category === "supply") throw new HttpsError("failed-precondition", "أحد أصناف البضاعة غير متاح للبيع");
      const source = snapshot.data();
      if (source.branchId !== branch.id) throw new HttpsError("permission-denied", "صنف المخزون تابع لفرع آخر");
      const qty = Math.max(1, Math.min(100, Math.floor(Number(inventoryLines[index].qty || 1))));
      if (Number(source.stockQty || 0) < qty) throw new HttpsError("failed-precondition", `الكمية غير كافية من ${source.nameAr || "الصنف"}`);
      const unitPrice = Number(source.sellingPrice || 0);
      if (!Number.isFinite(unitPrice) || unitPrice < 0) throw new HttpsError("failed-precondition", "سعر الصنف غير صحيح");
      return { id: snapshot.id, kind: "inventory", category: source.category, nameAr: source.nameAr, nameEn: source.nameEn || source.nameAr, option: null, qty, unitPrice, lineTotal: unitPrice * qty, duration: 0, staffRequired: false, ref: snapshot.ref };
    });
    const drinkSnapshots = drinkRefs.length ? await transaction.getAll(...drinkRefs) : [];
    let drinkItems;
    try { drinkItems = priceDrinkSnapshots(drinkSnapshots, drinkLines, branch.id); }
    catch (error) {
      const messages = { DRINK_UNAVAILABLE: "أحد المشروبات غير متاح في هذا الفرع", DRINK_PRICE: "سعر أحد المشروبات غير صحيح", DRINK_OPTION: "اختيار تحضير المشروب غير صحيح" };
      throw new HttpsError("failed-precondition", messages[error.message] || "بيانات المشروب غير صحيحة");
    }
    const workerByLine = new Map(rawLines.map(line => [`${line.kind}:${line.id}`, sanitizeText(line.workerId || legacyStaffId, 100) || "none"]));
    const items = normalizeLineWorkers([...catalogItems, ...inventoryItems, ...drinkItems].map(item => {
      const workerId = item.staffRequired ? (workerByLine.get(`${item.kind}:${item.id}`) || legacyStaffId) : "none";
      const worker = workers.get(workerId);
      return { ...item, workerId, workerNameAr: worker?.nameAr || "بدون عامل", workerNameEn: worker?.nameEn || "No staff" };
    }), legacyStaffId);
    const subtotal = items.reduce((sum, item) => sum + Number(item.lineTotal || 0), 0);
    const coupon = couponSnapshot?.exists && Array.isArray(couponSnapshot.data()?.branchIds) && couponSnapshot.data().branchIds.includes(branch.id) ? couponSnapshot.data() : null;
    const couponResult = couponCode ? calculateCoupon(coupon, items, { usageCount: Number(coupon?.usageCount || 0), phoneUsageCount: Number(couponUsageSnapshot?.data()?.count || 0) }) : null;
    if (couponCode && !couponResult?.valid) throw new HttpsError("failed-precondition", "كود الخصم غير متاح لهذه الفاتورة أو الفرع");
    const manualDiscountAmount = Math.max(0, Math.min(subtotal, Number(request.data?.discountAmount || 0)));
    const rawDiscountReason = request.data?.discountReason;
    const discountReason = typeof rawDiscountReason === "string" ? sanitizeText(rawDiscountReason, 300) : "";
    const couponDiscountAmount = Math.min(subtotal - manualDiscountAmount, Number(couponResult?.discountAmount || 0));
    const discountAmount = manualDiscountAmount + couponDiscountAmount;
    const beforeWalletTotal = subtotal - discountAmount;
    const now = FieldValue.serverTimestamp();
    const publicItems = items.map(({ ref, ...item }) => item);
    const primaryWorkerId = publicItems.find(item => item.workerId && item.workerId !== "none")?.workerId || "none";
    const primaryWorker = workers.get(primaryWorkerId);
    const customerSnapshot = await transaction.get(customerRef);
    if (!customerSnapshot.exists) {
      const legacy = await transaction.get(db.collection("customers").where("phone", "in", [customer.phone, `2${customer.phone}`, `+2${customer.phone}`, customer.phone.slice(1)]).limit(10));
      if (legacy.docs.some(item => item.id !== customerRef.id)) throw new HttpsError("failed-precondition", "وجدنا سجل عميل قديم لهذا الرقم يحتاج مراجعة آمنة قبل إنشاء سجل جديد");
    }
    const closingSnapshot = await transaction.get(db.doc(`dailyClosings/${branch.id}_${dateKey}`));
    if (closingSnapshot.exists) throw new HttpsError("failed-precondition", "تم إغلاق يوم الفرع؛ لا يمكن إضافة شيك مالي لهذا التاريخ");
    const enforceTodayShift = !offlineOrder && request.data?.previewOnly !== true;
    const activeShift = paid && (request.data?.previewOnly !== true || offlineOrder) ? await ledgerShiftInTransaction(transaction, branch.id, method === "cash" && settings.cashDrawerEnabled === true, request, false, enforceTodayShift ? dateKey : null) : null;
    if (offlineOrder) offlineProtocol.check(offlineOrder, {items, total:beforeWalletTotal, activeShift, dateKey});
    const cashShiftRef = method === "cash" && activeShift ? activeShift.ref : null;
    const cashShift = cashShiftRef ? activeShift.snapshot : null;
    const requestedPoints=Math.max(0,Math.floor(Number(request.data?.redeemPoints||0)));const requestedCashback=Math.max(0,Math.round(Number(request.data?.redeemCashback||0)*100)/100);const pointValue=Math.max(0,Number(settings.pointValue||0.1));const redemptionValue=requestedPoints*pointValue+requestedCashback;const maxRedemption=beforeWalletTotal*Math.max(0,Math.min(100,Number(settings.maximumRedemptionPercent||0)))/100;
    if((requestedPoints||requestedCashback)&&(!paid||settings.walletRedemptionEnabled!==true))throw new HttpsError("failed-precondition","استبدال المحفظة يحتاج شيكًا مدفوعًا وتفعيل الميزة");
    if((requestedPoints||requestedCashback)&&(requestedPoints>Number(customerSnapshot.data()?.pointsBalance||0)||requestedCashback>Number(customerSnapshot.data()?.cashbackBalance||0)||redemptionValue>maxRedemption||redemptionValue<Math.max(0,Number(settings.minimumRedemption||0))))throw new HttpsError("failed-precondition","قيمة استبدال المحفظة غير مسموحة");
    const total=Math.max(0,beforeWalletTotal-redemptionValue);const revenueBreakdown=calculateRevenueBreakdown(publicItems,total);
    if(request.data?.expectedTotal!=null&&(!Number.isFinite(request.data.expectedTotal)||request.data.expectedTotal<0||Math.abs(request.data.expectedTotal-total)>0.005))throw new HttpsError("failed-precondition","السعر اتغير؛ راجع إجمالي الشيك قبل التحصيل");
    if(request.data?.previewOnly===true){if(offlineOrder)throw new HttpsError("invalid-argument","معاينة السعر تحتاج اتصالًا");return {ok:true,previewOnly:true,items:publicItems,subtotal,manualDiscountAmount,couponDiscountAmount,walletRedemptionAmount:redemptionValue,total};}
    if (manualDiscountAmount > 0 && !discountReason) throw new HttpsError("invalid-argument", "اكتب سبب الخصم اليدوي قبل حفظ الفاتورة");

    const redemption=(requestedPoints||requestedCashback)?{points:requestedPoints,cashback:requestedCashback,value:redemptionValue}:null;
    const targetEntries = serviceTargetEntries(publicItems);
    const bookingRecord = { code, receiptNumber: code, branchId: branch.id, branchNameAr: branch.nameAr, branchNameEn: branch.nameEn, branchPhone: branch.phone, branchWhatsapp: branch.whatsapp, customer, customerName: `${customer.firstName} ${customer.lastName}`.trim(), phone: customer.phone, phoneHash: hash(customer.phone), items: publicItems, itemIds: publicItems.map(item => item.id), serviceNamesAr: publicItems.map(item => `${item.nameAr}${item.option ? ` (${item.option})` : ""}`), staffId: primaryWorkerId, workerIds:[...new Set(publicItems.map(item=>item.workerId).filter(id=>id&&id!=='none'))], staffNameAr: primaryWorker?.nameAr || "عدة عمال / بدون عامل", staffNameEn: primaryWorker?.nameEn || "Multiple / no staff", bookingDate: dateKey, bookingTime: time, duration: catalogItems.reduce((sum, item) => sum + Number(item.duration || 0), 0), productOnly: catalogItems.every(item => !item.staffRequired), subtotal, discountAmount, manualDiscountAmount, couponDiscountAmount, couponCode: couponCode || null, walletRedemptionAmount:redemptionValue, discountPercent: subtotal ? Math.round((discountAmount+redemptionValue) / subtotal * 10000) / 100 : 0, total, finalTotal: total, status: "completed", orderState: paid ? "PAID" : "UNPAID", paymentStatus: paid ? "paid" : "unpaid", paymentMethod: paid ? method : null, source: "pos", financialPosted: paid, stockPosted: inventoryItems.length > 0, rewardPosted: paid, cashPosted: Boolean(cashShiftRef), serviceTargetsPosted: paid && targetEntries.length > 0, serviceTargetsDateKey: paid && targetEntries.length ? dateKey : null, finalizedAt: now, updatedAt: now, paidAt: paid ? now : null };
    const creationShift = paid ? activeShift : await ledgerShiftInTransaction(transaction, branch.id, false, request, !enforceTodayShift, enforceTodayShift ? dateKey : null);
    Object.assign(bookingRecord, receiptActor(request), {createdAt:now});
    if (creationShift) bookingRecord.creationShiftKey = bookingCreationShiftKey(branch.id, creationShift.ref.id, Date.now(), code);
    if (offlineOrder) Object.assign(bookingRecord,{offlineOperationId:idempotencyKey,offlineShiftId:offlineOrder.shiftId,offlineSyncedAt:now});
    if (paid) await applyRewards(transaction, { booking: bookingRecord, customerRef, settings, now, redemption });
    if (request.data?.previewOnly !== true && businessDateParts().dateKey !== dateKey) throw new HttpsError("failed-precondition", "تغيّر يوم العمل أثناء تجهيز البيع؛ أعد المحاولة على وردية اليوم");
    transaction.create(bookingRef, bookingRecord);
    transaction.set(customerRef, { firstName: customer.firstName, lastName: customer.lastName, phone: customer.phone, qrToken: customerSnapshot.data()?.qrToken || customerQrToken(), lastBranchId: branch.id, lastBookingAt: now, lastVisitAt: now, bookingCount: FieldValue.increment(1), completedVisits: FieldValue.increment(1), ...(customerSnapshot.exists ? {} : { ...customerIntake, firstVisitAt: now, firstVisitDateKey: dateKey, createdAt: now }), ...(paid ? { totalSpent: FieldValue.increment(total) } : {}) }, { merge: true });
    if (couponCode) {
      transaction.update(couponRef, { usageCount: FieldValue.increment(1), discountTotal: FieldValue.increment(couponDiscountAmount), updatedAt: now });
      transaction.set(couponUsageRef, { code: couponCode, phoneHash: hash(customer.phone), count: FieldValue.increment(1), discountTotal: FieldValue.increment(couponDiscountAmount), updatedAt: now }, { merge: true });
    }
    const workerRevenue = new Map();
    const workerItems=publicItems.filter(item=>item.workerId&&item.workerId!=="none");const workerSubtotal=workerItems.reduce((sum,item)=>sum+Number(item.lineTotal||0),0);workerItems.forEach(item=>workerRevenue.set(item.workerId,(workerRevenue.get(item.workerId)||0)+(paid&&workerSubtotal?Number(item.lineTotal||0)/workerSubtotal*Number(revenueBreakdown.services||0):0)));
    workerRevenue.forEach((amount, workerId) => transaction.update(db.doc(`staff/${workerId}`), { bookingCount: FieldValue.increment(1), ...(paid ? { revenueTotal: FieldValue.increment(amount) } : {}), updatedAt: now }));
    if (paid) workerRevenue.forEach((amount, workerId) => postWorkerMonthlyRevenue(transaction, { workerId, branchId: branch.id, dateKey, amount, now }));
    if (paid && targetEntries.length) postServiceMonthlyTargets(transaction, { items: publicItems, branchId: branch.id, dateKey, now });
    if (paid) transaction.create(ledgerRef, { bookingId: code, bookingCode: code, branchId: branch.id, ...(activeShift ? { shiftId: activeShift.ref.id } : {}), amount: total, revenueBreakdown, workerBreakdown: Object.fromEntries(workerRevenue), type: "payment", paymentMethod: method, staffId: primaryWorkerId, itemIds: publicItems.map(item => item.id), dateKey, source: "pos", createdAt: now, createdBy: request.auth.uid });
    if (cashShiftRef && cashShift) {
      const nextShift = { ...cashShift.data(), cashSales: Number(cashShift.data().cashSales || 0) + total };
      transaction.update(cashShiftRef, { cashSales: FieldValue.increment(total), expectedCash: calculateExpectedCash(nextShift), updatedAt: now });
      transaction.create(db.doc(`cashMovements/sale_${code}`), { type: "CASH_SALE", amount: total, bookingId: code, receiptNumber: code, branchId: branch.id, shiftId: cashShiftRef.id, businessDate: dateKey, actorUid: request.auth.uid, createdAt: now });
    }
    inventoryItems.forEach(item => {
      transaction.update(item.ref, { stockQty: FieldValue.increment(-item.qty), updatedAt: now });
      transaction.create(db.doc(`stockMovements/${code}_${item.id}`), { inventoryItemId: item.id, branchId: branch.id, bookingId: code, quantity: -item.qty, type: "sale", dateKey, createdAt: now, createdBy: request.auth.uid });
    });
    transaction.create(idempotencyRef, { bookingCode: code, total, paymentStatus: paid ? "paid" : "unpaid", branchId: branch.id, createdBy: request.auth.uid, createdAt: now, ...(offlineOrder ? {offlineFingerprint:offlineOrder.fingerprint} : {expiresAt: Timestamp.fromMillis(Date.now() + 7 * 24 * 60 * 60 * 1000)}) });
    transaction.set(activityRef, { action: "create-pos-order", collection: "bookings", entityId: code, entityType: "booking", branchId: branch.id, actorUid: request.auth.uid, actorRole: request.auth.token.role, userId: request.auth.uid, userEmail: request.auth.token.email || "", createdAt: now });
    if (manualDiscountAmount > 0) {
      const discountAuditRef = db.doc(`activityLogs/pos_discount_${hash(`${request.auth.uid}|${idempotencyKey}`)}`);
      transaction.create(discountAuditRef, {
        action: "pos-manual-discount", collection: "bookings", entityType: "booking", entityId: code,
        invoiceReference: code, branchId: branch.id, amount: manualDiscountAmount,
        originalSubtotal: subtotal, finalTotal: total, reason: discountReason,
        actorUid: request.auth.uid, actorRole: request.auth.token.role,
        userId: request.auth.uid, userEmail: request.auth.token.email || "", createdAt: now,
      });
    }
    const clientTimestamp = new Date().toISOString();
    return { ok: true, bookingCode: code, total, paymentStatus: paid ? "paid" : "unpaid", receipt: { id: code, ...bookingRecord, createdAt: clientTimestamp, updatedAt: clientTimestamp, paidAt: paid ? clientTimestamp : null } };
  }).then(result => {
    structuredLog("pos_finalize", { ok: true, durationMs: Date.now() - operationStarted, branchId: branch.id, idempotent: Boolean(result.idempotent) });
    return result;
  }).catch(error => {
    console.error(JSON.stringify({ severity: "ERROR", event: "pos_finalize", ok: false, durationMs: Date.now() - operationStarted, branchId: branch.id, code: error.code || "internal" }));
    throw error;
  });
};

// Keep the established endpoint for compatible clients. The audited alias gives
// newer clients a fail-closed route: historical deployments do not export it.
export const createPosOrder = onCall(adminOptions, createPosOrderHandler);
export const createPosOrderAudited = onCall(adminOptions, createPosOrderHandler);

export const syncOfflinePosOrder = onCall(adminOptions, async request => {
  // Dedicated endpoint keeps older deployments from ignoring the offline contract.
  if (!request.data?.offline) throw new HttpsError('invalid-argument','بيانات الشيك الأوفلاين مطلوبة');
  const result=await createPosOrder.run(request);
  return {...result,offlineVersion:1,offlineOperationId:request.data.idempotencyKey};
});

export const recordPayrollPayment = onCall(adminOptions, payrollPosting({ db, FieldValue, HttpsError, calculatePayroll, calculateExpectedCash, nextMonthKey, businessDateParts, sanitizeText, requireLiveStaff, requirePermission, requireBranchAccess, branchesFor, allResourceBranchesAllowed }));

async function deleteBookingPermanently(id, request, reason) {
  const bookingRef = db.doc(`bookings/${id}`);
  const paymentRef = db.doc(`revenueLedger/payment_${id}`);
  const refundRef = db.doc(`revenueLedger/refund_${id}`);
  const activityRef = db.collection("activityLogs").doc();
  return db.runTransaction(async transaction => {
    const [bookingSnapshot, paymentSnapshot, refundSnapshot] = await transaction.getAll(bookingRef, paymentRef, refundRef);
    if (!bookingSnapshot.exists) throw new HttpsError("not-found", "الحجز غير موجود");
    const booking = bookingSnapshot.data();
    const ledgerSnapshots = [paymentSnapshot, refundSnapshot].filter(snapshot => snapshot.exists);
    const netRevenue = ledgerSnapshots.reduce((sum, snapshot) => sum + Number(snapshot.data().amount || 0), 0);
    const netStaffRevenue = ledgerSnapshots.reduce((sum, snapshot) => sum + Number(snapshot.data().revenueBreakdown?.services ?? snapshot.data().amount ?? 0), 0);
    const staffRef = booking.staffId && booking.staffId !== "none" ? db.doc(`staff/${booking.staffId}`) : null;
    const customerRef = booking.phoneHash ? db.doc(`customers/${booking.phoneHash}`) : null;
    const couponRef = booking.couponCode ? db.doc(`coupons/${booking.couponCode}`) : null;
    const couponUsageRef = booking.couponCode && booking.phoneHash ? db.doc(`couponUsage/${booking.couponCode}_${booking.phoneHash}`) : null;
    const soldInventory = (booking.items || []).filter(item => item.kind === "inventory" && item.id);
    const inventoryRefs = soldInventory.map(item => db.doc(`inventoryItems/${item.id}`));
    const relatedRefs = [staffRef, customerRef, couponRef, couponUsageRef, ...inventoryRefs].filter(Boolean);
    const relatedSnapshots = relatedRefs.length ? await transaction.getAll(...relatedRefs) : [];
    const related = new Map(relatedSnapshots.map(snapshot => [snapshot.ref.path, snapshot]));
    const customerBookings = customerRef ? await transaction.get(db.collection("bookings").where("phoneHash", "==", booking.phoneHash).orderBy("createdAt", "desc").limit(2)) : null;
    const previousBooking = customerBookings?.docs.find(snapshot => snapshot.id !== id)?.data();

    ledgerSnapshots.forEach(snapshot => transaction.delete(snapshot.ref));
    (booking.lockIds || []).forEach(lockId => transaction.delete(db.doc(`appointmentLocks/${lockId}`)));
    if (booking.duplicateGuardId) transaction.delete(db.doc(`bookingGuards/${booking.duplicateGuardId}`));
    soldInventory.forEach(item => {
      const inventoryRef = db.doc(`inventoryItems/${item.id}`);
      if (!booking.inventoryReleased && related.get(inventoryRef.path)?.exists) transaction.update(inventoryRef, { stockQty: FieldValue.increment(Math.max(1, Number(item.qty || 1))), updatedAt: FieldValue.serverTimestamp() });
      transaction.delete(db.doc(`stockMovements/${id}_${item.id}`));
    });
    transaction.delete(bookingRef);

    const staffSnapshot = staffRef ? related.get(staffRef.path) : null;
    if (staffSnapshot?.exists) {
      const staff = staffSnapshot.data();
      transaction.update(staffRef, {
        bookingCount: Math.max(0, Number(staff.bookingCount || 0) - 1),
        revenueTotal: Math.max(0, Number(staff.revenueTotal || 0) - netStaffRevenue),
        updatedAt: FieldValue.serverTimestamp()
      });
    }
    const customerSnapshot = customerRef ? related.get(customerRef.path) : null;
    if (customerSnapshot?.exists) {
      const customer = customerSnapshot.data();
      const bookingCount = Math.max(0, Number(customer.bookingCount || 0) - 1);
      transaction.update(customerRef, {
        bookingCount,
        totalSpent: Math.max(0, Number(customer.totalSpent || 0) - netRevenue),
        lastBookingAt: previousBooking?.createdAt || null,
        lastBranchId: previousBooking?.branchId || null,
        updatedAt: FieldValue.serverTimestamp()
      });
    }
    const couponSnapshot = couponRef ? related.get(couponRef.path) : null;
    if (couponSnapshot?.exists) {
      const coupon = couponSnapshot.data();
      transaction.update(couponRef, {
        usageCount: Math.max(0, Number(coupon.usageCount || 0) - 1),
        discountTotal: Math.max(0, Number(coupon.discountTotal || 0) - Number(booking.couponDiscountAmount ?? booking.discountAmount ?? 0)),
        updatedAt: FieldValue.serverTimestamp()
      });
    }
    const couponUsageSnapshot = couponUsageRef ? related.get(couponUsageRef.path) : null;
    if (couponUsageSnapshot?.exists) {
      const usage = couponUsageSnapshot.data();
      transaction.update(couponUsageRef, {
        count: Math.max(0, Number(usage.count || 0) - 1),
        discountTotal: Math.max(0, Number(usage.discountTotal || 0) - Number(booking.couponDiscountAmount ?? booking.discountAmount ?? 0)),
        updatedAt: FieldValue.serverTimestamp()
      });
    }
    transaction.set(activityRef, { ...auditActor(request), action: "secure-delete-booking", collection: "bookings", entityId: id, branchId: booking.branchId || null, reason, userId: request.auth.uid, userEmail: request.auth.token.email || "", createdAt: FieldValue.serverTimestamp() });
    return { ok: true };
  });
}

async function deleteRevenuePermanently(id, request) {
  const ledgerRef = db.doc(`revenueLedger/${id}`);
  const activityRef = db.collection("activityLogs").doc();
  return db.runTransaction(async transaction => {
    const ledgerSnapshot = await transaction.get(ledgerRef);
    if (!ledgerSnapshot.exists) throw new HttpsError("not-found", "عملية الإيراد غير موجودة");
    const ledger = ledgerSnapshot.data();
    const bookingId = sanitizeText(ledger.bookingId, 100);
    const bookingRef = bookingId ? db.doc(`bookings/${bookingId}`) : null;
    const refundRef = ledger.type === "payment" && bookingId ? db.doc(`revenueLedger/refund_${bookingId}`) : null;
    const firstRefs = [bookingRef, refundRef].filter(Boolean);
    const firstSnapshots = firstRefs.length ? await transaction.getAll(...firstRefs) : [];
    const first = new Map(firstSnapshots.map(snapshot => [snapshot.ref.path, snapshot]));
    if (refundRef && first.get(refundRef.path)?.exists) throw new HttpsError("failed-precondition", "احذف عملية الاسترداد أولًا ثم احذف عملية الدفع");
    const bookingSnapshot = bookingRef ? first.get(bookingRef.path) : null;
    const booking = bookingSnapshot?.exists ? bookingSnapshot.data() : null;
    const staffId = sanitizeText(ledger.staffId || booking?.staffId, 100);
    const staffRef = staffId && staffId !== "none" ? db.doc(`staff/${staffId}`) : null;
    const customerRef = booking?.phoneHash ? db.doc(`customers/${booking.phoneHash}`) : null;
    const relatedRefs = [staffRef, customerRef].filter(Boolean);
    const relatedSnapshots = relatedRefs.length ? await transaction.getAll(...relatedRefs) : [];
    const related = new Map(relatedSnapshots.map(snapshot => [snapshot.ref.path, snapshot]));
    const amount = Number(ledger.amount || 0);
    const staffAmount = Number(ledger.revenueBreakdown?.services ?? amount);

    const staffSnapshot = staffRef ? related.get(staffRef.path) : null;
    if (staffSnapshot?.exists) transaction.update(staffRef, { revenueTotal: Math.max(0, Number(staffSnapshot.data().revenueTotal || 0) - staffAmount), updatedAt: FieldValue.serverTimestamp() });
    const customerSnapshot = customerRef ? related.get(customerRef.path) : null;
    if (customerSnapshot?.exists) transaction.update(customerRef, { totalSpent: Math.max(0, Number(customerSnapshot.data().totalSpent || 0) - amount), updatedAt: FieldValue.serverTimestamp() });
    if (bookingSnapshot?.exists) {
      transaction.update(bookingRef, ledger.type === "refund"
        ? { paymentStatus: "paid", refundedAt: null, updatedAt: FieldValue.serverTimestamp() }
        : { paymentStatus: "unpaid", paymentMethod: null, paidAt: null, updatedAt: FieldValue.serverTimestamp() });
    }
    transaction.delete(ledgerRef);
    transaction.set(activityRef, { ...auditActor(request), action: "secure-delete-revenue", collection: "revenueLedger", entityId: id, branchId: ledger.branchId || null, bookingId, userId: request.auth.uid, userEmail: request.auth.token.email || "", createdAt: FieldValue.serverTimestamp() });
    return { ok: true };
  });
}

async function deleteExpensePermanently(id, request, reason) {
  const expenseRef = db.doc(`expenses/${id}`);
  const activityRef = db.collection("activityLogs").doc();
  return db.runTransaction(async transaction => {
    const expenseSnapshot = await transaction.get(expenseRef);
    if (!expenseSnapshot.exists) throw new HttpsError("not-found", "المصروف غير موجود");
    const expense = expenseSnapshot.data();
    if (expense.cashMovementId) throw new HttpsError("failed-precondition", "المصروف مرتبط بدرج الكاش؛ استخدم حركة تصحيح موثقة بدل الحذف");
    const inventoryRef = expense.inventoryItemId ? db.doc(`inventoryItems/${expense.inventoryItemId}`) : null;
    const payrollRef = expense.payrollPaymentId ? db.doc(`payrollPayments/${expense.payrollPaymentId}`) : null;
    const relatedRefs = [inventoryRef, payrollRef].filter(Boolean);
    const relatedSnapshots = relatedRefs.length ? await transaction.getAll(...relatedRefs) : [];
    const related = new Map(relatedSnapshots.map(snapshot => [snapshot.ref.path, snapshot]));
    if(payrollRef && Number(related.get(payrollRef.path)?.data()?.postingVersion||0)>=2)throw new HttpsError("failed-precondition","تسوية الراتب وتخصيصات السلف معتمدة وثابتة؛ لا يمكن حذفها");
    const financialGuards = await expenseGuardsInTransaction(transaction, [expense]);
    writeExpenseGuards(transaction, financialGuards, FieldValue.serverTimestamp());
    if (inventoryRef && related.get(inventoryRef.path)?.exists && Number(expense.stockQuantity || 0) > 0) {
      const item = related.get(inventoryRef.path).data();
      const currentQty = Math.max(0, Number(item.stockQty || 0));
      const removedQty = Number(expense.stockQuantity || 0);
      if (currentQty < removedQty) throw new HttpsError("failed-precondition", "لا يمكن حذف الشراء بعد بيع جزء من كميته؛ راجع رصيد الصنف أولًا");
      const nextQty = currentQty - removedQty;
      const nextAsset = Math.max(0, currentQty * Math.max(0, Number(item.costPrice || 0)) - Number(expense.amount || 0));
      transaction.update(inventoryRef, { stockQty: nextQty, ...(nextQty > 0 ? { costPrice: Math.round(nextAsset / nextQty * 100) / 100 } : {}), updatedAt: FieldValue.serverTimestamp() });
      transaction.delete(db.doc(`stockMovements/purchase_${id}`));
    }
    if (payrollRef && related.get(payrollRef.path)?.exists) transaction.delete(payrollRef);
    transaction.delete(expenseRef);
    transaction.set(activityRef, { ...auditActor(request), action: "secure-delete-expense", collection: "expenses", entityId: id, branchId: expense.branchId || "", amount: expense.amount || 0, category: expense.category || "other", reason, userId: request.auth.uid, userEmail: request.auth.token.email || "", createdAt: FieldValue.serverTimestamp() });
    return { ok: true };
  });
}

async function deleteUserAccountPermanently(uid, request) {
  if (uid === request.auth.uid) throw new HttpsError("failed-precondition", "لا يمكنك حذف حساب الأدمن المستخدم حاليًا");
  const { getAuth } = await import("firebase-admin/auth");
  const operationId = hash(`${request.auth.uid}|adminSecureDelete.user|${uid}`);
  const actorHash = hash(request.auth.uid);
  const subjectHash = hash(uid);
  const auditRef = db.doc(`activityLogs/secure_delete_${operationId}`);
  const previousOperation = await getFinancialBarrierOperation(db, operationId);
  if (previousOperation && (previousOperation.operation !== "adminSecureDelete.user" || previousOperation.actorHash !== actorHash || previousOperation.subjectHash !== subjectHash)) {
    throw new HttpsError("already-exists", "\u0639\u0645\u0644\u064a\u0629 \u062d\u0630\u0641 \u0627\u0644\u062d\u0633\u0627\u0628 \u0644\u0627 \u062a\u0637\u0627\u0628\u0642 \u0627\u0644\u0637\u0644\u0628");
  }
  if (previousOperation?.state === "ACTIVE") {
    const activeAudit = await auditRef.get();
    if (activeAudit.exists) throw new HttpsError("unavailable", "SECURE_DELETE_OPERATION_STILL_ACTIVE");
  }
  if (previousOperation?.state === "COMMITTED") {
    await releaseFinancialBarrierOperation(db, operationId);
    return { ok: true, idempotent: true };
  }
  const auditSnapshot = await auditRef.get();
  if (auditSnapshot.exists && auditSnapshot.data()?.action === "secure-delete-user" && auditSnapshot.data()?.entityId === uid && auditSnapshot.data()?.userId === request.auth.uid) {
    if (previousOperation?.state === "IN_DOUBT") await markFinancialBarrierOperationCommitted(db, operationId);
    if (previousOperation && ["IN_DOUBT", "COMMITTED"].includes(previousOperation.state)) await releaseFinancialBarrierOperation(db, operationId);
    if (!previousOperation || ["IN_DOUBT", "COMMITTED"].includes(previousOperation.state)) return { ok: true, idempotent: true };
  }
  const userRef = db.doc(`users/${uid}`);
  const userSnapshot = await userRef.get();
  if (!userSnapshot.exists && previousOperation?.state !== "IN_DOUBT") throw new HttpsError("not-found", "حساب العامل غير موجود");
  const user = userSnapshot.data() || {};
  if (user.role === "admin") throw new HttpsError("permission-denied", "لا يمكن حذف حساب أدمن من شاشة العاملين");
  await acquireFinancialBarrierOperation(db, {
    operationId,
    operation: "adminSecureDelete.user",
    actorHash,
    subjectHash,
  });

  let authDeleteStarted = false;
  let firestoreCommitted = false;
  try {
    // Finish fallible reads and batch construction before crossing Firebase Auth.
    const tokenSnapshots = await db.collection("pushTokens").where("uid", "==", uid).limit(500).get();
    const batch = db.batch();
    batch.delete(userRef);
    if (user.staffId) batch.set(db.doc(`staff/${sanitizeText(user.staffId, 100)}`), { userUid: FieldValue.delete(), updatedAt: FieldValue.serverTimestamp() }, { merge: true });
    tokenSnapshots.docs.forEach(snapshot => batch.delete(snapshot.ref));
    batch.set(db.doc(`activityLogs/secure_delete_${operationId}`), { ...auditActor(request), action: "secure-delete-user", collection: "users", entityId: uid, deletedUserEmail: sanitizeText(user.email, 200), deletedUserName: sanitizeText(user.name, 80), deletedUserRole: sanitizeText(user.role, 30), userId: request.auth.uid, userEmail: request.auth.token.email || "", createdAt: FieldValue.serverTimestamp() });

    // A supported PAUSED transition serializes on the same control document
    // and cannot commit while this lease is active.
    await requireLiveAdmin(request);
    authDeleteStarted = true;
    try { await getAuth().deleteUser(uid); }
    catch (error) { if (error.code !== "auth/user-not-found") throw error; }
    await batch.commit();
    firestoreCommitted = true;
    await markFinancialBarrierOperationCommitted(db, operationId);
  } catch (error) {
    if (!authDeleteStarted) {
      try { await releaseFinancialBarrierOperation(db, operationId); }
      catch (cleanupError) {
        await markFinancialBarrierOperationInDoubt(db, operationId, "PRE_AUTH_CLEANUP_UNCERTAIN").catch(markError => {
          console.error("Financial barrier operation cleanup pending", { code: markError?.code || cleanupError?.code || "unknown" });
        });
      }
      throw error;
    }
    // Any error after the Auth boundary is uncertain; retain the lease until reconciled.
    await markFinancialBarrierOperationInDoubt(db, operationId, "AUTH_OR_FIRESTORE_RESULT_UNCERTAIN").catch(markError => {
      console.error("Financial barrier operation state uncertain", { code: markError?.code || "unknown" });
    });
    throw new HttpsError("unavailable", "تعذر استكمال حذف الحساب؛ يلزم التحقق من حالة الحساب");
  }

  // If lease release fails after both systems committed, leave it as a blocker;
  // the completed operation remains successful and the owner reconciles the lease.
  await releaseFinancialBarrierOperation(db, operationId).catch(cleanupError => {
    console.error("Completed account deletion has an unreleased barrier lease", { code: cleanupError?.code || "unknown" });
  });
  return { ok: true };
}
export const adminSecureDelete = onCall(adminOptions, async request => {
  requireRecentAdmin(request);
  await requireLiveAdmin(request);
  const kind = sanitizeText(request.data?.kind, 30);
  const id = sanitizeText(request.data?.id, 100);
  const reason = sanitizeText(request.data?.reason, 300);
  if (!id || !["booking", "revenue", "expense", "user"].includes(kind)) throw new HttpsError("invalid-argument", "طلب الحذف غير صالح");
  if (["booking", "expense"].includes(kind) && !reason) throw new HttpsError("invalid-argument", "سبب الحذف مطلوب لتسجيل العملية");
  if (kind === "booking") {
    const booking = await db.doc(`bookings/${id}`).get();
    if (booking.exists && (booking.data().source === "pos" || booking.data().paymentStatus === "paid" || booking.data().status === "completed")) throw new HttpsError("failed-precondition", "الشيك المالي لا يُحذف؛ استخدم الاسترداد أو الإلغاء مع سبب مسجل");
    return deleteBookingPermanently(id, request, reason);
  }
  if (kind === "revenue") throw new HttpsError("failed-precondition", "لا يمكن حذف حركة مالية؛ استخدم استردادًا أو حركة عكسية");
  if (kind === "user") return deleteUserAccountPermanently(id, request);
  return deleteExpensePermanently(id, request, reason);
});

export const updateBooking = onCall(adminOptions, async request => {
  await requireLiveStaff(request);
  const workerDecision=request.auth.token.role==='worker';
  if(workerDecision)throw new HttpsError('permission-denied','موافقة الحجز لمسؤول الفرع؛ العامل يستلم الحجز بعد اعتماده');
  requireRole(request,workerDecision?['worker']:['admin','manager','cashier']);
  const decisionStaffId=workerDecision?await linkedStaffId(request):null;
  const id = sanitizeText(request.data?.id, 100);
  const action = sanitizeText(request.data?.action, 30);
  if(workerDecision&&!['confirmed','rejected'].includes(action))throw new HttpsError('permission-denied','العامل يقبل أو يرفض حجوزه فقط');
  if(!/^[A-Za-z0-9_-]{1,100}$/.test(id))throw new HttpsError('invalid-argument','مرجع الحجز غير صحيح');
  await enforceStaffRateLimit(request, "booking-mutation", 120, 15 * 60 * 1000);
  const reason = sanitizeText(request.data?.reason, 300);
  const idempotencyKey = sanitizeText(request.data?.idempotencyKey, 100);
  if (["refund", "void"].includes(action) && (!reason || !/^[A-Za-z0-9_-]{16,100}$/.test(idempotencyKey))) throw new HttpsError("invalid-argument", "اكتب سبب العملية ثم أعد المحاولة");
  const ref = db.doc(`bookings/${id}`);
  const settings = ["confirmed","completed","checkout","markPaid","refund"].includes(action) ? await readSettings() : null;
  return db.runTransaction(async transaction => {
    const snapshot = await transaction.get(ref);
    if (!snapshot.exists) throw new HttpsError("not-found", "الحجز غير موجود");
    const booking = snapshot.data();
    requireBranchAccess(request, booking.branchId);
    if(workerDecision){
      const member=await transaction.get(db.doc('staff/'+decisionStaffId));
      if(!member.exists||!workerDecisionAllowed({booking,staff:member.data(),staffId:decisionStaffId,uid:request.auth.uid,action}))throw new HttpsError('permission-denied','الحجز لا يتبع حسابك أو ليس طلب موقع غير مدفوع');
      if(booking.status===action&&booking.decisionBy===request.auth.uid)return {ok:true,idempotent:true,status:action};
      if(booking.status!=='pending')throw new HttpsError('failed-precondition','الحجز اتاخد فيه قرار بالفعل؛ حدّث الصفحة');
    }else if(['confirmed','rejected'].includes(action)&&booking.decisionBy&&booking.status!==action){
      throw new HttpsError('failed-precondition','الحجز اتاخد فيه قرار بالفعل؛ استخدم الإلغاء المنفصل عند الحاجة');
    }
    if(booking.paymentStatus==='unpaid'&&Number(booking.orderRevision||0)>0&&['checkout','markPaid'].includes(action)){
      if(request.data?.expectedOrderRevision!==booking.orderRevision||!Number.isFinite(request.data?.expectedTotal)||Math.round(request.data.expectedTotal*100)!==Math.round(Number(booking.total)*100))throw new HttpsError('failed-precondition','الشيك اتعدل بإضافات؛ حدّثه وراجع الإجمالي قبل التحصيل');
    }
    let reviewGuards=[];
    if(action==='confirmed'&&booking.status==='pending'&&booking.source==='website'&&!booking.productOnly){
      const [member,reviewBranch]=await transaction.getAll(db.doc('staff/'+booking.staffId),db.doc('branches/'+booking.branchId));const end=minutes(booking.bookingTime)+Number(booking.duration||0),endTime=`${String(Math.floor(end/60)).padStart(2,'0')}:${String(end%60).padStart(2,'0')}`;
      if(!member.exists||!reviewBranch.exists||reviewBranch.data().active===false||!await checkBookingPresence(transaction,db,{...member.data(),id:member.id},booking.branchId,booking.bookingDate,endTime))throw new HttpsError('failed-precondition','العامل لم يسجل حضوره أو الموعد خارج مدة حضوره؛ اختر عاملًا آخر');
      reviewGuards=await schedule.readGuards(transaction,[{staffId:booking.staffId,branchId:booking.branchId,dateKey:booking.bookingDate}]);const leaves=await schedule.activeLeaves(transaction,{staffId:booking.staffId,branchId:booking.branchId,dateKey:booking.bookingDate}),live=await liveServiceLeave(transaction,db,booking.staffId,booking.bookingDate,businessDateParts());if(live)leaves.push(live);if(!staffCanServeInterval({...member.data(),id:member.id},{branchId:booking.branchId,day:new Date(booking.bookingDate+'T12:00:00Z').getUTCDay(),start:minutes(booking.bookingTime),end,openingTime:reviewBranch.data().openingTime||settings.openingTime,closingTime:reviewBranch.data().closingTime||settings.closingTime,serviceIds:(booking.items||[]).flatMap(item=>item.serviceIds||(item.kind==='service'?[item.id]:[])),leaves}))throw new HttpsError('failed-precondition','العامل غير متاح في موعد الحجز؛ حوّله لعامل متاح');
    }
    const now = FieldValue.serverTimestamp();
    if (action === "checkout") {
      requirePermission(request, "bookings");
      if (!hasPermission(request, "pos") && !hasPermission(request, "revenue")) throw new HttpsError("permission-denied", "لا تملك صلاحية تحصيل الحجز");
      if (["rejected", "cancelled"].includes(booking.status)) throw new HttpsError("failed-precondition", "لا يمكن تحصيل حجز ملغي أو مرفوض");
      const alreadyPaid = booking.paymentStatus === "paid";
      let transition = null;
      if (!alreadyPaid) {
        try { transition = paymentTransition(booking, "markPaid", request.data?.paymentMethod || "cash"); }
        catch (error) { throw new HttpsError("failed-precondition", error.message); }
      }
      const ledgerRef = transition ? db.doc(`revenueLedger/payment_${id}`) : null;
      const ledgerSnapshot = ledgerRef ? await transaction.get(ledgerRef) : null;
      const createsPayment = Boolean(transition?.changed && !ledgerSnapshot?.exists);
      const revenueBreakdown = createsPayment ? calculateRevenueBreakdown(booking.items || [], transition.ledgerAmount) : null;
      const dateKey = businessDateParts().dateKey;
      let activeShift = null;
      if (createsPayment) {
        const closing = await transaction.get(db.doc(`dailyClosings/${booking.branchId || "talkha"}_${dateKey}`));
        if (closing.exists) throw new HttpsError("failed-precondition", "تم إغلاق يوم الفرع؛ لا يمكن تحصيل شيك جديد");
        activeShift = await ledgerShiftInTransaction(transaction, booking.branchId, transition.method === "cash" && settings.cashDrawerEnabled === true, request);
      }
      const cashShiftRef = transition?.method === "cash" && activeShift ? activeShift.ref : null;
      const cashShift = cashShiftRef ? activeShift.snapshot : null;
      if (booking.phoneHash) await applyRewards(transaction, { booking: { ...booking, status: "completed", paymentStatus: "paid", code: booking.code || id }, customerRef: db.doc(`customers/${booking.phoneHash}`), settings, now });
      if (createsPayment) {
        const workerBreakdown = new Map();
        const attributedItems = normalizeLineWorkers(booking.items || [], booking.staffId).filter(item => item.workerId && item.workerId !== "none");
        const attributedSubtotal = attributedItems.reduce((sum, item) => sum + Number(item.lineTotal || 0), 0);
        attributedItems.forEach(item => workerBreakdown.set(item.workerId, (workerBreakdown.get(item.workerId) || 0) + (attributedSubtotal ? Number(item.lineTotal || 0) / attributedSubtotal * Number(revenueBreakdown.services || 0) : 0)));
        transaction.create(ledgerRef, { bookingId: id, bookingCode: booking.code, branchId: booking.branchId, ...(activeShift ? { shiftId: activeShift.ref.id } : {}), amount: transition.ledgerAmount, revenueBreakdown, workerBreakdown: Object.fromEntries(workerBreakdown), type: "payment", paymentMethod: transition.method, source: booking.source || null, ...(booking.staffId ? { staffId: sanitizeText(booking.staffId, 100) } : {}), itemIds: booking.itemIds || [], dateKey, createdAt: now, createdBy: request.auth.uid });
        workerBreakdown.forEach((amount, workerId) => transaction.update(db.doc(`staff/${workerId}`), { revenueTotal: FieldValue.increment(amount), updatedAt: now }));
        workerBreakdown.forEach((amount, workerId) => postWorkerMonthlyRevenue(transaction, { workerId, branchId: booking.branchId || "talkha", dateKey, amount, now }));
        if (booking.phoneHash) transaction.update(db.doc(`customers/${booking.phoneHash}`), { totalSpent: FieldValue.increment(transition.ledgerAmount), updatedAt: now });
        if (cashShiftRef && cashShift) {
          const nextShift = { ...cashShift.data(), cashSales: Number(cashShift.data().cashSales || 0) + transition.ledgerAmount };
          transaction.update(cashShiftRef, { cashSales: FieldValue.increment(transition.ledgerAmount), expectedCash: calculateExpectedCash(nextShift), updatedAt: now });
          transaction.create(db.doc(`cashMovements/sale_${id}`), { type: "CASH_SALE", amount: transition.ledgerAmount, bookingId: id, receiptNumber: booking.receiptNumber || booking.code || id, branchId: booking.branchId || "talkha", shiftId: cashShiftRef.id, businessDate: dateKey, actorUid: request.auth.uid, createdAt: now });
        }
      }
      const targetEntries = !booking.serviceTargetsPosted ? serviceTargetEntries(booking.items || []) : [];
      if (targetEntries.length) postServiceMonthlyTargets(transaction, { items: booking.items || [], branchId: booking.branchId || "talkha", dateKey, now });
      (booking.lockIds || []).forEach(lockId => transaction.delete(db.doc(`appointmentLocks/${lockId}`)));
      if (booking.duplicateGuardId) transaction.delete(db.doc(`bookingGuards/${booking.duplicateGuardId}`));
      transaction.update(ref, { status: "completed", orderState: "PAID", paymentStatus: "paid", paymentMethod: transition?.method || booking.paymentMethod || "cash", financialPosted: true, rewardPosted: true, cashPosted: Boolean(cashShiftRef) || Boolean(booking.cashPosted), serviceTargetsPosted: Boolean(booking.serviceTargetsPosted) || targetEntries.length > 0, serviceTargetsDateKey: targetEntries.length ? dateKey : booking.serviceTargetsDateKey || null, finalizedAt: booking.finalizedAt || now, finalizedBy: booking.finalizedBy || request.auth.uid, paidAt: booking.paidAt || now, updatedAt: now });
      if (booking.phoneHash && booking.status !== "completed") transaction.update(db.doc(`customers/${booking.phoneHash}`), { completedVisits: FieldValue.increment(1), lastVisitAt: now, updatedAt: now });
      transaction.set(db.collection("activityLogs").doc(), { ...auditActor(request), action: "checkout-booking", collection: "bookings", entityId: id, branchId: booking.branchId || "talkha", userId: request.auth.uid, userEmail: request.auth.token.email || "", createdAt: now });
      return { ok: true, status: "completed", paymentStatus: "paid", idempotent: alreadyPaid || ledgerSnapshot?.exists || false };
    }
    if (action === "void") {
      requirePermission(request, "revenue");
      if (booking.paymentStatus === "paid" || booking.paymentStatus === "refunded") throw new HttpsError("failed-precondition", "الشيك المدفوع يُسترد ولا يُلغى");
      if (booking.orderState === "VOIDED") return { ok: true, idempotent: true, status: "cancelled", orderState: "VOIDED" };
      const guardRef = db.doc(`voidGuards/${hash(`${request.auth.uid}|${idempotencyKey}`)}`);
      const guard = await transaction.get(guardRef);
      if (guard.exists) return { ok: true, idempotent: true, status: "cancelled", orderState: "VOIDED" };
      const soldInventory = booking.inventoryReleased ? [] : (booking.items || []).filter(item => item.kind === "inventory" && item.id);
      const inventoryRefs = soldInventory.map(item => db.doc(`inventoryItems/${item.id}`));
      const inventorySnapshots = inventoryRefs.length ? await transaction.getAll(...inventoryRefs) : [];
      inventorySnapshots.forEach((inventory, index) => {
        if (inventory.exists && inventory.data().branchId !== booking.branchId) throw new HttpsError("permission-denied", "الصنف تابع لفرع آخر");
        if (inventory.exists) transaction.update(inventory.ref, { stockQty: FieldValue.increment(Math.max(1, Number(soldInventory[index].qty || 1))), updatedAt: now });
        transaction.create(db.doc(`stockMovements/${id}_${soldInventory[index].id}_void`), { inventoryItemId: soldInventory[index].id, branchId: booking.branchId, bookingId: id, quantity: Math.max(1, Number(soldInventory[index].qty || 1)), type: "void-reversal", dateKey: businessDateParts().dateKey, reason, createdAt: now, createdBy: request.auth.uid });
      });
      (booking.lockIds || []).forEach(lockId => transaction.delete(db.doc(`appointmentLocks/${lockId}`)));
      if (booking.duplicateGuardId) transaction.delete(db.doc(`bookingGuards/${booking.duplicateGuardId}`));
      transaction.update(ref, { status: "cancelled", orderState: "VOIDED", voidReason: reason, voidedAt: now, voidedBy: request.auth.uid, inventoryReleased: soldInventory.length ? true : Boolean(booking.inventoryReleased), updatedAt: now });
      transaction.create(guardRef, { bookingId: id, reason, actorUid: request.auth.uid, createdAt: now, expiresAt: Timestamp.fromMillis(Date.now() + 30 * 24 * 60 * 60 * 1000) });
      transaction.set(db.collection("activityLogs").doc(), { ...auditActor(request), action: "void-order", collection: "bookings", entityId: id, branchId: booking.branchId, reason, userId: request.auth.uid, requestId: idempotencyKey, createdAt: now });
      return { ok: true, status: "cancelled", orderState: "VOIDED" };
    }
    if (["pending", "confirmed", "arrived", "no_show", "rejected", "cancelled", "completed"].includes(action)) {
      if(!workerDecision)requirePermission(request, "bookings");
      if (booking.status === action) return { ok: true, idempotent: true, status: action };
      if (["rejected", "cancelled", "completed", "no_show"].includes(booking.status)) throw new HttpsError("failed-precondition", "لا يمكن إعادة فتح حجز منتهٍ؛ أنشئ حجزًا جديدًا أو استخدم إجراء التصحيح المالي المناسب");
      const soldInventory = booking.inventoryReleased ? [] : (booking.items || []).filter(item => item.kind === "inventory" && item.id);
      if (!["rejected", "cancelled"].includes(action) && booking.inventoryReleased && (booking.items || []).some(item => item.kind === "inventory")) throw new HttpsError("failed-precondition", "لا يمكن إعادة فتح الحجز بعد رجوع المشروبات للمخزون؛ أنشئ طلبًا جديدًا");
      if (["rejected", "cancelled", "no_show"].includes(action)) {
        const inventoryRefs = soldInventory.map(item => db.doc(`inventoryItems/${item.id}`));
        const inventorySnapshots = inventoryRefs.length ? await transaction.getAll(...inventoryRefs) : [];
        inventorySnapshots.forEach((inventory, index) => {
          if (inventory.exists && inventory.data().branchId !== booking.branchId) throw new HttpsError("permission-denied", "الصنف تابع لفرع آخر");
          if (inventory.exists) transaction.update(inventory.ref, { stockQty: FieldValue.increment(Math.max(1, Number(soldInventory[index].qty || 1))), updatedAt: now });
          transaction.delete(db.doc(`stockMovements/${id}_${soldInventory[index].id}`));
        });
      }
      if (["rejected", "cancelled", "completed", "no_show"].includes(action)) {
        (booking.lockIds || []).forEach(lockId => transaction.delete(db.doc(`appointmentLocks/${lockId}`)));
        if (booking.duplicateGuardId) transaction.delete(db.doc(`bookingGuards/${booking.duplicateGuardId}`));
      }
      if (action === "completed" && booking.paymentStatus === "paid" && booking.phoneHash) {
        await applyRewards(transaction, { booking: { ...booking, code: booking.code || id }, customerRef: db.doc(`customers/${booking.phoneHash}`), settings, now });
      }
      const targetEntries = action === "completed" && booking.paymentStatus === "paid" && !booking.serviceTargetsPosted ? serviceTargetEntries(booking.items || []) : [];
      const targetDateKey = businessDateParts().dateKey;
      if (targetEntries.length) postServiceMonthlyTargets(transaction, { items: booking.items || [], branchId: booking.branchId || "talkha", dateKey: targetDateKey, now });
      if(reviewGuards.length)schedule.writeGuards(transaction,reviewGuards);
    transaction.update(ref, { status: action, ...(['confirmed','rejected'].includes(action)&&booking.status==='pending'?{decisionBy:request.auth.uid,decisionRole:request.auth.token.role,decisionAt:now}:{}), ...(["rejected", "cancelled", "no_show"].includes(action) && soldInventory.length ? { inventoryReleased: true } : {}), ...(targetEntries.length ? { serviceTargetsPosted: true, serviceTargetsDateKey: targetDateKey } : {}), updatedAt: now });
      if (booking.phoneHash) transaction.set(db.doc(`customers/${booking.phoneHash}`), {
        ...(action === "completed" ? { completedVisits: FieldValue.increment(1), lastVisitAt: now } : {}),
        ...(action === "cancelled" ? { cancellationCount: FieldValue.increment(1) } : {}),
        ...(action === "no_show" ? { noShowCount: FieldValue.increment(1) } : {}),
        updatedAt: now
      }, { merge: true });
      transaction.set(db.collection("activityLogs").doc(), { ...auditActor(request), action: `booking-${action}`, collection: "bookings", entityId: id, branchId: booking.branchId, userId: request.auth.uid, createdAt: now });
      return { ok: true, status: action };
    }
    let transition;
    if (action === "refund" && hasPermission(request, "refundTransactions")) requireRole(request);
    else requirePermission(request, "revenue");
    if (action === "refund" && !booking.paymentMethod) throw new HttpsError("failed-precondition", "طريقة الدفع الأصلية غير موثقة؛ راجع العملية مع الإدارة");
    try { transition = paymentTransition(booking, action, action === "refund" ? booking.paymentMethod : request.data?.paymentMethod || booking.paymentMethod || "cash"); }
    catch (error) { throw new HttpsError("failed-precondition", error.message); }
    if (!transition.changed) return { ok: true, idempotent: true, paymentStatus: transition.status };
    const ledgerId = `${transition.ledgerType}_${id}`;
    const ledgerRef = db.doc(`revenueLedger/${ledgerId}`);
    const ledger = await transaction.get(ledgerRef);
    if (ledger.exists) return { ok: true, idempotent: true, paymentStatus: transition.status };
    const dateKey = businessDateParts().dateKey;
    const operationGuardRef = action === "refund" ? db.doc(`refundGuards/${hash(`${request.auth.uid}|${idempotencyKey}`)}`) : null;
    const operationGuard = operationGuardRef ? await transaction.get(operationGuardRef) : null;
    if (operationGuard?.exists) return { ok: true, idempotent: true, paymentStatus: "refunded" };
    const closing = await transaction.get(db.doc(`dailyClosings/${booking.branchId || "talkha"}_${dateKey}`));
    if (closing.exists) throw new HttpsError("failed-precondition", "تم إغلاق يوم الفرع؛ يلزم إجراء تسوية بصلاحية مدير");
    const activeShift = await ledgerShiftInTransaction(transaction, booking.branchId, transition.method === "cash" && settings.cashDrawerEnabled === true, request);
    const refundShiftRef = action === "refund" && transition.method === "cash" && activeShift ? activeShift.ref : null;
    const refundShift = refundShiftRef ? activeShift.snapshot : null;
    const cashSaleShiftRef = action === "markPaid" && transition.method === "cash" && activeShift ? activeShift.ref : null;
    const refundableInventory = action === "refund" && !booking.inventoryReleased ? (booking.items || []).filter(item => item.kind === "inventory" && item.id) : [];
    const refundableSnapshots = refundableInventory.length ? await transaction.getAll(...refundableInventory.map(item => db.doc(`inventoryItems/${item.id}`))) : [];
    const revenueBreakdown = calculateRevenueBreakdown(booking.items || [], transition.ledgerAmount);
    const workerBreakdown = new Map();
    const attributedItems=normalizeLineWorkers(booking.items||[],booking.staffId).filter(item=>item.workerId&&item.workerId!=="none");const attributedSubtotal=attributedItems.reduce((sum,item)=>sum+Number(item.lineTotal||0),0);attributedItems.forEach(item=>workerBreakdown.set(item.workerId,(workerBreakdown.get(item.workerId)||0)+(attributedSubtotal?Number(item.lineTotal||0)/attributedSubtotal*Number(revenueBreakdown.services||0):0)));
    if (booking.phoneHash && ((action === "markPaid" && booking.status === "completed") || action === "refund")) {
      await applyRewards(transaction, { booking: { ...booking, code: booking.code || id }, customerRef: db.doc(`customers/${booking.phoneHash}`), settings, now, reverse: action === "refund" });
    }
    const targetDateKey = action === "refund" ? sanitizeText(booking.serviceTargetsDateKey || booking.bookingDate || dateKey, 10) : dateKey;
    const targetEntries = action === "markPaid" && booking.status === "completed" && !booking.serviceTargetsPosted
      ? serviceTargetEntries(booking.items || [])
      : action === "refund" && booking.serviceTargetsPosted
        ? serviceTargetEntries(booking.items || [])
        : [];
    if (targetEntries.length) postServiceMonthlyTargets(transaction, { items: booking.items || [], branchId: booking.branchId || "talkha", dateKey: targetDateKey, direction: action === "refund" ? -1 : 1, now });
    transaction.create(ledgerRef, { bookingId: id, bookingCode: booking.code, branchId: booking.branchId, ...(activeShift ? { shiftId: activeShift.ref.id } : {}), amount: transition.ledgerAmount, revenueBreakdown, workerBreakdown: Object.fromEntries(workerBreakdown), type: transition.ledgerType, paymentMethod: transition.method, source: booking.source || null, ...(booking.staffId ? { staffId: sanitizeText(booking.staffId, 100) } : {}), itemIds: booking.itemIds || [], dateKey, reason: action === "refund" ? reason : null, requestId: action === "refund" ? idempotencyKey : null, createdAt: now, createdBy: request.auth.uid });
    transaction.update(ref, { paymentStatus: transition.status, orderState: action === "refund" ? "REFUNDED" : "PAID", financialPosted: action !== "refund", ...(cashSaleShiftRef ? { cashPosted: true } : {}), paymentMethod: transition.method, paidAt: action === "markPaid" ? now : booking.paidAt || null, refundedAt: action === "refund" ? now : null, refundReason: action === "refund" ? reason : null, refundedBy: action === "refund" ? request.auth.uid : null, serviceTargetsPosted: action === "refund" ? false : Boolean(booking.serviceTargetsPosted) || targetEntries.length > 0, serviceTargetsDateKey: action === "refund" ? booking.serviceTargetsDateKey || null : targetEntries.length ? targetDateKey : booking.serviceTargetsDateKey || null, inventoryReleased: refundableInventory.length ? true : Boolean(booking.inventoryReleased), updatedAt: now });
    refundableSnapshots.forEach((inventory, index) => {
      if (inventory.exists && inventory.data().branchId !== booking.branchId) throw new HttpsError("permission-denied", "الصنف تابع لفرع آخر");
      if (inventory.exists) transaction.update(inventory.ref, { stockQty: FieldValue.increment(Math.max(1, Number(refundableInventory[index].qty || 1))), updatedAt: now });
      transaction.create(db.doc(`stockMovements/${id}_${refundableInventory[index].id}_refund`), { inventoryItemId: refundableInventory[index].id, branchId: booking.branchId, bookingId: id, quantity: Math.max(1, Number(refundableInventory[index].qty || 1)), type: "refund-reversal", dateKey, reason, createdAt: now, createdBy: request.auth.uid });
    });
    if (operationGuardRef) transaction.create(operationGuardRef, { bookingId: id, reason, actorUid: request.auth.uid, createdAt: now, expiresAt: Timestamp.fromMillis(Date.now() + 30 * 24 * 60 * 60 * 1000) });
    if (cashSaleShiftRef) {
      const cashSaleShift = activeShift.snapshot.data();
      const amount = transition.ledgerAmount;
      const nextShift = {
        ...cashSaleShift,
        cashSales: Number(cashSaleShift.cashSales || 0) + amount
      };
      transaction.update(cashSaleShiftRef, {
        cashSales: FieldValue.increment(amount),
        expectedCash: calculateExpectedCash(nextShift),
        updatedAt: now
      });
      transaction.create(db.doc(`cashMovements/sale_${id}`), {
        type: "CASH_SALE",
        amount,
        bookingId: id,
        receiptNumber: booking.receiptNumber || booking.code || id,
        branchId: booking.branchId,
        shiftId: cashSaleShiftRef.id,
        businessDate: dateKey,
        actorUid: request.auth.uid,
        createdAt: now
      });
    }
    if (refundShiftRef && refundShift) {
      const refundAmount = Math.abs(transition.ledgerAmount);
      const nextShift = { ...refundShift.data(), cashRefunds: Number(refundShift.data().cashRefunds || 0) + refundAmount };
      transaction.update(refundShiftRef, { cashRefunds: FieldValue.increment(refundAmount), expectedCash: calculateExpectedCash(nextShift), updatedAt: now });
      transaction.create(db.doc(`cashMovements/refund_${id}`), { type: "CASH_REFUND", amount: refundAmount, bookingId: id, receiptNumber: booking.receiptNumber || booking.code || id, branchId: booking.branchId || "talkha", shiftId: refundShiftRef.id, businessDate: dateKey, reason, actorUid: request.auth.uid, createdAt: now });
    }
    workerBreakdown.forEach((amount, workerId) => transaction.update(db.doc(`staff/${workerId}`), { revenueTotal: FieldValue.increment(amount), updatedAt: now }));
    workerBreakdown.forEach((amount, workerId) => postWorkerMonthlyRevenue(transaction, { workerId, branchId: booking.branchId || "talkha", dateKey, amount, now }));
    if (booking.phoneHash) transaction.update(db.doc(`customers/${booking.phoneHash}`), { totalSpent: FieldValue.increment(transition.ledgerAmount), updatedAt: now });
    transaction.set(db.collection("activityLogs").doc(), { ...auditActor(request), action: action === "refund" ? "refund-order" : "mark-paid", collection: "bookings", entityId: id, branchId: booking.branchId, amount: transition.ledgerAmount, reason: action === "refund" ? reason : null, userId: request.auth.uid, requestId: action === "refund" ? idempotencyKey : null, createdAt: now });
    return { ok: true, paymentStatus: transition.status };
  });
});

async function authenticatedCustomer(request) {
  return liveCustomerIdentity(request, {
    getUser: async uid => (await import('firebase-admin/auth')).getAuth().getUser(uid),
    normalizePhone, hash, HttpsError
  });
}

export const getCustomerHistory = onCall(publicOptions, async request => {
  const identity = await authenticatedCustomer(request);
  await enforceRateLimit(request,'customer_history',120,15*60*1000,identity.uid);
  return customerRecordPage({db,FieldPath,Timestamp,identity,kind:request.data?.kind,cursor:request.data?.cursor,today:businessDateParts().dateKey,cleanDoc,fail:()=>new HttpsError('invalid-argument','صفحة السجل غير صحيحة؛ حدّث حسابك')});
});

export const getCustomerPortal = onCall(publicOptions, async request => {
  const identity = await authenticatedCustomer(request);
  await enforceRateLimit(request, "customer_portal", 60, 15 * 60 * 1000, identity.uid);
  const customerRef = db.doc(`customers/${identity.customerId}`);
  if (request.data?.profileOnly === true) {
    const snapshot = await customerRef.get();
    return { customer: { ...publicCustomerProfile(snapshot.data()), phone: identity.phone } };
  }
  const customerPage = kind => customerRecordPage({db,FieldPath,Timestamp,identity,kind,today:businessDateParts().dateKey,cleanDoc,fail:()=>new HttpsError('invalid-argument','صفحة غير صحيحة')});
  const [historyPage, walletPage, upcomingPage, offersSnapshot] = await Promise.all([
    customerPage('history'), customerPage('wallet'), customerPage('upcoming'),
    db.collection("offers").where("active", "==", true).limit(20).get()
  ]);
  const customer = await db.runTransaction(async transaction => {
    const snapshot = await transaction.get(customerRef);
    const record = snapshot.data() || {};
    const qrToken = record.qrToken || customerQrToken();
    if (!snapshot.exists) {
      const local = identity.phone;
      const variants = [local, `2${local}`, `+2${local}`, local.slice(1)];
      const legacy = await transaction.get(db.collection("customers").where("phone", "in", variants).limit(10));
      if (legacy.docs.some(item => item.id !== identity.customerId)) throw new HttpsError("failed-precondition", "وجدنا سجل عميل قديم لهذا الرقم يحتاج مراجعة آمنة؛ تواصل مع الفرع لربط حسابك");
      const previous = historyPage.items[0]?.customer || {};
      transaction.create(customerRef, { phone: identity.phone, firstName: sanitizeText(previous.firstName, 50), lastName: sanitizeText(previous.lastName, 50), qrToken, authUid: identity.uid, bookingCount: historyPage.items.length, pointsBalance: 0, cashbackBalance: 0, createdAt: FieldValue.serverTimestamp() });
      return { ...record, firstName: sanitizeText(previous.firstName, 50), lastName: sanitizeText(previous.lastName, 50), bookingCount: historyPage.items.length, qrToken };
    } else if (record.authUid !== identity.uid || !record.qrToken || record.phone !== identity.phone) {
      transaction.set(customerRef, { authUid: identity.uid, phone: identity.phone, qrToken, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
    }
    return { ...record, qrToken };
  });
  const qrToken = customer.qrToken;
  const bookings = historyPage.items;
  return {
    customer: { ...publicCustomerProfile(customer), firstName: customer.firstName || "", lastName: customer.lastName || "", phone: identity.phone, qrToken, bookingCount: Number(customer.bookingCount || historyPage.items.length || 0), completedVisits: Number(customer.completedVisits || 0), noShowCount: Number(customer.noShowCount || 0), lastBranchId: customer.lastBranchId || null, whatsappOptIn: customer.whatsappOptIn === true, pointsBalance: Number(customer.pointsBalance || 0), cashbackBalance: Number(customer.cashbackBalance || 0), favoriteStaffId: customer.favoriteStaffId || null },
    upcomingBookings: upcomingPage.items,
    historyCursors: {history:historyPage.nextCursor,wallet:walletPage.nextCursor,upcoming:upcomingPage.nextCursor},
    bookingHistory: bookings.slice(0, 20),
    lastBooking: bookings.find(item => !["cancelled", "rejected"].includes(item.status)) || null,
    walletActivity: walletPage.items,
    offers: offersSnapshot.docs.map(cleanDoc).filter(offer => offerAtBranch(offer, customer.lastBranchId || "", new Date()))
  };
});

export const saveCustomerProfile = onCall(publicOptions, async request => {
  const identity = await authenticatedCustomer(request);
  await enforceRateLimit(request, 'customer_profile_save', 12, 15 * 60 * 1000, identity.uid);
  let profile;
  try { profile = parseCustomerProfile(request.data, businessDateParts().dateKey); }
  catch(error) { throw new HttpsError('invalid-argument', error.message); }
  if(profile.preferredBranchId) {
    const branch=await db.doc(`branches/${profile.preferredBranchId}`).get();
    if(!branch.exists || branch.data().active===false)throw new HttpsError('invalid-argument','الفرع المختار غير متاح');
  }
  const ref=db.doc(`customers/${identity.customerId}`);
  await db.runTransaction(async transaction=>{
    const snapshot=await transaction.get(ref);
    if(!snapshot.exists) {
      const local=identity.phone;
      const legacy=await transaction.get(db.collection('customers').where('phone','in',[local,`2${local}`,`+2${local}`,local.slice(1)]).limit(10));
      if(legacy.docs.some(row=>row.id!==identity.customerId))throw new HttpsError('failed-precondition','وجدنا سجلًا قديمًا لهذا الرقم؛ تواصل مع الفرع لربط حسابك بأمان');
    }
    const now=FieldValue.serverTimestamp();
    const record={...profile,phone:identity.phone,authUid:identity.uid,profileCompletedAt:now,updatedAt:now};
    if(!snapshot.exists)transaction.create(ref,{...record,qrToken:customerQrToken(),bookingCount:0,pointsBalance:0,cashbackBalance:0,createdAt:now});
    else transaction.set(ref,record,{merge:true});
  });
  return {ok:true,profile:{...profile,phone:identity.phone}};
});

export const saveFavoriteBarber = onCall(publicOptions, async request => {
  const identity = await authenticatedCustomer(request);
  const staffId = sanitizeText(request.data?.staffId, 100);
  const customerRef = db.doc(`customers/${identity.customerId}`);
  const staffRef = db.doc(`staff/${staffId}`);
  const [customer, staff] = await Promise.all([customerRef.get(), staffRef.get()]);
  if (!customer.exists) throw new HttpsError("not-found", "العميل غير موجود");
  if (!staff.exists || staff.data().active === false) throw new HttpsError("failed-precondition", "الحلاق غير متاح");
  const favoritePatch = { favoriteStaffId: staffId, favoriteStaffNameAr: sanitizeText(staff.data().nameAr, 100), authUid: identity.uid, updatedAt: FieldValue.serverTimestamp() };
  await runFinancialWrite(db, customerRef, (transaction, target) => transaction.update(target, favoritePatch));
  return { ok: true, staffId };
});

export const rotateCustomerQr = onCall(adminOptions, async request => {
  await requireLiveStaff(request);
  requireRole(request, ["admin"]); // Rotates a global identity shared across branches.
  const customerId = sanitizeText(request.data?.customerId, 100);
  const reason = sanitizeText(request.data?.reason, 300);
  const requestId = sanitizeText(request.data?.requestId, 100);
  if (!customerId || !reason || !/^[A-Za-z0-9_-]{16,100}$/.test(requestId)) throw new HttpsError("invalid-argument", "بيانات تجديد QR غير صحيحة");
  const customerRef = db.doc(`customers/${customerId}`);
  const guardRef = db.doc(`qrRotationGuards/${hash(`${request.auth.uid}|${requestId}`)}`);
  return db.runTransaction(async transaction => {
    const [customer, guard] = await transaction.getAll(customerRef, guardRef);
    if (!customer.exists) throw new HttpsError("not-found", "العميل غير موجود");
    if (!itemInAllowedBranch(customer.data(), branchesFor(request))) throw new HttpsError("permission-denied", "العميل تابع لفرع غير مسموح");
    if (guard.exists) return { ok: true, idempotent: true };
    const previousToken = sanitizeText(customer.data()?.qrToken, 200);
    const qrToken = customerQrToken();
    const now = FieldValue.serverTimestamp();
    if (previousToken) transaction.create(db.doc(`revokedQrTokens/${hash(previousToken)}`), { customerId, reason, revokedBy: request.auth.uid, revokedAt: now });
    transaction.update(customerRef, { qrToken, qrRotatedAt: now, updatedAt: now });
    transaction.create(guardRef, { customerId, createdAt: now, expiresAt: Timestamp.fromMillis(Date.now() + 7 * 24 * 60 * 60 * 1000) });
    transaction.set(db.collection("activityLogs").doc(), { ...auditActor(request), action: "rotate-customer-qr", targetType: "customer", targetId: customerId, branchId: customer.data()?.lastBranchId || null, reason, actorUid: request.auth.uid, requestId, createdAt: now });
    return { ok: true, qrToken };
  });
});

export const scanCustomerCode = onCall(adminOptions, async request => {
  await requireLiveStaff(request);
  requirePermission(request, hasPermission(request, "customers") ? "customers" : "pos");
  const code = sanitizeText(request.data?.code, 200);
  await enforceRateLimit(request, "customer_scan", 120, 15 * 60 * 1000, request.auth.uid);
  if (!/^mzc_[A-Za-z0-9_-]{20,100}$/.test(code)) throw new HttpsError("invalid-argument", "كود العميل غير صحيح");
  if ((await db.doc(`revokedQrTokens/${hash(code)}`).get()).exists) throw new HttpsError("failed-precondition", "تم إلغاء هذا الكود؛ استخدم QR الأحدث للعميل", { code: "QR_REVOKED" });
  const snapshot = await db.collection("customers").where("qrToken", "==", code).limit(1).get();
  if (snapshot.empty) throw new HttpsError("not-found", "العميل غير موجود أو تم إلغاء الكود");
  const customer = cleanDoc(snapshot.docs[0]);
  const bookings = (await scopedRows(scopedQueries("bookings", branchesFor(request), query => query.where("phoneHash", "==", customer.id).orderBy("createdAt", "desc").limit(5)))).sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || ""))).slice(0, 5);
  return { customer: { id: customer.id, firstName: customer.firstName, lastName: customer.lastName, phone: customer.phone, pointsBalance: Number(customer.pointsBalance || 0), cashbackBalance: Number(customer.cashbackBalance || 0) }, bookings };
});

export const findCustomerByPhone = onCall(adminOptions, async request => {
  await requireLiveStaff(request);
  if (!hasPermission(request, "customers") && !hasPermission(request, "pos")) throw new HttpsError("permission-denied", "لا تملك صلاحية البحث عن العملاء");
  let phone; try { phone=normalizePhone(request.data?.phone); } catch { throw new HttpsError("invalid-argument", "رقم الهاتف غير صحيح"); }
  await enforceRateLimit(request,"customer_phone_lookup",120,15*60*1000,request.auth.uid);
  branchesFor(request); // Operational identity lookup; it grants no customer-management or history access.
  const snapshot=await db.doc(`customers/${hash(phone)}`).get();if(!snapshot.exists)return {customer:null};const customer=cleanDoc(snapshot);
  return {customer:{id:customer.id,firstName:customer.firstName,lastName:customer.lastName,phone:customer.phone,pointsBalance:Number(customer.pointsBalance||0),cashbackBalance:Number(customer.cashbackBalance||0)}};
});

export const adjustCustomerWallet = onCall(adminOptions, async request => {
  await requireLiveStaff(request);
  requireRole(request, ["admin"]); // Wallet balance is global and has no safe per-branch ledger in legacy documents.
  const customerId = sanitizeText(request.data?.customerId, 100);
  const idempotencyKey = sanitizeText(request.data?.idempotencyKey, 100);
  const reason = sanitizeText(request.data?.reason, 300);
  const points = Math.trunc(Number(request.data?.points || 0));
  const cashback = Math.round(Number(request.data?.cashback || 0) * 100) / 100;
  if (!customerId || !reason || !/^[A-Za-z0-9_-]{16,100}$/.test(idempotencyKey) || !Number.isFinite(points) || !Number.isFinite(cashback) || (!points && !cashback)) throw new HttpsError("invalid-argument", "بيانات تعديل المحفظة غير صحيحة");
  const customerRef = db.doc(`customers/${customerId}`);
  const txRef = db.doc(`walletTransactions/adjust_${hash(`${request.auth.uid}|${idempotencyKey}`)}`);
  await db.runTransaction(async transaction => {
    const [customer, existing] = await transaction.getAll(customerRef, txRef);
    if (!customer.exists) throw new HttpsError("not-found", "العميل غير موجود");
    if (existing.exists) return;
    const nextPoints = Number(customer.data().pointsBalance || 0) + points;
    const nextCashback = Number(customer.data().cashbackBalance || 0) + cashback;
    if (nextPoints < 0 || nextCashback < 0) throw new HttpsError("failed-precondition", "الرصيد لا يسمح بهذا الخصم");
    const now = FieldValue.serverTimestamp();
    transaction.update(customerRef, { pointsBalance: FieldValue.increment(points), cashbackBalance: FieldValue.increment(cashback), walletUpdatedAt: now });
    transaction.create(txRef, { customerId, branchId: "all", type: "ADMIN_ADJUSTMENT", points, cashback, reason, createdBy: request.auth.uid, createdAt: now });
    transaction.set(db.collection("activityLogs").doc(), { ...auditActor(request), action: "wallet-adjustment", collection: "customers", entityId: customerId, points, cashback, reason, userId: request.auth.uid, createdAt: now });
  });
  return { ok: true };
});

export const updateWhatsappConsent = onCall(adminOptions, async request => {
  await requireLiveAdmin(request); // Consent is attached to the shared customer identity.
  const customerId = sanitizeText(request.data?.customerId, 100); const optedIn = request.data?.optedIn === true; const source = sanitizeText(request.data?.source || "in_branch", 60);
  const customerRef = db.doc(`customers/${customerId}`); const historyRef = db.collection("whatsappConsentHistory").doc();
  await db.runTransaction(async transaction => { const customer = await transaction.get(customerRef); if (!customer.exists) throw new HttpsError("not-found", "العميل غير موجود"); const now=FieldValue.serverTimestamp();transaction.update(customerRef,{whatsappOptIn:optedIn,whatsappConsentUpdatedAt:now,updatedAt:now});transaction.create(historyRef,{customerId,optedIn,source,updatedBy:request.auth.uid,createdAt:now}) });
  return { ok: true, optedIn };
});

export const updateOwnWhatsappConsent = onCall(publicOptions, async request => {
  const identity = await authenticatedCustomer(request);
  const optedIn = request.data?.optedIn;
  if (typeof optedIn !== "boolean") throw new HttpsError("invalid-argument", "اختر حالة موافقة صحيحة");
  const customerRef = db.doc(`customers/${identity.customerId}`);
  await db.runTransaction(async transaction => {
    const customer = await transaction.get(customerRef);
    if (!customer.exists || customer.data()?.authUid !== identity.uid || customer.data()?.phone !== identity.phone) throw new HttpsError("permission-denied", "تحقق من حساب العميل أولًا");
    if (customer.data()?.whatsappOptIn === optedIn) return;
    const now = FieldValue.serverTimestamp();
    transaction.update(customerRef, { whatsappOptIn: optedIn, whatsappConsentUpdatedAt: now, updatedAt: now });
    transaction.create(db.collection("whatsappConsentHistory").doc(), { customerId: identity.customerId, optedIn, source: "customer_account", updatedBy: identity.uid, createdAt: now });
  });
  return { ok: true, optedIn };
});

export const getWhatsappCampaignOptions = onCall(adminOptions, async request => {
  await requireMarketingGrant(request, "campaigns");
  const settings = await readSettings();
  const branchIds = request.auth.token.role === "admin" ? ["talkha", "mashaya"] : branchesFor(request);
  const snapshots = await Promise.all(branchIds.map(branchId => db.collection("offers").where("branchIds", "array-contains", branchId).orderBy("__name__").limit(50).get()));
  const offers = [...new Map(snapshots.flatMap(snapshot => snapshot.docs.map(document => [document.id, { id: document.id, ...document.data() }]))).values()]
    .filter(offer => branchIds.some(branch => offerAtBranch(offer, branch))).slice(0, 100)
    .map(offer => ({ id: offer.id, nameAr: offer.nameAr, branchIds: offer.branchIds, imageUrl: offer.imageUrl || null }));
  return { templates: (Array.isArray(settings.whatsappMarketingTemplates) ? settings.whatsappMarketingTemplates : []).filter(value => campaignTemplate(settings, value?.name)).map(value => ({ name: value.name, languageCode: value.languageCode || "ar", headerType: value.headerType })), offers, branchIds, testCustomerCount: Math.min(30, (settings.whatsappTestCustomerIds || []).length), enabled: settings.whatsappCampaignsEnabled === true };
});

export const checkWhatsappMarketingRecipient = onCall(adminOptions, async request => {
  await requireMarketingGrant(request, "campaigns");
  const customerId = sanitizeText(request.data?.customerId, 100);
  const offerId = sanitizeText(request.data?.offerId, 100);
  if (!/^[A-Za-z0-9_-]{1,100}$/.test(customerId)) throw new HttpsError("invalid-argument", "العميل غير صحيح");
  const customer = await db.doc(`customers/${customerId}`).get();
  if (!customer.exists || customer.data()?.whatsappOptIn !== true) throw new HttpsError("failed-precondition", "لا توجد موافقة واتساب مسجلة لهذا العميل");
  campaignScope(request, customer.data().lastBranchId);
  if (offerId) await campaignOffer(offerId, customer.data().lastBranchId);
  return { ok: true };
});

function campaignScope(request, branchId) {
  if (!/^(all|[a-z0-9-]{2,40})$/.test(branchId) || !campaignBranchAllowed(request.auth.token.role, branchesFor(request), branchId)) throw new HttpsError("permission-denied", "غير مصرح بهذا الفرع");
}
async function campaignOffer(offerId, branchId) {
  if (!/^[A-Za-z0-9_-]{1,100}$/.test(offerId)) throw new HttpsError("invalid-argument", "اختر عرضًا محفوظًا");
  const snapshot = await db.doc(`offers/${offerId}`).get();
  if (!offerAtBranch(snapshot.data(), branchId)) throw new HttpsError("failed-precondition", "العرض غير متاح لهذا الفرع أو انتهت صلاحيته");
  return snapshot.data();
}
async function campaignAudienceCount(branchId, testMode, settings) {
  if (testMode) {
    const ids = [...new Set((settings.whatsappTestCustomerIds || []).filter(value => /^[A-Za-z0-9_-]{1,100}$/.test(value)))].slice(0, 30);
    if (!ids.length) return 0;
    const snapshots = await db.getAll(...ids.map(id => db.doc(`customers/${id}`)));
    return snapshots.filter(snapshot => eligibleRecipient({ id: snapshot.id, ...snapshot.data() }, { branchId, testMode: true }, ids)).length;
  }
  let query = db.collection("customers").where("whatsappOptIn", "==", true);
  if (branchId !== "all") query = query.where("lastBranchId", "==", branchId);
  return Number((await query.count().get()).data().count || 0);
}

export const previewWhatsappCampaign = onCall(whatsappOptions, async request => {
  await requireMarketingGrant(request, "campaigns");
  const templateName = sanitizeText(request.data?.templateName, 120);
  const branchId = sanitizeText(request.data?.branchId || "all", 40).toLowerCase();
  campaignScope(request, branchId);
  const settings = await readSettings();
  const template = campaignTemplate(settings, templateName);
  if (!template) throw new HttpsError("failed-precondition", "القالب غير مضبوط في إعدادات النظام");
  const offerId = sanitizeText(request.data?.offerId, 100);
  const offer = await campaignOffer(offerId, branchId);
  if (template.headerType === "image" && !managedStoragePath(offer.imageUrl)) throw new HttpsError("failed-precondition", "القالب يحتاج صورة عرض مرفوعة في مساحة التخزين المعتمدة");
  const testMode = request.data?.testMode !== false;
  const eligibleCount = await campaignAudienceCount(branchId, testMode, settings);
  const recipientCap = Number(request.data?.recipientCap);
  return { offer: { id: offerId, nameAr: offer.nameAr, imageUrl: offer.imageUrl || null, oldPrice: offer.oldPrice, newPrice: offer.newPrice }, template, branchId, eligibleCount, recipientCapValid: Number.isInteger(recipientCap) && recipientCap >= 1 && recipientCap <= eligibleCount && recipientCap <= 1000, imageIncluded: template.headerType === "image", consentFiltered: true, testMode, killSwitchEnabled: settings.whatsappCampaignsEnabled === true, metaConfigured: Boolean(whatsappAccessToken.value() && whatsappPhoneNumberId.value()) };
});

export const createWhatsappCampaign = onCall(adminOptions, async request => {
  await requireMarketingGrant(request, "campaigns");
  const name = sanitizeText(request.data?.name, 120);
  const templateName = sanitizeText(request.data?.templateName, 120);
  const branchId = sanitizeText(request.data?.branchId || "all", 40).toLowerCase();
  const recipientCap = Number(request.data?.recipientCap);
  const idempotencyKey = sanitizeText(request.data?.idempotencyKey, 100);
  if (!name || !/^[a-z0-9_]{1,120}$/.test(templateName) || !/^[A-Za-z0-9_-]{16,100}$/.test(idempotencyKey)) throw new HttpsError("invalid-argument", "اسم الحملة أو القالب غير صحيح");
  campaignScope(request, branchId);
  const guardRef = db.doc(`campaignGuards/${hash(`${request.auth.uid}|${idempotencyKey}`)}`);
  const previousGuard = await guardRef.get();
  if (previousGuard.exists) {
    const previous = await db.doc(`campaigns/${previousGuard.data().campaignId}`).get();
    if (!previous.exists || previous.data()?.createdBy !== request.auth.uid) throw new HttpsError("permission-denied", "الحملة غير متاحة");
    campaignScope(request, previous.data().branchId);
    if (previous.data().state === "QUEUED" && (await readSettings()).whatsappCampaignsEnabled === true) await getAdminFunctions().taskQueue(processCampaignBatchResource).enqueue({ campaignId: previous.id });
    return { ok: true, campaignId: previous.id, state: previous.data().state, idempotent: true };
  }
  const settings = await readSettings();
  if (settings.whatsappCampaignsEnabled !== true) throw new HttpsError("failed-precondition", "إرسال الحملات متوقف من إعدادات النظام");
  if (!whatsappAccessToken.value() || !whatsappPhoneNumberId.value()) throw new HttpsError("failed-precondition", "إعداد Meta غير مكتمل");
  const offerId = sanitizeText(request.data?.offerId, 100);
  const offer = await campaignOffer(offerId, branchId);
  const template = campaignTemplate(settings, templateName);
  if (!template) throw new HttpsError("failed-precondition", "القالب غير مضبوط في إعدادات النظام");
  if (template.headerType === "image" && !managedStoragePath(offer.imageUrl)) throw new HttpsError("failed-precondition", "الصورة غير صالحة لهذا القالب");
  const testMode = request.data?.testMode !== false;
  const eligibleCount = await campaignAudienceCount(branchId, testMode, settings);
  if (!Number.isInteger(recipientCap) || recipientCap < 1 || recipientCap > Math.min(eligibleCount, 1000)) throw new HttpsError("failed-precondition", "لا يوجد عملاء مؤهلون ضمن الحد المختار");
  const campaignRef = db.collection("campaigns").doc();
  const created = await db.runTransaction(async transaction => {
    const guard = await transaction.get(guardRef);
    if (guard.exists) return { campaignId: guard.data().campaignId, idempotent: true };
    const now = FieldValue.serverTimestamp();
    transaction.create(campaignRef, { name, offerId, offerName: sanitizeText(offer.nameAr, 120), offerOldPrice: Number(offer.oldPrice || 0), offerNewPrice: Number(offer.newPrice || 0), offerEndAt: offer.endAt || null, imageUrl: template.headerType === "image" ? offer.imageUrl : null, templateName, languageCode: template.languageCode, headerType: template.headerType, bodyVariables: template.bodyVariables, branchId, state: "QUEUED", testMode: request.data?.testMode !== false, recipientCap, eligibleCount, targetedCount: 0, sentCount: 0, failedCount: 0, lastCustomerId: null, createdBy: request.auth.uid, createdRole: request.auth.token.role, requestId: idempotencyKey, createdAt: now, updatedAt: now });
    transaction.create(guardRef, { campaignId: campaignRef.id, createdBy: request.auth.uid, createdAt: now, expiresAt: Timestamp.fromMillis(Date.now() + 7 * 24 * 60 * 60 * 1000) });
    transaction.set(db.collection("activityLogs").doc(), { ...auditActor(request), action: "campaign-created", targetType: "campaign", targetId: campaignRef.id, campaignId: campaignRef.id, offerId, recipientCap, testMode, branchId, actorUid: request.auth.uid, requestId: idempotencyKey, createdAt: now });
    transaction.set(db.collection("activityLogs").doc(), { ...auditActor(request), action: "campaign-started", targetType: "campaign", targetId: campaignRef.id, campaignId: campaignRef.id, offerId, recipientCap, testMode, branchId, createdAt: now });
    return { campaignId: campaignRef.id, idempotent: false };
  });
  if (created.idempotent) {
    const previous = await db.doc(`campaigns/${created.campaignId}`).get();
    if (!previous.exists || previous.data()?.createdBy !== request.auth.uid) throw new HttpsError("permission-denied", "الحملة غير متاحة");
    campaignScope(request, previous.data().branchId);
    if (previous.data().state === "QUEUED") await getAdminFunctions().taskQueue(processCampaignBatchResource).enqueue({ campaignId: created.campaignId });
    return { ok: true, campaignId: created.campaignId, state: previous.data().state, idempotent: true };
  }
  await getAdminFunctions().taskQueue(processCampaignBatchResource).enqueue({ campaignId: campaignRef.id });
  return { ok: true, campaignId: campaignRef.id, state: "QUEUED" };
});

export const sendWhatsappReceipt = onCall(whatsappOptions, async request => {
  await requireLiveStaff(request);
  requirePermission(request, "pos");
  await enforceRateLimit(request, "whatsapp_receipt", 60, 15 * 60 * 1000, request.auth.uid);
  const bookingId = sanitizeText(request.data?.bookingId, 100);
  const bookingSnapshot = await db.doc(`bookings/${bookingId}`).get();
  if (!bookingSnapshot.exists) throw new HttpsError("not-found", "الشيك غير موجود");
  const booking = bookingSnapshot.data(); requireBranchAccess(request, booking.branchId);
  const settings = await readSettings();
  if (settings.whatsappReceiptsEnabled !== true) throw new HttpsError("failed-precondition", "إرسال الشيكات عبر واتساب متوقف");
  const accessToken = whatsappAccessToken.value(); const phoneNumberId = whatsappPhoneNumberId.value();
  if (!accessToken || !/^[0-9]{5,25}$/.test(phoneNumberId || "")) throw new HttpsError("failed-precondition", "إعداد Meta غير مكتمل");
  const templateName = sanitizeText(settings.whatsappReceiptTemplate, 120);
  if (!/^[a-z0-9_]{1,120}$/.test(templateName)) throw new HttpsError("failed-precondition", "قالب شيك واتساب غير مضبوط");
  const guardRef = db.doc(`whatsappOperations/receipt_${bookingId}`);
  const claim = await db.runTransaction(async transaction => {
    const guard = await transaction.get(guardRef);
    if (guard.data()?.status === "SENT") return "SENT";
    if (guard.data()?.status === "SENDING" && Number(guard.data()?.leaseUntil?.toMillis?.() || 0) > Date.now()) return "BUSY";
    transaction.set(guardRef, { bookingId, status: "SENDING", leaseUntil: Timestamp.fromMillis(Date.now() + 2 * 60 * 1000), updatedAt: FieldValue.serverTimestamp() }, { merge: true });
    return "CLAIMED";
  });
  if (claim === "SENT") return { ok: true, idempotent: true };
  if (claim === "BUSY") throw new HttpsError("already-exists", "إرسال الشيك جارٍ بالفعل");
  const phone = normalizePhone(booking.phone).replace(/^0/, "20");
  const itemText = (booking.items || []).map(item => `${item.nameAr}: ${item.workerNameAr || booking.staffNameAr || "—"}`).join("، ").slice(0, 900);
  const response = await fetch(`https://graph.facebook.com/v22.0/${phoneNumberId}/messages`, { method: "POST", headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" }, body: JSON.stringify({ messaging_product: "whatsapp", to: phone, type: "template", template: { name: templateName, language: { code: "ar" }, components: [{ type: "body", parameters: [booking.branchNameAr || booking.branchId, booking.code || bookingId, itemText, String(booking.total || 0), booking.paymentStatus || "unpaid"].map(text => ({ type: "text", text: String(text) })) }] } }) });
  const responseBody = await response.json().catch(() => ({}));
  if (!response.ok) { await guardRef.set({ bookingId, status: "FAILED", statusCode: response.status, updatedAt: FieldValue.serverTimestamp() }, { merge: true }); throw new HttpsError("unavailable", "تعذر إرسال الشيك عبر Meta حاليًا"); }
  const metaMessageId = sanitizeText(responseBody?.messages?.[0]?.id, 200) || null;
  const now = FieldValue.serverTimestamp();
  const batch = db.batch();
  batch.set(guardRef, { bookingId, customerId: booking.phoneHash || null, status: "SENT", deliveryStatus: "sent", metaMessageId, leaseUntil: null, sentBy: request.auth.uid, sentAt: now }, { merge: true });
  batch.set(db.collection("activityLogs").doc(), { ...auditActor(request), action: "send-whatsapp-receipt", targetType: "booking", targetId: bookingId, branchId: booking.branchId, actorUid: request.auth.uid, createdAt: now });
  await batch.commit();
  return { ok: true };
});

export const updateWhatsappCampaignState = onCall(adminOptions, async request => {
  await requireMarketingGrant(request, "campaigns");
  const campaignId = sanitizeText(request.data?.campaignId, 100);
  const action = sanitizeText(request.data?.action, 20).toUpperCase();
  if (!campaignId || !CAMPAIGN_STATES[action]) throw new HttpsError("invalid-argument", "طلب الحملة غير صحيح");
  const ref = db.doc(`campaigns/${campaignId}`);
  const snapshot = await ref.get();
  if (!snapshot.exists) throw new HttpsError("not-found", "الحملة غير موجودة");
  campaignScope(request, snapshot.data().branchId);
  const next = CAMPAIGN_STATES[action]?.[snapshot.data().state];
  if (!next) throw new HttpsError("failed-precondition", "لا يمكن تنفيذ هذا الإجراء على حالة الحملة الحالية");
  await db.runTransaction(async transaction => {
    const current = await transaction.get(ref);
    if (!current.exists || CAMPAIGN_STATES[action]?.[current.data().state] !== next) throw new HttpsError("failed-precondition", "تغيرت حالة الحملة؛ حدّث الصفحة");
    transaction.update(ref, { state: next, updatedAt: FieldValue.serverTimestamp() });
    transaction.create(db.collection("activityLogs").doc(), { ...auditActor(request), action: { PAUSE: "campaign-paused", RESUME: "campaign-resumed", CANCEL: "campaign-cancelled" }[action], targetType: "campaign", targetId: campaignId, campaignId, offerId: current.data().offerId || null, recipientCap: current.data().recipientCap, testMode: current.data().testMode, branchId: current.data().branchId, createdAt: FieldValue.serverTimestamp() });
  });
  if (action === "RESUME") await getAdminFunctions().taskQueue(processCampaignBatchResource).enqueue({ campaignId });
  return { ok: true, state: next };
});

export const getWhatsappCampaignRecipients = onCall(adminOptions, async request => {
  await requireMarketingGrant(request, "campaigns");
  const campaignId = sanitizeText(request.data?.campaignId, 100);
  if (!/^[A-Za-z0-9_-]{1,100}$/.test(campaignId)) throw new HttpsError("invalid-argument", "الحملة غير صحيحة");
  const campaign = await db.doc(`campaigns/${campaignId}`).get();
  if (!campaign.exists) throw new HttpsError("not-found", "الحملة غير موجودة");
  campaignScope(request, campaign.data().branchId);
  const cursor = sanitizeText(request.data?.cursor, 100);
  let query = db.collection("campaignRecipients").where("campaignId", "==", campaignId).orderBy("__name__").limit(25);
  if (cursor) query = query.startAfter(cursor);
  const rows = await query.get();
  return { items: rows.docs.map(document => ({ id: document.id, customerId: document.data().customerId, customerName: document.data().customerName || null, phoneMasked: document.data().phoneMasked || null, status: document.data().status, deliveryStatus: document.data().deliveryStatus || null, sentAt: document.data().sentAt || null, failureCode: document.data().deliveryErrorCode || document.data().error || null })), nextCursor: rows.size === 25 ? rows.docs.at(-1).id : null };
});

export const getWhatsappCampaignStats = onCall(adminOptions, async request => {
  await requireMarketingGrant(request, "campaigns");
  const campaignId = sanitizeText(request.data?.campaignId, 100);
  if (!/^[A-Za-z0-9_-]{1,100}$/.test(campaignId)) throw new HttpsError("invalid-argument", "الحملة غير صحيحة");
  const snapshot = await db.doc(`campaigns/${campaignId}`).get();
  if (!snapshot.exists) throw new HttpsError("not-found", "الحملة غير موجودة");
  campaignScope(request, snapshot.data().branchId);
  const base = db.collection("campaignRecipients").where("campaignId", "==", campaignId);
  const [delivered, read, deliveryFailed] = await Promise.all(["delivered", "read", "failed"].map(status => base.where("deliveryStatus", "==", status).count().get()));
  const campaign = snapshot.data();
  return { eligible: Number(campaign.eligibleCount || 0), targeted: Number(campaign.targetedCount || 0), sent: Number(campaign.sentCount || 0), delivered: Number(delivered.data().count || 0) + Number(read.data().count || 0), read: Number(read.data().count || 0), failed: Number(campaign.failedCount || 0) + Number(deliveryFailed.data().count || 0), skipped: Number(campaign.skippedCount || 0), remaining: Math.max(0, Number(campaign.recipientCap || 0) - Number(campaign.targetedCount || 0)) };
});

export const processCampaignBatch = onTaskDispatched({ region, secrets: [whatsappAccessToken, whatsappPhoneNumberId], timeoutSeconds: 300, retryConfig: { maxAttempts: 5, minBackoffSeconds: 30 }, rateLimits: { maxConcurrentDispatches: 2 } }, async request => {
  const campaignId = sanitizeText(request.data?.campaignId, 100);
  const ref = db.doc(`campaigns/${campaignId}`);
  const snapshot = await ref.get();
  if (!snapshot.exists || !["QUEUED", "SENDING"].includes(snapshot.data().state)) return;
  const campaign = snapshot.data();
  const settings = await readSettings();
  if (campaign.createdRole && campaign.createdRole !== "admin") {
    const creator = await db.doc(`users/${campaign.createdBy}`).get();
    if (!creator.exists || creator.data()?.role !== campaign.createdRole || !creator.data()?.permissions?.includes("campaigns")
        || (campaign.branchId !== "all" && !creator.data()?.branchIds?.includes(campaign.branchId))) {
      await ref.update({ state: "PAUSED", lastError: "CREATOR_PERMISSION_REVOKED", updatedAt: FieldValue.serverTimestamp() });
      return;
    }
  }
  if (settings.whatsappCampaignsEnabled !== true) { await ref.update({ state: "PAUSED", lastError: "FEATURE_DISABLED", updatedAt: FieldValue.serverTimestamp() }); return; }
  const accessToken = whatsappAccessToken.value(); const phoneNumberId = whatsappPhoneNumberId.value();
  if (!accessToken || !/^[0-9]{5,25}$/.test(phoneNumberId || "")) { await ref.update({ state: "PAUSED", lastError: "META_NOT_CONFIGURED", updatedAt: FieldValue.serverTimestamp() }); return; }
  const remaining = Number(campaign.recipientCap || 100) - Number(campaign.targetedCount || 0);
  if (remaining <= 0) { const hasFailures = Number(campaign.failedCount || 0) > 0; await ref.update({ state: hasFailures ? "PARTIAL" : "COMPLETED", ...(!hasFailures ? { lastError: FieldValue.delete() } : {}), completedAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() }); return; }
  let customerDocs;
  if (campaign.testMode) {
    const testIds = [...new Set((settings.whatsappTestCustomerIds || []).filter(id => /^[A-Za-z0-9_-]{1,100}$/.test(id)))].slice(0, 30);
    customerDocs = testIds.length ? (await db.getAll(...testIds.map(id => db.doc(`customers/${id}`)))).filter(doc => doc.exists && (!campaign.lastCustomerId || doc.id > campaign.lastCustomerId)).sort((a, b) => a.id.localeCompare(b.id)).slice(0, 20) : [];
  } else {
    let query = db.collection("customers").where("whatsappOptIn", "==", true);
    if (campaign.branchId && campaign.branchId !== "all") query = query.where("lastBranchId", "==", campaign.branchId);
    query = query.orderBy("__name__").limit(20);
    if (campaign.lastCustomerId) query = query.startAfter(campaign.lastCustomerId);
    customerDocs = (await query.get()).docs;
  }
  if (!customerDocs.length) { const hasFailures = Number(campaign.failedCount || 0) > 0; await ref.update({ state: hasFailures ? "PARTIAL" : "COMPLETED", ...(!hasFailures ? { lastError: FieldValue.delete() } : {}), completedAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() }); return; }
  await ref.update({ state: "SENDING", updatedAt: FieldValue.serverTimestamp() });
  const offerSnapshot = await db.doc(`offers/${campaign.offerId}`).get();
  const offer = offerSnapshot.data();
  if (!offer || !offerAtBranch(offer, campaign.branchId)) { await ref.update({ state: "PAUSED", lastError: "OFFER_UNAVAILABLE", updatedAt: FieldValue.serverTimestamp() }); return; }
  const template = campaignTemplate(settings, campaign.templateName);
  if (!template || template.headerType !== campaign.headerType || (template.headerType === "image" && !managedStoragePath(campaign.imageUrl))) { await ref.update({ state: "PAUSED", lastError: "TEMPLATE_UNAVAILABLE", updatedAt: FieldValue.serverTimestamp() }); return; }
  let sent = 0; let failed = 0; let skipped = 0; let targeted = 0;
  for (const customerSnapshot of customerDocs) {
    if (targeted >= remaining) break;
    const recipientRef = db.doc(`campaignRecipients/${campaignId}_${customerSnapshot.id}`);
    const customerRef = db.doc(`customers/${customerSnapshot.id}`);
    const claim = await db.runTransaction(async transaction => {
      const [currentCampaign, currentCustomer, existing] = await Promise.all([transaction.get(ref), transaction.get(customerRef), transaction.get(recipientRef)]);
      if (!["QUEUED", "SENDING"].includes(currentCampaign.data()?.state) || Number(currentCampaign.data()?.targetedCount || 0) >= Number(campaign.recipientCap)) return "STOP";
      if (existing.exists) return "SEEN"; // An uncertain Meta send must never be retried automatically.
      if (!eligibleRecipient({ id: customerSnapshot.id, ...currentCustomer.data() }, campaign, settings.whatsappTestCustomerIds || [])) {
        transaction.create(recipientRef, { campaignId, customerId: customerSnapshot.id, status: "SKIPPED_CONSENT", updatedAt: FieldValue.serverTimestamp(), createdAt: FieldValue.serverTimestamp() });
        transaction.update(ref, { skippedCount: FieldValue.increment(1) });
        return "SKIPPED";
      }
      const phoneDigits = String(currentCustomer.data().phone || "").replace(/\D/g, "");
      transaction.create(recipientRef, { campaignId, customerId: customerSnapshot.id, customerName: sanitizeText(currentCustomer.data().firstName, 50), phoneMasked: phoneDigits ? `***${phoneDigits.slice(-4)}` : null, status: "SENDING", attempts: 1, leaseUntil: Timestamp.fromMillis(Date.now() + 2 * 60 * 1000), updatedAt: FieldValue.serverTimestamp(), createdAt: FieldValue.serverTimestamp() });
      transaction.update(ref, { targetedCount: FieldValue.increment(1) });
      return { customer: currentCustomer.data() };
    });
    if (claim === "STOP") break;
    if (claim === "SEEN") continue;
    if (claim === "SKIPPED") { skipped++; continue; }
    targeted++;
    try {
      const phone = normalizePhone(claim.customer.phone).replace(/^0/, "20");
      const components = campaignComponents(template, { nameAr: campaign.offerName, oldPrice: campaign.offerOldPrice, newPrice: campaign.offerNewPrice, endAt: campaign.offerEndAt, imageUrl: campaign.imageUrl }, claim.customer, campaign.branchId === "all" ? "مزين مصر" : campaign.branchId === "talkha" ? "طلخا" : "المشاية");
      const response = await fetch(`https://graph.facebook.com/v22.0/${phoneNumberId}/messages`, { method: "POST", headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" }, signal: AbortSignal.timeout(10000), body: JSON.stringify({ messaging_product: "whatsapp", to: phone, type: "template", template: { name: template.name, language: { code: template.languageCode }, ...(components.length ? { components } : {}) } }) });
      const responseBody = await response?.json().catch(() => ({}));
      if (!response?.ok) throw new Error(`META_${response?.status || "NETWORK"}`);
      const metaMessageId = sanitizeText(responseBody?.messages?.[0]?.id, 200) || null;
      await db.runTransaction(async transaction => {
        const existing = await transaction.get(recipientRef);
        if (existing.data()?.status !== "SENDING") return;
        transaction.update(recipientRef, { status: "SENT", deliveryStatus: "sent", metaMessageId, leaseUntil: null, sentAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() });
        transaction.update(ref, { sentCount: FieldValue.increment(1) });
      }); sent++;
    } catch (error) {
      await db.runTransaction(async transaction => {
        const existing = await transaction.get(recipientRef);
        if (existing.data()?.status !== "SENDING") return;
        transaction.update(recipientRef, { status: "FAILED", leaseUntil: null, error: sanitizeText(error.message, 100), updatedAt: FieldValue.serverTimestamp() });
        transaction.update(ref, { failedCount: FieldValue.increment(1) });
      }); failed++;
    }
  }
  const lastCustomerId = customerDocs.at(-1).id;
  const nextTargeted = Number(campaign.targetedCount || 0) + targeted;
  const complete = customerDocs.length < 20 || nextTargeted >= Number(campaign.recipientCap || 100);
  const shouldContinue = await db.runTransaction(async transaction => {
    const latest = await transaction.get(ref);
    if (!["QUEUED", "SENDING"].includes(latest.data()?.state)) return false;
    const finished = complete || Number(latest.data()?.targetedCount || 0) >= Number(campaign.recipientCap || 100);
    const hasFailures = Number(latest.data()?.failedCount || 0) > 0;
    transaction.update(ref, { state: finished ? (hasFailures ? "PARTIAL" : "COMPLETED") : "QUEUED", ...(finished && !hasFailures ? { lastError: FieldValue.delete() } : {}), lastCustomerId, updatedAt: FieldValue.serverTimestamp(), ...(finished ? { completedAt: FieldValue.serverTimestamp() } : {}) });
    return !finished;
  });
  if (shouldContinue) await getAdminFunctions().taskQueue(processCampaignBatchResource).enqueue({ campaignId }, { scheduleDelaySeconds: 2 });
});

function validMetaSignature(request) {
  const signature = String(request.get("x-hub-signature-256") || "");
  return verifyMetaSignature(signature, request.rawBody, whatsappAppSecret.value());
}

export const whatsappWebhook = onRequest(whatsappWebhookOptions, async (request, response) => {
  response.set("Cache-Control", "no-store");
  if (request.method === "GET") {
    const mode = String(request.query["hub.mode"] || "");
    const token = String(request.query["hub.verify_token"] || "");
    const challenge = String(request.query["hub.challenge"] || "");
    if (mode !== "subscribe" || !challenge || token !== whatsappWebhookVerifyToken.value()) return response.status(403).send("verification failed");
    return response.status(200).send(challenge);
  }
  if (request.method !== "POST") return response.status(405).send("method not allowed");
  if (!request.rawBody || request.rawBody.length > 256 * 1024) return response.status(413).send("payload too large");
  if (!validMetaSignature(request)) return response.status(401).send("invalid signature");
  const statuses = (Array.isArray(request.body?.entry) ? request.body.entry : [])
    .flatMap(entry => Array.isArray(entry?.changes) ? entry.changes : [])
    .flatMap(change => Array.isArray(change?.value?.statuses) ? change.value.statuses : [])
    .slice(0, 100);
  for (const item of statuses) {
    const metaMessageId = sanitizeText(item?.id, 200);
    const deliveryStatus = sanitizeText(item?.status, 30).toLowerCase();
    if (!metaMessageId || !["sent", "delivered", "read", "failed"].includes(deliveryStatus)) continue;
    const [receipts, recipients] = await Promise.all([
      db.collection("whatsappOperations").where("metaMessageId", "==", metaMessageId).limit(1).get(),
      db.collection("campaignRecipients").where("metaMessageId", "==", metaMessageId).limit(1).get()
    ]);
    const batch = db.batch();
    const deliveryPatch = { deliveryStatus, deliveryUpdatedAt: FieldValue.serverTimestamp(), ...(deliveryStatus === "failed" ? { deliveryErrorCode: sanitizeText(item?.errors?.[0]?.code, 40) || "META_FAILED" } : {}) };
    let changed = 0;
    for (const snapshot of [...receipts.docs, ...recipients.docs]) {
      if (!shouldApplyDeliveryStatus(snapshot.data().deliveryStatus, deliveryStatus)) continue;
      batch.set(snapshot.ref, deliveryPatch, { merge: true }); changed++;
    }
    if (changed) await batch.commit();
  }
  structuredLog("whatsapp_webhook", { statuses: statuses.length });
  return response.status(200).send("ok");
});

export const registerPushToken = onCall(adminOptions, async request => {
  await requireLiveStaff(request);
  requireRole(request);
  const token = sanitizeText(request.data?.token, 4096);
  if (!token) throw new HttpsError("invalid-argument", "Token required");
  await db.doc(`pushTokens/${hash(token)}`).set({ token, uid: request.auth.uid, role: request.auth.token.role, staffId: claimedStaffId(request) || null, branchIds: selectedReadBranches(request), receiveAllBranches: request.auth.token.role === "admin" && request.data?.branchId === "all", updatedAt: FieldValue.serverTimestamp() }, { merge: true });
  return { ok: true };
});

export const unregisterPushToken = onCall(adminOptions, async request => {
  await requireLiveStaff(request);
  requireRole(request);
  const token = sanitizeText(request.data?.token, 4096);
  if (!token) throw new HttpsError("invalid-argument", "Token required");
  const ref = db.doc(`pushTokens/${hash(token)}`);
  const snapshot = await ref.get();
  if (snapshot.exists && snapshot.data()?.uid === request.auth.uid) await ref.delete();
  return { ok: true };
});

export const setUserRole = onCall(adminOptions, async request => {
  requireRole(request, ["admin"]);
  await requireLiveAdmin(request);
  const uid = sanitizeText(request.data?.uid, 128);
  const role = sanitizeText(request.data?.role, 30);
  const staffId = sanitizeText(request.data?.staffId, 100);
  const branchIds = [...new Set((Array.isArray(request.data?.branchIds) ? request.data.branchIds : []).map(value => sanitizeText(value, 40).toLowerCase()).filter(value => /^[a-z0-9-]{2,40}$/.test(value)))].slice(0, 10);
  const rolePermissionValues = ROLE_CAPABILITY_CEILINGS[role] || [];
  const permissions = [...new Set((Array.isArray(request.data?.permissions) ? request.data.permissions : ROLE_DEFAULT_PERMISSIONS[role] || []).map(value => sanitizeText(value, 30)).filter(value => rolePermissionValues.includes(value) && value !== "users"))];
  if (!uid || !["manager", "cashier", "worker", "media"].includes(role)) throw new HttpsError("invalid-argument", "نوع الحساب غير صالح");
  if (uid === request.auth.uid) throw new HttpsError("failed-precondition", "لا يمكنك تعديل صلاحيات حسابك الحالي");
  if (!branchIds.length || branchIds.some(id => !["talkha", "mashaya"].includes(id))) throw new HttpsError("invalid-argument", "حدد فرعًا صحيحًا على الأقل لهذا الحساب");
  const userRef = db.doc(`users/${uid}`);
  const beforeSnapshot = await userRef.get();
  if (!beforeSnapshot.exists || beforeSnapshot.data()?.role === "admin") throw new HttpsError("failed-precondition", "لا يمكن تعديل حساب الأدمن من هذه الشاشة");
  const before = beforeSnapshot.data();
  if (role === "worker") {
    if (!staffId) throw new HttpsError("invalid-argument", "اربط حساب العامل بعضو فريق");
    const [staffSnapshot, linkedUsers] = await Promise.all([db.doc(`staff/${staffId}`).get(), db.collection("users").where("staffId", "==", staffId).limit(3).get()]);
    if (!staffSnapshot.exists || staffSnapshot.data()?.active === false || !Array.isArray(staffSnapshot.data()?.branchIds) || !branchIds.every(id => staffSnapshot.data().branchIds.includes(id))) throw new HttpsError("failed-precondition", "العامل غير موجود أو فروعه لا تطابق صلاحيات الحساب");
    if (linkedUsers.docs.some(document => document.id !== uid)) throw new HttpsError("already-exists", "هذا العامل مرتبط بحساب آخر بالفعل");
  }
  const changeId=randomBytes(12).toString('hex'),changeIntent=hash(JSON.stringify([role,staffId,branchIds,permissions]));
  const pending=await db.runTransaction(async tx=>{
    const current=await tx.get(userRef),profile=current.data();
    if(!current.exists||profile.role==='admin'||profile.accessOperation)throw new HttpsError('failed-precondition','تحديث الحساب غير متاح');
    if(profile.roleChangePending?.intent&&profile.roleChangePending.intent!==changeIntent)throw new HttpsError('failed-precondition','أكمل عملية الصلاحيات السابقة أولًا');
    if(profile.roleChangePending?.leaseUntil?.toMillis()>Date.now())throw new HttpsError('aborted','تحديث الصلاحيات جارٍ');
    if(role==='worker'){
      const [staff,linked]=await Promise.all([tx.get(db.doc(`staff/${staffId}`)),tx.get(db.collection('users').where('staffId','==',staffId).limit(3))]);
      if(!staff.exists||staff.data().active===false||staff.data().userUid&&staff.data().userUid!==uid||linked.docs.some(d=>d.id!==uid)||!branchIds.every(id=>staff.data().branchIds?.includes(id)))throw new HttpsError('failed-precondition','تغير ربط العامل');
      tx.update(staff.ref,{userUid:uid});
    }
    const op={id:changeId,intent:changeIntent,activeBefore:profile.roleChangePending?.activeBefore??(profile.active!==false),leaseUntil:Timestamp.fromMillis(Date.now()+120000)};
    tx.update(userRef,{active:false,roleChangePending:op});return op;
  });
  const { getAuth } = await import("firebase-admin/auth");
  try { await replaceClaimsAndRevoke(getAuth(), uid, { role, permissions, branchIds, ...(role === "worker" ? { staffId, mustChangePassword: before.role !== "worker" || before.mustChangePassword === true } : {}) }); }
  catch (error) {
    await userRef.update({'roleChangePending.leaseUntil':Timestamp.fromMillis(0)}).catch(()=>{});
    console.error("setUserRole refresh-token revocation failed", { uid, code: error.code });
    throw new HttpsError("unavailable", "تعذر إبطال الجلسات القديمة؛ راجع الحساب قبل إعادة المحاولة");
  }
  const now = FieldValue.serverTimestamp();
  // Commit canonical role only after Auth claims and revocation succeed.
  await db.runTransaction(async batch=>{
  const current=await batch.get(userRef);
  if(current.data()?.roleChangePending?.id!==changeId)throw new HttpsError('aborted','تغيرت عملية الصلاحيات');
  const currentStaff=role==='worker'?await batch.get(db.doc(`staff/${staffId}`)):null;
  const oldStaff=before.staffId&&before.staffId!==staffId?await batch.get(db.doc(`staff/${before.staffId}`)):null;
  if(role==='worker'&&(!currentStaff?.exists||currentStaff.data().userUid!==uid||currentStaff.data().active===false||!branchIds.every(id=>currentStaff.data().branchIds?.includes(id))))throw new HttpsError('failed-precondition','تغير ربط العامل');
  batch.set(userRef, { active:pending.activeBefore, roleChangePending:FieldValue.delete(), ...(role==="worker"?{mustChangePassword:before.role!=="worker"||before.mustChangePassword===true}:{}), role, permissions, branchIds, staffId: role === "worker" ? staffId : FieldValue.delete(), email: sanitizeText(request.data?.email, 200) || before.email || "", updatedAt: now }, { merge: true });
  if (role === "worker") batch.set(db.doc(`staff/${staffId}`), { userUid: uid, updatedAt: now }, { merge: true });
  if (oldStaff?.data()?.userUid === uid) batch.set(db.doc(`staff/${before.staffId}`), { userUid: FieldValue.delete(), updatedAt: now }, { merge: true });
  batch.set(db.collection("activityLogs").doc(), {
    ...auditActor(request),
    action: "set-user-role", collection: "users", entityId: uid,
    targetUserId: uid, targetUserName: sanitizeText(before.name, 80), targetUserEmail: sanitizeText(before.email || request.data?.email, 200),
    beforeRole: sanitizeText(before.role, 30), afterRole: role,
    permissionsAdded: permissions.filter(value => !(before.permissions || []).includes(value)),
    permissionsRemoved: (before.permissions || []).filter(value => !permissions.includes(value)),
    branchIds, userId: request.auth.uid, userName: sanitizeText(request.auth.token.name, 80), userEmail: sanitizeText(request.auth.token.email, 200), createdAt: now
  });
  });
  return { ok: true };
});

export const createAdminUser = onCall({ ...adminOptions, memory: "256MiB", concurrency: 10, maxInstances: 10 }, async request => {
  requireRole(request, ["admin"]);
  await requireLiveAdmin(request);
  requireRecentAdmin(request);
  const name = sanitizeText(request.data?.name, 80);
  let email = sanitizeText(request.data?.email, 200).toLowerCase();
  const password = String(request.data?.password || "");
  const role = sanitizeText(request.data?.role, 30);
  const staffId = sanitizeText(request.data?.staffId, 100);
  let branchIds = [...new Set((Array.isArray(request.data?.branchIds) ? request.data.branchIds : []).map(value => sanitizeText(value, 40).toLowerCase()).filter(value => /^[a-z0-9-]{2,40}$/.test(value)))].slice(0, 10);
  let username = '';
  if (role === 'worker' && request.data?.username !== undefined) {
    try { username = normalizeWorkerUsername(request.data.username); email = workerAuthEmail(username); }
    catch { throw new HttpsError('invalid-argument', 'اسم المستخدم: 3–32 حرفًا إنجليزيًا أو رقمًا أو . _ -'); }
  }
  const rolePermissionValues = ROLE_CAPABILITY_CEILINGS[role] || [];
  let permissions = [...new Set((Array.isArray(request.data?.permissions) ? request.data.permissions : ROLE_DEFAULT_PERMISSIONS[role] || []).map(value => sanitizeText(value, 30)).filter(value => rolePermissionValues.includes(value) && value !== "users"))];
  if (!name || !/^\S+@\S+\.\S+$/.test(email) || (password.length < 8 || password.length > 128) || !branchIds.length || branchIds.some(id => !["talkha", "mashaya"].includes(id)) || !["manager", "cashier", "worker", "media"].includes(role) || (role === "worker" && !staffId)) throw new HttpsError("invalid-argument", "اكتب البيانات وحدد الفرع والعامل وباسورد 8 أحرف على الأقل");
  let staffSnapshot = null;
  if (role === "worker") {
    const [candidate, linkedUsers] = await Promise.all([db.doc(`staff/${staffId}`).get(), db.collection("users").where("staffId", "==", staffId).limit(1).get()]);
    if (!/^[A-Za-z0-9_-]{1,100}$/.test(staffId) || !candidate.exists || candidate.data()?.active === false || !Array.isArray(candidate.data()?.branchIds) || !branchIds.every(id => candidate.data().branchIds.includes(id))) throw new HttpsError("failed-precondition", "العامل غير موجود أو فروعه لا تطابق الحساب");
    if (!linkedUsers.empty) throw new HttpsError("already-exists", "هذا العامل مرتبط بحساب آخر بالفعل");
    if (candidate.data()?.userUid) throw new HttpsError('already-exists', 'هذا العامل مرتبط بحساب آخر بالفعل');
    staffSnapshot = candidate;
    // Canonical staff assignments win; this never modifies the staff branch mapping.
    if (username) { branchIds = [...candidate.data().branchIds]; if(branchIds.some(id=>!["talkha","mashaya"].includes(id)))throw new HttpsError("failed-precondition","راجع فروع العامل القانونية أولًا"); permissions = ROLE_DEFAULT_PERMISSIONS.worker; }
  }
  const { getAuth } = await import("firebase-admin/auth");
  let user;
  try { user = await getAuth().createUser({ email, password, displayName: name, disabled: role === "worker" }); }
  catch (error) {
    const messages = { "auth/email-already-exists": "البريد مستخدم بالفعل؛ راجع الحسابات الحالية في Firebase Authentication", "auth/invalid-email": "البريد الإلكتروني غير صحيح", "auth/invalid-password": "الباسورد غير صالح؛ استخدم 8 أحرف وأرقام على الأقل", "auth/operation-not-allowed": "فعّل تسجيل الدخول بالبريد والباسورد من Firebase Authentication", "auth/too-many-requests": "محاولات كثيرة؛ انتظر قليلًا ثم أعد المحاولة" };
    console.error("createAdminUser createUser failed", { code: error.code });
    throw new HttpsError(error.code === "auth/email-already-exists" ? "already-exists" : "failed-precondition", messages[error.code] || "تعذر إنشاء الحساب داخل Firebase Authentication");
  }
  let workerPersisted=false;
  try {
    await getAuth().setCustomUserClaims(user.uid, { role, permissions, branchIds, ...(role === "worker" ? { staffId } : {}), mustChangePassword:true });
    const now = FieldValue.serverTimestamp();
    const persist = async batch => {
      if (role === 'worker') {
        const current = await batch.get(staffSnapshot.ref);
        const linked = await batch.get(db.collection('users').where('staffId','==',staffId).limit(1));
        if (!current.exists || current.data().active === false || current.data().userUid || !linked.empty
            || !branchIds.every(id=>current.data().branchIds?.includes(id)))
          throw new HttpsError('failed-precondition','تغير سجل العامل أثناء إنشاء الحساب');
      }
    batch.set(db.doc(`users/${user.uid}`), { name, email, ...(username ? {username, accountStatus:"ACTIVE", authProviders:["password"]} : {}), role, permissions, branchIds, staffId: role === "worker" ? staffId : null, active: role !== "worker", ...(role === "worker" ? {accountStatus:"PENDING"} : {}), mustChangePassword: true, ...(role==='worker'?{}:{temporaryPasswordEnforcementVersion:1}), createdBy: request.auth.uid, createdAt: now, updatedAt: now });
    if (role === "worker" && staffSnapshot) batch.set(staffSnapshot.ref, { userUid: user.uid, updatedAt: now }, { merge: true });
    batch.set(db.collection("activityLogs").doc(), { ...auditActor(request), action: "create-user-account", collection: "users", entityType: "user", entityId: user.uid, targetUserName: name, targetUserEmail: email, afterRole: role, staffId: role === "worker" ? staffId : null, branchIds, actorUid: request.auth.uid, actorRole: "admin", userId: request.auth.uid, createdAt: now });
    };
    if (role === 'worker') {await db.runTransaction(persist);workerPersisted=true;await getAuth().updateUser(user.uid,{disabled:false});await db.doc(`users/${user.uid}`).update({active:true,accountStatus:'ACTIVE'});}
    else { const batch=db.batch(); await persist(batch); await batch.commit(); }
  } catch (error) {
    if(workerPersisted)throw new HttpsError('unavailable','حساب العامل محفوظ لكنه لم يكتمل؛ أعد تفعيله من مركز الحسابات',{uid:user.uid,recoveryAction:'activate'});
    let cleanupFailed=false;
    try { await getAuth().updateUser(user.uid,{disabled:true}); await getAuth().setCustomUserClaims(user.uid,{}); await getAuth().deleteUser(user.uid); }
    catch { cleanupFailed=true; await getAuth().updateUser(user.uid,{disabled:true}).catch(()=>{}); await getAuth().setCustomUserClaims(user.uid,{}).catch(()=>{}); }
    console.error("createAdminUser permissions failed", { code: error.code });
    if(cleanupFailed)throw new HttpsError('unavailable',`تعذر حذف حساب غير مكتمل؛ تم إيقافه. مرجع الحساب: ${user.uid}`,{uid:user.uid,recoveryAction:'remove-disabled-orphan'});
    throw new HttpsError("internal", "تعذر حفظ صلاحيات الحساب؛ لم يتم إنشاء الحساب");
  }
  let activationLink = "";
  if (!username) {
    try { activationLink = await getAuth().generatePasswordResetLink(email); }
    catch (error) { console.error("createAdminUser activation-link generation failed", {code:error.code||"unknown",uid:user.uid}); }
  }
  return { ok: true, uid: user.uid, activationLink, activationPending: !username && !activationLink };
});

export const retryStaffActivation = onCall(adminOptions, async request => {
  requireRole(request,["admin"]); await requireLiveAdmin(request); requireRecentAdmin(request);
  await enforceRateLimit(request,'staff-activation-retry',5,15*60*1000,request.auth.uid);
  const uid=sanitizeText(request.data?.uid,128);
  if(!uid)throw new HttpsError('invalid-argument','الحساب غير صالح');
  const [profile,user]=await Promise.all([db.doc(`users/${uid}`).get(),(async()=>{try{return await (await import('firebase-admin/auth')).getAuth().getUser(uid);}catch{return null;}})()]);
  const account=profile.data();
  if(!profile.exists||!user||!['manager','cashier','media'].includes(account?.role)||account.active!==true||account.mustChangePassword!==true||account.temporaryPasswordEnforcementVersion!==1||user.disabled)
    throw new HttpsError('failed-precondition','الحساب غير مؤهل لإعادة إرسال التفعيل');
  try { return {ok:true,activationLink:await (await import('firebase-admin/auth')).getAuth().generatePasswordResetLink(user.email)}; }
  catch(error){console.error('retryStaffActivation link generation failed',{code:error.code||'unknown',uid});throw new HttpsError('unavailable','تعذر إنشاء رابط التفعيل؛ حاول لاحقًا بعد مراجعة إعدادات البريد والنطاق');}
});

async function sendOperationalPush(branchId, notification, data, acceptedTokenHashes=[]) {
  if(!['talkha','mashaya'].includes(branchId))return {attempted:0,sent:0,suppressed:true};
  const requestPush = data.type === 'worker_request';
  const operationalLink=data.type==='service_completed'?'/admin/#admin=pos':data.type==='order_addition'?`/admin/#admin=orderAdditions&request=${encodeURIComponent(data.entityId||'')}&branch=${encodeURIComponent(branchId)}`:requestPush?'/admin/#admin=workerRequests':'/admin/';
  const snapshots = requestPush ? await Promise.all([
    db.collection('pushTokens').where('branchIds','array-contains',branchId).limit(200).get(),
    db.collection('pushTokens').where('role','==','admin').where('receiveAllBranches','==',true).limit(100).get()
  ]) : [await db.collection('pushTokens').where('role','in',['admin','manager','cashier']).limit(500).get()];
  const devices=[...new Map(snapshots.flatMap(snapshot=>snapshot.docs.map(doc=>[doc.id,doc.data()]))).values()];
  const ids=[...new Set(devices.map(device=>device.uid).filter(Boolean))];
  const {getAuth}=await import('firebase-admin/auth');const live=new Map();
  for(let i=0;i<ids.length;i+=100){const result=await getAuth().getUsers(ids.slice(i,i+100).map(uid=>({uid})));result.users.forEach(user=>live.set(user.uid,user));}
  const profiles = new Map();
  if(requestPush) await Promise.all(ids.filter(uid=>live.get(uid)?.customClaims?.role==='manager').map(async uid=>profiles.set(uid,(await db.doc(`users/${uid}`).get()).data())));
  const tokens=[...new Set(devices.filter(device=>operationalPushAllowed(live.get(device.uid),device,branchId)
    && (!requestPush || requestReviewerAllowed(live.get(device.uid),profiles.get(device.uid),branchId))).map(device=>device.token))].filter(token=>!acceptedTokenHashes.includes(hash(token)));
  if(!tokens.length)return {attempted:0,sent:0};
  const result=await getMessaging().sendEachForMulticast({tokens,notification,data:{...data,branchId,link:operationalLink},webpush:{fcmOptions:{link:operationalLink},notification:{icon:'/assets/el-mezaen-logo.jpeg',badge:'/assets/el-mezaen-logo.jpeg',tag:data.entityId}}});
  await Promise.all(result.responses.map((row,index)=>!row.success&&['messaging/registration-token-not-registered','messaging/invalid-registration-token'].includes(row.error?.code)?db.doc(`pushTokens/${hash(tokens[index])}`).delete():Promise.resolve()));
  return {attempted:tokens.length,sent:result.successCount,acceptedTokenHashes:result.responses.flatMap((row,index)=>row.success?[hash(tokens[index])]:[]),retryable:result.responses.some(row=>!row.success&&!['messaging/registration-token-not-registered','messaging/invalid-registration-token','messaging/invalid-argument','messaging/mismatched-credential'].includes(row.error?.code))};
}
export const notifyAdminsOnBooking = onDocumentWritten({region,document:'bookings/{bookingId}'},async event=>{
  const before=event.data?.before?.data(),booking=event.data?.after?.data();if(!booking)return;
  const bookingFieldsChanged=!before||['status','bookingDate','bookingTime','staffId','branchId'].some(key=>before[key]!==booking[key]);const workerStateChanged=Boolean(before)&&JSON.stringify([before.workerNotificationStatus||{},before.workerAssignmentAcceptances||{}])!==JSON.stringify([booking.workerNotificationStatus||{},booking.workerAssignmentAcceptances||{}]);if(!bookingFieldsChanged&&!workerStateChanged)return;
  const {getAuth}=await import('firebase-admin/auth');
  await publishBookingInboxSignal({db,auth:getAuth(),event});if(bookingFieldsChanged)await sendOperationalPush(booking.branchId,{title:before?'تم تحديث الحجز':'حجز جديد',body:`${booking.bookingDate||''} • ${booking.bookingTime||''}`},{type:before?'booking_changed':'new_booking',entityId:event.params.bookingId,bookingId:event.params.bookingId});
});

const workerAccess = workerAccessHandlers({ db, requireLiveAdmin, requireRecentAdmin, rateLimit: enforceRateLimit });
export const registerWorkerAccess = onCall(adminOptions, workerAccess.registerWorkerAccess);
export const createWorkerInvitation = onCall(adminOptions, workerAccess.createWorkerInvitation);
export const redeemWorkerInvitation = onCall(adminOptions, workerAccess.redeemWorkerInvitation);
export const manageAccessAccount = onCall(adminOptions, workerAccess.manageAccessAccount);
export const changeWorkerPassword = onCall(adminOptions, workerAccess.changeWorkerPassword);

const runBackgroundEvent=backgroundRetry({db,timestamp:()=>FieldValue.serverTimestamp()});

function bookingEventRevision(snapshot) {
  const stamp=snapshot?.updateTime;
  return stamp&&Number.isSafeInteger(Number(stamp.seconds))
    ?`${Number(stamp.seconds)}:${Number(stamp.nanoseconds||0)}`:'';
}
function bookingRevisionIsAfter(left,right) {
  const a=String(left||'').match(/^(\d+):(\d+)$/),b=String(right||'').match(/^(\d+):(\d+)$/);
  return Boolean(a&&b&&(Number(a[1])>Number(b[1])||(Number(a[1])===Number(b[1])&&Number(a[2])>Number(b[2]))));
}

async function persistWorkerNotificationStatus({bookingId,branchId,staffId,assignmentRevision,notificationId,status,sourceRevision}) {
  if(!bookingId||!branchId||!staffId||!notificationId)return false;
  const ref=db.doc(`bookings/${bookingId}`);
  return db.runTransaction(async tx=>{
    const snapshot=await tx.get(ref);if(!snapshot.exists)return false;const row=snapshot.data(),current=row.workerNotificationStatus?.[staffId];
    if(row.branchId!==branchId||Number(row.orderRevision||0)!==Number(assignmentRevision)||!assignedWorkerIds(row).includes(staffId)||current?.notificationId!==notificationId||['ACKNOWLEDGED','ACCEPTED'].includes(current.status))return false;if(current.status===status)return true;
    tx.update(ref,{[`workerNotificationStatus.${staffId}`]:{notificationId,assignmentRevision:Number(assignmentRevision),status,...(sourceRevision||current.sourceRevision?{sourceRevision:sourceRevision||current.sourceRevision}:{}),updatedAt:FieldValue.serverTimestamp()}});return true;
  });
}

// One indexed queue document per booking. No scan of the bookings collection.
export const syncWorkerBookingNotifications = onDocumentWritten({ region, document: "bookings/{bookingId}", retry: true }, async event => runBackgroundEvent('syncWorkerBookingNotifications',event,async()=>{
  const id=event.params.bookingId,ref=db.doc(`bookings/${id}`),before=event.data?.before?.data(),after=event.data?.after?.data();
  if(!after){
    await db.runTransaction(async tx=>{if(!(await tx.get(ref)).exists)tx.delete(db.doc(`workerBookingReminders/${id}`));});return;
  }
  if(before&&reminderVersion(before)===reminderVersion(after)&&before.status===after.status)return;
  const version=reminderVersion(after),eventKey=workerEventKey(event,id,`${version}|${after.status}`),sourceRevision=bookingEventRevision(event.data?.after),notes=[];
  await db.runTransaction(async tx=>{
    notes.length=0;
    const live=await tx.get(ref),booking=live.data();
    if(!booking||reminderVersion(booking)!==version||booking.status!==after.status)return;
    const queueRef=db.doc(`workerBookingReminders/${id}`),previousQueue=await tx.get(queueRef);
    const currentWorkers=assignedWorkerIds(booking),oldAssignments=new Map();
    // Internal workerNotificationStatus writes update the booking snapshot's
    // Firestore updateTime. Use a durable source revision per worker so an
    // original retry stays eligible while a genuinely newer booking event wins.
    if(sourceRevision&&currentWorkers.some(staffId=>bookingRevisionIsAfter(booking.workerNotificationStatus?.[staffId]?.sourceRevision,sourceRevision)))return;
    for(const old of (before?.source==='website'&&before.status==='pending'?[]:[before,previousQueue.data()]))for(const oldStaffId of assignedWorkerIds(old||{}))if(!currentWorkers.includes(oldStaffId))oldAssignments.set(oldStaffId,old.branchId);
    const candidates=[];
    if(workerBookingVisible(booking)&&!(booking.source==='website'&&['rejected','cancelled'].includes(booking.status)&&before?.status==='pending'))for(const staffId of currentWorkers)candidates.push({ref:db.doc(`workerNotifications/booking_${eventKey}_${hash(staffId).slice(0,12)}`),data:{staffId,branchId:booking.branchId,type:'booking',entityId:id,bookingId:id,title:['cancelled','rejected'].includes(booking.status)?'تم إلغاء الحجز':before?'تم تحديث الحجز':'حجز جديد',body:`${booking.bookingDate||''} • ${booking.bookingTime||''}`,bookingVersion:version,bookingStatus:booking.status,assignmentRevision:Number(booking.orderRevision||0)}});
    for(const [staffId,branchId] of oldAssignments)candidates.push({ref:db.doc(`workerNotifications/reassigned_${eventKey}_${hash(staffId)}`),data:{staffId,branchId,type:'booking',entityId:id,title:'تم تغيير العامل المسؤول عن الحجز',body:'',bookingVersion:version,bookingStatus:booking.status,reassignment:true,assignmentRevision:Number(booking.orderRevision||0)}});
    const existing=await Promise.all(candidates.map(note=>tx.get(note.ref)));
    if(reminderEligible(booking)){
      if(previousQueue.data()?.version!==version)tx.set(queueRef,{bookingId:id,staffId:booking.staffId,branchId:booking.branchId,version,dueAt:Timestamp.fromMillis(cairoAppointmentMillis(booking.bookingDate,booking.bookingTime)-900000),expiresAt:Timestamp.fromMillis(cairoAppointmentMillis(booking.bookingDate,booking.bookingTime)+86400000),state:'PENDING'});
    }else tx.delete(queueRef);
    const statusPatch={};candidates.forEach((note,index)=>{if(!existing[index].exists){const now=FieldValue.serverTimestamp();tx.create(note.ref,{...note.data,read:false,createdAt:now});if(!note.data.reassignment)statusPatch[`workerNotificationStatus.${note.data.staffId}`]={notificationId:note.ref.id,assignmentRevision:note.data.assignmentRevision,status:'PENDING_DELIVERY',...(sourceRevision?{sourceRevision}:{}),updatedAt:now};}notes.push(note.ref);});if(Object.keys(statusPatch).length)tx.update(ref,statusPatch);
  });
  let retryableDeliveryFailure=null;
  for(const noteRef of notes){let deliveryState='UNKNOWN';try{deliveryState=await deliverWorkerNotification({db,ref:noteRef,
    valid:async note=>{const live=(await ref.get()).data();return Boolean(live&&reminderVersion(live)===note.bookingVersion&&live.status===note.bookingStatus&&(note.reassignment?!assignedWorkerIds(live).includes(note.staffId):assignedWorkerIds(live).includes(note.staffId)&&live.branchId===note.branchId));},
    send:(note,accepted)=>sendWorkerPush(note.staffId,{...note,type:'worker_booking'},accepted)});}catch(error){const note=(await noteRef.get()).data();deliveryState=note?.workerPush?.state||'RETRY';if(error.code==='DELIVERY_BUSY')continue;retryableDeliveryFailure ||= error;}
    const note=(await noteRef.get()).data();if(note&&!note.reassignment){const status=workerDeliveryStatus(deliveryState);await persistWorkerNotificationStatus({bookingId:id,branchId:note.branchId,staffId:note.staffId,assignmentRevision:note.assignmentRevision,notificationId:noteRef.id,status,sourceRevision});}
  }
  // Keep durable inbox/status writes, but let the configured background retry
  // policy retry transient delivery failures. FCM acceptance remains distinct
  // from confirmed device receipt.
  if(retryableDeliveryFailure)throw retryableDeliveryFailure;
}));

export const remindWorkersBeforeBooking = onSchedule({ region, schedule:'* * * * *', timeZone:'Africa/Cairo',timeoutSeconds:60,maxInstances:1 },async()=>{
  const due=await db.collection('workerBookingReminders').where('state','==','PENDING').where('dueAt','<=',Timestamp.now()).orderBy('dueAt').limit(100).get();
  let failure;
  for(const row of due.docs){
    try{
      const ready=await db.runTransaction(async tx=>{
        const queue=await tx.get(row.ref),data=queue.data();
        if(data?.state!=='PENDING'||data.dueAt?.toMillis()>Date.now())return null;
        const booking=(await tx.get(db.doc(`bookings/${row.id}`))).data();
        if(!reminderEligible(booking)||reminderVersion(booking)!==data.version){tx.delete(row.ref);return null;}
        const noteRef=db.doc(`workerNotifications/reminder_${row.id}_${data.version}`),note=await tx.get(noteRef);
        if(!note.exists)tx.create(noteRef,{staffId:booking.staffId,branchId:booking.branchId,type:'booking',entityId:row.id,bookingVersion:data.version,title:'عندك حجز بعد 15 دقيقة',body:`${booking.bookingTime} • ${booking.branchNameAr||''}`,read:false,createdAt:FieldValue.serverTimestamp()});
        return {ref:noteRef,version:data.version};
      });
      if(!ready)continue;
      const state=await deliverWorkerNotification({db,ref:ready.ref,
        valid:async note=>{const booking=(await db.doc(`bookings/${row.id}`).get()).data();return reminderEligible(booking)&&reminderVersion(booking)===note.bookingVersion;},
        send:(note,accepted)=>sendWorkerPush(note.staffId,{...note,type:'worker_reminder'},accepted)});
      await db.runTransaction(async tx=>{const current=await tx.get(row.ref);if(current.data()?.version===ready.version&&current.data()?.state==='PENDING')tx.update(row.ref,{state:state==='FCM_ACCEPTED'?'SENT':state,notificationCreated:true,...(state==='FCM_ACCEPTED'?{sentAt:FieldValue.serverTimestamp()}:{} )});});
    }catch(error){failure=error;}
  }
  if(failure)throw failure; // Queue remains PENDING: next scheduled pass also retries.
});

export const markWorkerNotificationRead = onCall(adminOptions, async request => {
  await requireLiveStaff(request);
  requireRole(request, ['worker']);
  const staffId = await linkedStaffId(request);
  await enforceRateLimit(request, 'worker_notification_read', 120, 15 * 60 * 1000, request.auth.uid);
  const id = String(request.data?.id || '');
  if (!/^[A-Za-z0-9_-]{1,200}$/.test(id)) throw new HttpsError('invalid-argument', 'الإشعار غير صحيح');
  const ref = db.doc(`workerNotifications/${id}`);
  await db.runTransaction(async tx => {
    const note = await tx.get(ref);
    if (!note.exists || note.data().staffId !== staffId || !canAccessBranch(request, note.data().branchId)) throw new HttpsError('permission-denied', 'الإشعار غير متاح');
    const data=note.data(),linkedBookingId=data.bookingId||(data.type==='booking'&&Number.isSafeInteger(Number(data.assignmentRevision))?data.entityId:null),bookingRef=linkedBookingId?db.doc(`bookings/${linkedBookingId}`):null,booking=bookingRef?await tx.get(bookingRef):null;
    const at=data.readAt||FieldValue.serverTimestamp();
    if(data.read!==true||!data.readAt)tx.update(ref, { read: true, readAt: at });
    if(booking?.exists){const row=booking.data(),current=row.workerNotificationStatus?.[staffId];if(row.branchId===data.branchId&&Number(row.orderRevision||0)===Number(data.assignmentRevision||0)&&current?.notificationId===id&&!['ACKNOWLEDGED','ACCEPTED'].includes(current.status))tx.update(bookingRef,{[`workerNotificationStatus.${staffId}`]:{notificationId:id,assignmentRevision:Number(data.assignmentRevision||0),status:'ACKNOWLEDGED',...(current.sourceRevision?{sourceRevision:current.sourceRevision}:{}),acknowledgedAt:at,updatedAt:at}});}
  });
  return { ok: true };
});

const acceptWorkerAssignmentHandler = createWorkerAssignmentAcceptance({ db, FieldValue, HttpsError, requireLiveStaff, requireRole, linkedStaffId, requireBranchAccess, rateLimit:enforceRateLimit });
export const acceptWorkerAssignment = onCall(adminOptions, acceptWorkerAssignmentHandler);

// Bind the existing Secret Manager name only to AI endpoints.
// Avoid registering a global deploy-time parameter for unrelated partial deploys.
const aiAgentKey = () => process.env.AI_AGENT_API_KEY || "";
const aiRuntimeSecrets = process.env.FUNCTIONS_EMULATOR === "true" ? [] : ["AI_AGENT_API_KEY"];
const ai = aiAgentHandlers({ db, emulator: process.env.FUNCTIONS_EMULATOR === "true", apiKey: aiAgentKey, rateLimit: enforceRateLimit, catalog: () => getCatalog.run({}), available: request => getAvailableSlots.run(request), price: fetchPricedItems, create: request => createBooking.run(request), portal: request => getCustomerPortal.run(request), lookup: request => getCustomerBooking.run(request), cancel: request => cancelCustomerBooking.run(request), reschedule: request => rescheduleBooking.run(request), identity: authenticatedCustomer });
export const customerAiAgent = onCall({ ...publicOptions, secrets: aiRuntimeSecrets, maxInstances: 10, timeoutSeconds: 30 }, ai.agent);
export const confirmAiAction = onCall(publicOptions, ai.confirm);

export const getAccessAccountCenter = onCall(adminOptions, async request => {
  await requireLiveAdmin(request);
  await enforceRateLimit(request, 'access-center', 30, 600000, request.auth.uid);
  const page = await readAccountPage(db, request.data);
  const { getAuth } = await import('firebase-admin/auth');
  const ids = [...new Set(page.docs.map(d => page.category === 'customer' ? d.data().authUid : d.id).filter(Boolean))];
  const records = ids.length ? (await getAuth().getUsers(ids.map(uid=>({uid})))).users : [];
  const metadata = new Map(records.map(user => [user.uid, { phone:user.phoneNumber || '', email:user.email || '', authProviders:user.providerData.map(p=>p.providerId), active:!user.disabled, lastSignInAt:user.metadata.lastSignInTime || null }]));
  const staff = page.category === 'customer' ? [] : page.docs.map(d=>({id:d.id,...Object.fromEntries(["name","email","phone","role","branchIds","staffId","permissions","accountStatus","active","authProviders","username","mustChangePassword"].filter(k=>d.data()[k]!==undefined).map(k=>[k,d.data()[k]])),...(metadata.get(d.id)||{}),active:metadata.get(d.id)?.active!==false&&d.data().active!==false,accountStatus:d.data().accessOperation||d.data().roleChangePending?'PENDING':metadata.get(d.id)?.active===false?'DISABLED':d.data().accountStatus||'ACTIVE'}));
  const customers = page.category !== 'customer' ? [] : page.docs.map(d=>({id:d.data().authUid || '',customerId:d.id,name:[d.data().firstName,d.data().lastName].filter(Boolean).join(' '),phone:d.data().phone || '',bookingCount:Number(d.data().bookingCount||0),...(metadata.get(d.data().authUid)||{}),linked:Boolean(metadata.has(d.data().authUid))}));
  return {staff,customers,nextCursor:page.nextCursor,category:page.category};
});

export const notifyWorkersOnTaskUpdate = onDocumentWritten({region,document:'workerTasks/{taskId}',retry:true},async event=>runBackgroundEvent('notifyWorkersOnTaskUpdate',event,async()=>{
  const before=event.data?.before?.data(),after=event.data?.after?.data();
  if(!after||before&&['status','assigneeStaffId','branchId'].every(key=>before[key]===after[key]))return;
  const taskId=event.params.taskId,transition=after.notificationTransitionId||workerEventKey(event,taskId,`${after.status}|${after.assigneeStaffId}|${after.branchId}`);
  const noteRef=db.doc(`workerNotifications/${before?`task_update_${taskId}_${transition}`:`task_${taskId}`}`);
  let currentEvent=false;
  await db.runTransaction(async tx=>{
    currentEvent=false;
    const current=await tx.get(db.doc(`workerTasks/${taskId}`));
    if(!current.exists||!isCurrentEvent(current,event.data.after)||['status','assigneeStaffId','branchId'].some(key=>current.data()[key]!==after[key]))return;
    const note=await tx.get(noteRef);
    if(!note.exists)tx.create(noteRef,{staffId:after.assigneeStaffId,branchId:after.branchId,type:'task',entityId:taskId,title:before?'تم تحديث المهمة':'مهمة جديدة',body:`${after.title||''} • ${after.status}`,read:false,createdAt:FieldValue.serverTimestamp()});
    currentEvent=true;
  });
  if(!currentEvent)return;
  const valid=async()=>{const current=(await db.doc(`workerTasks/${taskId}`).get()).data();return Boolean(current&&['status','assigneeStaffId','branchId'].every(key=>current[key]===after[key]));};
  await deliverWorkerNotification({db,ref:noteRef,valid,send:(note,accepted)=>sendWorkerPush(note.staffId,{...note,type:'worker_task'},accepted)});
  if(before)await deliverWorkerNotification({db,ref:noteRef,valid,channel:'operationalPush',send:(_note,accepted)=>sendOperationalPush(after.branchId,{title:'تم تحديث مهمة العامل',body:after.status==='DONE'?'تم إنجاز المهمة':'تغيرت حالة المهمة'},{type:'worker_task',entityId:taskId},accepted)});
}));

// Phase 12.3C: request decisions only; no cash, payroll or active leave posting.
const requestHandlers = workerRequestHandlers({ db, FieldValue, Timestamp, HttpsError, requireRole, requireLiveStaff, requireLiveAdmin,
  linkedStaffId, branchesFor, permissionsFor, rateLimit: enforceRateLimit,
  notify: async (noteId, reviewer) => {
    const ref = db.doc(`workerNotifications/${noteId}`);
    return deliverWorkerNotification({ db, ref, channel:reviewer?'operationalPush':'workerPush',
      valid:async note=>{const row=await db.doc(`workerRequests/${note.requestId}`).get();return row.exists && (!reviewer || ['PENDING','UNDER_REVIEW'].includes(row.data().status));},
      send:(note,accepted)=>reviewer
        ? sendOperationalPush(note.branchId,{title:note.title,body:note.body},{type:'worker_request',entityId:note.entityId},accepted)
        : sendWorkerPush(note.staffId,{...note,type:'worker_request'},accepted)
    });
  }
});
export const getWorkerAdvancePolicy = onCall(adminOptions,requestHandlers.getWorkerAdvancePolicy);
export const setWorkerAdvancePolicy = onCall(adminOptions,requestHandlers.setWorkerAdvancePolicy);
const additionHandlers=orderAdditionHandlers({db,FieldValue,HttpsError,requireLiveStaff,requireRole,requirePermission,requireBranchAccess,linkedStaffId,cleanDoc,rateLimit:enforceRateLimit,today:()=>businessDateParts().dateKey,catalog:(data,branchId)=>readPosCatalogPage(data,branchId),priceCatalog:(lines,branchId,transaction)=>fetchPricedItems(lines,branchId,{transaction}),notify:async(noteId,reviewer)=>{const ref=db.doc('workerNotifications/'+noteId);return deliverWorkerNotification({db,ref,channel:reviewer?'operationalPush':'workerPush',send:(note,accepted)=>reviewer?sendOperationalPush(note.branchId,{title:note.title,body:note.body},{type:'order_addition',entityId:note.entityId},accepted):sendWorkerPush(note.staffId,{...note,type:'order_addition'},accepted)});}});
export const submitWorkerRequest = onCall(adminOptions,request=>request.data?.scope==='orderAdditions'?additionHandlers.submit(request).then(result=>({...result,contract:'orderAdditions.v1'})):requestHandlers.submitWorkerRequest(request));
export const getWorkerRequests = onCall(adminOptions,request=>request.data?.scope==='orderAdditions'?additionHandlers.list(request).then(result=>({...result,contract:'orderAdditions.v1'})):requestHandlers.getWorkerRequests(request));
export const updateWorkerRequest = onCall(adminOptions,request=>request.data?.scope==='orderAdditions'?additionHandlers.decide(request).then(result=>({...result,contract:'orderAdditions.v1'})):requestHandlers.updateWorkerRequest(request));

const leaveHandlers = leaveIntegrationHandlers({ db, FieldValue, HttpsError, schedule, requireLiveAdmin, requireLiveStaff, requireRole, branchesFor, permissionsFor, today: () => businessDateParts().dateKey,
  notify: noteId => deliverWorkerNotification({ db, ref: db.doc(`workerNotifications/${noteId}`), channel: 'workerPush',
    valid: async note => (await db.doc(`workerRequests/${note.requestId}`).get()).data()?.integrationStatus === 'ACTIVE',
    send: (note, accepted) => sendWorkerPush(note.staffId, { ...note, type: 'worker_request' }, accepted) })
});
export const checkWorkerLeaveConflicts = onCall(adminOptions, leaveHandlers.checkWorkerLeaveConflicts);
export const activateWorkerLeave = onCall(adminOptions, leaveHandlers.activateWorkerLeave);

// Approved payouts only; these endpoints preserve existing App Check options.
const advanceOperations=advanceHandlers({db,FieldValue,Timestamp,HttpsError,requireLiveStaff,requireRole,requireBranchAccess,requirePermission,branchesFor,linkedStaffId,businessDateParts,calculateExpectedCash,
 notify:noteId=>deliverWorkerNotification({db,ref:db.doc(`workerNotifications/${noteId}`),channel:'workerPush',
 valid:async note=>(await db.doc(`workerRequests/${note.requestId}`).get()).data()?.status==='DISBURSED',
 send:(note,accepted)=>sendWorkerPush(note.staffId,{...note,type:'worker_request'},accepted)})});
export const getReadyWorkerAdvances=onCall(adminOptions,advanceOperations.getReadyWorkerAdvances);
export const disburseWorkerAdvance=onCall(adminOptions,advanceOperations.disburseWorkerAdvance);
export const getWorkerAdvanceBalance=onCall(adminOptions,advanceOperations.getWorkerAdvanceBalance);

// Owner-authorized monthly target views; existing revenue/authorization helpers retained.
const monthlyTargets = createMonthlyTargetHandlers({db,error:(code,message)=>new HttpsError(code,message),requireLiveStaff,linkedStaffId,branchesFor,hasPermission,monthlyAttributedLedger,attributedWorkerRevenue,branchMonthlyTargetSummary,timestamp:()=>FieldValue.serverTimestamp(),branchRevenue:async(branchId,month)=>(await aggregateScoped('revenueLedger',[branchId],q=>q.where('dateKey','>=',month+'-01').where('dateKey','<',nextMonthKey(month)+'-01'),{amount:AggregateField.sum('amount')})).amount});
export const getMonthlyTargetProgress=onCall(adminOptions,monthlyTargets.read);
export const setWorkerMonthlyTarget=onCall(adminOptions,monthlyTargets.setWorker);

// Internal admin-only advisor: bounded facts, local fallback and reviewed target drafts.
const advisorStore=createTargetDraftStore({db,error:(c,m)=>new HttpsError(c,m),now:()=>Date.now(),timestamp:()=>FieldValue.serverTimestamp()});
async function advisorRows(collection,branchId,from,to,dateField){
 let q=db.collection(collection).where('branchId','==',branchId);
 q=dateField==='createdAt'?q.where(dateField,'>=',Timestamp.fromMillis(cairoAppointmentMillis(from,'00:00'))).where(dateField,'<',Timestamp.fromMillis(cairoAppointmentMillis(addDays(to,1),'00:00'))):q.where(dateField,'>=',from).where(dateField,'<=',to);
 const cap=collection==='bookings'?1000:2000,snapshot=await q.limit(cap+1).get();
 if(snapshot.size>cap)throw new HttpsError('resource-exhausted','الفترة فيها بيانات كتير؛ اختر فترة أقصر لتحليل كامل');
 return snapshot.docs.map(x=>({...x.data(),id:x.id}));
}
const adminAdvisor=createAdminAdvisor({db,...advisorStore,error:(c,m)=>new HttpsError(c,m),requireLiveStaff,validDate:isValidDateKey,today:()=>cairoDateKey(),addDays,rateLimit:enforceRateLimit,catalog:()=>getCatalog.run({data:{}}),orders:(b,f,t)=>advisorRows('bookings',b,f,t,'createdAt'),ledger:(b,f,t)=>advisorRows('revenueLedger',b,f,t,'dateKey'),targets:monthlyTargets.read,workerRevenue:attributedWorkerRevenue,now:()=>Date.now(),timestamp:()=>FieldValue.serverTimestamp(),settings:async()=>(await db.doc('settings/adminAssistant').get()).data()||{},emulator:process.env.FUNCTIONS_EMULATOR==='true',key:aiAgentKey,
 reserveBudget:limit=>db.runTransaction(async tx=>{const ref=db.doc('adminAiUsage/'+cairoDateKey()),snap=await tx.get(ref),count=Number(snap.data()?.count)||0;if(count>=limit)throw new HttpsError('resource-exhausted','تم الوصول لحد استخدام المساعد اليوم');tx.set(ref,{count:count+1,updatedAt:FieldValue.serverTimestamp()});}),
 generate:args=>generateAdminAdvice({...args,model:process.env.ADMIN_AI_MODEL||'gpt-4.1-mini'})
});
const advisorOptions={...adminOptions,maxInstances:2,concurrency:5};
export const getAdminBusinessInsights=onCall(advisorOptions,adminAdvisor.insights);
export const adminBusinessAssistant=onCall({...advisorOptions,secrets:aiRuntimeSecrets},adminAdvisor.ask);
export const prepareAdminTargetAction=onCall(advisorOptions,adminAdvisor.prepare);
export const confirmAdminTargetAction=onCall(advisorOptions,adminAdvisor.confirm);

// Durable admin-only in-app achievement inbox. No financial records are written here.
const targetAchievements=createTargetAchievementHandlers({db,fromParts:(s,n)=>new Timestamp(s,n),error:(c,m)=>new HttpsError(c,m),requireLiveStaff,timestamp:()=>FieldValue.serverTimestamp(),workerRevenue:attributedWorkerRevenue,ledgerQuery:monthLedgerQuery});
export const getTargetAchievementNotifications=onCall(adminOptions,targetAchievements.list);
export const markTargetAchievementNotificationsRead=onCall(adminOptions,targetAchievements.markRead);
export const checkWorkerTargetsOnRevenue=onDocumentWritten({region,document:'revenueLedger/{ledgerId}',retry:true},async event=>runBackgroundEvent('checkWorkerTargetsOnRevenue',event,async()=>{for(const scope of affectedTargetScopes(event.data?.before?.data(),event.data?.after?.data()))await targetAchievements.check(scope);}));
export const checkWorkerTargetsOnAssignment=onDocumentWritten({region,document:'staff/{staffId}',retry:true},async event=>runBackgroundEvent('checkWorkerTargetsOnAssignment',event,async()=>{const before=event.data?.before?.data(),after=event.data?.after?.data();if(!after)return;for(const [month,branches]of Object.entries(after.monthlyTargets||{}))for(const [branchId,target]of Object.entries(branches||{})){if(JSON.stringify(before?.monthlyTargets?.[month]?.[branchId])!==JSON.stringify(target))await targetAchievements.check({staffId:event.params.staffId,branchId,month});}}));

const handovers=cashHandoverHandlers({db,FieldValue,HttpsError,requireLiveStaff,requireCashPermission,readBranch,requireBranchAccess,today:()=>businessDateParts().dateKey,authUser:async uid=>{const {getAuth}=await import('firebase-admin/auth');return getAuth().getUser(uid);}});
export const getCashHandover=onCall(adminOptions,handovers.read);
export const getCashHandoverHistory=onCall(adminOptions,handovers.history);
export const acceptCashHandover=onCall(adminOptions,handovers.accept);
export const resolveCashHandover=onCall(adminOptions,handovers.resolve);
const availability=workerAvailabilityHandlers({db,HttpsError,schedule,requireLiveStaff,requirePermission,requireBranchAccess,today:()=>businessDateParts().dateKey,now:()=>businessDateParts(),readSettings});
export const getWorkerAvailability=onCall(adminOptions,availability.read);
export const setWorkerAvailability=onCall(adminOptions,availability.save);
export const cancelWorkerAvailability=onCall(adminOptions,availability.cancel);

const serviceOperations=workerServiceHandlers({db,FieldValue,HttpsError,cleanDoc,schedule,requireLiveStaff,requirePermission,requireBranchAccess,readSettings,linkedStaffId,clockMillis:()=>Date.now(),now:()=>businessDateParts(),checkPresence:(tx,member,branchId,date,end)=>checkBookingPresence(tx,db,member,branchId,date,end),notifyOperator:async noteId=>deliverWorkerNotification({db,ref:db.doc('workerNotifications/'+noteId),channel:'operationalPush',send:(note,accepted)=>sendOperationalPush(note.branchId,{title:note.title,body:note.body},{type:'service_completed',entityId:note.bookingId},accepted)})});
export const getWorkerServiceSessions=onCall(adminOptions,serviceOperations.board);
export const startWorkerService=onCall(adminOptions,request=>request.auth?.token?.role==='worker'?serviceOperations.startBooking(request):serviceOperations.start(request));
export const extendWorkerService=onCall(adminOptions,serviceOperations.extend);
export const finishWorkerService=onCall(adminOptions,request=>request.auth?.token?.role==='worker'?serviceOperations.finishBooking(request):serviceOperations.finish(request));

const branchRequests=branchRequestHandlers({db,FieldValue,HttpsError,requireLiveStaff,requirePermission,requireBranchAccess});
export const getBranchWorkRequests=onCall(adminOptions,branchRequests.list);
export const submitBranchWorkRequest=onCall(adminOptions,branchRequests.submit);
export const updateBranchWorkRequest=onCall(adminOptions,branchRequests.update);

const branchWorkerAccounts=branchWorkerAccountHandlers({db,requireLiveStaff,requireBranchAccess,rateLimit:enforceRateLimit});
export const listBranchWorkerAccounts=onCall(adminOptions,branchWorkerAccounts.list);
export const createBranchWorkerAccount=onCall({...adminOptions,concurrency:10,maxInstances:10},branchWorkerAccounts.create);

export const notifyCashierOnServiceCompletion=onDocumentWritten({region,document:'workerServiceSessions/{sessionId}',retry:true},async event=>runBackgroundEvent('notifyCashierOnServiceCompletion',event,async()=>{
 const before=event.data?.before?.data(),after=event.data?.after?.data();
 if(!after||after.status!=='FINISHED'||before?.status==='FINISHED'||!after.bookingId)return;
 const ref=db.doc('workerNotifications/service_finished_'+event.params.sessionId);
 await deliverWorkerNotification({db,ref,channel:'operationalPush',send:(note,accepted)=>sendOperationalPush(note.branchId,{title:note.title,body:note.body},{type:'service_completed',entityId:note.bookingId},accepted)});
}));

