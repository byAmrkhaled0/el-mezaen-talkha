import {createNewBookingTracker,createBookingSignalPump,mountBookingLiveUi} from './booking-live.js';
import {deviceNotificationControls} from './device-notifications.js';
import {routePosOrder} from './pos-order-routing.js';
import {showAdminTestNotification} from './admin-api.js';
import {watchBookingInbox,invalidateBookingReads} from './admin-api.js';
import './booking-live.css';
import {mountPageGuide} from './page-guide.js';
import './page-guide.css';
const pageGuide=mountPageGuide({
  role:'admin',
  showLauncher:false,
});
import {collectRecordPages} from './record-history-client.js';
import {getAdminHistory} from './admin-api.js';
import {mountAdminClarity} from './admin-clarity.js';
import {mountCompactRecordList} from './compact-record-list.js';
const revenuePreview=mountCompactRecordList({target:document.querySelector('#revenueTable'),anchor:document.querySelector('#revenueTable')?.closest('.table-scroll')});
const ownerSalesPreview=mountCompactRecordList({target:document.querySelector('#ownerSalesCards'),anchor:document.querySelector('#ownerSalesCards'),more:document.querySelector('#ownerSalesMore')});
import {getWorkerServiceSessions} from './admin-api.js';
import {renderReportDetails,renderReportDays,renderShiftReconciliation} from './report-details.js';
import './report-details.css';
import {BOOKING_BARCODE_OPTIONS,startBookingDecoder,resolveScannedBooking} from './booking-barcode.js';
import {previewPosOrder} from './admin-api.js';
let branchBookingModule, branchBookingOpening = false;
let branchBookingView;
import {getWorkerAvailability} from './admin-api.js';
import {readPosCustomerIntake,clearPosCustomerIntake} from './pos-customer-intake.js';
import {renderStoredPosReview} from './stored-pos-review.js';
import {getOrderAdditions,submitOrderAddition,decideOrderAddition} from './admin-api.js';
import {mountAdditionInbox,additionRoute} from './addition-inbox.js';
let orderAdditionView=null,additionNotices=[];
import {mountPosCatalogPaging} from './pos-catalog-paging.js';
let serverPosCatalog=null;
import {collectionSearchOptions,mountCollectionSearch} from './collection-search.js';
import {boundedCollectionWindow} from './cursor-pager.js';
import {collectionPageNavigation} from './collection-page-navigation.js';
let collectionPaging=null;
import {mountTransactionPages} from './cashier-transaction-pages.js';
import {transactionCreatedDate,transactionCreatedTime} from '../functions/src/transaction-created-date.js';
import {getBookingPage} from './admin-api.js';
import {recordLocalPerformance} from './local-performance.js';
let serverTransactions=null;
let workerTaskDrawer,workerTaskModulePromise,cashierAdvanceCenter,cashierAdvanceModulePromise;
let operationsControlsModulePromise,branchWorkerAccountsModulePromise;
let workerAvailabilityMountedUser,branchWorkerAccountsMountedUser;
async function ensureTeamAvailabilityComponents(){
  const user=state.user,role=state.role;
  if(!user||state.section!=='teamAvailability'||!canOpenSection('teamAvailability'))return false;
  const modules=await Promise.all([
    operationsControlsModulePromise ||= import('./operations-controls.js').catch(error=>{operationsControlsModulePromise=null;throw error;}),
    branchWorkerAccountsModulePromise ||= import('./branch-worker-accounts.js').catch(error=>{branchWorkerAccountsModulePromise=null;throw error;})
  ]);
  if(user!==state.user||role!==state.role||state.section!=='teamAvailability'||!canOpenSection('teamAvailability'))return false;
  const [operations,accounts]=modules;
  if(workerAvailabilityMountedUser!==user){
    operations.mountWorkerAvailability({anchor:$('#teamAvailability'),role,branchIds:state.branchIds,canManage:role==='admin'||state.permissions.has('teamOperations'),getCatalog:branchId=>posCatalogItems(branchId)});
    workerAvailabilityMountedUser=user;
  }
  if(branchWorkerAccountsMountedUser!==user){
    accounts.mountBranchWorkerAccounts({anchor:$('#teamAvailability'),role,branchIds:state.branchIds});
    branchWorkerAccountsMountedUser=user;
  }
  return true;
}
async function loadCashHandoverForActiveWorkspace(){
  const user=state.user,role=state.role,branchId=cashBranch();
  if(state.section!=='cash'||!user||!['admin','cashier'].includes(role))return false;
  operationsControlsModulePromise ||= import('./operations-controls.js').catch(error=>{operationsControlsModulePromise=null;throw error;});
  const module=await operationsControlsModulePromise;
  if(user!==state.user||role!==state.role||branchId!==cashBranch()||state.section!=='cash')return false;
  return module.syncCashHandover({branchId,role,uid:user.uid,onChanged:()=>loadCashOperations()});
}
async function ensureWorkerTaskDrawer(){
  if(workerTaskDrawer)return workerTaskDrawer;
  const user=state.user;
  if(!user||!canOpenSection('tasks'))return null;
  workerTaskModulePromise ||= import('./task-service-ui.js').catch(error=>{workerTaskModulePromise=null;throw error;});
  const module=await workerTaskModulePromise;
  if(workerTaskDrawer)return workerTaskDrawer;
  if(user!==state.user||state.section!=='tasks')return null;
  workerTaskDrawer=module.mountWorkerTaskDrawer({getCatalog:()=>posCatalogItems($('#taskBranch').value),prepareDraft:async draft=>{if(state.branchIds.includes(draft.branchId))$('#taskBranch').value=draft.branchId;await loadAttendance();if([...$('#taskStaff').options].some(option=>option.value===draft.staffId))$('#taskStaff').value=draft.staffId;}});
  return workerTaskDrawer;
}
async function ensureCashierAdvanceCenter(){
  if(cashierAdvanceCenter)return cashierAdvanceCenter;
  const user=state.user;
  if(!user||!['manager','cashier'].includes(state.role))return null;
  cashierAdvanceModulePromise ||= import('./advance-center.js').catch(error=>{cashierAdvanceModulePromise=null;throw error;});
  const module=await cashierAdvanceModulePromise;
  if(cashierAdvanceCenter)return cashierAdvanceCenter;
  if(user!==state.user||!['manager','cashier'].includes(state.role))return null;
  cashierAdvanceCenter=module.createCashierAdvanceCenter(()=>({role:state.role,uid:state.user?.uid,branchId:cashBranch(),shift:state.cash.shift}),{getReadyWorkerAdvances,disburseWorkerAdvance},()=>loadCashOperations(true));
  return cashierAdvanceCenter;
}
import {isOfflineMode,createConnectionMonitor,networkReachable} from './offline-connectivity.js';
import {offlineDesk,probeOfflineBackend} from './admin-api.js';
import {mountOfflineDesk} from './offline-admin-ui.js';
import {decorateReceiptActions,mountCashierReference,decorateCashierMenu} from './cashier-reference-ui.js';
import {recentCashierCustomers} from './cashier-reference-model.js';
let cashierReferenceUI;
let offlineDeskView;
let offlineConnectionMonitor,offlinePreparationBusy=false;
window.addEventListener('online',()=>void offlineConnectionMonitor?.check());
window.addEventListener('offline',()=>void offlineConnectionMonitor?.check());
document.addEventListener('visibilitychange',()=>{if(!document.hidden)void offlineConnectionMonitor?.check();});
navigator.serviceWorker?.addEventListener('controllerchange',()=>void automaticallyPrepareOffline());
import {createSidebarController} from './admin-sidebar-controller.js';
let personalAttendanceView,attendanceManagementView;
let attendanceModulePromise,attendanceComponentsUser;
async function ensureAttendanceComponents(){
  const user=state.user,role=state.role;
  if(!user)return false;
  if(attendanceComponentsUser===user)return true;
  attendanceModulePromise ||= import('./staff-self-attendance.js').catch(error=>{attendanceModulePromise=null;throw error;});
  const module=await attendanceModulePromise;
  if(user!==state.user||role!==state.role)return false;
  personalAttendanceView=module.mountSelfAttendance({role,uid:user.uid,currentUid:()=>state.user?.uid,anchor:$('#myAttendance')});
  attendanceManagementView=role==='admin'?module.mountAttendanceManagement($('#attendanceManagement')):null;
  attendanceComponentsUser=user;
  return true;
}
import {createBranchWorkspace} from './branch-workspace.js';
import './internal-polish.js';
import {getTargetAchievementNotifications,markTargetAchievementNotificationsRead} from './admin-api.js';
import {mountAdminAdvisor} from './admin-advisor.js';
import {mountDashboardScope} from './dashboard-scope.js';
import {mountMonthlyTargetPanel} from './monthly-target-panel.js';
import './cms-media.css';
import {getReadyWorkerAdvances,disburseWorkerAdvance,getWorkerAdvanceBalance} from './admin-api.js';
import {createAdminRequestCenter} from './request-center.js';
import './worker-requests.css';
import {getWorkerRequests,updateWorkerRequest,getWorkerAdvancePolicy,setWorkerAdvancePolicy,checkWorkerLeaveConflicts,activateWorkerLeave} from './admin-api.js';
import {getWorkerLeaderboard} from "./admin-api.js";
import { staffBranchHealth } from './staff-data-health.js';
import { isLocalEnvironment, localAppCheckSetup } from './local-environment.js';
import { staffRouteGuard } from "./staff-routing.js";
import { getAccessAccountCenter, createWorkerInvitation, manageAccessAccount, markWorkerNotificationRead, watchWorkerPush } from './admin-api.js';
import { retryStaffActivation } from './admin-api.js';
import "./admin.css";
import './targeted-closure.css';
import './mobile-management.css';
import './admin-appearance.css';
import './admin-workspace.css';
import './admin-interface.css';
import './closure-ui.css';
import './admin-theme-consistency.css';
import './admin-visual-layout.css';
import './admin-calm.css';
import './cashier-compact.css';
import './admin-mobile-layout.css';
import './admin-premium-dashboard.css';
import './admin-original-pilot.css';
import './admin-inventory-reference.css';
import './booking-management.css';
import './booking-workspace.css';
import './admin-interior-redesign.css';
import {mountBookingWorkspace} from './booking-workspace.js';
import {formatBookingDate,formatBookingTime,formatBookingCreatedAt} from './booking-management-display.js';
import {bookingActionIcon} from './booking-action-icons.js';
import {renderWorkerNotificationIndicators} from './worker-notification-status.js';
import {UNIFIED_WORKSPACES, mountUnifiedWorkspaceNavigation, syncUnifiedWorkspaceNavigation, syncUnifiedWorkspaceTabs} from './admin-workspace.js';
import {siteMediaSlots} from './site-media.js';
import {mountSiteMediaEditor,refreshSiteMediaEditor,pendingSiteMediaFile,setSiteMediaSaveState,stageSiteMediaUpload,completeSiteMediaSave} from './site-media-editor.js';
import { addCashMovement, adjustCustomerWallet, changeBooking, checkWhatsappMarketingRecipient, changeOwnPassword, changeUserRole, closeBusinessDay, closeCashShift, createPosOrder, createPosOrderAudited, createUserAccount, createVideoPoster, createWhatsappCampaign, createWorkerTask, currentAccess, deleteEntity, enablePush, ensureAdminAppCheckReady, findCustomerByPhone, getAttendanceDashboard, getAuditEvents, getBookingCalendar, getBusinessDashboard, getBusinessReport, getCashierSnapshot, getCashOperations, getCollection, getCustomer360, getDashboard, getOwnerMobileHistory, getPosOffers, getServiceTargetsDashboard, getWorkerWorkspace, getWhatsappCampaignOptions, getWhatsappCampaignRecipients, getWhatsappCampaignStats, logout, notifyWorker, openCashShift, previewPosCoupon, previewWhatsappCampaign, rebuildBusinessReport, recordExpense, recordPayrollPayment, recordWorkerAttendance, rescheduleBooking, rotateCustomerQr, saveEntity, scanCustomerCode, secureDeleteRecord, setBranchMonthlyTarget, updateExpense, updateWorkerProfilePhoto, updateWorkerTask, upsertServiceTarget, updateWhatsappCampaignState, updateWhatsappConsent, uploadImage, uploadPngFavicon, uploadVideo, validateVideoFile, verifyAdminPassword, watchAuth } from "./admin-api.js";
import { cashVariance, closeShiftReasonMissing } from "./cashier-shift.js";
import { getPosShiftDisplayState } from "./cashier-shift-display.js";
import { getPosShiftCopy } from "./cashier-shift-copy.js";
import { isInvalidAuthSession } from "./admin-session.js";
import { isVideoContent, safeMediaUrl, videoSource } from "./media.js";
import { newMashayaPackages } from "./package-definitions.js";
import { normalizePhone } from "../functions/src/core.js";
import { ROLE_DEFAULT_PERMISSIONS, ROLE_CAPABILITY_CEILINGS, effectivePermissions, canManageSharedCatalog } from "../functions/src/authorization.js";
import { availableAtBranch } from "./branch-availability.js";
import { weekStart } from "../functions/src/reporting.js";
import { saveStaffTabPreference } from "./staff-tab-state.js";

const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];
// Passwords are ephemeral: clear them when an account form is dismissed, including cancellation.
document.querySelectorAll('dialog').forEach(dialog=>dialog.addEventListener('close',()=>dialog.querySelectorAll('input[type="password"]').forEach(input=>{input.value='';})));
document.querySelectorAll('details.account-creation').forEach(details=>details.addEventListener('toggle',()=>{if(!details.open)details.querySelectorAll('input[type="password"]').forEach(input=>{input.value='';});}));
const money = value => new Intl.NumberFormat("ar-EG", { style: "currency", currency: "EGP", maximumFractionDigits: 0 }).format(Number(value || 0));
const dateTime = value => {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? new Intl.DateTimeFormat("ar-EG", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Cairo" }).format(date) : "—";
};
const cairoDateKey = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const escapeHtml = value => { const node = document.createElement("div"); node.textContent = value ?? ""; return node.innerHTML.replaceAll('"', "&quot;").replaceAll("'", "&#39;"); };
const escapeAttr = value => escapeHtml(String(value ?? "")).replaceAll('"', "&quot;");
const state = { user: null, role: null, staffId: "", permissions: new Set(), branchIds: [], hub: "", dashboard: { bookings: [], ledger: [], expenses: [], stats: {} }, attendance: { rows: [] }, worker: { staff: null, attendance: null, bookings: [], tasks: [], notifications: [], target: {} }, business: { payroll: [], serviceTargets: [], expenses: [], inventory: [], drinks: [], reviews: [], stats: {} }, calendar: { bookings: [], staff: [] }, cash: { state: null, shift: null, snapshot: null, movements: [] }, loadedAt: { dashboard: 0, cashier: 0, business: 0, calendar: 0, cash: 0, attendance: 0, attendanceTasks: 0, worker: 0 }, posCart: [], posOffers: [], posOffersBranch: "", posOffersLoadedAt: 0, posCatalogLoading: false, posCatalogVersion: 0, bookingActionKeys: new Map(), posIdempotencyKey: "", posBookingId: "", editingExpenseId: "", editingUserId: "", collections: new Map(), collectionCursors: new Map(), section: "workspaceHome", expenseInventoryKind: "all", lastBookingIds: new Set(), editor: { collection: "", id: "", preset: {} }, secureDelete: { kind: "", id: "", label: "" }, manualOffer: { offer: null, recipients: [], nextCursor: null, opened: new Set(), message: "" } };
const branchWorkspace=createBranchWorkspace({state,navigate:id=>showSection(id),onNeedsLoaded:updateBranchNeedAlerts,onNeedUpdated:updateActiveBranchNeed});
const workerRequestCenter=createAdminRequestCenter(()=>state,{getWorkerRequests,updateWorkerRequest,getWorkerAdvancePolicy,setWorkerAdvancePolicy,checkWorkerLeaveConflicts,activateWorkerLeave,getCollection,getWorkerAdvanceBalance});
const permissionLabels = { sharedCatalog:"إدارة الكتالوج الموحد للفرعين",siteMedia:"صور الرئيسية والهوية البصرية",teamOperations:"تشغيل العاملين والطابور", websiteContent:"إدارة محتوى الموقع", dashboard: "الرئيسية", pos: "نقطة البيع", bookings: "الحجوزات", attendance: "الحضور والموجودون", tasks: "مهام وتنبيهات العمال", revenue: "الدفع والإيرادات", refundTransactions: "استرداد المعاملات", expenses: "المصروفات", inventory: "البضاعة والمخزون", drinks: "المشروبات", payroll: "الرواتب والتارجت", services: "الخدمات والتصنيفات", packages: "الباقات", offers: "العروض", coupons: "أكواد الخصم", staff: "فريق العمل", customers: "العملاء", rewards: "الولاء والمحافظ", campaigns: "حملات واتساب", reviews: "التقييمات", schedule: "المواعيد والإجازات", gallery: "الصور والمعرض", results: "نتائج شغلنا", hairMedia: "فيديوهات التركيبات", celebrities: "صور المشاهير", posts: "الأخبار والمنشورات", faqs: "أسئلة الشات", settings: "إعدادات الموقع", activity: "سجل الأنشطة" };
const roleDefaults = ROLE_DEFAULT_PERMISSIONS;
const socialSections = new Set(["adminAssistant","websiteContent", "packages", "offers", "coupons", "reviews", "gallery", "results", "hairMedia", "celebrities", "posts", "faqs", "campaigns"]);
let dashboardPage = 1;
let dashboardRequestVersion = 0;
let dashboardShiftRequestVersion = 0;
let cashierRequestVersion = 0;
let calendarRequestVersion = 0;
let teamRequestVersion = 0;
let attendanceRequestVersion = 0;
const managementSections = new Set(["branchOperations","teamAvailability","targets","customerRequests","branchNeeds","dashboard", "pos", "bookings", "calendar", "attendance", "tasks", "worker", "customers", "revenue", "expenses", "cash", "cashierGoals", "workerTargets", "dailyClosing", "inventory", "drinks", "payroll", "workerRequests", "services", "staff", "rewards", "schedule", "settings", "activity", "users", "mobileContent"]);
const contentGrants = { gallery: "gallery", result: "results", "hair-system": "hairMedia", celebrity: "celebrities", news: "posts", offer: "offers" };
const canManageContent = type => state.role === "admin" || (contentGrants[type] && state.permissions.has(contentGrants[type]));
const canEditSiteMedia=()=>state.role==='admin'||state.role==='media'&&state.permissions.has('siteMedia');
const hasContentWorkspace = () => Object.keys(contentGrants).some(canManageContent);

const fields = {
  branches: [
    ["id", "معرّف الفرع بالإنجليزية بدون مسافات (مثال: talkha)", "text", true], ["nameAr", "اسم الفرع بالعربية", "text", true], ["shortNameAr", "الاسم المختصر", "text", true], ["code", "رمز الفرع في كود الحجز", "text", true],
    ["imageUrl", "صورة الفرع", "url", false, null, true], ["imageFile", "رفع صورة الفرع", "file", false, null, true],
    ["addressAr", "العنوان الكامل", "textarea", true, null, true], ["phone", "رقم الموبايل", "tel", true], ["secondaryPhone", "رقم إضافي أو أرضي", "tel"], ["whatsapp", "رقم واتساب الدولي", "tel", true],
    ["mapsUrl", "رابط خرائط Google", "url", true, null, true], ["latitude", "خط العرض GPS", "number", true], ["longitude", "خط الطول GPS", "number", true], ["attendanceRadiusMeters", "نطاق الحضور بالمتر (25–1000)", "number", true], ["monthlyRevenueTarget", "هدف مبيعات الفرع الشهري (0 = غير محدد)", "number"], ["openingTime", "بداية العمل", "time", true], ["closingTime", "نهاية العمل", "time", true], ["slotMinutes", "الفاصل بين المواعيد", "number", true],
    ["facebook", "رابط Facebook", "url", false, null, true], ["instagram", "رابط Instagram", "url", false, null, true], ["tiktok", "رابط TikTok", "url", false, null, true], ["sortOrder", "ترتيب الظهور", "number"], ["active", "متاح للحجز", "boolean"]
  ],
  categories: [
    ["nameAr", "اسم التصنيف", "text", true], ["sortOrder", "ترتيب الظهور", "number"], ["active", "الحالة", "boolean"]
  ],
  services: [
    ["imageUrl", "صورة الخدمة", "url", false, null, true], ["imageFile", "رفع صورة الخدمة", "file", false, null, true],
    ["nameAr", "اسم الخدمة", "text", true], ["categoryId", "التصنيف", "category-select", true],
    ["price", "السعر", "number", true], ["duration", "المدة بالدقائق", "number", true], ["branchIds", "تظهر في", "branch-scope", true, null, true], ["startsFrom", "السعر يبدأ من", "boolean"], ["type", "النوع", "select", true, [["service", "خدمة"], ["product", "منتج"]]], ["sortOrder", "ترتيب الظهور", "number"], ["active", "مفعلة", "boolean"]
  ],
  packages: [
    ["nameAr", "اسم الباقة", "text", true], ["descriptionAr", "الوصف", "textarea", false, null, true],
    ["includedItemsAr", "الخدمات الظاهرة للعميل (كل خدمة في سطر)", "textarea", false, null, true], ["includedServiceIds", "معرّفات الخدمات المرتبطة (بفواصل)", "text", false, null, true], ["choiceGroups", "مجموعات الاختيار بصيغة JSON", "json", false, null, true], ["termsAr", "الشروط المهمة", "textarea", false, null, true],
    ["branchIds", "تظهر في", "branch-scope", true, null, true], ["originalPrice", "السعر قبل الخصم", "number"], ["price", "السعر بعد الخصم", "number", true], ["duration", "المدة بالدقائق", "number", true], ["phone", "هاتف العرض", "tel"],
    ["imageUrl", "رابط الصورة", "url", false, null, true], ["imageFile", "رفع صورة", "file", false, null, true], ["startAt", "بداية العرض", "datetime-local"], ["endAt", "نهاية العرض", "datetime-local"],
    ["status", "الحالة", "select", true, [["active", "نشطة"], ["expired", "منتهية"], ["scheduled", "مجدولة"], ["stopped", "متوقفة"]]], ["badge", "العلامة", "select", false, [["", "بدون"], ["popular", "الأكثر طلبًا"], ["special", "عرض مميز"]]], ["sortOrder", "الترتيب", "number"], ["active", "تظهر في الموقع", "boolean"]
  ],
  offers: [
    ["nameAr", "اسم العرض", "text", true], ["descriptionAr", "الوصف", "textarea", false, null, true],
    ["oldPrice", "السعر القديم", "number", true], ["newPrice", "السعر الجديد", "number", true], ["duration", "المدة", "number"], ["includedServiceIds", "الخدمات المشمولة (بفواصل)", "text", false, null, true], ["linkedPackageIds", "الباقات المرتبطة (بفواصل)", "text", false, null, true], ["branchIds", "يظهر في", "branch-scope", true, null, true],
    ["imageUrl", "رابط الصورة", "url", false, null, true], ["imageFile", "رفع صورة", "file", false, null, true], ["startAt", "تاريخ البداية", "datetime-local"], ["endAt", "تاريخ النهاية", "datetime-local"], ["showCountdown", "إظهار عداد الانتهاء", "boolean"],
    ["status", "الحالة", "select", true, [["scheduled", "مجدول"], ["active", "نشط"], ["expired", "منتهي"], ["stopped", "متوقف"]]], ["sortOrder", "الترتيب", "number"], ["active", "مفعل", "boolean"]
  ],
  coupons: [
    ["code", "كود الخصم", "text", true], ["nameAr", "اسم الكود", "text"], ["type", "نوع الخصم", "select", true, [["percent", "نسبة مئوية"], ["fixed", "قيمة ثابتة"]]],
    ["value", "نسبة أو قيمة الخصم", "number", true], ["maxDiscount", "الحد الأقصى للخصم", "number"], ["minSubtotal", "الحد الأدنى للحجز", "number"], ["totalUsageLimit", "عدد الاستخدامات الإجمالي", "number"], ["perPhoneLimit", "الاستخدامات لكل هاتف", "number"],
    ["applicableItemIds", "خدمات/باقات مخصصة (بفواصل)", "text", false, null, true], ["branchIds", "الفروع المسموح بها", "branch-scope", false, null, true], ["startAt", "تاريخ البداية", "datetime-local"], ["endAt", "تاريخ النهاية", "datetime-local"], ["active", "مفعل", "boolean"]
  ],
  staff: [
    ["nameAr", "الاسم", "text", true], ["specialtyAr", "التخصص", "text"],
    ["bioAr", "نبذة", "textarea", false, null, true], ["imageUrl", "رابط الصورة", "url", false, null, true], ["imageFile", "رفع الصورة", "file", false, null, true],
    ["branchIds", "يعمل في", "branch-scope", true, null, true], ["serviceIds", "معرّفات الخدمات التي يقدمها (بفواصل)", "text", false, null, true], ["workDays", "أيام العمل 0-6 (بفواصل)", "text"], ["shiftStart", "بداية الشيفت", "time"], ["shiftEnd", "نهاية الشيفت", "time"], ["breaks", "أوقات الراحة (بفواصل)", "text", false, null, true],
    ["baseSalary", "الراتب الأساسي الشهري", "number"], ["monthlyTarget", "تارجت الإيراد الشهري", "number"], ["targetBonusPercent", "نسبة الزيادة عند تحقيق التارجت %", "number"],
    ["available", "متاح", "boolean"], ["sortOrder", "ترتيب الظهور", "number"], ["bookingCount", "عدد الحجوزات", "number"], ["revenueTotal", "إجمالي الإيرادات", "number"], ["active", "مفعل", "boolean"]
  ],
  workerLeaves: [["staffId", "العامل", "staff-select", true], ["branchId", "الفرع", "drink-branch-select", true], ["dateKey", "التاريخ", "date", true], ["startTime", "من", "time", true], ["endTime", "إلى", "time", true], ["reason", "السبب", "text"], ["active", "مفعلة", "boolean"]],
  inventoryItems: [
    ["nameAr", "اسم الصنف", "text", true], ["category", "النوع", "select", true, [["product", "بضاعة للبيع"], ["supply", "مستلزم تشغيل"]]], ["branchId", "الفرع", "branch-select", true],
    ["costPrice", "سعر التكلفة", "number", true], ["sellingPrice", "سعر البيع", "number", true], ["stockQty", "الرصيد الحالي", "number", true], ["minStock", "حد تنبيه النقص", "number"], ["unit", "الوحدة", "text"], ["sortOrder", "الترتيب", "number"], ["active", "متاح", "boolean"]
  ],
  drinks: [
    ["nameAr", "اسم المشروب", "text", true], ["type", "النوع", "select", true, [["hot", "ساخن"], ["cold", "بارد"], ["soft-drink", "مشروب غازي"], ["other", "أخرى"]]], ["branchId", "الفرع", "drink-branch-select", true],
    ["price", "سعر البيع", "number", true], ["drinkOptions", "اختيارات تحضير المشروب بفواصل (مثال: سادة، مظبوط، زيادة)", "text", false, null, true], ["sortOrder", "ترتيب الظهور", "number"], ["active", "متاح في الحجز", "boolean"]
  ],
  reviews: [["name", "اسم العميل", "text", true], ["rating", "التقييم من 5", "number", true], ["comment", "التعليق", "textarea", true, null, true], ["bookingCode", "كود الحجز", "text"], ["status", "حالة التقييم", "select", true, [["pending", "بانتظار المراجعة"], ["published", "منشور"], ["rejected", "مرفوض"]]], ["featured", "تقييم مميز ومثبت", "boolean"], ["adminReply", "رد الإدارة", "textarea", false, null, true]],
  faqs: [["questionAr", "السؤال بالعربية", "text", true, null, true], ["answerAr", "الإجابة المحددة", "textarea", true, null, true], ["keywords", "كلمات البحث (بفواصل)", "text", false, null, true], ["actions", "الأزرار: book, services, hair, branch, whatsapp, manage", "text", false, null, true], ["branchIds", "يظهر في", "branch-scope", true, null, true], ["sortOrder", "ترتيب الظهور", "number"], ["active", "مفعل", "boolean"]],
  holidays: [["branchId", "الفرع", "branch-select", true], ["date", "التاريخ", "date", true], ["reasonAr", "السبب", "text"], ["closed", "مغلق بالكامل", "boolean"]],
  content: [["type", "", "hidden"], ["mediaType", "", "hidden"], ["imageUrl", "", "hidden"], ["videoUrl", "", "hidden"], ["beforeImageUrl", "", "hidden"], ["afterImageUrl", "", "hidden"], ["linkUrl", "", "hidden"], ["titleAr", "العنوان", "text", true], ["branchIds", "يظهر في", "branch-scope", true, null, true], ["bodyAr", "وصف اختياري", "textarea", false, null, true], ["mediaFile", "اختر صورة أو فيديو من الجهاز", "media-file", false, null, true], ["posterFile", "غلاف الفيديو (اختياري؛ صورة بدل الغلاف التلقائي)", "file", false, null, true], ["beforeFile", "قبل (اختياري للنتائج)", "file", false, null, true], ["afterFile", "بعد (اختياري للنتائج)", "file", false, null, true], ["status", "حالة المحتوى", "select", true, [["draft", "مسودة"], ["published", "منشور"], ["hidden", "مخفي"]]], ["sortOrder", "ترتيب الظهور", "number"]],
};

const sectionTitles = Object.fromEntries($$('[data-section]').map(button => {
  const label = button.cloneNode(true);
  label.querySelectorAll('svg,.nav-icon,[aria-hidden="true"]').forEach(icon => icon.remove());
  return [button.dataset.section, label.textContent.trim().replace(/^[^\p{L}\p{N}]+/u, "")];
}));
sectionTitles.websiteContent = "إدارة محتوى الموقع";
sectionTitles.workspaceHome = "البوابات الرئيسية";
sectionTitles.cashierGoals = "أهداف الخدمات";
sectionTitles.workerTargets="العمال — التارجت";
sectionTitles.orderAdditions="طلب إضافة عامل";

function sectionPermission(id) { return ({ calendar: "bookings", cash: "pos", cashierGoals: "dashboard", workerTargets:"teamOperations", workerRequests: "payroll", dailyClosing: "revenue", worker: "dashboard" })[id] || id; }
const cashierSections = new Set(["pos", "calendar", "bookings", "cash", "cashierGoals", "expenses", "workerTargets"]);
const cashierOptionalMarketing = new Set(["offers", "campaigns"]);
function canOpenSection(id) {
  if(state.role === "manager" && (socialSections.has(id) && id !== "packages" || ["mobileContent","websiteContent"].includes(id)))return false;
  if(id==='orderAdditions')return ['admin','manager','cashier'].includes(state.role)&&(state.role==='admin'||state.permissions.has('pos'));
  if(id==='myAttendance')return ['worker','cashier','manager','media'].includes(state.role);
  // The worker section is self-service. Keep its renderer and direct worker route,
  // but never expose it as an Admin/Manager employee-management destination.
  if(id==='worker')return state.role==='worker';
  if(id==='attendanceManagement')return state.role==='admin';
  if(id==="personalSettings")return ["manager","cashier","media"].includes(state.role);
  if(id==='targets')return ['admin','cashier','manager'].includes(state.role)&&(state.role==='admin'||state.permissions.has('dashboard'));
  if(id==='teamAvailability')return state.role==='admin'||['manager','cashier'].includes(state.role)&&state.permissions.has('teamOperations');
  if(['branchOperations','customerRequests','branchNeeds'].includes(id))return state.role==='admin'||['manager','cashier'].includes(state.role)&&state.permissions.has('pos')&&(id==='branchNeeds'||state.permissions.has('bookings'))&&(id!=='branchOperations'||state.permissions.has('teamOperations'));
  if(id==="workerTargets")return ["admin","manager","cashier"].includes(state.role)&&state.permissions.has("teamOperations");
  if(id==="adminAssistant")return state.role==="admin";
  if (!document.getElementById(id)?.classList.contains("admin-section")) return false;
  if (id === "mobileContent" || id === "websiteContent") return state.role !== "worker" && hasContentWorkspace();
  if (state.role === "cashier") {
    return (cashierSections.has(id) || cashierOptionalMarketing.has(id)) && state.permissions.has(sectionPermission(id));
  }
  if (id === "workspaceHome") return true;
  if (state.role === "admin") return true;
  if (state.role === "worker") return id === "worker";
  if (id === "dailyClosing") return state.permissions.has("revenue") && state.permissions.has("expenses");
  return state.permissions.has(sectionPermission(id));
}
function sectionHub(id) { if(state.role === "manager" && id === "packages")return "management"; return socialSections.has(id) ? "social" : managementSections.has(id) ? "management" : ""; }
function workspaceDefaultSection(workspaceId) {
  const workspace = UNIFIED_WORKSPACES.find(item => item.id === workspaceId);
  if (!workspace) return null;
  const available = workspace.sections.map(([id]) => id).filter(canOpenSection);
  if (available.includes(state.section)) return state.section;
  if (available.includes(workspace.defaultSection)) return workspace.defaultSection;
  return available[0] || null;
}
async function navigateUnifiedWorkspace(sectionId, action = "", options = {}) {
  if (!sectionId || !canOpenSection(sectionId)) return toast("لا تملك صلاحية هذا القسم", true);
  if (state.hub) {
    state.hub = "";
    $("#adminApp").dataset.hub = "";
    applyAccess();
  }
  if (state.section !== sectionId || options.workspaceBranch) await showSection(sectionId, options);
  else syncUnifiedWorkspaceTabs(sectionId, canOpenSection, navigateUnifiedWorkspace);
  if (action === "todayBookings") {
    const date = $("#bookingDateFilter");
    if (date) { date.value = cairoDateKey(); renderBookings(); }
    syncUnifiedWorkspaceTabs(sectionId, canOpenSection, navigateUnifiedWorkspace);
  }
}
function availableHubSections(hub) {
  const pool = hub === "social" ? socialSections : new Set([...managementSections,...(state.role === "manager" ? ["packages"] : [])]);
  return [...pool].filter(id => sectionHub(id) === hub && $("#" + id) && canOpenSection(id) && !(id === "worker" && state.role !== "worker"));
}
function refreshSidebarGroups() {
  $$("#sidebar .nav-group-title").forEach(title => {
    let next = title.nextElementSibling;
    let visible = false;
    while (next && !next.classList.contains("nav-group-title")) {
      if (next.matches("button") && !next.hidden) visible = true;
      next = next.nextElementSibling;
    }
    title.hidden = !visible;
  });
}
function commitAdminHistory(section, mode = "push") {
  if (mode === "none") return;
  const current = history.state?.adminSection;
  if (current === section && mode === "push") return;
  const url = new URL(location.href);
  url.hash = section === "orderAdditions" && new URLSearchParams(url.hash.slice(1)).get("admin")==="orderAdditions" ? url.hash : section === "workspaceHome" ? "" : `admin=${encodeURIComponent(section)}`;
  const previousDepth = Math.max(0, Number(history.state?.adminDepth || 0));
  const payload = { ...(history.state || {}), adminSection: section, adminDepth: mode === "replace" ? previousDepth : previousDepth + 1 };
  history[mode === "replace" ? "replaceState" : "pushState"](payload, "", url);
}
function showWorkspaceHome({ historyMode = "push" } = {}) {
  if (state.section === "calendar") cancelCalendarSearch();
  closeScanner();
  if(state.role === "manager"){state.hub="management";$("#adminApp").dataset.hub="management";applyAccess();return void showSection("pos",{historyMode:"replace"});}
  if (state.role === "cashier") return void showSection("calendar", { historyMode: "replace" });
  state.hub = "";
  state.section = "workspaceHome";
  $("#adminApp").dataset.hub = "";
  commitAdminHistory("workspaceHome", historyMode);
  $("#adminApp")?.classList.add("portal-mode");
  $$(".admin-section").forEach(section => section.classList.toggle("active", section.id === "workspaceHome"));
  $$("[data-section]").forEach(button => button.classList.remove("active"));
  syncUnifiedWorkspaceNavigation(document, canOpenSection, "workspaceHome");
  syncUnifiedWorkspaceTabs("workspaceHome", canOpenSection, navigateUnifiedWorkspace);
  $("#pageTitle").textContent = sectionTitles.workspaceHome;
  const hasSocial = availableHubSections("social").length > 0;
  const socialGate = $('[data-open-hub="social"]');
  if (socialGate) socialGate.hidden = !hasSocial;
  pageGuide.refresh({uid:state.user?.uid||'',role:state.role||'admin',section:state.section});
  closeAdminMenu();
}
async function openHub(hub) {
  const sections = availableHubSections(hub);
  if (!sections.length) return toast("لا توجد صلاحيات متاحة في هذا القسم", true);
  state.hub = hub;
  $("#adminApp").dataset.hub = hub;
  $("#adminApp")?.classList.remove("portal-mode");
  applyAccess();
  const preferred = state.role === "worker" ? "worker" : hub === "social" && sections.includes("websiteContent") ? "websiteContent" : hub === "management" && sections.includes("dashboard") ? "dashboard" : sections[0];
  await showSection(preferred);
}

function setupPanels() {
  $$('entity-panel').forEach(panel => {
    const collection = panel.dataset.collection;
    const readonly = panel.dataset.readonly === "true";
    const inventoryView = panel.dataset.inventoryView || "";
    const listKey = inventoryView ? `${collection}-${inventoryView}` : collection;
    if (panel.matches('#inventory [data-inventory-view="products"]')) {
      panel.replaceChildren(panel.querySelector("template[data-inventory-layout]").content.cloneNode(true));
      initializeInventoryIcons();
      return;
    }
    const addLabel = collection === "staff" ? "+ إضافة عضو فريق باسمه وصورته" : collection === "drinks" ? "+ إضافة مشروب" : inventoryView === "products" ? "+ إضافة صنف بضاعة" : collection === "inventoryItems" ? "+ إضافة صنف" : collection === "reviews" ? "+ إضافة تقييم يدوي" : "+ إضافة جديد";
    const reviewFilter = collection === "reviews" ? '<select id="reviewStatusFilter"><option value="all">كل التقييمات</option><option value="pending">بانتظار المراجعة</option><option value="published">المنشورة</option><option value="rejected">المرفوضة</option><option value="featured">المميزة</option></select>' : "";
    const customerFilter = collection === "customers" ? '<select id="customerSegmentFilter" aria-label="شريحة العملاء"><option value="all">كل العملاء</option><option value="recent">زاروا مؤخرًا</option><option value="inactive">لم يزوروا منذ 60 يومًا</option><option value="vip">الأعلى إنفاقًا</option><option value="rewards">لديهم رصيد مكافآت</option></select>' : "";
    const presetCategory = panel.dataset.presetCategory ? ` data-preset-category="${escapeAttr(panel.dataset.presetCategory)}"` : "";
    const viewAttribute = inventoryView ? ` data-entity-view="${escapeAttr(inventoryView)}"` : "";
    const hint = collection === "drinks" ? "قسم مستقل عن البضاعة والمخزون؛ المشروب يظهر تلقائيًا في حجز الفرع ونقطة البيع." : inventoryView === "products" ? "البضاعة ومستلزمات التشغيل لها مخزون وتكلفة شراء مستقلة." : collection === "reviews" ? "راجع التقييمات وانشرها أو ارفضها وثبّت الأفضل ورد على العميل." : readonly ? "عرض البيانات المسجلة." : "إضافة وتعديل وإخفاء وحذف العناصر.";
    const requiredPackages = collection === "packages" ? '<div class="required-packages-status" id="requiredPackagesStatus" hidden><div><b>الباقات الجديدة غير مكتملة في Firestore</b><span id="requiredPackagesMessage"></span></div><button class="small-button primary" type="button" data-install-required-packages>إضافة الباقات الناقصة بأمان</button></div>' : "";
    panel.innerHTML = `<article class="admin-panel"><div class="panel-head wrap"><div><h2>${escapeHtml(panel.dataset.title)}</h2><p>${hint}</p></div><div class="toolbar"><input data-entity-search="${collection}"${viewAttribute} placeholder="بحث في ${escapeAttr(panel.dataset.title)}">${reviewFilter}${customerFilter}${readonly ? "" : `<button class="small-button primary" data-new="${collection}"${presetCategory}>${addLabel}</button>`}</div></div>${collection === "customers" ? '<div class="customer-segment-summary" id="customerSegmentSummary"></div>' : ""}${requiredPackages}<div class="entity-grid" data-list="${listKey}"${viewAttribute}></div><button class="small-button load-more" type="button" data-load-more="${collection}" hidden>تحميل المزيد</button></article>`;
  });
  $$('content-panel').forEach(panel => {
    const type = panel.dataset.type;
    const hint = type === "hair-system" ? "ارفع فيديو MP4 بترميز H.264 لعرضه سريعًا داخل صفحة التركيبات." : type === "result" ? "ارفع تصميم قبل وبعد جاهزًا، وحدد الفرع ثم انشره." : type === "news" ? "أضف صورة أو فيديو، وحدد الفرع الذي يظهر فيه المنشور." : "حدد الفرع وارفع صورة واضحة ومحسنة للهاتف.";
    panel.innerHTML = `<article class="admin-panel"><div class="panel-head"><div><h2>${escapeHtml(panel.dataset.title)}</h2><p>${hint}</p></div><button class="small-button primary" data-new="content" data-preset-type="${type}" data-preset-media="${type === "hair-system" ? "video" : "image"}">+ إضافة</button></div><div class="entity-grid" data-list="content-${type}"></div></article>`;
  });
  const rewardsForm=$("#rewardsSettings");if(rewardsForm&&!rewardsForm.elements.whatsappReceiptsEnabled){rewardsForm.querySelector('button[type="submit"]')?.insertAdjacentHTML("beforebegin",'<label>درج الكاش والورديات<select name="cashDrawerEnabled"><option value="false">متوقف (تشغيل آمن)</option><option value="true">مفعل وإلزامي للنقدي</option></select></label><label>إرسال شيكات واتساب<select name="whatsappReceiptsEnabled"><option value="false">متوقف</option><option value="true">مفعل</option></select></label><label>قالب الشيك في Meta<input name="whatsappReceiptTemplate" pattern="[a-z0-9_]*"></label><label>حملات واتساب<select name="whatsappCampaignsEnabled"><option value="false">متوقفة</option><option value="true">مفعلة</option></select></label><label class="full">Customer IDs للاختبار بفواصل<input name="whatsappTestCustomerIds"></label>')}
  const discountLabel=$("#posDiscount")?.closest("label");if(discountLabel&&!$("#posRedeemPoints"))discountLabel.insertAdjacentHTML("afterend",'<div class="pos-customer-fields"><label>استبدال نقاط<input id="posRedeemPoints" type="number" min="0" step="1" value="0"></label><label>استبدال كاش باك<input id="posRedeemCashback" type="number" min="0" step="0.01" value="0"></label></div>');
}

function toast(message, error = false) {
  const el = $("#adminToast");
  const requestedKind = error && typeof error === "object" ? (error.type || "info") : (error ? "error" : "success");
  const kind = ["success", "error", "warning", "info"].includes(requestedKind) ? requestedKind : "info";
  const text = String(message ?? "");
  if (!el || (el.dataset.message === text && el.dataset.kind === kind && el.classList.contains("show"))) return;
  el.replaceChildren(document.createTextNode(text));
  el.dataset.message = text;
  el.dataset.kind = kind;
  el.setAttribute("role", kind === "error" ? "alert" : "status");
  el.setAttribute("aria-live", kind === "error" ? "assertive" : "polite");
  el.classList.remove("error", "warning", "info", "success");
  el.classList.add(kind);
  if (kind === "error") {
    const close = document.createElement("button");
    close.type = "button";
    close.className = "admin-toast-dismiss";
    close.setAttribute("aria-label", "إغلاق التنبيه");
    close.textContent = "×";
    close.onclick = () => el.classList.remove("show");
    el.append(close);
  }
  el.classList.add("show");
  clearTimeout(toast.timer);
  if (kind !== "error") toast.timer = setTimeout(() => el.classList.remove("show"), 3400);
}

function setTheme(theme) {
  theme = theme === "dark" ? "dark" : "light";
  document.documentElement.dataset.theme = theme;
  saveStaffTabPreference("mz-admin-theme", theme);
  $("#adminTheme").innerHTML = theme === "dark"
    ? '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.42 1.42M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.42-1.42M17.66 6.34l1.41-1.41"/></svg>'
    : '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.8A8.5 8.5 0 1 1 11.2 3 6.7 6.7 0 0 0 21 12.8Z"/></svg>';
  $("#adminTheme").setAttribute("aria-pressed", String(theme === "dark"));
  $("#adminTheme").setAttribute("aria-label", theme === "dark" ? "تفعيل الوضع النهاري" : "تفعيل الوضع الليلي");
  const mobile = $("#mobileThemeToggle");
  if (mobile) {
    mobile.innerHTML = `${$("#adminTheme").innerHTML}<span>${theme === "dark" ? "الوضع النهاري" : "الوضع الليلي"}</span>`;
    mobile.setAttribute("aria-pressed", String(theme === "dark"));
  }
}

async function openBranchBooking(button) {
  if (branchBookingOpening || !canOpenSection('bookings')) return;
  const user = state.user, epoch = collectionRequestEpoch, section = state.section;
  const branch = $('#calendarBranchFilter').value;
  const current = () => user === state.user && epoch === collectionRequestEpoch && section === state.section
    && branch === $('#calendarBranchFilter').value && canOpenSection('bookings');
  branchBookingOpening = true;
  try {
    await withButtonBusy(button, async () => {
      const { mountBranchBooking } = await (branchBookingModule ||= import('./branch-booking.js').catch(error => {
        branchBookingModule = null;
        throw new Error('تعذّر تحميل الحجز. أعد المحاولة أو أعد تحميل الصفحة إذا استمر الخطأ.', { cause: error });
      }));
      if (!current()) return;
      branchBookingView ||= mountBranchBooking({getContext:()=>({uid:state.user?.uid,role:state.role,branchIds:state.branchIds.filter(id=>['talkha','mashaya'].includes(id)),branchId:$('#calendarBranchFilter').value,date:$('#calendarDate').value}),onCreated:async result=>{$('#calendarBranchFilter').value=result.branchId;$('#calendarDate').value=result.date;await loadCalendar();toast('تم تأكيد الحجز '+result.bookingCode);}});
      await branchBookingView.open();
    });
  } catch (error) {
    if (current()) toast(error.message || 'تعذّر فتح الحجز. أعد المحاولة أو أعد تحميل الصفحة إذا استمر الخطأ.', true);
  } finally {
    branchBookingOpening = false;
  }
}

async function showSection(id, { historyMode = "push", staffPresentation = false, workspaceBranch, openingPosDraft = false } = {}) {
  if(id==='workerTargets')return showSection('targets',{historyMode});
  if (id === "workspaceHome") return showWorkspaceHome({ historyMode });
  if (!canOpenSection(id)) return toast("لا تملك صلاحية هذا القسم", true);
  if (staffPresentation && (id !== 'staff' || state.role !== 'admin')) return toast('هذا المسار متاح للأدمن فقط',true);
  const navigationStartedAt = typeof performance === 'undefined' ? Date.now() : performance.now();
  state.staffPresentation = id === 'staff' && staffPresentation;
  if (id !== state.section) closeScanner();
  if (state.section === "users" && id !== "users" && $("#uxAccountDrawer").open) $("#uxAccountDrawer").close();
  if (state.section === "calendar" && id !== "calendar") cancelCalendarSearch();
  state.section = id;
  const posCatalogVersion = state.posCatalogVersion = (state.posCatalogVersion || 0) + 1;
  state.posCatalogLoading = id === "pos";
  if (id === "pos") setPosView("receipts");
  commitAdminHistory(id, historyMode);
  $("#adminApp")?.classList.remove("portal-mode");
  $$('.admin-section').forEach(section => section.classList.toggle("active", section.id === id));
  $$('[data-section]').forEach(button => button.classList.toggle("active", button.dataset.section === id));
  $$('#sidebar .sidebar-primary [data-go="cash"]').forEach(button => button.classList.toggle("active", id === "cash"));
  $$('#sidebar .sidebar-primary [data-cashier-target]').forEach(button => button.classList.remove("active"));
  if (id === "cashierGoals") $$('#cashierSidebarItems [data-cashier-target]').forEach(button => button.classList.add("active"));
  $("#pageTitle").textContent = sectionTitles[id] || id;
  if(state.staffPresentation)$("#pageTitle").textContent='عرض فريق العمل على الموقع';
  if(id==='staff'){
    $('#staffSummary')?.toggleAttribute('hidden',state.staffPresentation);
    $('#staff [data-new="staff"]')?.toggleAttribute('hidden',state.staffPresentation);
  }
  if ($("#cashierPageTitle")) $("#cashierPageTitle").textContent = id === "cash" ? "الوردية والتقارير" : sectionTitles[id] || id;
  closeAdminMenu(true);
  syncUnifiedWorkspaceNavigation(document, canOpenSection, id);
  syncUnifiedWorkspaceTabs(id, canOpenSection, navigateUnifiedWorkspace);
  const activeSection = $("#" + id);
  const visibleNow = typeof performance === 'undefined' ? Date.now() : performance.now();
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => requestAnimationFrame(() => recordLocalPerformance({kind:'navigation',name:id,phase:'visible',durationMs:(typeof performance === 'undefined' ? Date.now() : performance.now())-navigationStartedAt})));
  else recordLocalPerformance({kind:'navigation',name:id,phase:'activated',durationMs:visibleNow-navigationStartedAt});
  const bookingSnapshotFresh = alertDashboardScope === scopeForAlerts() && Date.now() - state.loadedAt.dashboard <= 15_000 && Array.isArray(state.dashboard?.bookings);
  const cashierSnapshotFresh = alertDashboardScope === scopeForAlerts() && Date.now() - state.loadedAt.cashier <= 15_000 && Array.isArray(state.dashboard?.bookings);
  if (id === "bookings" && (bookingSnapshotFresh || cashierSnapshotFresh)) renderBookings();
  if (!(id === "bookings" && (bookingSnapshotFresh || cashierSnapshotFresh))) activeSection?.classList.add("section-loading");
  const branchOpenTask = branchWorkspace.open(id, workspaceBranch, id === "branchNeeds" && Boolean(workspaceBranch));
  const tasks = [branchOpenTask];
  if(['myAttendance','attendanceManagement'].includes(id))tasks.push(ensureAttendanceComponents().then(ready=>{
    if(!ready||state.section!==id)return;
    return id==='myAttendance'?personalAttendanceView?.load():attendanceManagementView?.load();
  }).catch(error=>{if(state.section===id)toast(error.message||'تعذر تحميل واجهة الحضور؛ أعد المحاولة',true);return false;}));
  if(id==='tasks')tasks.push(ensureWorkerTaskDrawer().catch(error=>{if(state.section===id)toast(error.message||'تعذر تحميل واجهة المهام؛ أعد المحاولة',true);return null;}));
  if(id==='cash'&&['manager','cashier'].includes(state.role))tasks.push(ensureCashierAdvanceCenter().then(center=>center?.load()).catch(error=>{if(state.section===id)toast(error.message||'تعذر تحميل طلبات السلف؛ أعد المحاولة',true);return false;}));
  if(id==='teamAvailability')tasks.push(ensureTeamAvailabilityComponents().catch(error=>{if(state.section===id)toast(error.message||'تعذر تحميل أدوات إدارة الفريق؛ أعد المحاولة',true);return false;}));
  const posCatalogTasks = [];
  let posCashRead;
  let posCashTask;
  const selectedPosBranch = id === "pos" ? $("#headerBranchFilter").value : null;
  const posSession = collectionRequestEpoch;
  if(id === "workerRequests")tasks.push(workerRequestCenter.load());
  if (id === "pos" || (id === "bookings" && state.role === "cashier")) {
    // POS has its own paginated transaction page; its hidden dashboard snapshot
    // duplicates booking reads and is refreshed by the existing 60-second poll.
    if (id === "bookings" && !cashierSnapshotFresh) tasks.push(loadCashierDashboard());
    if (id === "pos" && ["manager","cashier"].includes(state.role) && Date.now() - state.loadedAt.cash > 60_000) { posCashTask = loadCashOperations(true).then(read => { posCashRead = read; }); tasks.push(posCashTask); }
  } else if (["dashboard", "bookings", "revenue", "expenses"].includes(id) && (id === "bookings" ? !bookingSnapshotFresh : Date.now() - state.loadedAt.dashboard > 45_000)) tasks.push(loadDashboard());
  const attendanceScopeFresh = Date.now() - state.loadedAt.attendance <= 45_000
    && state.attendance.dateKey === cairoDateKey()
    && state.attendance.branchId === ($("#attendanceBranch")?.value || "all")
    && (id === "bookings" || Date.now() - state.loadedAt.attendanceTasks <= 45_000);
  if (["bookings", "staff"].includes(id) && !(id === "bookings" && state.role === "cashier") && !state.staffPresentation && (state.role === "admin" || state.permissions.has("attendance")) && !attendanceScopeFresh) {
    // Booking rows use the dashboard snapshot. Attendance is only needed for
    // worker choices, so keep it off the list's critical path. Assignment
    // controls remain unavailable until a fresh, branch-matching result lands.
    const attendanceTask = id === "bookings"
      ? loadAttendance(false, { includeTasks: false })
      : loadAttendance(true);
    if (id === "bookings") void attendanceTask;
    else tasks.push(attendanceTask);
  }
  const map = { websiteContent:canEditSiteMedia() ? ["settings"] : [], pos: ["categories", "services", "packages", "staff", "inventoryItems", "drinks"], revenue: ["services", "staff"], attendance: ["staff"], tasks: ["staff","categories","services","packages"], teamAvailability:["categories","services","packages"], inventory: [], drinks: [], expenses: [], payroll: ["staff", "services", ...(state.role === "admin" ? ["packages", "offers"] : [])], reviews: ["reviews"], packages: ["packages"], offers: ["offers"], coupons: ["coupons"], staff: ["staff"], customers: ["customers"], rewards: ["customers","walletTransactions","settings"], campaigns: ["campaigns"], schedule: ["holidays", "workerLeaves", "staff", "settings"], gallery: ["content"], results: ["content"], hairMedia: ["content"], celebrities: ["content"], posts: ["content"], mobileContent: ["content", ...(canManageContent("offer") ? ["offers"] : [])], faqs: ["faqs"], settings: state.role === "admin" ? ["settings", "branches"] : ["settings"], activity: [], users: ["staff"], services: ["categories", "services"] };
  const collectionTasks = (map[id] || []).map(collection => loadCollection(collection));
  tasks.push(...collectionTasks);
  if (id === "pos") posCatalogTasks.push(...collectionTasks);
  if (state.role === "cashier" && ["bookings", "calendar"].includes(id)) tasks.push(loadCollection("staff"));
  if (id === "pos") { const offersTask = loadPosOffers(); tasks.push(offersTask); posCatalogTasks.push(offersTask); }
  const resolvePosShift = id === "pos" && selectedPosBranch === $("#posBranch").value
    && !isOfflineMode() && navigator.onLine !== false;
  if (id === "pos" && !resolvePosShift && !openingPosDraft && serverTransactions) tasks.push(serverTransactions.load("reset", null));
  if(orderAdditionView&&id==='pos')tasks.push(orderAdditionView.poll());
  if(orderAdditionView&&id==='orderAdditions')tasks.push(orderAdditionView.load());
  if (id === "cash") tasks.push(loadCollection("staff"));
  if (id === "inventory") tasks.push(loadBusiness(false, "inventory"));
  if (["expenses", "payroll", "drinks"].includes(id) && (businessLoadedScope !== businessReadScope() || Date.now() - state.loadedAt.business > 45_000)) tasks.push(loadBusiness());
  const posCatalogReady = id === "pos" ? Promise.all(posCatalogTasks).then(() => {
    if (state.posCatalogVersion !== posCatalogVersion) return;
    state.posCatalogLoading = false;
    if (state.section === "pos") renderPos();
  }, error => {
    if (state.posCatalogVersion !== posCatalogVersion) return;
    state.posCatalogLoading = false;
    if (state.section === "pos") renderPos();
    toast(error.message || "تعذر تحميل كتالوج نقطة البيع", true);
  }) : null;
  try {
    if (id === "pos" && openingPosDraft) {
      // The cashier may start customer entry once branch context and a fresh cash state are ready.
      // Catalog, offer, dashboard, and request-inbox reads continue without blocking the drawer.
      for (const task of tasks) void Promise.resolve(task).catch(error => { if (state.section === "pos") toast(error.message || "تعذر تحميل بيانات نقطة البيع", true); });
      await Promise.all([branchOpenTask, ...(posCashTask ? [posCashTask] : [])]);
    } else {
      await Promise.all(tasks);
      if (id === "pos" && state.posCatalogVersion === posCatalogVersion) state.posCatalogLoading = false;
    }
  } finally {
    activeSection?.classList.remove("section-loading");
    recordLocalPerformance({kind:'navigation',name:id,phase:'initial-data-ready',durationMs:(typeof performance === 'undefined' ? Date.now() : performance.now())-navigationStartedAt});
  }
  if(id==='tasks')workerTaskDrawer?.refresh();
  if(id==='teamAvailability'){document.dispatchEvent(new Event('mz:service-catalog-refresh'));document.dispatchEvent(new Event('mz:worker-availability-open'));}
  if(['targets','workerTargets'].includes(id))document.dispatchEvent(new Event('mz:targets-open'));
  if(id==='dashboard'){
    document.dispatchEvent(new Event('mz:targets-open'));
    const rankingKey=`${$("#headerBranchFilter").value}|${cairoDateKey().slice(0,7)}`;
    if(state.role!=="admin"&&(state.permissions.has("dashboard")||state.permissions.has("payroll"))&&state.workerRankingKey!==rankingKey)void loadWorkerRanking();
  }
  if (id === "pos" && state.section === "pos" && posSession === collectionRequestEpoch) {
    const shiftId = !isOfflineMode() ? await prepareOfflinePos({ cashRead: posCashRead }) : null;
    if (state.section === "pos" && posSession === collectionRequestEpoch
        && selectedPosBranch === $("#headerBranchFilter").value && (resolvePosShift || openingPosDraft)) {
      const transactions = serverTransactions?.load("reset", resolvePosShift ? shiftId || null : null);
      if (!openingPosDraft) await transactions;
      else void transactions?.catch(error => toast(error.message, true));
    }
  }
  if (id === "mobileContent") renderMobileContent();
  if (id === "websiteContent") { $("#websiteSiteMedia").hidden=!canEditSiteMedia(); $("#websiteBrandMedia").hidden=!canEditSiteMedia(); $$('[data-cms-admin]').forEach(el=>el.hidden=!(state.role==="admin"||canEditSiteMedia()&&["websiteSiteMedia","websiteBrandMedia"].includes(el.dataset.cmsAnchor))); refreshSiteMediaEditor((state.collections.get("settings")||[])[0]||{}); }
  if (id === "revenue" && state.role === "admin" && adminMobileViewport.matches) {
    const selector = $("#ownerSalesFilters [name=staffId]");
    selector.innerHTML = '<option value="all">كل العاملين</option>' + (state.collections.get("staff") || []).filter(worker => $("#dashboardBranchFilter").value === "all" || worker.branchIds?.includes($("#dashboardBranchFilter").value)).map(worker => `<option value="${escapeAttr(worker.id)}">${escapeHtml(worker.nameAr || worker.id)}</option>`).join("");
  }
  if (state.role === "admin" && adminMobileViewport.matches && ["revenue", "expenses"].includes(id)) void loadOwnerHistory(id === "revenue" ? "sales" : "expenses");
  if (id === "revenue") renderRevenue();
  if (id === "pos") { renderPos(); setPosView("receipts"); }
  if (id === "staff"&&!staffPresentation)void loadWorkerRanking();
  if (id === "payroll") renderServiceTargets();
  if (id === "users") { void loadAccessCenter(); renderUserAccounts(); syncWorkerAccountFields($("#accountRole")?.value || "cashier"); }
  if (id === "campaigns") { await loadCampaignOptions(); renderCampaigns(); }
  if (id === "calendar") {
    const filter = $("#calendarBranchFilter");
    const ids=state.role==="admin"?["talkha","mashaya"]:state.branchIds.filter(id=>["talkha","mashaya"].includes(id));
    const selected=state.loadedAt.calendar?filter.value:$("#dashboardBranchFilter")?.value;
    filter.replaceChildren(new Option("كل الفروع","all"),...ids.map(id=>new Option(branchLabel(id),id)));
    filter.value=ids.includes(selected)?selected:ids.length===1?ids[0]:"all";
    bookingWorkspace.checkContext();
    await loadCalendar();
    if (state.role === "cashier") await loadCashierTeam();
  }
  if (id === "bookings" && state.role === "cashier") void loadCashierTeam();
  if (id === "cash") await loadCashOperations(false, ["manager","cashier"].includes(state.role));
  if (id === "cashierGoals") await loadCashierGoals();
  if (id === "activity") await loadAuditEvents("");
  if (["attendance", "tasks"].includes(id)) await loadAttendance();
  if (id === "staff") renderStaffSummary();
  if (id === "worker") await loadWorkerWorkspace();
  pageGuide.refresh({uid:state.user?.uid||'',role:state.role||'admin',section:id});
  recordLocalPerformance({kind:'navigation',name:id,phase:'data-ready',durationMs:(typeof performance === 'undefined' ? Date.now() : performance.now())-navigationStartedAt});
}

let campaignOptions = null;
async function loadCampaignOptions() {
  campaignOptions = await getWhatsappCampaignOptions();
  const form = $("#campaignForm");
  form.elements.offerId.innerHTML = '<option value="">اختر عرضًا محفوظًا</option>' + campaignOptions.offers.map(offer => `<option value="${escapeAttr(offer.id)}">${escapeHtml(offer.nameAr)} — ${escapeHtml(branchScopeLabel(offer.branchIds))}</option>`).join("");
  form.elements.templateName.innerHTML = '<option value="">اختر قالبًا</option>' + campaignOptions.templates.map(template => `<option value="${escapeAttr(template.name)}">${escapeHtml(template.name)} (${template.headerType === "image" ? "صورة" : "نص فقط"})</option>`).join("");
  [...form.elements.branchId.options].forEach(option => { option.hidden = option.value === "all" ? state.role !== "admin" : state.role !== "admin" && !campaignOptions.branchIds.includes(option.value); });
  if (state.role !== "admin") form.elements.branchId.value = campaignOptions.branchIds[0] || "";
  $("#campaignPreview").textContent = campaignOptions.enabled ? "اختر عرضًا وقالبًا وفرعًا ثم اعرض المعاينة." : "إرسال الحملات متوقف من إعدادات النظام.";
}
function renderCampaigns() {
  const target = $("#campaignList"); if (!target) return;
  const branch = $("#campaignBranchFilter")?.value || "all";
  const status = $("#campaignStateFilter")?.value || "all";
  const date = $("#campaignDateFilter")?.value || "";
  const items = (state.collections.get("campaigns") || []).filter(item => (branch === "all" || item.branchId === branch) && (status === "all" || item.state === status) && (!date || String(item.createdAt?.seconds ? new Date(item.createdAt.seconds * 1000).toISOString().slice(0, 10) : item.createdAt || "").startsWith(date)));
  const counts = { total: items.length, sending: items.filter(item => ["QUEUED", "SENDING"].includes(item.state)).length, completed: items.filter(item => item.state === "COMPLETED").length, paused: items.filter(item => item.state === "PAUSED").length, partial: items.filter(item => item.state === "PARTIAL").length };
  $("#campaignSummary").innerHTML = Object.entries({ total: "الحملات المعروضة", sending: "قيد الإرسال", completed: "مكتملة", paused: "متوقفة", partial: "فشل جزئي" }).map(([key, label]) => `<article class="metric-card"><span>${label}</span><strong>${counts[key]}</strong></article>`).join("");
  const campaignErrorText = code => ({ CREATOR_PERMISSION_REVOKED: "صلاحية منشئ الحملة لم تعد متاحة؛ راجع صلاحيات الحساب.", FEATURE_DISABLED: "إرسال الحملات متوقف من إعدادات النظام.", META_NOT_CONFIGURED: "إعدادات الإرسال غير مكتملة؛ راجع مسؤول النظام.", OFFER_UNAVAILABLE: "العرض غير متاح لهذا الفرع حاليًا.", TEMPLATE_UNAVAILABLE: "قالب الرسالة غير متاح أو يحتاج إلى مراجعة." })[code] || "تعذر استكمال الحملة؛ راجع الإعدادات وحاول مرة أخرى.";
  target.innerHTML = items.map(item => `<article class="entity-card"><h3>${escapeHtml(item.name || item.id)}</h3><p>${escapeHtml(item.offerName || "عرض") } • ${escapeHtml(branchLabel(item.branchId))} • ${escapeHtml(item.state || "QUEUED")} • ${item.testMode !== false ? "اختبار" : "فعلي"}</p><p>المؤهلون ${Number(item.eligibleCount || 0)} • المستهدفون ${Number(item.targetedCount || 0)}/${Number(item.recipientCap || 0)} • المرسل ${Number(item.sentCount || 0)} • الفاشل ${Number(item.failedCount || 0)} • المتجاوز ${Number(item.skippedCount || 0)}</p>${item.state === "PAUSED" && item.lastError ? `<p role="status"><strong>سبب الإيقاف:</strong> ${escapeHtml(campaignErrorText(item.lastError))}</p>` : ""}<footer><button data-campaign-recipients="${escapeAttr(item.id)}">المستلمون</button>${["QUEUED", "SENDING"].includes(item.state) ? `<button data-campaign-action="PAUSE" data-campaign-id="${escapeAttr(item.id)}">إيقاف مؤقت</button>` : ""}${item.state === "PAUSED" ? `<button data-campaign-action="RESUME" data-campaign-id="${escapeAttr(item.id)}">استكمال</button>` : ""}${["QUEUED", "SENDING", "PAUSED"].includes(item.state) ? `<button class="delete" data-campaign-action="CANCEL" data-campaign-id="${escapeAttr(item.id)}">إلغاء</button>` : ""}</footer></article>`).join("") || '<div class="entity-card"><p>لا توجد حملات.</p></div>';
}
async function showCampaignRecipients(id, cursor = "") {
  const [result, stats] = await Promise.all([getWhatsappCampaignRecipients(id, cursor), getWhatsappCampaignStats(id)]);
  const target = $("#campaignRecipientList"); target.hidden = false;
  target.innerHTML = `<h3>مستلمو الحملة</h3><p>المؤهلون ${stats.eligible} • المستهدفون ${stats.targeted} • المرسل ${stats.sent} • تم التسليم ${stats.delivered} • تمت القراءة ${stats.read} • فشل ${stats.failed} • تم التخطي ${stats.skipped} • المتبقي ${stats.remaining}</p><div class="table-scroll"><table><thead><tr><th>المستلم</th><th>الحالة</th><th>التسليم</th><th>الخطأ</th></tr></thead><tbody>${result.items.map(item => `<tr><td>${escapeHtml(item.customerName || item.customerId.slice(0, 8) + "…")}<small> ${escapeHtml(item.phoneMasked || "")}</small></td><td>${escapeHtml(item.status)}</td><td>${escapeHtml(item.deliveryStatus || "—")}</td><td>${escapeHtml(item.failureCode || "—")}</td></tr>`).join("") || '<tr><td colspan="4">لا توجد نتائج.</td></tr>'}</tbody></table></div>${result.nextCursor ? `<button type="button" data-more-campaign-recipients="${escapeAttr(id)}" data-cursor="${escapeAttr(result.nextCursor)}">التالي</button>` : ""}`;
}


function applyAccess() {
  $$('[data-open-hub]').forEach(button => { button.hidden = availableHubSections(button.dataset.openHub).length === 0; });
  $$('[data-section]').forEach(button => {
    const id = button.dataset.section;
    const hubMismatch = state.hub && sectionHub(id) && sectionHub(id) !== state.hub;
    button.hidden = !canOpenSection(id) || hubMismatch || (id === "worker" && state.role !== "worker");
  });
  $$('[data-new-pos]').forEach(button => { button.hidden = state.role !== "admin" && !state.permissions.has("pos"); });
  $$('[data-go]').forEach(button => { button.hidden = !canOpenSection(button.dataset.go); });
  $$('[data-cms-target]').forEach(button=>{button.hidden=!canOpenSection(button.dataset.cmsTarget)||button.hasAttribute('data-cms-admin')&&state.role!=='admin';});
  $$('[data-cms-admin]').forEach(el=>{el.hidden=state.role!=='admin';});
  $$('[data-dashboard-permission]').forEach(element => { element.hidden = state.role !== "admin" && !state.permissions.has(element.dataset.dashboardPermission); });
  if ($("#editBranchTarget")) $("#editBranchTarget").hidden = state.role !== "admin";
  if ($("#openAdminPassword")) $("#openAdminPassword").hidden = !["admin", "manager", "cashier"].includes(state.role);
  if ($("#reportRebuild")) $("#reportRebuild").hidden = state.role !== "admin";
  if ($("#cashierReportsPanel")) $("#cashierReportsPanel").hidden = !["manager","cashier"].includes(state.role) || !state.permissions.has("pos");
  $$("[data-cashier-content]").forEach(button => { button.hidden = state.role !== "cashier" || !hasContentWorkspace(); });
  $$("[data-cashier-offers]").forEach(button => { button.hidden = state.role !== "cashier" || !state.permissions.has("offers"); });
  $$("[data-cashier-campaigns]").forEach(button => { button.hidden = state.role !== "cashier" || !state.permissions.has("campaigns"); });
  if (state.role !== "admin" && $("#reportBranch")) {
    $("#reportBranch").querySelector('option[value="all"]')?.remove();
    $("#reportBranch").value = state.branchIds[0] || "";
  }
  $$('[data-cashier-target]').forEach(button => { button.hidden = !["manager","cashier"].includes(state.role) || !state.permissions.has("dashboard"); });
  syncAdminMobileVisibility();
  const closingScope = $("#dailyClosingForm")?.elements.branchId;
  if (closingScope) {
    closingScope.querySelector('option[value="all"]')?.remove();
    if (state.role === "admin") closingScope.insertAdjacentHTML("beforeend", '<option value="all">المصروفات المشتركة (محاسبي فقط)</option>');
    syncDailyClosingScope();
  }
  if ($("#branchLocationPanel")) $("#branchLocationPanel").hidden = state.role !== "admin";
  if (state.role !== "admin") $$('select').forEach(select => [...select.options].forEach(option => { if (["talkha", "mashaya"].includes(option.value) && !state.branchIds.includes(option.value)) option.remove(); }));
  refreshSidebarGroups();
  syncUnifiedWorkspaceNavigation(document, canOpenSection, state.section);
}

const cashierHeaderHomes = {
  menu: $("#adminMenu").parentElement,
  bell: $("#pushButton").parentElement,
  branch: $("#cashierBranchLabel").parentElement
};
const themeHome = $("#adminTheme").parentElement;
const headerBranchScope = $("#headerBranchFilter").closest("label");
const headerSearch = $(".admin-command-search");
function renderRoleShell() {
  const cashier = ["manager","cashier"].includes(state.role);
  document.documentElement.dataset.adminLayout=cashier?"cashier":"admin";
  sectionTitles.personalSettings = "الإعدادات";
  const settingsHost = canOpenSection("settings") ? $("#settings") : $("#personalSettings");
  settingsHost.prepend($("#workspaceSettingsCard"));
  const advanceButton = $('#pos [data-cash-shortcut="ADVANCE"]');
  advanceButton.disabled = !cashier;
  advanceButton.title = cashier ? "" : "صرف السلفة من حساب مسؤول الفرع أو الكاشير";
  const mobileNav = $(".cashier-mobile-nav");
  if (cashier) mobileNav.innerHTML = '<button type="button" data-section="pos">المعاملات</button><button type="button" data-section="bookings">الحجوزات</button><button type="button" data-cashier-jump="team">الفريق</button><button type="button" data-cashier-jump="tasks">المهام</button><button type="button" data-cashier-more>المزيد</button>';
  if (state.role === "media") mobileNav.innerHTML = '<button type="button" data-section="mobileContent">المحتوى</button><button type="button" data-section="offers">العروض</button><button type="button" data-section="campaigns">الحملات</button><button type="button" data-open-workspace-home>المزيد</button>';
  if (state.role === "worker") mobileNav.innerHTML = '<button type="button" data-section="worker">الرئيسية</button><button type="button" data-worker-jump="attendance">الحضور</button><button type="button" data-worker-jump="bookings">مواعيدي</button><button type="button" data-worker-jump="tasks">المهام</button><button type="button" data-worker-jump="profile">حسابي</button>';
  const adminNav = $('#sidebar nav[aria-label="أقسام لوحة الإدارة"]');
  adminNav.hidden = cashier;
  $("#cashierSidebarNav").hidden = !cashier;
  $(".admin-header").hidden = cashier;
  $("#cashierHeader").hidden = !cashier;
  $(".desktop-primary-nav").hidden = cashier;
  mobileNav.hidden = false;
  if ($("#ownerMobileNav")) $("#ownerMobileNav").hidden = state.role !== "admin";
  $("#sidebarCollapse").hidden = cashier;
  if (cashier) {
    $("#cashierHeader .cashier-role-badge").textContent = state.role === "manager" ? "مدير الفرع" : "كاشير";
    $("#cashierHeader .cashier-header-title small").textContent = state.role === "manager" ? "تشغيل وإدارة الفرع · مزين مصر" : "إدارة عمليات الكاشير · مزين مصر";
    const primary = adminNav.querySelector(".sidebar-primary");
    const selectors = ['[data-section="pos"]', '[data-section="calendar"]', '[data-section="bookings"]', '[data-go="cash"]', '[data-cashier-target]'];
    $("#cashierSidebarItems").replaceChildren(...selectors.map(selector => primary.querySelector(selector)?.cloneNode(true)).filter(Boolean));
    const settingsLink = document.createElement("button");
    settingsLink.type = "button";
    settingsLink.dataset.staffSettings = "";
    settingsLink.textContent = "الإعدادات";
    $("#cashierSidebarItems").append(settingsLink);
    decorateCashierMenu();
    const shiftLink=$('#cashierSidebarItems [data-go="cash"]');if(shiftLink?.lastChild)shiftLink.lastChild.textContent='ورديتي';
    $("#cashierMarketingLinks").hidden = true;
    $("#cashierMarketingLinks").replaceChildren();
    $("#cashierHeaderMenuSlot").append($("#adminMenu"));
    $("#cashierHeaderBellSlot").append($("#pushButton"));
    $("#cashierHeaderThemeSlot").append($("#adminTheme"));
    $("#cashierHeaderBranchSlot").append($("#cashierBranchLabel"));
    if (state.branchIds.length > 1) {
      $("#cashierHeaderBranchSlot").append(headerBranchScope);
      $("#cashierBranchLabel").hidden = true;
    } else {
      headerSearch.before(headerBranchScope);
    }
  } else {
    cashierHeaderHomes.menu.append($("#adminMenu"));
    cashierHeaderHomes.bell.append($("#pushButton"));
    themeHome.append($("#adminTheme"));
    cashierHeaderHomes.branch.append($("#cashierBranchLabel"));
    headerSearch.before(headerBranchScope);
    $("#cashierSidebarItems").replaceChildren();
    $("#cashierMarketingLinks").replaceChildren();
  }
  mountUnifiedWorkspaceNavigation(adminNav, document);
  mountUnifiedWorkspaceNavigation($("#cashierSidebarNav"), document);
  mountUnifiedWorkspaceNavigation($(".desktop-primary-nav"), document);
  syncUnifiedWorkspaceNavigation(document, canOpenSection, state.section);
}

const adminMobileViewport = matchMedia("(max-width: 720px)");
function fillMobileAdministrationLinks() {
  const grid = $(".dashboard-management-links");
  grid.replaceChildren();
  for (const workspace of UNIFIED_WORKSPACES) {
    if (!workspace.sections.some(([id]) => canOpenSection(id))) continue;
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.unifiedWorkspace = workspace.id;
    button.className = "unified-workspace-shortcut";
    const icon = document.createElement("span");
    icon.className = "mobile-menu-icon";
    icon.setAttribute("aria-hidden", "true");
    const original = document.querySelector('[data-unified-workspace="' + workspace.id + '"] svg');
    if (original) icon.append(original.cloneNode(true));
    else icon.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 9h8m-8 6h8"/></svg>';
    const label = document.createElement("b");
    label.textContent = workspace.label;
    button.append(icon, label);
    grid.append(button);
  }
}

function syncAdminMobileVisibility() {
  const visible = state.role === "admin" && adminMobileViewport.matches;
  $$('[data-admin-mobile-only], .workspace-mobile-admin-links, .mobile-admin-menu, .mobile-quick-actions').forEach(element => { element.hidden = !visible; });
  if (visible) fillMobileAdministrationLinks();
  if ($("#ownerMobileHome")) $("#ownerMobileHome").hidden = !visible;
  if ($("#managerBranchOpen")) $("#managerBranchOpen").hidden = true;
  if ($("#ownerMobileNav")) $("#ownerMobileNav").hidden = !visible;
  if ($("#ownerSalesMobile")) $("#ownerSalesMobile").hidden = !visible;
  const revenueDetails = $("#ownerRevenueDetails");
  if (revenueDetails && revenueDetails.dataset.ownerMobileMode !== String(visible)) {
    revenueDetails.open = !visible;
    revenueDetails.dataset.ownerMobileMode = String(visible);
  }
  if ($("#ownerExpensesMobile")) $("#ownerExpensesMobile").hidden = !visible;
  $(".cashier-mobile-nav")?.classList.toggle("manager-mobile-nav", state.role === "manager");
}
adminMobileViewport.addEventListener?.("change", syncAdminMobileVisibility);

function initializeLineIcons() {
  $$(".sidebar nav svg, .desktop-primary-nav svg, .header-icon-button svg, .workspace-gate svg, .workspace-mobile-admin-links svg, .mobile-admin-menu svg, .mobile-quick-actions svg, .cashier-mobile-nav svg").forEach(svg => {
    svg.setAttribute("width", "30");
    svg.setAttribute("height", "30");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "1.8");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
  });
}

function renderPermissionPicker(role = $("#accountRole")?.value || "cashier") {
  const selected = new Set(roleDefaults[role] || []);
  const entries = Object.entries(permissionLabels).filter(([value]) => (ROLE_CAPABILITY_CEILINGS[role] || []).includes(value));
  $("#permissionPicker").innerHTML = entries.map(([value, label]) => `<label><input type="checkbox" name="permissions" value="${value}" ${selected.has(value) ? "checked" : ""}> ${label}</label>`).join("");
}

function renderAccessPermissionPicker(role, values = roleDefaults[role] || []) {
  const selected = new Set(values);
  const entries = Object.entries(permissionLabels).filter(([value]) => (ROLE_CAPABILITY_CEILINGS[role] || []).includes(value));
  $("#accessPermissionPicker").innerHTML = entries.map(([value, label]) => `<label><input type="checkbox" name="permissions" value="${value}" ${selected.has(value) ? "checked" : ""}> ${label}</label>`).join("");
}

function openAccessEditor(id) {
  const item = (state.collections.get("users") || []).find(user => user.id === id);
  if (!item || item.role === "admin" || item.id === state.user?.uid) return toast("لا يمكن تعديل هذا الحساب من هنا", true);
  state.editingUserId = id;
  $("#accessName").value = item.name || "";
  $("#accessEmail").value = item.email || "";
  $("#accessRole").value = ["manager", "cashier", "worker", "media"].includes(item.role) ? item.role : "cashier";
  $$('#accessForm input[name="branchIds"]').forEach(input => { input.checked = (item.branchIds || []).includes(input.value); });
  renderAccessPermissionPicker($("#accessRole").value, item.permissions || roleDefaults[$("#accessRole").value]);
  syncAccessWorkerField($("#accessRole").value, item.staffId || "");
  $("#accessDialog").showModal();
}

async function submitAccessEdit(event) {
  event.preventDefault();
  const item = (state.collections.get("users") || []).find(user => user.id === state.editingUserId);
  if (!item) return toast("الحساب غير موجود", true);
  const form = new FormData(event.currentTarget);
  const button = $("#accessSave");
  await withButtonBusy(button, async () => {
    await changeUserRole(item.id, item.email || "", form.get("role"), form.getAll("permissions"), form.getAll("branchIds"), form.get("staffId") || "");
    await loadCollection("users", true);
    renderUserAccounts();
    $("#accessDialog").close();
    toast("تم تحديث الصلاحيات وتسجيل العملية");
  }).catch(error => toast(error.message || "تعذر تحديث الصلاحيات", true));
}

function accountStatusLabel(status) {
  return ({ ACTIVE: "نشط", DISABLED: "معطّل", REVOKED: "موقوف", PENDING: "قيد التفعيل",
    PENDING_APPROVAL: "بانتظار الموافقة", INVITED: "تمت الدعوة" })[status] || "حالة غير معروفة";
}

function renderUserAccounts() {
  const statusFilter = document.querySelector("#accountStatusFilter")?.value;
  const items = (state.collections.get("users") || []).filter(item => !statusFilter || (item.accountStatus || (item.active === false ? "DISABLED" : "ACTIVE")) === statusFilter);
  $("#userAccountsList").innerHTML = items.map(item => {
    const role = ({ admin: "أدمن", manager: "مدير فرع", cashier: "كاشير", worker: "عامل", media: "محتوى" })[item.role] || item.role || "—";
    const status = item.accountStatus || (item.active === false ? "DISABLED" : "ACTIVE");
    const branches = item.role === "admin" ? "كل الفروع" : (item.branchIds || []).map(branchLabel).join("، ") || "غير محدد";
    return `<article class="entity-card user-access-card ux-account-row">
      <h3>${escapeHtml(item.name || item.email || item.id)}</h3>
      <small class="ux-account-role">${escapeHtml(role)}</small>
      <small class="ux-account-branch">${escapeHtml(branches)}</small>
      <span class="status-pill ux-account-status" data-status="${escapeAttr(status)}">${escapeHtml(accountStatusLabel(status))}</span>
      ${item.mustChangePassword && item.role !== 'worker' ? `<button type="button" class="small-button" data-retry-activation="${escapeAttr(item.id)}">إعادة إنشاء رابط التفعيل</button>` : ''}
      <button type="button" class="small-button" data-account-details="${escapeAttr(item.id)}" aria-haspopup="dialog">التفاصيل</button>
    </article>`;
  }).join("") || '<div class="empty-state">لا توجد حسابات مسجلة.</div>';
  const drawer = $("#uxAccountDrawer");
  if (drawer.open) {
    const selected = items.find(item => item.id === drawer.dataset.uid);
    if (!selected) drawer.close();
    else {
      const active = document.activeElement;
      const attribute = ["data-access-action", "data-edit-user-access", "data-secure-delete-user"].find(key => active?.hasAttribute(key));
      const value = attribute && active.getAttribute(attribute);
      renderAccountDetail(selected);
      if (attribute) [...drawer.querySelectorAll("[" + attribute + "]")].find(button => button.getAttribute(attribute) === value)?.focus();
    }
  }
}


function renderAccountDetail(item) {
  $("#uxAccountDrawerContent").innerHTML = `<article class="entity-card user-access-card"><h3>${escapeHtml(item.name || item.email || item.id)}</h3><p>${escapeHtml(item.username || item.phone || item.email || "—")} • ${escapeHtml(({ admin: "أدمن", manager: "مسؤول الفرع", cashier: "كاشير", worker: "عامل", media: "الميديا" })[item.role] || item.role || "—")}</p><p><b>الفروع:</b> ${item.role === "admin" ? "كل الفروع" : (item.branchIds || []).map(value => escapeHtml(value === "talkha" ? "طلخا" : value === "mashaya" ? "المشاية" : value)).join("، ") || "غير محدد"}</p><p><b>UID:</b> <bdi>${escapeHtml(item.id)}</bdi></p>${item.staffId ? `<p><b>عضو الفريق:</b> ${escapeHtml((state.collections.get("staff") || []).find(member => member.id === item.staffId)?.nameAr || item.staffId)}</p>` : ""}<p>${escapeHtml((item.authProviders || []).join(" • "))} • ${escapeHtml(accountStatusLabel(item.accountStatus || (item.active === false ? "DISABLED" : "ACTIVE")))} • آخر دخول: ${escapeHtml(item.lastSignInAt ? dateTime(item.lastSignInAt) : "غير متاح")}</p>${item.role === "worker" ? (()=>{const row=(state.workerRankingRows||[]).find(r=>r.staffId===item.staffId);return row?`<p class="account-worker-performance"><b>أداء الفرع المختار:</b> ${money(row.achieved)} / ${money(row.target)} • ${row.achievementPercent==null?'بدون هدف':Math.round(row.achievementPercent)+'%'}<br>${Number(row.completedBookings)} حجز مكتمل • ${Number(row.completedTasks)} مهمة مكتملة • ترتيب #${Number(row.rank)}</p>`:'<p>الأداء متاح من ترتيب الفريق بعد اختيار فرع العامل.</p>';})():""}<div class="permission-tags">${(item.role === "admin" ? ["كل الصلاحيات"] : item.permissions || []).map(value => `<span>${escapeHtml(permissionLabels[value] || value)}</span>`).join("")}</div>${state.role === "admin" && item.role !== "admin" && item.id !== state.user?.uid ? `<div class="entity-actions">${item.role === "worker" ? `<button class="small-button" type="button" data-access-action="username" data-uid="${escapeAttr(item.id)}">تعيين اسم مستخدم</button>` : ""}<button class="small-button" type="button" data-access-action="disable" data-uid="${escapeAttr(item.id)}">تعطيل</button><button class="small-button" type="button" data-access-action="activate" data-uid="${escapeAttr(item.id)}">تفعيل</button><button class="small-button" type="button" data-access-action="revoke" data-uid="${escapeAttr(item.id)}">إبطال الجلسات</button>${item.staffId ? `<button class="small-button" type="button" data-access-action="unlink" data-uid="${escapeAttr(item.id)}">فك الربط</button>` : ""}<button class="small-button" type="button" data-edit-user-access="${escapeAttr(item.id)}">تعديل الصلاحيات</button><button class="small-button danger" type="button" data-secure-delete-user="${escapeAttr(item.id)}" data-secure-delete-label="حساب ${escapeAttr(item.name || item.email || "العامل")}">حذف الحساب</button></div>` : ""}</article>`;
}

$("#userAccountsList").addEventListener("click", async event => {
  const retry=event.target.closest('[data-retry-activation]');
  if(retry){
    if(retry.disabled)return;retry.disabled=true;
    try{const result=await retryStaffActivation(retry.dataset.retryActivation);if(result.activationLink){await navigator.clipboard?.writeText(result.activationLink).catch(()=>{});prompt('رابط التفعيل للمستخدم؛ أرسله له بشكل آمن:',result.activationLink);toast('اتعمل رابط تفعيل جديد');}}
    catch(error){toast(error.message||'تعذر إنشاء رابط التفعيل؛ راجع إعداد البريد والنطاق',true);}
    finally{retry.disabled=false;}return;
  }
  const trigger = event.target.closest("[data-account-details]");
  if (!trigger) return;
  const item = (state.collections.get("users") || []).find(row => row.id === trigger.dataset.accountDetails);
  if (!item) return;
  const drawer = $("#uxAccountDrawer");
  drawer.dataset.uid = item.id;
  renderAccountDetail(item);
  drawer.showModal();
});
$("#uxAccountDrawer").addEventListener("close", event => {
  const drawer = event.currentTarget;
  $("#uxAccountDrawerContent").replaceChildren();
  [...$("#userAccountsList").querySelectorAll("[data-account-details]")]
    .find(button => button.dataset.accountDetails === drawer.dataset.uid)?.focus();
  delete drawer.dataset.uid;
});


function workerSelectOptions(selected = "", branchId = "") {
  return (state.collections.get("staff") || []).filter(item => item.active !== false && (!branchId || (item.branchIds || []).includes(branchId))).map(item => `<option value="${escapeAttr(item.id)}" ${item.id === selected ? "selected" : ""}>${escapeHtml(item.nameAr || item.id)} • ${(item.branchIds || []).map(branchLabel).join(" / ")}</option>`).join("");
}

function syncWorkerAccountFields(role, selectedStaffId = "") {
  const create = role === "worker";
  $("#accountEmailField").hidden = create;
  $("#accountEmailField input").required = !create;
  $("#accountEmailField input").disabled = create;
  $("#accountUsernameField").hidden = !create;
  $("#accountUsernameField input").required = create;
  $("#accountUsernameField input").disabled = !create;
  const field = $("#accountStaffField");
  if (field) field.hidden = !create;
  if ($("#accountStaff")) {
    $("#accountStaff").required = create;
    $("#accountStaff").disabled = !create;
    $("#accountStaff").innerHTML = `<option value="">اختر العامل</option>${workerSelectOptions(selectedStaffId)}`;
  }
}

function syncAccessWorkerField(role, selectedStaffId = "") {
  const worker = role === "worker";
  const field = $("#accessStaffField");
  if (field) field.hidden = !worker;
  if ($("#accessStaff")) {
    $("#accessStaff").required = worker;
    $("#accessStaff").innerHTML = `<option value="">اختر العامل</option>${workerSelectOptions(selectedStaffId)}`;
  }
}

function renderAttendance() {
  const rows = state.attendance.rows || [];
  const isToday = state.attendance.dateKey === cairoDateKey();
  $("#attendancePresentLabel").textContent = isToday ? "الموجودون الآن" : "الحضور في هذا اليوم";
  $("#attendancePresentCount").textContent = String(isToday ? state.attendance.presentCount || 0 : rows.filter(item => item.attendance).length);
  $("#attendanceStaffCount").textContent = String(rows.length);
  $("#attendanceGrid").innerHTML = rows.map(item => {
    const record = item.attendance;
    const present = isToday && item.status === "PRESENT";
    const statusText = item.status === "PRESENT" ? (isToday ? "موجود الآن" : "حضر ولم يسجل الانصراف") : item.status === "CHECKED_OUT" ? "حضر وانصرف" : "غير حاضر";
    return `<article class="attendance-card ${present ? "present" : ""}"><header><img src="${escapeAttr(safeMediaUrl(item.imageUrl) || "/assets/el-mezaen-mark-v2.webp")}" alt=""><div><b>${escapeHtml(item.nameAr)}</b><small>${(item.branchIds || []).map(id => escapeHtml(branchLabel(id))).join(" • ")}</small></div></header><span class="attendance-state">${statusText}</span>${isToday && !record && item.hasLinkedAccount === false ? '<small>اربط العامل بحساب فعال لتسجيل الحضور.</small>' : ''}${record ? `<small>الحضور ${escapeHtml(record.checkInTime || dateTime(record.checkInAt))}${record.checkOutTime ? ` • الانصراف ${escapeHtml(record.checkOutTime)}` : ""}</small><small>${record.locationEvidence?.method==="MANUAL"?"تسجيل حضور يدوي بواسطة مسؤول الفرع":Number.isFinite(record.locationEvidence?.distanceMeters)?"المسافة المسجلة: "+Number(record.locationEvidence.distanceMeters)+" متر":"الموقع غير متاح في السجل"}</small>` : ""}<footer>${isToday && !item.accountRole && ["admin","manager","cashier"].includes(state.role) && (state.role==="admin"||state.permissions.has(state.role==="cashier"?"teamOperations":"attendance")) && (present || !record && item.hasLinkedAccount !== false) ? `<button class="small-button" type="button" data-manual-attendance="${present?"checkOut":"checkIn"}" data-manual-staff="${escapeAttr(item.staffId)}" data-manual-branch="${escapeAttr(record?.branchId||($("#attendanceBranch")?.value!=="all"?$("#attendanceBranch")?.value:item.branchIds?.find(id=>state.role==="admin"||state.branchIds.includes(id)))||"")}" data-manual-name="${escapeAttr(item.nameAr)}">${present?"تسجيل انصراف يدوي":"تسجيل حضور يدوي"}</button>`:""}${present && !item.accountRole && (state.permissions.has("tasks") || state.permissions.has("bookings") || state.role === "admin") ? `<button class="small-button" type="button" data-notify-worker="${escapeAttr(item.staffId)}" data-notify-branch="${escapeAttr(record?.branchId || item.branchIds?.[0] || "")}">تنبيه ${escapeHtml(item.nameAr)}</button>` : ""}</footer></article>`;
  }).join("") || '<div class="empty-state">لا يوجد عمال مطابقون للفرع والتاريخ.</div>';
  renderStaffSummary();
}

function renderStaffSummary() {
  const staff = state.collections.get("staff") || [];
  const presentIds = new Set((state.attendance.rows || []).filter(item => item.status === "PRESENT").map(item => item.staffId));
  const inBranch = (item, id) => item.branchId === id || (item.branchIds || []).includes(id);
  const values = {
    staffTotalCount: staff.length,
    staffActiveCount: staff.filter(item => item.active !== false).length,
    staffPresentCount: staff.filter(item => presentIds.has(item.id)).length,
    staffUnlinkedCount: staff.filter(item => !item.userUid).length,
    staffTalkhaCount: staff.filter(item => inBranch(item, "talkha")).length,
    staffMashayaCount: staff.filter(item => inBranch(item, "mashaya")).length
  };
  Object.entries(values).forEach(([id, value]) => { const target = $("#" + id); if (target) target.textContent = String(value); });
}

function taskStatusLabel(status) { return ({ NEW: "جديدة", SEEN: "تمت المشاهدة", IN_PROGRESS: "قيد التنفيذ", DONE: "تمت", CANCELLED: "ملغاة" })[status] || status || "جديدة"; }
function renderTaskCard(item, workerView = false, actionsEnabled = true) {
  const actions = actionsEnabled && workerView && !["DONE", "CANCELLED"].includes(item.status) ? `<footer>${item.status === "NEW" ? `<button data-worker-task-status="SEEN" data-task-id="${escapeAttr(item.id)}">شاهدتها</button>` : ""}${["NEW", "SEEN"].includes(item.status) ? `<button data-worker-task-status="IN_PROGRESS" data-task-id="${escapeAttr(item.id)}">بدء التنفيذ</button>` : ""}${item.status === "IN_PROGRESS" ? `<button data-worker-task-status="DONE" data-task-id="${escapeAttr(item.id)}">تم التنفيذ</button>` : ""}</footer>` : actionsEnabled && !workerView && !["DONE", "CANCELLED"].includes(item.status) ? `<footer><button data-admin-task-cancel="${escapeAttr(item.id)}">إلغاء المهمة</button></footer>` : "";
  return `<article class="task-card"><header><div><b>${escapeHtml(item.title || "مهمة")}</b><small>${escapeHtml(item.assigneeNameAr || "")} • ${escapeHtml(branchLabel(item.branchId))}</small></div><span class="task-priority ${escapeAttr(item.priority || "normal")}">${escapeHtml(item.priority === "urgent" ? "عاجلة" : item.priority === "high" ? "مهمة" : "عادية")}</span></header>${item.details ? `<p>${escapeHtml(item.details)}</p>` : ""}<small>${taskStatusLabel(item.status)}${item.dueAt ? ` • ${dateTime(item.dueAt)}` : ""}${item.bookingId ? ` • حجز ${escapeHtml(item.bookingId)}` : ""}</small>${actions}</article>`;
}

function renderAdminTasks() {
  const tasks = state.attendance.tasks || [];
  $("#adminTaskGrid").innerHTML = tasks.map(item => renderTaskCard(item)).join("") || '<div class="empty-state">لا توجد مهام مفتوحة.</div>';
  const branch = $("#taskBranch")?.value || state.branchIds[0] || "talkha";
  if ($("#taskStaff")) $("#taskStaff").innerHTML = `<option value="">اختر العامل</option>${workerSelectOptions("", branch)}`;
}

async function loadAttendance(silent = false, { includeTasks = true } = {}) {
  const dateKey = $("#attendanceDate")?.value || cairoDateKey();
  const branchId = $("#attendanceBranch")?.value || "all";
  const version = ++attendanceRequestVersion;
  try {
    const result = await getAttendanceDashboard(dateKey, branchId, includeTasks ? undefined : { includeTasks: false });
    if (version !== attendanceRequestVersion || branchId !== $("#attendanceBranch")?.value) return;
    state.attendance = includeTasks ? result : { ...result, tasks: state.attendance.tasks || [] };
    state.loadedAt.attendance = Date.now();
    if (includeTasks) {
      state.loadedAt.attendanceTasks = Date.now();
      renderAttendance();
      renderAdminTasks();
    }
    renderBookings();
  } catch (error) { if (!silent) toast(error.message || "تعذر تحميل الحضور", true); }
}

async function loadCashierTeam() {
  if (state.role !== "cashier") return;
  const panel = $("#cashierTeamPanel");
  panel.hidden = false;
  const branchId = state.branchIds[0];
  const version = ++teamRequestVersion;
  $("#cashierTeamGrid").textContent = "جاري تحميل حالة الفريق…";
  try {
    const result = await getAttendanceDashboard(cairoDateKey(), branchId);
    if (version !== teamRequestVersion || !["calendar", "bookings"].includes(state.section)) return;
    state.attendance = result;
    state.loadedAt.attendance = Date.now();
    state.loadedAt.attendanceTasks = Date.now();
    renderCashierTeam();
    if (state.section === "bookings") renderBookings();
  } catch (error) {
    if (version === teamRequestVersion) $("#cashierTeamGrid").textContent = error.message || "تعذر تحميل الفريق. حاول التحديث.";
  }
}

function renderCashierTeam() {
  const panel = $("#cashierTeamPanel");
  if (!panel || state.role !== "cashier" || !state.attendance.rows) return;
  const branchId = state.branchIds[0];
  const today = cairoDateKey();
  const now = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Cairo", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date());
  const active = new Set((state.calendar.bookings || []).filter(booking => booking.branchId === branchId && booking.bookingDate === today && ["arrived", "in_progress", "started"].includes(String(booking.status || "").toLowerCase()) && String(booking.bookingTime || "") <= now).flatMap(booking => [booking.staffId, ...(booking.workerIds || [])]));
  const rows = (state.attendance.rows || []).filter(row => !row.accountRole && row.branchIds?.includes(branchId));
  $("#cashierTeamGrid").innerHTML = rows.map(row => {
    const label = row.status === "CHECKED_OUT" ? "خرج" : row.status !== "PRESENT" ? "غائب" : active.has(row.staffId) ? "مشغول" : "متاح";
    return `<article class="team-now-card"><img src="${escapeAttr(safeMediaUrl(row.imageUrl) || "/assets/el-mezaen-mark-v2.webp")}" alt=""><div><b>${escapeHtml(row.nameAr)}</b><small>${escapeHtml(label)} • ${escapeHtml(row.attendance?.checkInTime || "—")}</small></div><button type="button" class="small-button" data-notify-worker="${escapeAttr(row.staffId)}" data-notify-branch="${escapeAttr(branchId)}">تنبيه</button></article>`;
  }).join("") || '<p class="empty-state">لا يوجد عاملون في هذا الفرع.</p>';
  const select = $("#cashierTaskForm [name=staffId]");
  select.innerHTML = '<option value="">اختر العامل</option>' + rows.map(row => `<option value="${escapeAttr(row.staffId)}">${escapeHtml(row.nameAr)}</option>`).join("");
  $("#cashierTeamTasks").innerHTML = (state.attendance.tasks || []).filter(task => task.branchId === branchId).map(task => renderTaskCard(task)).join("") || '<p class="empty-state">لا توجد مهام مفتوحة.</p>';
}

async function submitCashierTask(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const button = form.querySelector('[type="submit"]');
  await withButtonBusy(button, async () => {
    const data = Object.fromEntries(new FormData(form));
    if (data.dueAt) data.dueAt = new Date(data.dueAt).toISOString();
    await createWorkerTask({ ...data, branchId: state.branchIds[0], idempotencyKey: form.dataset.key ||= crypto.randomUUID() });
    form.reset(); form.dataset.key = "";
    toast("تم إرسال المهمة للعامل");
    await loadCashierTeam();
  }).catch(error => toast(error.message || "تعذر إرسال المهمة", true));
}

function geolocationPosition() {
  if (!navigator.geolocation) return Promise.reject(new Error("المتصفح لا يدعم تحديد الموقع"));
  return new Promise((resolve, reject) => navigator.geolocation.getCurrentPosition(resolve, error => reject(new Error(error.code === 1 ? "اسمح للموقع باستخدام GPS ثم حاول مرة أخرى" : "تعذر تحديد موقعك بدقة")), { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }));
}

async function submitAttendance(action, button) {
  await withButtonBusy(button, async () => {
    const position = await geolocationPosition();
    const branchId = $("#workerAttendanceBranch").value;
    const result = await recordWorkerAttendance({ action, branchId, latitude: position.coords.latitude, longitude: position.coords.longitude, accuracy: position.coords.accuracy });
    toast(result.idempotent ? "الحالة مسجلة بالفعل" : action === "checkIn" ? "تم تسجيل حضورك داخل الفرع" : "تم تسجيل الانصراف");
    await loadWorkerWorkspace();
  }).catch(error => toast(error.message || "تعذر تسجيل الحضور", true));
}

function renderWorkerWorkspace() {
  const worker = state.worker || {};
  const staff = worker.staff || {};
  $("#workerProfileName").textContent = staff.nameAr || state.user?.displayName || "العامل";
  $("#workerProfileBranch").textContent = (staff.branchIds || state.branchIds).map(branchLabel).join(" • ");
  $("#workerProfilePhoto").src = staff.imageUrl || "/assets/el-mezaen-mark-v2.webp";
  const provider = state.user?.providerData?.map(p => p.providerId).join(' • ') || '—';
  const details = document.querySelector('#workerProfileDetails');
  if (details) details.textContent = `${staff.specialtyAr || ''} • ${staff.shiftStart || ''} – ${staff.shiftEnd || ''} • ${provider} • الإشعارات: ${({granted:'مفعلة',denied:'غير مسموحة',default:'غير مفعلة'})[globalThis.Notification?.permission] || 'غير مدعومة'}`;
  const inbox = document.querySelector('#workerNotificationInbox');
  if (inbox) inbox.innerHTML = (worker.notifications || []).map(n => `<button class="worker-notification ${n.read ? 'read' : ''}" type="button" data-read-worker-notification="${escapeAttr(n.id)}" data-notification-kind="${escapeAttr(n.type)}" data-notification-entity="${escapeAttr(n.entityId || "")}"><b>${escapeHtml(n.title || 'تنبيه')}</b><span>${escapeHtml(n.body || '')}</span><small>${n.read ? 'مقروء' : 'جديد'}</small></button>`).join('') || '<p>لا توجد إشعارات</p>';
  const badge = document.querySelector('#workerUnreadCount');
  if (badge) badge.textContent = String((worker.notifications || []).filter(n => !n.read).length);
  const navBadge=document.querySelector('#workerNavBadge');if(navBadge)navBadge.textContent=badge?.textContent === '0' ? '' : badge?.textContent || '';
  const attendance = worker.attendance;
  $("#workerAttendanceState").textContent = attendance?.status === "PRESENT" ? "موجود في المحل" : attendance?.status === "CHECKED_OUT" ? "تم تسجيل الانصراف" : "غير مسجل اليوم";
  $("#workerAttendanceDetails").textContent = attendance ? `${branchLabel(attendance.branchId)} • ${attendance.checkInTime || dateTime(attendance.checkInAt)}` : "اضغط عند وصولك للفرع وسنطابق موقعك.";
  $("#workerCheckIn").disabled = Boolean(attendance);
  $("#workerCheckOut").disabled = !attendance || attendance.status === "CHECKED_OUT";
  const target = worker.target || {};
  $("#workerTargetPercent").textContent = `${Number(target.progressPercent || 0)}%`;
  $("#workerTargetProgress").value = Number(target.progressPercent || 0);
  $("#workerTargetTotal").textContent = money(target.target);
  $("#workerTargetAchieved").textContent = money(target.achieved);
  $("#workerTargetRemaining").textContent = money(target.remaining);
  $("#workerBookings").innerHTML = (worker.bookings || []).map(item => `<article class="worker-booking-card" data-worker-booking="${escapeAttr(item.id || item.code)}"><time>${escapeHtml(formatBookingDate(item.bookingDate))} • ${escapeHtml(formatBookingTime(item.bookingTime || ""))}</time><b>${escapeHtml(item.customerName || "عميل")}</b><span>${escapeHtml((item.serviceNamesAr || []).join(" + "))}</span><small>${escapeHtml(statusLabel(item.status))} • ${escapeHtml(branchLabel(item.branchId))}</small></article>`).join("") || '<div class="empty-state">لا توجد مواعيد قادمة.</div>';
  const notifications = (worker.notifications || []).map(item => ({ ...item, id: item.id, title: item.title || "تنبيه", details: item.body || "", assigneeNameAr: staff.nameAr, status: item.read ? "SEEN" : "NEW", priority: item.type === "alert" ? "urgent" : "normal" }));
  $("#workerTaskGrid").innerHTML = (worker.tasks || []).map(item => renderTaskCard(item, true)).join("") || '<div class="empty-state">لا توجد مهام أو تنبيهات.</div>';
  const branchSelect = $("#workerAttendanceBranch");
  if (branchSelect) {
    [...branchSelect.options].forEach(option => { option.hidden = !state.branchIds.includes(option.value); });
    if (!state.branchIds.includes(branchSelect.value)) branchSelect.value = state.branchIds[0] || "talkha";
  }
}

async function loadWorkerWorkspace(silent = false) {
  try { state.worker = await getWorkerWorkspace(); state.loadedAt.worker = Date.now(); renderWorkerWorkspace(); }
  catch (error) { if (!silent) toast(error.message || "تعذر تحميل حساب العامل", true); }
}

async function submitWorkerTask(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const button = form.querySelector('button[type="submit"]');
  const data = Object.fromEntries(new FormData(form));
  await withButtonBusy(button, async () => {
    const {taskMode,serviceChoice,durationMinutes,...payload}=data;
    if(taskMode==='service'){const [kind,...id]=String(serviceChoice||'').split(':');payload.serviceKind=kind;payload.serviceId=id.join(':');}
    if(taskMode==='manual')payload.durationMinutes=Number(durationMinutes);
    if(taskMode==='booking')payload.queueBooking=true;
    await createWorkerTask({ ...payload, idempotencyKey: form.dataset.key ||= crypto.randomUUID() });
    workerTaskDrawer?.close();
    form.reset(); form.dataset.key = "";
    if ($("#taskBranch option")) $("#taskBranch").value = state.branchIds[0] || "talkha";
    await loadAttendance();
    toast("تم إرسال المهمة للعامل");
  }).catch(error => toast(error.message || "تعذر إرسال المهمة", true));
}

async function sendWorkerAlert(button) {
  const staffId = button.dataset.notifyWorker;
  const branchId = button.dataset.notifyBranch;
  const bookingId = button.dataset.notifyBooking || "";
  const receipt=bookingId?(state.receiptLookup?.get(bookingId)||state.dashboard.bookings.find(item=>item.id===bookingId)):null;
  const assignedServices=(receipt?.items||[]).filter(item=>item.workerId===staffId).map(item=>item.nameAr).join(" + ");
  const defaultMessage = bookingId ? (`طلب ${bookingId} • ${receipt?.customerName||"عميل"} • ${assignedServices||"راجع تفاصيل الحجز"}`).slice(0,240) : "مطلوب تواجدك الآن في منطقة العمل";
  const message = prompt("رسالة التنبيه للعامل", defaultMessage)?.trim();
  if (!message) return;
  await withButtonBusy(button, async () => {
    const fingerprint=JSON.stringify([staffId,branchId,bookingId,message]);
    if(button.dataset.alertFingerprint!==fingerprint){button.dataset.alertFingerprint=fingerprint;button.dataset.alertKey=crypto.randomUUID();}
    const result=await notifyWorker({ staffId, branchId, bookingId, message, idempotencyKey:button.dataset.alertKey });
    if(bookingId&&Number.isSafeInteger(Number(result?.assignmentRevision))){const update=row=>{row.workerNotificationStatus={...(row.workerNotificationStatus||{}),[staffId]:{notificationId:result.notificationId,assignmentRevision:Number(result.assignmentRevision),status:result.delivery?.status||'PENDING_DELIVERY'}};};if(receipt)update(receipt);serverTransactions?.updateRow?.(bookingId,update);if(state.section==='bookings')renderBookings();}
    toast(result?.delivery?.sent>0?'تم حفظ التنبيه وقبوله للإرسال على أجهزة العامل':'التنبيه محفوظ في حساب العامل؛ لا يوجد تأكيد إرسال للموبايل. راجع تفعيل الإشعارات');
  }).catch(error => toast(error.message || "تعذر إرسال التنبيه", true));
}

const assignmentSuggestions=new Map();
const assignmentContext=item=>JSON.stringify([state.user?.uid,state.role,$('#headerBranchFilter').value,item.branchId,item.id,item.bookingDate,item.bookingTime,item.orderRevision||0]);
function renderBookingAssignmentControls(item){
  const terminal=["completed","no_show","rejected","cancelled"].includes(item.status);
  if(terminal||item.productOnly||!['pending','confirmed'].includes(item.status)||!(state.permissions.has('bookings')||state.role==='admin'))return '';
  const attendanceReady=state.attendance.dateKey===cairoDateKey()&&(state.attendance.branchId===item.branchId||state.attendance.branchId==='all')&&Date.now()-state.loadedAt.attendance<=45_000;
  const presentWorkers=attendanceReady?(state.attendance.rows||[]).filter(worker=>worker.status==='PRESENT'&&(worker.branchIds||[]).includes(item.branchId)):[];
  const suggestion=assignmentSuggestions.get(assignmentContext(item)),ranked=suggestion&&Date.now()-suggestion.at<30_000?suggestion.rows:null,ready=attendanceReady||Boolean(ranked);
  const options=ranked?ranked.map(worker=>`<option value="${escapeAttr(worker.id)}" ${worker.id===item.staffId?'selected':''} ${!worker.canAssign?'disabled':''}>${escapeHtml(worker.nameAr)} · ${escapeHtml(worker.reason)} · ${worker.bookingCount} حجوزات / ${worker.workloadMinutes} دقيقة</option>`).join(''):presentWorkers.map(worker=>`<option value="${escapeAttr(worker.staffId)}" ${worker.staffId===item.staffId?'selected':''}>${escapeHtml(worker.nameAr)} · ${escapeHtml(staffOperationalLabel({...worker,id:worker.staffId},item.branchId))}</option>`).join('');
  const availabilityNote=ready?'':`<p class="booking-assignment-availability" role="status">بيانات التواجد غير جاهزة؛ التعيين متوقف لحين التحقق. يمكنك طلب اقتراح متاح.</p>`;
  return `<div class="booking-worker-controls booking-assignment-controls">${availabilityNote}<label>العامل<select aria-label="اختيار عامل للحجز" data-assign-worker-select="${escapeAttr(item.id)}" ${ready?'':'disabled'}><option value="">${ready?(state.role==='cashier'?'اختر عاملًا · التواجد غير مؤكد':'اختر الموجود بالمحل'):'اختر العامل بعد التحقق من التواجد'}</option>${options}</select></label><div class="booking-assignment-actions"><button type="button" data-suggest-worker="${escapeAttr(item.id)}">اقتراح عامل متاح</button><button type="button" class="small-button primary" data-assign-booking="${escapeAttr(item.id)}" ${ready?'':'disabled'}>تحويل العامل</button></div></div>`;
}
function openBookingAssignmentDialog(bookingId,show=true){
  const item=state.dashboard.bookings.find(value=>value.id===bookingId),dialog=$('#bookingAssignmentDialog');
  if(!item||!dialog)return;
  const controls=renderBookingAssignmentControls(item);
  if(!controls)return;
  dialog.dataset.bookingId=item.id;
  $('#bookingAssignmentContext').textContent=[item.code,item.customerName,branchLabel(item.branchId),formatBookingDate(item.bookingDate),formatBookingTime(item.bookingTime)].filter(Boolean).join(' · ');
  $('#bookingAssignmentBody').innerHTML=controls;
  if(show&&!dialog.open)dialog.showModal();
  if(dialog.open)dialog.querySelector('[data-assign-worker-select]:not(:disabled)')?.focus();
}
async function suggestBookingWorker(bookingId,button){const item=state.dashboard.bookings.find(value=>value.id===bookingId);if(!item)return;const key=assignmentContext(item);await withButtonBusy(button,async()=>{const result=await getWorkerAvailability({branchId:item.branchId,dateKey:item.bookingDate,bookingId:item.id});if(key!==assignmentContext(item))return;assignmentSuggestions.set(key,{at:Date.now(),rows:result.candidates||[]});const dialog=$('#bookingAssignmentDialog'),active=dialog?.open&&dialog.dataset.bookingId===item.id,best=result.candidates?.find(row=>row.canAssign);if(active){openBookingAssignmentDialog(bookingId,false);const select=dialog.querySelector(`[data-assign-worker-select="${CSS.escape(item.id)}"]`);if(select&&best)select.value=best.id;}toast(best?'تم اقتراح أقل عامل ضغطًا من المتاحين للموعد':'لا يوجد عامل متاح لهذا الموعد؛ راجع الوقت أو الجدول',!best);},{spinnerOnly:true,loadingLabel:'جارٍ التحقق من التواجد'}).catch(error=>toast(error.message||'تعذر مراجعة العمال',true));}
async function assignBookingToWorker(bookingId, staffId, button) {
  const item = state.dashboard.bookings.find(value => value.id === bookingId);
  if (!item || !staffId) return toast("اختر العامل أولًا", true);
  await withButtonBusy(button, async () => {
    const fingerprint=JSON.stringify([item.id,staffId,item.bookingDate,item.bookingTime]);if(button.dataset.assignmentFingerprint!==fingerprint){button.dataset.assignmentFingerprint=fingerprint;button.dataset.assignmentKey=crypto.randomUUID();}
    const result = await rescheduleBooking({ id: item.id, date: item.bookingDate, time: item.bookingTime, staffId, requestId:button.dataset.assignmentKey });
    Object.assign(item, { staffId: result.workerId, staffNameAr: result.workerNameAr, ...(result.items?{items:result.items,workerIds:result.workerIds,orderRevision:result.orderRevision}:{}) });
    assignmentSuggestions.clear();
    const dialog=$('#bookingAssignmentDialog');if(dialog?.dataset.bookingId===item.id)dialog.close();
    renderBookings();
    toast(`تم تحويل الحجز إلى ${result.workerNameAr}`);
  },{spinnerOnly:true,loadingLabel:'جارٍ تحويل العامل'}).catch(error => toast(error.message || "تعذر تحويل الحجز", true));
}

async function updateWorkerPhoto(file, input) {
  if (!file) return;
  input.disabled = true;
  input.closest("label")?.classList.add("is-busy");
  try {
    const url = await uploadImage(file, `staff/${state.staffId}`);
    await updateWorkerProfilePhoto(url);
    state.worker.staff.imageUrl = url;
    renderWorkerWorkspace();
    toast("تم تحديث الصورة");
  } catch (error) { toast(error.message || "تعذر تحديث الصورة", true); }
  finally { input.disabled = false; input.value = ""; input.closest("label")?.classList.remove("is-busy"); }
}

async function submitUserAccount(event) {
  event.preventDefault();
  const formElement = event.currentTarget;
  const button = formElement.querySelector('button[type="submit"]');
  const form = new FormData(formElement);
  const payload = { name: form.get("name"), email: form.get("email"), ...(form.get("role") === "worker" ? {username:form.get("username")} : {}), password: form.get("password"), role: form.get("role"), staffId: form.get("staffId") || "", permissions: form.getAll("permissions"), branchIds: form.getAll("branchIds") };
  button.disabled = true;
  try {
    const adminPassword = prompt("أعد التحقق بكلمة مرور الأدمن لإنشاء الحساب"); if (!adminPassword) return;
    await verifyAdminPassword(adminPassword);
    const result = await createUserAccount(payload);
    formElement.reset();
    renderPermissionPicker("cashier");
    syncWorkerAccountFields("cashier");
    const talkha = formElement.querySelector('input[name="branchIds"][value="talkha"]');
    if (talkha) talkha.checked = true;
    await loadCollection("users", true);
    renderUserAccounts();
    if (result.activationLink) {
      await navigator.clipboard?.writeText(result.activationLink).catch(() => {});
      prompt("تم إنشاء الحساب. انسخ رابط التفعيل وأرسله للمستخدم (تمت محاولة نسخه تلقائيًا):", result.activationLink);
    }
    if(result.activationPending)toast("الحساب اتعمل لكن رابط التفعيل مااتولدش؛ افتح تفاصيل الحساب واستخدم إعادة إنشاء رابط التفعيل.",true);
    else toast("تم إنشاء الحساب وتطبيق الصلاحيات");
  } catch (error) { toast(error.message || "تعذر إنشاء الحساب", true); }
  finally { formElement.elements.password.value = ''; button.disabled = false; }
}

async function loadDashboard(silent = false) {
  const requestVersion = ++dashboardRequestVersion;
  $("#dashboard")?.setAttribute("aria-busy", "true");
  $(".mobile-monthly-target")?.setAttribute("aria-busy", "true");
  $(".desktop-monthly-target")?.setAttribute("aria-busy", "true");
  if (!state.loadedAt.dashboard) setDashboardMetricsUnavailable();
  $("#dashboardDataError").hidden = true;
  if (!state.loadedAt.dashboard && $("#dashboardUpcomingList")) $("#dashboardUpcomingList").textContent = "جارٍ تحميل الحجوزات القادمة…";
  try {
    const branchId = $("#dashboardBranchFilter")?.value || "all";
    // A single-branch shift lookup is independent from the dashboard aggregate.
    // Start it now so a slow KPI callable cannot keep the shift card pending.
    if (branchId !== "all") void loadDashboardShiftState(branchId);
    const result = await getDashboard(branchId);
    if (requestVersion !== dashboardRequestVersion || branchId !== $("#dashboardBranchFilter")?.value) return;
    detectNewBookings(result.bookings || []);
    state.dashboard = result;
    alertDashboardScope = scopeForAlerts();
    state.loadedAt.dashboard = Date.now();

    renderDashboard();
    if(state.section==="bookings")renderBookings();
    if(state.role==="admin")void loadTargetAchievementAlerts();
    document.dispatchEvent(new CustomEvent("mz:dashboard-ready",{detail:{branchId}}));
    if (branchId === "all") void loadDashboardShiftState(branchId);
  } catch (error) {
    if (requestVersion !== dashboardRequestVersion) return;
    document.dispatchEvent(new CustomEvent("mz:dashboard-error"));
    setDashboardMetricsUnavailable(error.message || "تعذر تحميل لوحة الإدارة");
    if ($("#dashboardUpcomingList")) $("#dashboardUpcomingList").textContent = "تعذر تحميل الحجوزات القادمة. أعد المحاولة من تنبيه اللوحة.";
    if (!silent) toast(error.message || "تعذر تحميل لوحة الإدارة", true);
    return false;
  } finally { if (requestVersion === dashboardRequestVersion) { $("#dashboard")?.removeAttribute("aria-busy"); $(".mobile-monthly-target")?.removeAttribute("aria-busy"); $(".desktop-monthly-target")?.removeAttribute("aria-busy"); } }
}

function setDashboardMetricsUnavailable(message = "") {
  ["statTodayRevenue", "statTodayBookings", "statCompletedToday", "statUpcomingBookings", "statTodayReceipts", "statTodayCash", "statUnpaid", "statAverageTicket", "statTodayExpenses", "statTodayNet"].forEach(id => { const element = $("#" + id); if (element) element.textContent = "—"; });
  if ($("#dashboardUpcomingList")) $("#dashboardUpcomingList").innerHTML = '<p class="empty-state">تعذر تحميل الحجوزات القادمة.</p>';
  ["dashboardMonthTargetPercent", "dashboardMonthTargetTotal", "dashboardMonthTargetAchieved", "dashboardMonthTargetRemaining", "desktopMonthTargetPercent", "desktopMonthTargetTotal", "desktopMonthTargetAchieved", "desktopMonthTargetRemaining"].forEach(id => { const element = $("#" + id); if (element) element.textContent = "—"; });
  ["dashboardMonthTargetProgress", "desktopMonthTargetProgress"].forEach(id => { const progress = $("#" + id); if (progress) { progress.value = 0; progress.textContent = "0%"; } });
  const errorState = $("#dashboardDataError");
  if (!errorState) return;
  errorState.hidden = !message;
  errorState.querySelector("span").textContent = message ? `لم يتم استبدال البيانات بأصفار: ${message}` : "لم يتم استبدال البيانات بأصفار.";
}

async function loadCashierDashboard(silent = false) {
  const requestVersion = ++cashierRequestVersion;
  try {
    const selectedBranch = $("#dashboardBranchFilter")?.value || "all";
    const result = await getCashierSnapshot(selectedBranch);
    if (requestVersion !== cashierRequestVersion || selectedBranch !== ($("#dashboardBranchFilter")?.value || "all")) return;
    const nextBookings = Array.isArray(result.bookings) ? result.bookings : [];
    const scopedBookings = selectedBranch === "all" ? nextBookings : nextBookings.filter(item => item.branchId === selectedBranch);
    detectNewBookings(scopedBookings);
    state.dashboard = { ...state.dashboard, bookings: scopedBookings, stats: { ...(alertDashboardScope === scopeForAlerts() ? state.dashboard.stats : {}), ...(result.stats || {}) } };
    alertDashboardScope = scopeForAlerts();
    state.loadedAt.cashier = Date.now();
    renderDashboard();
    if(state.section==="bookings")renderBookings();
  } catch (error) { if (!silent) toast(error.message || "تعذر تحميل شاشة الكاشير", true); return false; }
}

async function refreshCashierOperations({ refreshSnapshot = true } = {}) {
  if(serverTransactions)void serverTransactions.load();
  if (!["manager","cashier"].includes(state.role)) return;
  const tasks = [loadCashOperations(true)];
  if (refreshSnapshot) tasks.push(loadCashierDashboard(true));
  await Promise.allSettled(tasks);
}

let businessRequestVersion=0;
let businessLoad, businessLoadedScope, inventoryBusinessScope;
const inventoryBusinessStats = ["inventoryValue", "productPurchaseCost", "productStockValue", "productLowStock", "lowStockCount"];
function businessReadScope() {
  return JSON.stringify([collectionRequestEpoch, state.user?.uid, state.role, [...state.permissions].sort(), [...state.branchIds].sort(),
    $("#headerBranchFilter").value, $("#payrollMonth")?.value || cairoDateKey().slice(0, 7)]);
}
async function loadBusiness(silent = false, scope = "full") {
  const context = businessReadScope(), user = state.user;
  if (scope === "inventory" && inventoryBusinessScope === context && Date.now() - state.loadedAt.inventoryBusiness < 45_000) return renderBusiness();
  if (scope === "inventory" && businessLoad?.context === context && businessLoad.user === user) {
    const active = businessLoad;
    await active.promise;
    if (active.silent && !silent && active.outcome.error && active.version === businessRequestVersion
        && user === state.user && context === businessReadScope()) toast(active.outcome.error.message || "تعذر تحميل بيانات تشغيل المحل", true);
    return active.outcome.error ? false : undefined;
  }
  const version=++businessRequestVersion, branchId=$("#headerBranchFilter").value;
  const month = $("#payrollMonth")?.value || cairoDateKey().slice(0, 7);
  const outcome = { error: null };
  const loading = (async () => {
  try {
    const [business, serviceTargets] = await Promise.all([
      getBusinessDashboard(month, branchId, scope === "inventory" ? scope : undefined),
      scope !== "inventory" && (state.role === "admin" || state.permissions.has("payroll")) ? getServiceTargetsDashboard(month, branchId) : Promise.resolve({ targets: [] })
    ]);
    if(version!==businessRequestVersion || user !== state.user || context !== businessReadScope())return;
    if (scope === "inventory") {
      if (business.scope !== "inventory" || business.month !== month || !Array.isArray(business.inventory)
          || inventoryBusinessStats.some(key => !Number.isFinite(business.stats?.[key]))) throw new Error("تعذر التحقق من بيانات المخزون، حاول التحديث مرة أخرى");
      state.business = { ...state.business, inventory: business.inventory,
        stats: { ...state.business.stats, ...Object.fromEntries(inventoryBusinessStats.map(key => [key, business.stats[key]])) } };
    } else {
      state.business = { ...business, serviceTargets: serviceTargets.targets || [] };
      businessLoadedScope = context;
      state.loadedAt.business = Date.now();
      state.collections.set("drinks", state.business.drinks || []);
    }
    inventoryBusinessScope = context;
    state.loadedAt.inventoryBusiness = Date.now();
    state.collections.set("inventoryItems", state.business.inventory || []);
    renderBusiness();
    if ($("#adminAlertsDialog")?.open) renderAdminAlerts();
  } catch (error) { outcome.error = error; if (user === state.user && context === businessReadScope() && version === businessRequestVersion && !silent) toast(error.message || "تعذر تحميل بيانات تشغيل المحل", true); }
  })();
  businessLoad = { context, user, version, silent, outcome, promise: loading };
  try { await loading; return outcome.error ? false : undefined; }
  finally { if (businessLoad?.promise === loading) businessLoad = undefined; }
}

async function loadCalendar(silent = false) {
  const workspace = typeof bookingWorkspace !== "undefined" && state.section === "calendar" ? bookingWorkspace : null;
  workspace?.checkContext();
  if (workspace?.isHistory()) return;
  const user = state.user;
  const requestVersion = ++calendarRequestVersion;
  const from = $("#calendarDate")?.value || cairoDateKey();
  const view = $("#calendarView")?.value || "day";
  const branchId = $("#calendarBranchFilter")?.value || "all";
  const end = new Date(`${from}T12:00:00Z`);
  if (view === "week") end.setUTCDate(end.getUTCDate() + 6);
  const to = end.toISOString().slice(0, 10);
  workspace?.showStatus("جارٍ تحميل التقويم…");
  try { const result = await (workspace && view === "day" ? getBookingCalendar(from, to, branchId, true) : getBookingCalendar(from, to, branchId));
    if (user !== state.user || workspace && (state.section !== "calendar" || workspace.isHistory())) return;
    if (requestVersion !== calendarRequestVersion || branchId !== $("#calendarBranchFilter")?.value || from !== $("#calendarDate")?.value || view !== $("#calendarView")?.value) return;
    state.calendar = result; state.loadedAt.calendar = Date.now();
    const staffFilter = $("#calendarStaffFilter");
    if (staffFilter) { const current = staffFilter.value; staffFilter.innerHTML = '<option value="all">كل الموظفين</option>' + (state.calendar.staff || []).map(item => `<option value="${escapeAttr(item.id)}">${escapeHtml(item.nameAr || item.id)}</option>`).join(""); staffFilter.value = [...staffFilter.options].some(option => option.value === current) ? current : "all"; }
    renderCalendar(); }
  catch (error) {
    if (requestVersion !== calendarRequestVersion || user !== state.user) return;
    workspace?.showStatus("تعذّر تحميل التقويم. اضغط تحديث لإعادة المحاولة.");
    if (!silent) toast(error.message || "تعذر تحميل التقويم", true);
  }
}

const calendarPhoneLayout = matchMedia("(max-width: 720px)");

let calendarSearchTimer;
function cancelCalendarSearch() {
  clearTimeout(calendarSearchTimer);
  calendarSearchTimer = undefined;
}
function calendarSearchContext() {
  return JSON.stringify([collectionRequestEpoch, state.section, state.role,
    state.branchIds, [...state.permissions].sort(),
    ...["headerBranchFilter", "calendarBranchFilter", "calendarDate", "calendarView"].map(id => $("#" + id)?.value)]);
}
function scheduleCalendarSearch() {
  cancelCalendarSearch();
  if (!state.user || state.section !== "calendar") return;
  // Clearing search stays immediate; only consecutive typing is coalesced.
  if (!$("#calendarSearch")?.value.trim()) return renderCalendar();
  const user = state.user, context = calendarSearchContext();
  calendarSearchTimer = setTimeout(() => {
    calendarSearchTimer = undefined;
    if (user === state.user && context === calendarSearchContext()) renderCalendar();
  }, 150);
}

function renderCalendar() {
  cancelCalendarSearch();
  const target = $("#bookingCalendar");
  if (!target) return;
  const query = $("#calendarSearch")?.value.trim().toLowerCase() || "";
  const branch = $("#calendarBranchFilter")?.value || "all";
  const staff = $("#calendarStaffFilter")?.value || "all";
  const payment = $("#calendarPaymentFilter")?.value || "all";
  const workspace = typeof bookingWorkspace !== "undefined" && state.section === "calendar" ? bookingWorkspace : null;
  workspace?.checkContext();
  if (workspace?.isHistory()) return;
  const bookings = (state.calendar.bookings || []).filter(item =>
    (!workspace || state.calendar.from === ($("#calendarDate")?.value || cairoDateKey())) &&
    (branch === "all" || item.branchId === branch) && (staff === "all" || item.staffId === staff) &&
    (payment === "all" || item.paymentStatus === payment) &&
    (!query || [item.code, item.customerName, item.phone].some(value => String(value || "").toLowerCase().includes(query))));
  const workers = new Map((state.calendar.staff || []).map(item => [item.id, item.nameAr || item.id]));
  const boardQuickActions = item => {
    if (!["pending", "confirmed", "arrived"].includes(item.status)) return "";
    const action = (name, label) => `<button type="button" class="small-button board-action-${name}" data-booking-action="${name}" data-booking-id="${escapeAttr(item.id)}" data-expected-total="${Number(item.total)}" data-expected-revision="${Number(item.orderRevision||0)}">${label}</button>`;
    const main = item.status === "pending" ? action("confirmed", "تأكيد") : item.status === "confirmed" ? action("arrived", "وصل") : "";
    const noShow = ["confirmed", "arrived"].includes(item.status) ? action("no_show", "لم يحضر") : "";
    const complete = item.status === "arrived" ? action(item.paymentStatus === "paid" ? "completed" : "checkout", item.paymentStatus === "paid" ? "اكتملت" : "تحصيل وإكمال") : "";
    const invoice = state.permissions.has("pos") ? `<button type="button" class="small-button" data-booking-pos="${escapeAttr(item.id)}">فتح الفاتورة</button>` : "";
    const secondary = noShow || invoice ? `<details class="ux-calendar-more" data-native-disclosure><summary>المزيد</summary><div>${noShow}${invoice}</div></details>` : "";
    return `<div class="booking-board-actions">${main}${complete}${secondary}</div>`;
  };
  const groups = [{ key: "pending", label: "قيد المراجعة", color: "warning" }, { key: "confirmed", label: "مؤكدة", color: "primary", statuses: ["confirmed", "arrived"] }, { key: "completed", label: "اكتملت", color: "success" }, { key: "cancelled", label: "ملغاة", color: "danger", statuses: ["cancelled", "rejected"] }, { key: "no_show", label: "لم تحضر", color: "muted" }];
  const card = (item, mobile = false) => {
    const slot = `<time>${escapeHtml(formatBookingDate(item.bookingDate))} · ${escapeHtml(formatBookingTime(item.bookingTime))}</time>`;
    const status = mobile ? `<span class="calendar-card-status">${escapeHtml(statusLabel(item.status))}</span>` : "";
    const schedule = mobile ? `<span class="calendar-card-schedule">${slot}${status}</span>` : slot;
    const arrived = !mobile && item.status === "arrived" ? "وصل · " : "";
    return `<article class="booking-board-card" data-booking-status="${escapeAttr(item.status)}">
      <button type="button" class="booking-board-card-main" data-calendar-booking="${escapeAttr(item.id)}">
        ${schedule}
        <b>${escapeHtml(item.customerName || "عميل")}</b>
        <span>${escapeHtml((item.serviceNamesAr || []).join(" + "))}</span>
        <small>${arrived}${escapeHtml(workers.get(item.staffId) || item.staffNameAr || "بدون عامل")} · ${escapeHtml(branchLabel(item.branchId))}</small>
        ${workspace?`<small>${money(item.total)} · ${escapeHtml(paymentLabel(item.paymentStatus))}</small>`:""}
      </button>
      ${boardQuickActions(item)}
    </article>`;
  };
  const mobile = calendarPhoneLayout.matches;
  target.classList.toggle("booking-calendar-list", mobile);
  const statusFilter = $("#calendarMobileStatus")?.value || "all";
  const scoped = workspace ? bookings.filter(item=>statusFilter==="all"||item.status===statusFilter||statusFilter==="cancelled"&&item.status==="rejected") : bookings;
  if (workspace?.render(scoped,state.calendar,card,mobile)) return;
  if (mobile) {
    const filter = $("#calendarMobileStatus")?.value || "all";
    const items = scoped.filter(item => filter === "all" || item.status === filter || (filter === "cancelled" && item.status === "rejected"));
    items.sort((a, b) => (a.bookingDate || "").localeCompare(b.bookingDate || "") ||
      (a.bookingTime || "").localeCompare(b.bookingTime || ""));
    target.innerHTML = items.map(item => card(item, true)).join("") || '<p class="booking-board-empty">لا توجد حجوزات بالحالة المختارة.</p>';
    return;
  }
  target.innerHTML = groups.map(group => {
    const items = scoped.filter(item => (group.statuses || [group.key]).includes(item.status));
    return `<section class="booking-board-column"><header><span><i class="board-status-dot ${group.color}"></i>${group.label}<b>${items.length}</b></span><small>${money(items.reduce((sum, item) => sum + Number(item.total || 0), 0))}</small></header><div class="booking-board-items">${items.map(item => card(item)).join("") || '<p class="booking-board-empty">لا توجد حجوزات هنا</p>'}</div></section>`;
  }).join("");
}

function cashBranch() { return state.role === "cashier" ? state.branchIds[0] : $("#openShiftForm [name=branchId]")?.value || state.branchIds[0]; }

function authorizedPosShift(result, branchId) {
  const {state: drawer, shift} = result || {};
  const authorized = state.role !== "cashier" || shift?.cashierUid === state.user?.uid;
  return drawer?.status === "OPEN" && !drawer.pendingHandoverId && shift?.status === "OPEN"
    && shift.branchId === branchId && authorized ? shift.id : null;
}

let cashRequestVersion = 0;
async function loadCashOperations(silent = false, includeReports = false) {
  const requestVersion = ++cashRequestVersion;
  const branchId = cashBranch();
  const user = state.user;
  const access = JSON.stringify([state.role, state.branchIds, [...state.permissions].sort()]);
  const current = () => requestVersion === cashRequestVersion && branchId === cashBranch() && user === state.user
    && access === JSON.stringify([state.role, state.branchIds, [...state.permissions].sort()]);
  try {
    const result = await getCashOperations(branchId, { includeReports });
    if (!current()) return;
    const previousShiftId = authorizedPosShift(state.cash, branchId);
    state.cash = { ...result, recentReports: result.recentReports ?? state.cash.recentReports ?? [] };
    state.loadedAt.cash = Date.now();
    renderCashOperations();
    refreshCashHandover();
    if (branchId === $("#headerBranchFilter")?.value) {
      alertDrawer = {scope:scopeForAlerts(), open:result.state?.status === "OPEN" && result.shift?.status === "OPEN"};
      renderAdminAlerts();
    }
    const shiftId = authorizedPosShift(result, branchId);
    if (state.section === "pos" && branchId === $("#headerBranchFilter")?.value && previousShiftId !== shiftId)
      serverTransactions?.refreshShift(shiftId);
    const cash = state.cash, shift = JSON.stringify([cash.state, cash.shift]);
    // Only the same opening may reuse this result, while its identity and cash state remain current.
    return { branchId, result, current: () => current() && cash === state.cash
      && shift === JSON.stringify([state.cash.state, state.cash.shift]) };
  } catch (error) {
    if (!current()) return;
    state.cash = { state: null, shift: null, snapshot: null, movements: [] };
    state.loadedAt.cash = 0;
    renderCashOperations();
    refreshCashHandover();
    if ($(".sidebar-end-shift")) $(".sidebar-end-shift").textContent = "إعادة محاولة الوردية";
    if (!silent) toast(error.message || "تعذر تحميل وردية الكاش", true);
  }
}

function refreshCashHandover() {
  if (state.section !== "cash") return;
  if(state.role==='admin'||state.role==='cashier')void loadCashHandoverForActiveWorkspace().catch(error=>{if(state.section==='cash')toast(error.message||'تعذر تحميل تسليم العهدة؛ أعد المحاولة',true);});
}
function renderCashOperations() {
  const shift = state.cash.shift || {};
  const snapshot = state.cash.snapshot || null;
  const isOpen = state.cash.state?.status === "OPEN" && shift.status === "OPEN";
  const shiftDisplay = getPosShiftDisplayState(state.cash, { branchId: cashBranch(), today: cairoDateKey(), role: state.role, uid: state.user?.uid });
  const shiftCopy = getPosShiftCopy(shiftDisplay.kind, shift, branchLabel(cashBranch()));
  const ownsShift=state.role!=="cashier"||shift.cashierUid===state.user?.uid;
  const advanceShortcut = document.querySelector('[data-cash-movement="ADVANCE"]');
  if(advanceShortcut){advanceShortcut.hidden=!["manager","cashier"].includes(state.role);advanceShortcut.disabled=!["manager","cashier"].includes(state.role);}
  const shiftShortcut = $(".sidebar-end-shift");
  if (shiftShortcut) {shiftShortcut.textContent = isOpen ? "إنهاء الشيفت" : "بدء الشيفت";if(isOpen&&!ownsShift)shiftShortcut.textContent="الوردية مع كاشير آخر";shiftShortcut.disabled=isOpen&&!ownsShift||Boolean(state.cash.state?.pendingHandoverId);}
  const shiftNotice = $("#cashierNoShiftNotice");
  if (shiftNotice) {
    shiftNotice.hidden = !state.permissions.has("pos") || shiftDisplay.kind === "current-day";
    const message = shiftNotice.querySelector("span");
    const action = shiftNotice.querySelector("[data-start-shift]");
    if (message && !shiftNotice.hidden) {
      message.textContent = shiftCopy.notice;
      if (action) action.textContent = shiftCopy.action;
    }
  }
  $("#cashOpening").textContent = shift.id ? money(shift.openingCash) : "—";
  $("#cashSales").textContent = shift.id ? money(shift.cashSales) : "—";
  $("#cashInOut").textContent = shift.id ? `${money(shift.cashIn)} / ${money(shift.cashOut)}` : "—";
  $("#cashExpected").textContent = shift.id ? money(shift.expectedCash) : "—";
  $("#posTodayCash").textContent = shiftDisplay.kind === "current-day" ? money(shift.expectedCash) : "—";
  renderShiftKpis();
  $("#cashShiftStatus").textContent = shiftDisplay.kind !== "current-day" && shift.status !== "CLOSED" ? shiftCopy.cashStatus : isOpen ? `${branchLabel(shift.branchId)} \u2022 ${shift.cashierName || "\u0627\u0644\u0643\u0627\u0634\u064a\u0631"} \u2022 \u0645\u0646\u0630 ${dateTime(shift.openedAt)} \u2022 \u0631\u0635\u064a\u062f \u0627\u0644\u0628\u062f\u0627\u064a\u0629 ${money(shift.openingCash)}` : shift.status === "CLOSED" ? `\u0644\u0627 \u062a\u0648\u062c\u062f \u0648\u0631\u062f\u064a\u0629 \u0645\u0641\u062a\u0648\u062d\u0629. \u0622\u062e\u0631 \u0648\u0631\u062f\u064a\u0629 \u0623\u064f\u063a\u0644\u0642\u062a \u0641\u064a ${dateTime(shift.closedAt)}.` : "\u0644\u0627 \u062a\u0648\u062c\u062f \u0648\u0631\u062f\u064a\u0629 \u0645\u0641\u062a\u0648\u062d\u0629.";
  const report = shift.status === "CLOSED" ? shift.report : null;
  for (const [id, key, isCount] of [["cashShiftCard", "cardSales"], ["cashShiftTransfer", "transferSales"], ["cashShiftExpenses", "expenses"], ["cashShiftAdvances", "advances"], ["cashShiftRefunds", "refunds"], ["cashShiftTransactions", "transactionsCount", true], ["cashShiftCompleted", "completedBookings", true]]) {
    const value = snapshot?.[key] ?? (report ? report[key === "cardSales" ? "card" : key === "transferSales" ? "transfer" : key === "transactionsCount" ? "transactions" : key === "completedBookings" ? "completed" : key] : null);
    $("#" + id).textContent = value == null ? "—" : isCount ? String(value) : money(value);
  }
  $("#cashShiftNet").textContent = snapshot ? money(snapshot.netRevenue) : report ? money(report.netCollected) : "—";
  $("#cashShiftAverage").textContent = snapshot ? money(snapshot.averageTicket) : report?.averageTicket == null ? "—" : money(report.averageTicket);
  const staff = (state.collections.get("staff") || []).filter(item => item.active !== false && item.branchIds?.includes(cashBranch()));
  $("#advanceStaff").innerHTML = '<option value="">اختر الموظف</option>' + staff.map(item => `<option value="${escapeAttr(item.id)}">${escapeHtml(item.nameAr || item.id)}</option>`).join("");
  if (shift.id && shift.report && (state.role !== "cashier" || shift.cashierUid === state.user?.uid)) {
    $("#shiftReportId").value = shift.id;
    showShiftReport(shift.report);
  }
  $("#openShiftTrigger").hidden = isOpen;
  $("#cashMovementForm").hidden = !isOpen||!ownsShift;
  $(".cash-movement-actions").hidden = !isOpen||!ownsShift;
  $("#closeShiftForm").hidden = !isOpen||!ownsShift;
  $("#cashMovements").innerHTML = (state.cash.movements || []).map(item => `<article class="entity-card"><h3>${item.category === "advance" ? "سلفة موظف" : escapeHtml(({ CASH_IN: "إيداع", CASH_OUT: "سحب", CASH_SALE: "بيع نقدي", CASH_REFUND: "استرداد نقدي" })[item.type] || item.type)}</h3><p>${money(item.amount)} • ${escapeHtml(item.staffNameAr || item.reason || item.receiptNumber || item.bookingId || "")}</p><small>${escapeHtml(dateTime(item.createdAt))}</small></article>`).join("") || '<div class="empty-state">لا توجد حركات.</div>';
  const previous = $("#previousShiftReports");
  if (previous) {
    const selected = previous.value;
    previous.innerHTML = '<option value="">اختر وردية سابقة</option>' + (state.cash.recentReports || []).filter(item => item.hasReport).map(item => `<option value="${escapeAttr(item.shiftId)}">${escapeHtml(item.businessDate || "—")} · ${escapeHtml(dateTime(item.closedAt))}</option>`).join("");
    if ([...previous.options].some(option => option.value === selected)) previous.value = selected;
  }
}

function renderShiftKpis() {
  if (!["manager","cashier"].includes(state.role)) return;
  const current = state.cash.snapshot;
  const currentDayShift = getPosShiftDisplayState(state.cash, { branchId: cashBranch(), today: cairoDateKey(), role: state.role, uid: state.user?.uid }).kind === "current-day";
  const values = { posTodayRevenue: currentDayShift ? current?.netRevenue : null, posTodayOrders: currentDayShift ? current?.transactionsCount : null,
    posTodayCash: currentDayShift ? current?.expectedCash : null, posTodayCard: currentDayShift ? current?.cardSales : null, posTodayTransfer: currentDayShift ? current?.transferSales : null,
    posTodayWithdrawals: currentDayShift ? current?.cashOut : null, posTodayOutgoings: currentDayShift && current ? current.expenses + current.advances : null };
  for (const [id, value] of Object.entries(values)) $("#" + id).textContent = value == null ? "—" : id === "posTodayOrders" ? String(value) : money(value);
}

async function loadDashboardShiftState(branchId = "all") {
  const requestVersion = ++dashboardShiftRequestVersion;
  const label = $("#dashboardShiftLabel");
  const details = $("#dashboardShiftDetails");
  const retry = $("#retryDashboardShift");
  const card = $("#dashboardShiftState");
  if (!label || !details) return;
  retry && (retry.hidden = true);
  card?.setAttribute("aria-busy", "true");
  if (!canOpenSection("cash")) { card?.removeAttribute("aria-busy"); return; }
  const scope = scopeForAlerts();
  if (branchId === "all") {
    const count = Number(state.dashboard.stats?.openShifts || 0);
    label.textContent = count ? `${count} وردية مفتوحة` : "لا توجد وردية مفتوحة";
    details.textContent = count ? `النقدي المتوقع ${money(state.dashboard.stats?.expectedCash)}` : "يلزم فتح وردية للبيع النقدي";
    card?.classList.toggle("open", count > 0);
    if (requestVersion === dashboardShiftRequestVersion) card?.removeAttribute("aria-busy");
    return;
  }
  try {
    const result = await getCashOperations(branchId);
    if (requestVersion !== dashboardShiftRequestVersion || scope !== scopeForAlerts() || branchId !== $("#dashboardBranchFilter")?.value) return;
    const shift = result.shift || {};
    const shiftDisplay = getPosShiftDisplayState(result, { branchId, today: cairoDateKey(), role: state.role, uid: state.user?.uid });
    const shiftCopy = getPosShiftCopy(shiftDisplay.kind, shift, branchLabel(branchId));
    const isOpen = result.state?.status === "OPEN" && shift.status === "OPEN";
    const open = shiftDisplay.kind === "current-day";
    alertDrawer = { scope, open: isOpen };
    renderAdminAlerts();
    label.textContent = shiftDisplay.kind === "current-day" ? `\u0648\u0631\u062f\u064a\u0629 ${branchLabel(branchId)} \u0645\u0641\u062a\u0648\u062d\u0629 \u0644\u0644\u064a\u0648\u0645` : shiftCopy.dashboardLabel;
    details.textContent = shiftDisplay.kind === "current-day" ? `${shift.cashierName || "\u0627\u0644\u0643\u0627\u0634\u064a\u0631"} \u2022 \u0645\u0646\u0630 ${dateTime(shift.openedAt)} \u2022 \u0627\u0644\u0645\u062a\u0648\u0642\u0639 ${money(shift.expectedCash)}` : shiftCopy.dashboardDetails;
    card?.classList.toggle("open", open);
  } catch (error) {
    if (requestVersion !== dashboardShiftRequestVersion || scope !== scopeForAlerts() || branchId !== $("#dashboardBranchFilter")?.value) return;
    card?.classList.remove("open");
    label.textContent = "تعذر التحقق من الوردية";
    details.textContent = error.message || "افتح قسم الورديات للمراجعة";
    if (retry) retry.hidden = false;
  } finally {
    if (requestVersion === dashboardShiftRequestVersion) card?.removeAttribute("aria-busy");
  }
}

async function submitOpenShift(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const data = Object.fromEntries(new FormData(form));
  if (!data.branchId) data.branchId = cashBranch();
  await withButtonBusy(form.querySelector('[type="submit"]'), async () => {
    try { await openCashShift({ ...data, openingCash: Number(data.openingCash), idempotencyKey: form.dataset.key ||= crypto.randomUUID() }); $("#openShiftDialog").close(); form.reset(); form.elements.branchId.value = cashBranch(); form.dataset.key = ""; await loadCashOperations(); void automaticallyPrepareOffline(); toast("تم فتح الوردية"); }
    catch (error) { toast(error.message || "تعذر فتح الوردية", true); }
  });
}

async function submitCashMovement(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const data = Object.fromEntries(new FormData(form));
  const advance = form.dataset.mode === "advance";
  if (advance) { data.type = "CASH_OUT"; data.category = "advance"; data.staffId = $("#advanceStaff").value; if (!data.staffId) return toast("حدد الموظف", true); }
  else delete data.staffId;
  if (!confirm(`تأكيد ${advance ? "سلفة الموظف" : data.type === "CASH_OUT" ? "السحب" : "الإيداع"} ${money(data.amount)}؟`)) return;
  await withButtonBusy(form.querySelector('[type="submit"]'), async () => {
    try { await addCashMovement({ ...data, branchId: cashBranch(), amount: Number(data.amount), idempotencyKey: form.dataset.key ||= crypto.randomUUID() }); $("#cashMovementDialog").close(); form.reset(); form.dataset.key = ""; form.dataset.mode = ""; await loadCashOperations(); toast(advance ? "تم تسجيل السلفة كخروج نقدي؛ تسوية الراتب تتم بواسطة الإدارة" : "تم تسجيل حركة الدرج"); }
    catch (error) { toast(error.message || "تعذر تسجيل الحركة", true); }
  });
}

function openCloseShiftDialog() {
  if(state.role==="cashier"&&state.cash.shift?.cashierUid!==state.user?.uid)return toast("الوردية عهدة كاشير آخر",true);
  const expected = Number(state.cash.shift?.expectedCash);
  $("#closeShiftExpected").textContent = Number.isFinite(expected) ? money(expected) : "—";
  $("#closeShiftForm").elements.actualCash.value = Number.isFinite(expected) ? expected.toFixed(2) : "";
  $("#closeShiftVariance").textContent = "0 ج.م";
  $("#closeShiftForm").elements.reason.setCustomValidity("");
  $("#closeShiftDialog").showModal();
}

async function submitCloseShift(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const data = Object.fromEntries(new FormData(form));
  const variance = cashVariance(data.actualCash, state.cash.shift?.expectedCash);
  if (variance === null) return toast("أدخل الرصيد الفعلي", true);
  if (closeShiftReasonMissing(data.actualCash, state.cash.shift?.expectedCash, data.reason)) { form.elements.reason.setCustomValidity("سبب العجز أو الزيادة مطلوب"); form.reportValidity(); return; }
  form.elements.reason.setCustomValidity("");
  if (!confirm("تأكيد إغلاق وردية الكاش؟")) return;
  await withButtonBusy(form.querySelector('[type="submit"]'), async () => {
    try {
      if((await offlineDesk.list()).some(sale=>sale.status!=='confirmed'&&sale.payload.branchId===cashBranch()))throw new Error('لازم تتأكد مزامنة شيكات الجهاز قبل إغلاق وردية الخزنة');
      const result = await closeCashShift({ ...data, branchId: cashBranch(), actualCash: Number(data.actualCash), idempotencyKey: form.dataset.key ||= crypto.randomUUID() });
      await offlineDesk.context({branchId:cashBranch(),shift:null,dateKey:cairoDateKey()}).catch(()=>toast('الوردية اتقفلت؛ تعذر تحديث نسخة الأوفلاين على الجهاز. جهّزه بالإنترنت قبل البيع',true));
      $("#closeShiftDialog").close(); form.reset(); form.dataset.key = "";
      await loadCashOperations();
      $("#shiftReportId").value = result.shiftId;
      if (result.report) showShiftReport(result.report);
      toast(result.handoverId?"تم إغلاق الوردية؛ العهدة في انتظار تأكيد المستلم":"تم إغلاق الشيفت؛ يمكنك عرض التقرير وطباعته");
    } catch (error) { toast(error.message || "تعذر إغلاق الوردية", true); }
  });
}

const reportLabels = { grossRevenue: "إجمالي التحصيل قبل الاسترداد", netRevenue: "صافي التحصيل بعد الاسترداد", cash: "نقدي (صافي)", card: "بطاقة", transfer: "تحويل إلكتروني", other: "طرق أخرى", expenses: "المصروفات", advances: "سلف الموظفين (ضمن الخارج من الدرج)", payrollCashPaid: "رواتب نقدية مدفوعة (ضمن الخارج من الدرج)", cashIn: "إضافة كاش", cashOut: "الخارج من الدرج شاملًا السلف والمصروفات النقدية", refunds: "الاسترداد", transactions: "المعاملات", bookings: "الحجوزات", completed: "مكتملة", cancelled: "ملغاة", noShow: "لم يحضر", averageTicket: "متوسط الشيك", sharedExpenses:"المصروفات المشتركة (ضمن إجمالي المصروفات)", netProfit:"صافي الربح" };
function reportPrintHeader(title, branch, period, generated) {
  return `<header class="v7-print-heading"><img src="/assets/el-mezaen-logo.jpeg" alt="El Mezaen"><div><h2>${escapeHtml(title)}</h2><p>${escapeHtml(branch || "—")} • ${escapeHtml(period || "—")}</p><small>أُنشئ: ${escapeHtml(dateTime(generated))}</small></div></header>`;
}
function printReport(element) {
  element.classList.add("v7-print-active");
  window.addEventListener("afterprint", () => element.classList.remove("v7-print-active"), { once: true });
  window.print();
}
function setReportExport(prefix, report = null, kind = "") {
  const result = $(`#${prefix}Result`);
  delete result.dataset.exportName;
  delete result.dataset.exportOwner;
  const branch = report?.branchId;
  if (state.user?.uid && state.permissions.has("pos") && state.branchIds.includes(branch)) {
    const date = report.businessDate || report.periodStart;
    if (/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      const shift = /^shift_[a-f0-9]{32}$/.test(report.shiftId) ? `-${report.shiftId}` : "";
      result.dataset.exportName = `el-mezaen-${branch}-${kind}-${date}${shift}.html`;
      result.dataset.exportOwner = state.user.uid;
    }
  }
  $$([`[data-report-save="${prefix}"]`, `[data-report-share="${prefix}"]`].join(","))
    .forEach(button => { button.disabled = !result.dataset.exportName; });
}

function branchReportFile(prefix) {
  const result = $(`#${prefix}Result`);
  if (!result.dataset.exportName || result.dataset.exportOwner !== state.user?.uid) {
    throw new Error("اعرض تقرير الفرع أولًا");
  }
  const report = result.cloneNode(true);
  // The standalone report works offline and does not request remote assets.
  report.querySelectorAll("img").forEach(image => image.remove());
  const html = `<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>مزين مصر | تقرير الفرع</title><style>
body{font:16px/1.65 system-ui,sans-serif;color:#172e40;background:#fff;max-width:960px;margin:auto;padding:20px}
header{border-bottom:2px solid #23566d;margin-bottom:14px}h2,h3{margin:.35em 0}p{margin:.4em 0}
dl{display:grid;grid-template-columns:repeat(auto-fit,minmax(155px,1fr));gap:8px}
dl>div{border:1px solid #ccd8df;border-radius:8px;padding:8px}dt{font-size:.9rem}dd{margin:0;font-weight:700}
table{border-collapse:collapse;width:100%;font-size:.9rem}td,th{border:1px solid #ccd8df;padding:5px;text-align:start}
@media print{body{padding:0}tr,dl>div{break-inside:avoid}}
</style><body>${report.innerHTML}</body></html>`;
  return new File([html], result.dataset.exportName, { type: "text/html;charset=utf-8" });
}

function downloadBranchReport(file) {
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

async function saveBranchReport(prefix) {
  const file = branchReportFile(prefix);
  if (typeof window.showSaveFilePicker !== "function") return downloadBranchReport(file);
  let destination;
  try {
    destination = await window.showSaveFilePicker({
      suggestedName: file.name, types: [{ description: "تقرير قابل للطباعة", accept: { "text/html": [".html"] } }]
    });
  } catch (error) {
    if (error.name === "AbortError") return;
    if (error.name === "SecurityError") return downloadBranchReport(file);
    throw error;
  }
  const writer = await destination.createWritable();
  try { await writer.write(file); await writer.close(); }
  catch (error) { await writer.abort().catch(() => {}); throw error; }
}

async function shareBranchReport(prefix) {
  const file = branchReportFile(prefix);
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: "تقرير فرع مزين مصر" }); return; }
    catch (error) { if (error.name === "AbortError") return; }
  }
  downloadBranchReport(file);
  window.open("https://wa.me/?text=" + encodeURIComponent("تقرير إقفال فرع مزين مصر"), "_blank", "noopener,noreferrer");
  toast("اختار الأدمن على واتساب وأرفق ملف التقرير اللي نزل");
}

function reportNumbers(totals) {
  return `<dl class="v7-report-numbers">${Object.entries(reportLabels).filter(([key]) => key in (totals || {})).map(([key, label]) => `<div><dt>${label}</dt><dd>${totals[key] == null ? "غير متاح" : ["transactions", "bookings", "completed", "cancelled", "noShow"].includes(key) ? Number(totals[key]) : money(totals[key])}</dd></div>`).join("")}</dl>`;
}
function showShiftReport(report) {
  const result = $("#shiftReportResult");
  result.innerHTML = `${reportPrintHeader("تقرير إغلاق الشيفت", report.branchName || branchLabel(report.branchId), report.businessDate, report.closedAt)}<p>الكاشير: ${escapeHtml(report.cashierName || report.cashierUid)} • الوردية: ${escapeHtml(report.shiftId)}</p><p>من ${escapeHtml(dateTime(report.openedAt))} إلى ${escapeHtml(dateTime(report.closedAt))}</p>${reportNumbers({ grossRevenue: report.grossRevenue, netRevenue: report.netCollected, cash: report.cash, card: report.card, transfer: report.transfer, other: report.other, refunds: report.refunds, expenses: report.expenses, advances: report.advances, payrollCashPaid: report.payrollCashPaid ?? null, transactions: report.transactions, cashIn: report.cashIn, cashOut: report.cashOut })}${renderShiftReconciliation(report)}${report.notes ? `<p>الملاحظة: ${escapeHtml(report.notes)}</p>` : ""}`;
  setReportExport("shiftReport", report, "shift-closed");
  $("#shiftReportPrint").disabled = false;
}
function showCurrentShiftReport() {
  const shift = state.cash.shift;
  const live = state.cash.snapshot;
  if (!shift || !live || shift.status !== "OPEN") return toast("ابدأ الشيفت أو اختر تقرير وردية مغلقة", true);
  $("#shiftReportResult").innerHTML = `${reportPrintHeader("ملخص الوردية الحالية · مبدئي", branchLabel(shift.branchId), shift.businessDate, new Date().toISOString())}<p>${escapeHtml(shift.cashierName || "الكاشير")} • منذ ${escapeHtml(dateTime(shift.openedAt))}</p>${reportNumbers({ grossRevenue: live.grossRevenue, netRevenue: live.netRevenue, cash: live.cashSales, card: live.cardSales, transfer: live.transferSales, other: live.otherSales, refunds: live.refunds, expenses: live.expenses, advances: live.advances, payrollCashPaid: live.payrollCashPaid ?? null, cashIn: live.cashIn, cashOut: live.cashOut, transactions: live.transactionsCount })}${renderShiftReconciliation({openingCash:shift.openingCash,cash:live.cashSales,cashIn:live.cashIn,cashOut:live.cashOut,expectedCash:live.expectedCash})}<p>الأرقام مبدئية حتى إغلاق الشيفت؛ الجرد الفعلي والفرق يتحددوا وقت الإغلاق.</p>`;
  setReportExport("shiftReport", shift, "shift-preview");
  $("#shiftReportPrint").disabled = false;
}
async function loadShiftReport(button = $("#shiftReportLoad")) {
  const shiftId = $("#shiftReportId").value.trim();
  if (!shiftId) return toast("اكتب معرّف الوردية", true);
  setReportExport("shiftReport");
  $("#shiftReportPrint").disabled = true;
  await withButtonBusy(button, async () => {
    const owner = state.user?.uid;
    try {
      const { report } = await getBusinessReport({ type: "shift", shiftId });
      if (owner === state.user?.uid && shiftId === $("#shiftReportId").value.trim()) showShiftReport(report);
    }
    catch (error) { $("#shiftReportResult").textContent = error.message; $("#shiftReportPrint").disabled = true; }
  });
}
function reportKey() {
  const type = $("#reportType").value;
  const date = $("#reportDate").value;
  return type === "monthly" ? $("#reportMonth").value : type === "weekly" && date ? weekStart(date) : date;
}
function showBusinessReports(reports, missingBranches, combined = null, resultNode = $("#reportResult"), printButton = $("#reportPrint")) {
  if (combined) reports = [combined, ...reports];
  const body = reports.map(report => `<article class="business-report">${reportPrintHeader(`تقرير ${({ daily: "يومي", weekly: "أسبوعي", monthly: "شهري" })[report.type]}`, report.branchName || branchLabel(report.branchId), `${report.periodStart} — ${report.periodEnd}`, report.generatedAt)}${reportNumbers(report.totals)}${report.attendance ? `<p>عدد سجلات الحضور: ${Number(report.attendance.checkedIn || 0)} — قد يتكرر نفس الموظف بين الأيام والورديات.</p>` : ""}${report.target ? `<p>هدف الفرع الشهري ${money(report.target.amount)} • المحقق ${money(report.target.actual)} • المتبقي ${money(report.target.remaining)} • الإنجاز ${report.target.percent}%</p>` : ""}${renderReportDetails(report)}${renderReportDays(report.days)}</article>`);
  resultNode.innerHTML = `${missingBranches.length ? `<p class="v7-report-warning">لا يوجد تقرير محفوظ: ${missingBranches.map(branchLabel).map(escapeHtml).join("، ")}</p>` : ""}${body.join("") || "لم يُنشأ هذا التقرير بعد."}`;
  printButton.disabled = !reports.length;
}
async function loadBusinessReport(button = $("#reportLoad")) {
  const periodKey = reportKey();
  if (!periodKey) return toast("حدد تاريخ التقرير", true);
  await withButtonBusy(button, async () => {
    try { const result = await getBusinessReport({ type: $("#reportType").value, branchId: $("#reportBranch").value, periodKey }); showBusinessReports(result.reports, result.missingBranches, result.combined);
      if (result.financialClosing) $("#reportResult").insertAdjacentHTML("afterbegin", result.financialClosing.status === "FINAL" ? '<p>الإقفال المالي المجمّع نهائي، ويشمل المصروفات المشتركة مرة واحدة.</p>' : '<p>الإقفال المالي المجمّع غير نهائي؛ يلزم إقفال طلخا والمشاية والمصروفات المشتركة. التجميع الحالي للفروع فقط.</p>');
    }
    catch (error) { $("#reportResult").textContent = error.message; $("#reportPrint").disabled = true; }
  });
}
async function loadCashierPeriodReport(button = $("#cashierReportLoad")) {
  if (!["manager","cashier"].includes(state.role) || !state.permissions.has("pos")) return;
  const type = $("#cashierReportType").value;
  const date = $("#cashierReportDate").value;
  const periodKey = type === "monthly" ? $("#cashierReportMonth").value : type === "weekly" && date ? weekStart(date) : date;
  if (!periodKey) return toast("حدد فترة التقرير", true);
  await withButtonBusy(button, async () => {
    try {
      const branchId = cashBranch();
      const owner = state.user?.uid;
      setReportExport("cashierReport");
      $("#cashierReportPrint").disabled = true;
      const result = await getBusinessReport({ type, branchId, periodKey });
      if (owner !== state.user?.uid || branchId !== cashBranch() || type !== $("#cashierReportType").value || date !== $("#cashierReportDate").value
          || (type === "monthly" && periodKey !== $("#cashierReportMonth").value)) return;
      showBusinessReports(result.reports, result.missingBranches, null, $("#cashierReportResult"), $("#cashierReportPrint"));
      setReportExport("cashierReport", result.reports.find(report => report.branchId === branchId), type);
    } catch (error) { $("#cashierReportResult").textContent = error.message; $("#cashierReportPrint").disabled = true; }
  });
}
function selectCashierReportTab(type) {
  if (type === "shift") { $(".v7-shift-panel")?.scrollIntoView({ behavior: "smooth", block: "start" }); return; }
  if (!["daily", "weekly", "monthly"].includes(type)) return;
  $("#cashierReportType").value = type;
  $("#cashierReportType").dispatchEvent(new Event("change"));
  $("#cashierReportsPanel")?.scrollIntoView({ behavior: "smooth", block: "start" });
}
let auditCursor = null, auditRequestVersion=0;
async function loadAuditEvents(cursor = "") {
  const version=++auditRequestVersion;
  if (state.role !== "admin") return;
  const params = { cursor, branchId: $("#auditBranch").value, actorUid: $("#auditActor").value.trim(), role: $("#auditRole").value, action: $("#auditAction").value.trim(), entityType: $("#auditEntity").value.trim(), date: $("#auditDate").value, limit: 50 };
  try {
    const result = await getAuditEvents(params);
    if(version!==auditRequestVersion || params.branchId!==$("#auditBranch").value)return;
    const cards = result.items.map(activityCard).join("");
    $("#auditResults").innerHTML = cursor ? $("#auditResults").innerHTML + cards : cards || '<p class="empty-state">لا توجد أحداث ضمن هذه الصفحة.</p>';
    auditCursor = result.nextCursor;
    $("#auditNext").hidden = !auditCursor;
  } catch (error) { toast(error.message || "تعذر تحميل سجل النشاط", true); }
}
async function submitOwnPassword(event) {
  event.preventDefault();
  if (!["admin", "manager", "cashier"].includes(state.role)) return;
  const form = event.currentTarget, data = new FormData(form);
  if (data.get("newPassword") !== data.get("confirmPassword")) return toast("تأكيد كلمة المرور لا يطابق الجديدة", true);
  await withButtonBusy(form.querySelector('[type="submit"]'), async () => {
    try { await changeOwnPassword(data.get("currentPassword"), data.get("newPassword")); form.reset(); form.closest("dialog")?.close(); toast("تم تغيير كلمة مرور حسابك"); }
    catch (error) { toast(error?.code === "auth/wrong-password" || error?.code === "auth/invalid-credential" ? "كلمة المرور الحالية غير صحيحة" : error?.code === "auth/weak-password" ? "اختر كلمة مرور أقوى" : "تعذر تغيير كلمة المرور؛ تحقق من البيانات ثم حاول مرة أخرى", true); }
  }).finally(()=>form.reset());
}

function syncDailyClosingScope() {
  const form = $("#dailyClosingForm");
  if (!form) return;
  const shared = state.role === "admin" && form.elements.branchId.value === "all";
  for (const name of ["actualCash", "reason"]) {
    const input = form.elements[name];
    input.disabled = shared;
    input.closest("label").hidden = shared;
  }
  form.elements.actualCash.required = !shared;
}
async function submitDailyClosing(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const data = Object.fromEntries(new FormData(form));
  const shared = data.branchId === "all";
  if (shared && state.role !== "admin") return toast("الإقفال المشترك للأدمن فقط", true);
  if (!confirm(shared ? `إقفال المصروفات المشتركة ليوم ${data.businessDate} بعد إقفال طلخا والمشاية؟ سيصبح التقرير المجمّع نهائيًا.` : `إغلاق يوم ${data.businessDate} للفرع؟ لن تُقبل حركات مالية جديدة على التاريخ.`)) return;
  try {
    const result = await closeBusinessDay({ ...data, actualCash: shared ? 0 : Number(data.actualCash), idempotencyKey: form.dataset.key ||= crypto.randomUUID() });
    const closing = result.closing || {};
    if (shared) $("#dailyClosingResult").innerHTML = `<h3>تم إقفال المصروفات المشتركة</h3><p>المصروفات المشتركة: ${money(closing.expenses)} • إجمالي المصروفات: ${money(closing.consolidated?.expenses)} • صافي الربح: ${money(closing.consolidated?.netProfit)}</p><p>التقرير المجمّع نهائي. لم يُنشأ درج أو وردية مشتركة.</p>`;
    else $("#dailyClosingResult").innerHTML = `<h3>تم إغلاق اليوم</h3><p>إجمالي البيع: ${money(closing.grossSales)} • الصافي: ${money(closing.netSales)} • المصروفات: ${money(closing.expenses)} • الاستردادات: ${money(closing.refunds)}</p><p>المتوقع: ${money(closing.expectedCash)} • الفعلي: ${money(closing.actualCash)} • الفرق: ${money(closing.variance)}</p>`;
    form.dataset.key = "";
    toast(shared ? "تم الإقفال المحاسبي المشترك" : "تم إغلاق يوم الفرع وتسجيل تقرير التسوية");
  } catch (error) { toast(error.message || "تعذر إغلاق اليوم", true); }
}

function renderRecentOperations() {
  const target = $("#recentBookings");
  if (!target) return;
  const query = $("#dashboardOperationSearch")?.value.trim().toLowerCase() || "";
  let canonicalQuery = ""; try { canonicalQuery = normalizePhone(query); } catch {}
  const filter = $("#dashboardOperationFilter")?.value || "all";
  const method = $("#dashboardPaymentMethodFilter")?.value || "all";
  const date = $("#dashboardDateFilter")?.value || "";
  const staffId = $("#dashboardStaffFilter")?.value || "all";
  const filtered = state.dashboard.bookings.filter(item => {
    if (filter === "receipts" && item.source !== "pos") return false;
    if (filter === "bookings" && item.source === "pos") return false;
    if (["paid", "unpaid"].includes(filter) && item.paymentStatus !== filter) return false;
    if (method !== "all" && item.paymentMethod !== method) return false;
    if (date && (item.bookingDate || String(item.createdAt || "").slice(0, 10)) !== date) return false;
    if (staffId !== "all" && item.staffId !== staffId && !(item.items || []).some(line => line.workerId === staffId)) return false;
    return !query || [item.code, item.customerName, item.phone, ...(item.serviceNamesAr || [])].some(value => String(value || "").toLowerCase().includes(query)) || Boolean(canonicalQuery && (() => { try { return normalizePhone(item.phone) === canonicalQuery; } catch { return false; } })());
  });
  const pageSize = Math.max(10, Math.min(50, Number($("#dashboardPageSize")?.value || 25)));
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  dashboardPage = Math.max(1, Math.min(pageCount, dashboardPage));
  const start = (dashboardPage - 1) * pageSize;
  const rows = filtered.slice(start, start + pageSize);
  target.innerHTML = rows.map(bookingRowMini).join("") || emptyRow(8);
  if ($("#dashboardRowsSummary")) $("#dashboardRowsSummary").textContent = filtered.length ? `عرض ${start + 1}–${Math.min(start + pageSize, filtered.length)} من ${filtered.length}` : "لا توجد نتائج";
  if ($("#dashboardPageLabel")) $("#dashboardPageLabel").textContent = `${dashboardPage} / ${pageCount}`;
  if ($("#dashboardPagePrev")) $("#dashboardPagePrev").disabled = dashboardPage <= 1;
  if ($("#dashboardPageNext")) $("#dashboardPageNext").disabled = dashboardPage >= pageCount;
}

function syncDashboardTargetBranchOptions() {
  const allowed = state.branchIds.length ? state.branchIds : ["talkha", "mashaya"];
  [$("#dashboardTargetBranch"), $("#desktopTargetBranch")].filter(Boolean).forEach(select => {
    const current = select.value;
    select.innerHTML = `${allowed.length > 1 ? '<option value="all">جميع الفروع</option>' : ""}${allowed.map(id => `<option value="${escapeAttr(id)}">${escapeHtml(branchLabel(id))}</option>`).join("")}`;
    select.value = [...select.options].some(option => option.value === current) ? current : allowed.length > 1 ? "all" : allowed[0];
  });
}

function renderMonthlyRevenueTarget(stats = {}) {
  syncDashboardTargetBranchOptions();
  const selectedDashboardBranch = $("#dashboardBranchFilter")?.value || "all";
  [$("#dashboardTargetBranch"), $("#desktopTargetBranch")].filter(Boolean).forEach(select => {
    if ([...select.options].some(option => option.value === selectedDashboardBranch)) select.value = selectedDashboardBranch;
  });
  const byBranch = stats.monthlyTargetByBranch && typeof stats.monthlyTargetByBranch === "object" ? stats.monthlyTargetByBranch : {};
  const combinedAchieved = Object.values(byBranch).reduce((sum, item) => sum + Math.max(0, Number(item?.achieved || 0)), 0);
  [{ select: $("#dashboardTargetBranch"), prefix: "dashboardMonthTarget" }, { select: $("#desktopTargetBranch"), prefix: "desktopMonthTarget" }].forEach(({ select, prefix }) => {
    if (!select) return;
    const selected = select.value || "all";
    const branchSummary = selected === "all" ? null : byBranch[selected];
    const monthlyTarget = Math.max(0, Number(selected === "all" ? stats.monthlyRevenueTarget : branchSummary?.target || 0));
    const monthAchieved = Math.max(0, Number(selected === "all" ? combinedAchieved : branchSummary?.achieved || 0));
    const summaryAvailable = selected === "all" || Boolean(branchSummary);
    const monthRemaining = monthlyTarget ? Math.max(0, monthlyTarget - monthAchieved) : 0;
    const targetPercent = monthlyTarget ? Math.min(100, Math.round(monthAchieved / monthlyTarget * 100)) : 0;
    $("#" + prefix + "Percent").textContent = summaryAvailable && monthlyTarget ? `${targetPercent}%` : "—";
    $("#" + prefix + "Progress").value = summaryAvailable ? targetPercent : 0;
    $("#" + prefix + "Progress").textContent = `${summaryAvailable ? targetPercent : 0}%`;
    $("#" + prefix + "Total").textContent = summaryAvailable && monthlyTarget ? money(monthlyTarget) : "غير محدد";
    $("#" + prefix + "Achieved").textContent = summaryAvailable ? money(monthAchieved) : "—";
    $("#" + prefix + "Remaining").textContent = summaryAvailable && monthlyTarget ? money(monthRemaining) : "—";
  });
}

function openBranchTargetEditor() {
  if (state.role !== "admin") return toast("تعديل الهدف متاح للمدير فقط", true);
  const form = $("#branchTargetForm");
  const selected = $("#dashboardBranchFilter")?.value;
  form.elements.branchId.value = selected && selected !== "all" ? selected : "talkha";
  form.elements.month.value = state.dashboard.stats?.targetMonth || cairoDateKey().slice(0, 7);
  form.elements.targetAmount.value = state.dashboard.stats?.monthlyTargetByBranch?.[form.elements.branchId.value]?.target ?? 0;
  $("#branchTargetDialog").showModal();
}

async function submitBranchTarget(event) {
  event.preventDefault();
  if (state.role !== "admin") return toast("تعديل الهدف متاح للمدير فقط", true);
  const form = event.currentTarget;
  const branchId = form.elements.branchId.value;
  const month = form.elements.month.value;
  const targetAmount = Number(form.elements.targetAmount.value);
  if (!["talkha", "mashaya"].includes(branchId) || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || !Number.isFinite(targetAmount) || targetAmount < 0) return toast("بيانات الهدف غير صحيحة", true);
  const button = form.querySelector('[type="submit"]');
  button.disabled = true;
  try {
    await setBranchMonthlyTarget({ branchId, month, targetAmount });
    $("#branchTargetDialog").close();
    await loadDashboard();
    toast("تم حفظ هدف الفرع لهذا الشهر");
  } catch (error) { toast(error.message || "تعذر حفظ الهدف", true); }
  finally { button.disabled = false; }
}

async function loadCashierGoals() {
  if (!["manager","cashier"].includes(state.role) || !state.permissions.has("dashboard")) return;
  const panel = $("#cashierShiftTargets");
  panel.hidden = false;
  const branchId = state.branchIds[0];
  const list = $("#cashierShiftTargetsList");
  list.innerHTML = '<p class="empty-state">جارٍ تحميل أهداف الخدمات…</p>';
  try {
    const result = await getServiceTargetsDashboard(cairoDateKey().slice(0, 7), branchId);
    const targets = result.targets || [];
    const completed = targets.filter(item => Number(item.targetCount) > 0 && Number(item.achievedCount) >= Number(item.targetCount)).length;
    list.innerHTML = `<div class="cashier-target-summary">${[["الأهداف النشطة", targets.length], ["المكتملة", completed], ["جاري التنفيذ", targets.length - completed]].map(([label, value]) => `<article class="metric-card"><span>${label}</span><strong>${value}</strong></article>`).join("")}</div>` + (targets.map(item => `<article class="cashier-target-row"><b>${escapeHtml(item.nameAr || item.itemId)}</b><span>${Number(item.achievedCount || 0)} / ${Number(item.targetCount || 0)}</span><progress value="${Number(item.progressPercent || 0)}" max="100"></progress></article>`).join("") || '<p class="empty-state">لا توجد أهداف خدمات محددة لهذا الفرع.</p>');
  } catch (error) { list.innerHTML = `<p class="empty-state">${escapeHtml(error.message || "تعذر تحميل الأهداف")}</p>`; }
}

async function openCashierTargets() { await showSection("cashierGoals"); }

function renderDashboard() {
  const s = state.dashboard.stats || {};
  if (state.role === "admin") {
    const branch = $("#dashboardBranchFilter").value;
    $("#ownerBranchLabel").textContent = branchLabel(branch);
    $("#ownerMonthTitle").textContent = `أداؤك خلال ${new Intl.DateTimeFormat("ar-EG", { month: "long", year: "numeric", timeZone: "Africa/Cairo" }).format(new Date())}`;
    $("#ownerMonthRevenue").textContent = money(s.monthRevenue);
    $("#ownerMonthTransactions").textContent = s.ownerMonthTransactions == null ? "—" : String(s.ownerMonthTransactions);
    $("#ownerMonthAverage").textContent = s.ownerMonthTransactions ? money(Number(s.monthRevenue || 0) / s.ownerMonthTransactions) : "—";
    $("#ownerMonthCustomers").textContent = s.ownerNewCustomers == null ? "—" : String(s.ownerNewCustomers);
    const target = Number(s.monthlyRevenueTarget || 0);
    const progress = target > 0 ? Math.min(100, Math.round(Number(s.monthRevenue || 0) / target * 100)) : 0;
    $("#ownerTargetProgress").textContent = target ? `${progress}%` : "غير محدد";
    $("#ownerTargetBar").value = progress;
    $("#ownerTargetDetail").textContent = target ? `${money(s.monthRevenue)} من ${money(target)} · المتبقي ${money(Math.max(0, target - Number(s.monthRevenue || 0)))}` : "لم يحدد هدف لهذه الفترة";
    renderOwnerMobileLists();
  }
  $("#dashboardDataError").hidden = true;
  $("#statTodayRevenue").textContent = s.todayRevenue == null ? "—" : money(s.todayRevenue);
  $("#statTodayBookings").textContent = String(s.todayBookings ?? "—");
  $("#statCompletedToday").textContent = String(s.completedToday ?? "—");
  $("#statUpcomingBookings").textContent = String(s.upcomingBookings ?? "—");
  const todayKey = cairoDateKey();
  const todayItems = state.dashboard.bookings.filter(item => item.dateKey === todayKey || item.bookingDate === todayKey);
  const todayReceipts = todayItems.filter(item => item.source === "pos");
  const todayCash = todayReceipts.filter(item => item.paymentStatus === "paid" && (item.paymentMethod || "cash") === "cash").reduce((sum, item) => sum + Number(item.total || 0), 0);
  $("#statTodayReceipts").textContent = s.ordersToday ?? todayReceipts.length;
  $("#statTodayCash").textContent = money(s.cashSalesToday ?? todayCash);
  $("#statUnpaid").textContent = s.unpaidCount ?? "—";
  const paidToday = todayItems.filter(item => item.paymentStatus === "paid");
  const receiptCount = Number(s.ordersToday ?? todayReceipts.length);
  const averageTicket = receiptCount ? Number(s.todayRevenue || 0) / receiptCount : paidToday.length ? paidToday.reduce((sum, item) => sum + Number(item.total || 0), 0) / paidToday.length : 0;
  $("#statAverageTicket").textContent = money(averageTicket);
  $("#statTodayExpenses").textContent = money(s.todayExpenses);
  $("#statTodayNet").textContent = money(Number(s.todayRevenue || 0) - Number(s.todayExpenses || 0));
  if ($("#posTodayRevenue")) $("#posTodayRevenue").textContent = s.todayRevenue == null ? "—" : money(s.todayRevenue);
  if ($("#posTodayOrders")) $("#posTodayOrders").textContent = String(s.ledgerTransactions ?? s.ordersToday ?? "—");
  if ($("#posTodayCash")) $("#posTodayCash").textContent = state.cash.state?.status === "OPEN" && state.cash.shift?.status === "OPEN" ? money(state.cash.shift.expectedCash) : "—";
  if ($("#posTodayUnpaid")) $("#posTodayUnpaid").textContent = String(s.unpaidCount ?? "—");
  $("#posTodayCard").textContent = "—"; // A bounded booking snapshot is not the full ledger.
  $("#posTodayTransfer").textContent = "—";
  $("#posTodayWithdrawals").textContent = "—";
  $("#posTodayOutgoings").textContent = "—"; // The cashier snapshot has no combined expenses and advances metric.
  renderShiftKpis();
  renderMonthlyRevenueTarget(s);
  $("#revenueToday").textContent = money(s.todayRevenue);
  $("#revenueMonth").textContent = money(s.monthRevenue);
  $("#revenueTotal").textContent = money(s.totalRevenue);
  $("#revenueLast").textContent = money(s.lastCollected);
  renderBranchFilters();
  renderRecentOperations();
  renderDashboardUpcoming();
  renderBookings();
  renderPosReceipts();
  renderCashierTransactions();
  renderRevenue();
  renderAdminAlerts();
}

function renderOwnerMobileLists() {
  // Dashboard's bounded recent rows are deliberately excluded from mobile history.
}

let ownerHistoryVersion = 0;
const ownerHistory = { sales: { items: [], cursor: null }, expenses: { items: [], cursor: null } };
function ownerHistoryOptions(kind) {
  const form = kind === "sales" ? $("#ownerSalesFilters") : $("#ownerExpenseFilters");
  return { kind, branchId: $("#dashboardBranchFilter").value, ...Object.fromEntries(new FormData(form).entries()) };
}
async function loadOwnerHistory(kind, more = false) {
  if (state.role !== "admin" || !adminMobileViewport.matches) return;
  const version = ++ownerHistoryVersion;
  const existing = ownerHistory[kind];
  const options = ownerHistoryOptions(kind);
  const target = kind === "sales" ? $("#ownerSalesCards") : $("#ownerExpenseCards");
  if (!more) target.textContent = "جارٍ تحميل النتائج…";
  try {
    const result = await getOwnerMobileHistory({ ...options, ...(more ? { cursor: existing.cursor } : {}) });
    if (version !== ownerHistoryVersion || state.section !== (kind === "sales" ? "revenue" : "expenses") || options.branchId !== $("#dashboardBranchFilter").value) return;
    ownerHistory[kind] = { items: more ? [...existing.items, ...result.items] : result.items, cursor: result.nextCursor };
    if (kind === "sales") {
      $("#ownerSalesTotal").textContent = money(result.totals.amount);
      $("#ownerSalesCount").textContent = `${result.totals.count} عملية في نطاق الفلتر`;
      target.innerHTML = ownerHistory.sales.items.map(item => `<button type="button" data-owner-sale-detail="${escapeAttr(item.id)}" class="owner-list-card"><b>${escapeHtml(item.bookingCode || item.id)}<small>${escapeHtml(item.customerName || "عميل غير مسجل")}</small></b><strong>${money(item.amount)}</strong><small>${escapeHtml(branchLabel(item.branchId))} • ${escapeHtml(paymentMethod(item.paymentMethod))} • ${escapeHtml(item.type === "refund" ? "استرداد" : "دفع")} • ${escapeHtml(item.dateKey || "")}</small></button>`).join("") || '<p class="empty-state">لا توجد معاملات.</p>';
      $("#ownerSalesMore").hidden = !result.nextCursor;
      ownerSalesPreview?.update(JSON.stringify(options),{hasMore:Boolean(result.nextCursor)});
    } else {
      $("#ownerExpenseTotal").textContent = money(result.totals.amount);
      $("#ownerExpenseCount").textContent = `${result.totals.count} مصروف في نطاق الفلتر`;
      target.innerHTML = ownerHistory.expenses.items.map(item => `<article class="owner-list-card"><b>${escapeHtml(item.category || "مصروف")}</b><strong>${money(item.amount)}</strong><small>${escapeHtml(branchLabel(item.branchId))} • ${escapeHtml(item.dateKey)} • ${escapeHtml(item.description || "")}</small></article>`).join("") || '<p class="empty-state">لا توجد مصروفات.</p>';
      $("#ownerExpenseMore").hidden = !result.nextCursor;
      const chart = $("#ownerExpenseChart");
      const categories = Object.entries(result.categoryTotals || {}).filter(([, row]) => row.count);
      const categoryGrandTotal = categories.reduce((total, [, row]) => total + Number(row.amount || 0), 0);
      chart.innerHTML = categories.map(([name, row]) => `<div><span>${escapeHtml(name)}</span><meter min="0" max="${Math.max(1, categoryGrandTotal)}" value="${Math.max(0, row.amount)}"></meter><b>${money(row.amount)}</b></div>`).join("") || '<p class="empty-state">لا توجد بيانات للتحليل.</p>';
    }
  } catch (error) { if (version === ownerHistoryVersion) target.textContent = error.message || "تعذر تحميل السجل. أعد المحاولة."; }
}

function renderMobileContent() {
  if (state.section !== "mobileContent") return;
  const type = $("#mobileContentType").value, status = $("#mobileContentStatus").value;
  const branch = $("#dashboardBranchFilter").value;
  const rows = [...(state.collections.get("content") || []).filter(row => canManageContent(row.type)).map(row => ({ ...row, collection: "content" })),
    ...(canManageContent("offer") ? (state.collections.get("offers") || []).map(row => ({ ...row, type: "offer", collection: "offers" })) : [])]
    .filter(row => (type === "all" || row.type === type) && (status === "all" || (status === "published") === (row.active !== false)) && (branch === "all" || row.branchIds?.includes(branch)));
  $("#mobileContentCards").innerHTML = rows.map(row => `<article class="mobile-content-card"><div class="entity-media">${row.imageUrl ? `<img src="${escapeAttr(safeMediaUrl(row.imageUrl))}" alt="" loading="lazy" decoding="async">` : "▧"}</div><div><small>${escapeHtml(row.type)} • ${escapeHtml(branchScopeLabel(row.branchIds))}</small><h3>${escapeHtml(row.titleAr || row.nameAr || "بدون عنوان")}</h3><p>${row.active === false ? "مسودة / مخفي" : "منشور"} • ${escapeHtml(dateTime(row.updatedAt || row.createdAt))}</p></div><footer><button data-content-preview="${row.collection}:${escapeAttr(row.id)}">معاينة</button><button data-edit-collection="${row.collection}" data-edit-id="${escapeAttr(row.id)}">تعديل</button><button data-toggle-collection="${row.collection}" data-toggle-id="${escapeAttr(row.id)}">${row.active === false ? "نشر" : "إخفاء"}</button><button data-delete-collection="${row.collection}" data-delete-id="${escapeAttr(row.id)}">حذف</button></footer></article>`).join("") || '<p class="empty-state">لا يوجد محتوى لهذا الفرع والنوع.</p>';
  $("#mobileContentMore").hidden = !(state.collectionCursors.get("content") || state.collectionCursors.get("offers"));
}

function renderDashboardUpcoming() {
  const target = $("#dashboardUpcomingList");
  if (!target) return;
  const nowKey = cairoDateKey();
  const nowTime = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Cairo", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date());
  const items = (state.dashboard.bookings || []).filter(item => item.source !== "pos" && ["pending", "confirmed", "arrived"].includes(item.status) && item.bookingDate && (item.bookingDate > nowKey || (item.bookingDate === nowKey && String(item.bookingTime || "") >= nowTime))).sort((a, b) => String(a.bookingDate).localeCompare(String(b.bookingDate)) || String(a.bookingTime).localeCompare(String(b.bookingTime))).slice(0, 5);
  target.innerHTML = items.map(item => `<div class="dashboard-upcoming-item"><time><b>${escapeHtml(formatBookingTime(item.bookingTime || "—"))}</b><small>${escapeHtml(formatBookingDate(item.bookingDate))}</small></time><div><b>${escapeHtml(item.customerName || "عميل")}</b><small>${escapeHtml((item.serviceNamesAr || []).join(" + ") || "خدمة")}</small><small>${escapeHtml(item.staffNameAr || "لم يحدد عامل")}${$("#dashboardBranchFilter").value === "all" && item.branchId ? ` · ${escapeHtml(branchLabel(item.branchId))}` : ""}</small></div><span class="status-pill" data-status="${escapeAttr(item.status)}">${escapeHtml(statusLabel(item.status))}</span></div>`).join("") || '<p class="empty-state">لا توجد حجوزات قادمة ضمن أحدث السجلات المحمّلة.</p>';
}

function bookingRowMini(item) {
  return `<tr><td><b>${escapeHtml(item.code)}</b></td><td><span class="branch-pill">${escapeHtml(item.branchNameAr || branchLabel(item.branchId))}</span></td><td>${escapeHtml(item.customerName)}<br><small>${escapeHtml(item.phone)}</small></td><td>${escapeHtml((item.serviceNamesAr || []).join(" + "))}<br><small>${money(item.total)}</small></td><td>${escapeHtml(item.staffNameAr)}</td><td>${escapeHtml(item.bookingDate ? formatBookingDate(item.bookingDate) : "طلب منتجات")}<br><small>${escapeHtml(formatBookingTime(item.bookingTime || ""))}</small></td><td><span class="status-pill" data-status="${escapeAttr(item.status)}">${statusLabel(item.status)}</span></td><td>${paymentLabel(item.paymentStatus)}</td></tr>`;
}

function receiptActionButtons(id, printLabel = "طباعة الإيصال", includeDetails = true, includeReprint = true, includeWhatsapp = true) {
  const safeId = escapeAttr(id);
  return `${includeDetails ? `<button class="receipt-action receipt-details" data-open-receipt="${safeId}">تفاصيل</button>` : ""}<button class="receipt-action receipt-print" data-print-booking="${safeId}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9V3h12v6M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2M6 14h12v7H6z"/></svg>${escapeHtml(printLabel)}</button>${includeDetails || !includeReprint ? "" : `<button type="button" class="receipt-action" data-reprint-booking="${safeId}">إعادة طباعة الإيصال</button>`}${includeWhatsapp ? `<button class="receipt-action receipt-whatsapp" data-whatsapp-receipt="${safeId}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11.8a8 8 0 0 1-11.9 7L4 20l1.2-4A8 8 0 1 1 20 11.8Z"/><path d="M9 8c.5 3 2 4.5 5 5l1-1 2 1"/></svg>إرسال واتساب</button>` : ""}`;
}

function canRefundBooking(item) { return item.paymentStatus === "paid" && Boolean(item.paymentMethod) && (state.role === "admin" || state.permissions.has("revenue") || state.permissions.has("refundTransactions")); }

function receiptDrawerOperations(item) {
  const id = escapeAttr(item.id);
  const action = (name, label) => `<button type="button" class="small-button" data-booking-action="${name}" data-booking-id="${id}" data-expected-total="${Number(item.total)}" data-expected-revision="${Number(item.orderRevision||0)}">${label}</button>`;
  if (item.source === "pos") {
    return canRefundBooking(item) ? action("refund", "استرداد") : item.paymentStatus === "unpaid" && item.orderState !== "VOIDED" && state.permissions.has("revenue") ? action("markPaid", "إكمال وتحصيل") + action("void", "إلغاء الشيك") : item.paymentStatus === "paid" && state.role === "cashier" ? '<small>الاسترداد يتطلب مديرًا أو صلاحية استرداد.</small>' : "";
  }
  if (!state.permissions.has("bookings")) return "";
  const states = { pending: [["confirmed", "تأكيد"], ["rejected", "رفض"], ["cancelled", "إلغاء"]], confirmed: [["arrived", "وصل للفرع"], ["no_show", "لم يحضر"], ["cancelled", "إلغاء"]], arrived: [["no_show", "لم يحضر"]] };
  const actions = (states[item.status] || []).map(([name, label]) => action(name, label)).join("");
  const reschedule = ["pending", "confirmed"].includes(item.status) ? `<button type="button" class="small-button" data-reschedule-booking="${id}">إعادة جدولة</button>` : "";
  const pos = states[item.status] && state.permissions.has("pos") ? `<button type="button" class="small-button primary" data-booking-pos="${id}">فتح الفاتورة</button>` : "";
  const checkout = states[item.status] && state.permissions.has("pos") ? action(item.paymentStatus === "paid" ? "completed" : "checkout", item.paymentStatus === "paid" ? "إكمال الحجز" : "تحصيل وإكمال") : "";
  const refund = canRefundBooking(item) ? action("refund", "استرداد") : item.paymentStatus === "paid" && state.role === "cashier" ? '<small>الاسترداد يتطلب مديرًا أو صلاحية استرداد.</small>' : "";
  return actions + reschedule + pos + checkout + refund;
}

function findWorkspaceBooking(id) {
  if(state.section!=="calendar")return null;
  if(bookingWorkspace.isHistory())return bookingWorkspace.find(id);
  const branch=$("#calendarBranchFilter")?.value || "all";
  return state.calendar.bookings.find(row=>row.id===id&&(branch==="all"||row.branchId===branch));
}

function openReceiptDrawer(id) {
  const item = ((state.section==="calendar"&&findWorkspaceBooking(id))||state.receiptLookup?.get(id)||state.dashboard.bookings.find(value => value.id === id));
  if (!item) return toast("تعذر العثور على الشيك", true);
  $("#receiptDrawerTitle").textContent = `${item.source === "pos" ? "شيك" : "حجز"} ${item.code || item.receiptNumber || item.id}`;
  const lines = item.items || [];
  $("#receiptDrawerBody").innerHTML = `<h3 class="receipt-section-title">ملخص العملية</h3><section class="receipt-drawer-summary"><div><span>رقم العملية</span><b>${escapeHtml(item.receiptNumber || item.code || item.id)}</b><small>${escapeHtml(item.source==="pos"?dateTime(item.createdAt || item.bookingDate):formatBookingCreatedAt(item.createdAt))}</small></div><div><span>العميل</span><b>${escapeHtml(item.customerName || "عميل نقدي")}</b><small>${escapeHtml(item.phone || "لا يوجد رقم")}</small></div><div><span>الفرع</span><b>${escapeHtml(branchLabel(item.branchId))}</b><small>${escapeHtml(item.source==="pos"?formatBookingDate(item.bookingDate || String(item.createdAt || "").slice(0,10)):formatBookingDate(item.bookingDate))} ${escapeHtml(item.source==="pos"?formatBookingTime(item.bookingTime || ""):formatBookingTime(item.bookingTime))}</small>${item.source!=="pos"?`<small>${escapeHtml(item.staffNameAr||"بدون عامل")}${Number(item.duration)>0?` · ${Number(item.duration)} دقيقة`:""}</small>`:""}</div><div><span>الحالة</span><b>${escapeHtml(statusLabel(item.status))}</b><small>${escapeHtml(paymentLabel(item.paymentStatus))} • ${escapeHtml(paymentMethod(item.paymentMethod))}${item.serviceStatus==='READY_FOR_CHECKOUT'?' • تمت الخدمة — جاهز للتحصيل':item.serviceStatus==='IN_PROGRESS'?' • الخدمة جارية':''}</small></div><div><span>الإجمالي</span><b>${money(item.total)}</b><small>الخصم ${money(item.discountAmount)}</small></div></section><section class="receipt-drawer-lines" aria-label="بنود العملية"><h3 class="receipt-section-title">الخدمات والبنود</h3>${lines.map(line => `<article><div><b>${escapeHtml(line.nameAr || "بند")}</b><small>${escapeHtml(line.workerNameAr || item.staffNameAr || "بدون عامل")} • الكمية ${Number(line.qty || 1)}</small></div><strong>${money(line.lineTotal ?? Number(line.price || 0) * Number(line.qty || 1))}</strong></article>`).join("") || '<p>تفاصيل البنود غير متاحة لهذا السجل القديم.</p>'}</section>${item.source!=="pos"&&item.customer?.note?`<section class="receipt-drawer-lines"><h3 class="receipt-section-title">ملاحظات الحجز</h3><p>${escapeHtml(item.customer.note)}</p></section>`:""}<footer class="receipt-drawer-actions"><h3 class="receipt-section-title">إجراءات العملية</h3>${item.source === "pos" && item.paymentStatus === "unpaid" && state.permissions.has("revenue") ? `<label>طريقة الدفع<select data-payment-method="${escapeAttr(item.id)}"><option value="cash">نقدي</option><option value="card">بطاقة</option><option value="vodafone_cash">فودافون كاش</option><option value="instapay">إنستاباي</option><option value="other">أخرى</option></select></label>` : ""}${receiptDrawerOperations(item)}${receiptActionButtons(item.id, "طباعة الإيصال", false)}</footer>`;
  decorateReceiptActions($("#receiptDrawer .receipt-drawer-actions"));
  if (!$("#receiptDrawer").open) $("#receiptDrawer").showModal();
}

function branchLabel(id) { return ({ talkha: "فرع طلخا", mashaya: "فرع المشاية", all: "كل الفروع" })[id] || id || "فرع طلخا"; }

function staffOperationalLabel(worker, branchId) {
  if (!availableAtBranch(worker, branchId) || worker.active === false || worker.available === false) return "غير متاح";
  const next = [...(state.dashboard.bookings || []), ...(state.calendar.bookings || [])]
    .filter(item => item.branchId === branchId && item.staffId === worker.id && item.bookingDate === cairoDateKey() && ["confirmed", "arrived"].includes(item.status) && item.bookingTime)
    .sort((a, b) => String(a.bookingTime).localeCompare(String(b.bookingTime)))[0];
  return next ? `حجز اليوم ${next.bookingTime}` : "متاح حسب الجدول";
}

function renderBranchFilters() {
  const allowedBranches = state.branchIds.length ? state.branchIds : ["talkha", "mashaya"];
  const branches = new Map(allowedBranches.map(id => [id, branchLabel(id)]));
  state.dashboard.bookings.forEach(item => branches.set(item.branchId || "talkha", item.branchNameAr || branchLabel(item.branchId)));
  [["#bookingBranchFilter", "كل الفروع"], ["#revenueBranch", "كل الفروع"], ["#dashboardBranchFilter", "كل الفروع"], ["#headerBranchFilter", "كل الفروع"]].forEach(([selector, allLabel]) => {
    const select = $(selector);
    if (!select) return;
    const current = select.value;
    select.innerHTML = `<option value="all">${allLabel}</option>` + [...branches].map(([id, name]) => `<option value="${escapeAttr(id)}">${escapeHtml(name)}</option>`).join("");
    select.value = branches.has(current) ? current : ["manager","cashier"].includes(state.role) && allowedBranches.length === 1 ? allowedBranches[0] : "all";
  });
  if ($("#headerBranchFilter") && $("#dashboardBranchFilter")) $("#headerBranchFilter").value = $("#dashboardBranchFilter").value;
  const staffFilter = $("#dashboardStaffFilter");
  if (staffFilter) {
    const current = staffFilter.value;
    const workers = new Map();
    state.dashboard.bookings.forEach(item => {
      if (item.staffId && item.staffId !== "none") workers.set(item.staffId, item.staffNameAr || item.staffId);
      (item.items || []).forEach(line => { if (line.workerId && line.workerId !== "none") workers.set(line.workerId, line.workerNameAr || line.workerId); });
    });
    staffFilter.innerHTML = '<option value="all">كل العاملين</option>' + [...workers].map(([id, name]) => `<option value="${escapeAttr(id)}">${escapeHtml(name)}</option>`).join("");
    staffFilter.value = workers.has(current) ? current : "all";
  }
}

function renderBookings() {
  const query = $("#bookingSearch").value.trim().toLowerCase();
  let canonicalQuery = ""; try { canonicalQuery = normalizePhone(query); } catch {}
  const filter = $("#bookingStatusFilter").value;
  const branchFilter = $("#bookingBranchFilter").value;
  const paymentFilter = $("#bookingPaymentFilter")?.value || "all";
  const activeStatuses = new Set(["pending", "confirmed", "arrived"]);
  const dateFilter = $("#bookingDateFilter")?.value || "";
  const sourceBookings = state.dashboard.bookings.filter(item => item.source !== "pos" && (branchFilter === "all" || item.branchId === branchFilter) && (!dateFilter || (item.bookingDate || item.dateKey) === dateFilter));
  const counts = { all: sourceBookings.length, confirmed: 0, completed: 0, cancelled: 0, no_show: 0, arrived: 0 };
  sourceBookings.forEach(item => { if (item.status in counts) counts[item.status] += 1; });
  const summary = $("#bookingListSummary");
  if (summary) summary.innerHTML = [["عدد الحجوزات", counts.all], ["مؤكدة", counts.confirmed], ["اكتملت", counts.completed], ["ملغاة", counts.cancelled], ["لم تحضر", counts.no_show], ["في الفرع الآن", counts.arrived], ["في الخدمة الآن", "—"]].map(([label, number], index) => `<article class="metric-card ${index === 0 ? "primary-metric" : ""}"><span>${label}</span><strong>${number}</strong><span class="ux-booking-kpi-icon">${bookingActionIcon(["reschedule","confirmed","confirmed","rejected","rejected","reschedule","reschedule"][index])}</span></article>`).join("");
  const bookings = sourceBookings.filter(item => (filter === "all" || (filter === "active" ? activeStatuses.has(item.status) : item.status === filter)) && (paymentFilter === "all" || item.paymentStatus === paymentFilter) && (!query || [item.id, item.code, item.customerName, item.phone, item.branchNameAr].some(value => String(value || "").toLowerCase().includes(query)) || (canonicalQuery && whatsappPhone(item.phone) === `2${canonicalQuery}`)));
  $("#bookingsTable").innerHTML = bookings.map(item => {
    const branchName = item.branchNameAr || branchLabel(item.branchId);
    const terminal = ["completed", "no_show", "rejected", "cancelled"].includes(item.status);
    const canCheckout = state.permissions.has("pos") || state.permissions.has("revenue");
    const canRefund = canRefundBooking(item);
    const canAssignWorker = !terminal && !item.productOnly && ["pending", "confirmed"].includes(item.status) && (state.permissions.has("bookings") || state.role === "admin");
    const workerAlert = renderWorkerNotificationIndicators(item,{canNotify:!terminal&&(state.permissions.has('tasks')||state.permissions.has('bookings')||state.role==='admin'),escape:escapeAttr});
    const checkout = !terminal && canCheckout ? `<button class="pay booking-checkout" data-expected-total="${Number(item.total)}" data-expected-revision="${Number(item.orderRevision||0)}" data-booking-action="${item.paymentStatus === "paid" ? "completed" : "checkout"}" data-booking-id="${escapeAttr(item.id)}">${item.paymentStatus === "paid" ? "إكمال وإخفاء" : "تحصيل وإكمال"}</button>` : "";
    const stateActions = item.status === "pending" ? `<button data-booking-action="confirmed" data-booking-id="${escapeAttr(item.id)}">تأكيد</button><button data-booking-action="rejected" data-booking-id="${escapeAttr(item.id)}">رفض</button><button data-booking-action="cancelled" data-booking-id="${escapeAttr(item.id)}">إلغاء</button>` : item.status === "confirmed" ? `<button data-booking-action="arrived" data-booking-id="${escapeAttr(item.id)}">وصل</button><button data-booking-action="no_show" data-booking-id="${escapeAttr(item.id)}">عدم حضور</button><button data-booking-action="cancelled" data-booking-id="${escapeAttr(item.id)}">إلغاء</button>` : item.status === "arrived" ? `<button data-booking-action="no_show" data-booking-id="${escapeAttr(item.id)}">عدم حضور</button>` : "";
    return `<tr role="row" data-booking-row="${escapeAttr(item.code)}"><td role="cell" class="booking-data-cell"><span class="booking-mobile-label" aria-hidden="true">الكود</span><b>${escapeHtml(item.code)}</b><br><small>${escapeHtml(formatBookingCreatedAt(item.createdAt))}</small></td><td role="cell" class="booking-data-cell"><span class="booking-mobile-label" aria-hidden="true">الفرع</span><span class="branch-pill">${escapeHtml(branchName)}</span></td><td role="cell" class="booking-data-cell"><span class="booking-mobile-label" aria-hidden="true">العميل</span>${escapeHtml(item.customerName)}<br><small>${escapeHtml(item.phone)}</small><br><small>${item.partySize || 1} فرد</small></td><td role="cell" class="booking-data-cell"><span class="booking-mobile-label" aria-hidden="true">الخدمات والإجمالي</span><ul class="booking-row-services">${(item.serviceNamesAr || []).map(name => `<li>${escapeHtml(name)}</li>`).join("")}</ul><strong>${money(item.total)}</strong></td><td role="cell" class="booking-data-cell"><span class="booking-mobile-label" aria-hidden="true">العامل</span><span class="booking-worker-name">${escapeHtml(item.staffNameAr)}</span>${workerAlert}${item.staffPreference==="any"?'<small class="booking-no-preference">العميل لم يحدد عاملًا</small>':''}${canAssignWorker?`<button class="booking-assignment-open" type="button" data-open-booking-assignment="${escapeAttr(item.id)}" aria-label="تعيين أو تغيير العامل للحجز ${escapeAttr(item.code)}" title="تعيين أو تغيير العامل"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><circle cx="9" cy="8" r="4"/><path d="M2 21a7 7 0 0 1 14 0M17 8h5m-2.5-2.5L22 8l-2.5 2.5"/></svg><span>تعيين</span></button>`:''}</td><td role="cell" class="booking-data-cell"><span class="booking-mobile-label" aria-hidden="true">الموعد</span>${escapeHtml(item.bookingDate ? formatBookingDate(item.bookingDate) : "طلب منتجات")}<br>${escapeHtml(item.bookingTime ? formatBookingTime(item.bookingTime) : "")}</td><td role="cell" class="booking-data-cell"><span class="booking-mobile-label" aria-hidden="true">الحالة</span><span class="status-pill">${statusLabel(item.status)}</span></td><td role="cell" class="booking-data-cell"><span class="booking-mobile-label" aria-hidden="true">الدفع</span><div class="payment-controls"><b>${paymentLabel(item.paymentStatus)}</b>${!terminal ? `<select data-payment-method="${escapeAttr(item.id)}"><option value="cash">نقدي</option><option value="card">بطاقة</option><option value="vodafone_cash">فودافون كاش</option><option value="instapay">إنستاباي</option><option value="other">أخرى</option></select>` : ""}<div class="row-actions">${checkout}${canRefund ? `<button class="refund" data-booking-action="refund" data-booking-id="${escapeAttr(item.id)}">استرداد</button>` : ""}</div></div></td><td role="cell" class="booking-data-cell"><span class="booking-mobile-label" aria-hidden="true">الإجراءات</span><div class="booking-primary-actions"><button type="button" data-open-receipt="${escapeAttr(item.id)}">تفاصيل الحجز</button>${item.status === "pending" ? `<div class="booking-quick-icons"><button type="button" data-booking-action="confirmed" data-booking-id="${escapeAttr(item.id)}">تأكيد</button><button type="button" data-booking-action="rejected" data-booking-id="${escapeAttr(item.id)}">رفض</button></div>` : ""}<details class="booking-row-menu"><summary>المزيد من الإجراءات</summary><div class="booking-menu-body"><div class="booking-quick-icons"><button type="button" data-whatsapp-receipt="${escapeAttr(item.id)}">إرسال واتساب</button>${["pending","confirmed"].includes(item.status)?`<button type="button" data-reschedule-booking="${escapeAttr(item.id)}">إعادة جدولة</button>`:""}</div>${!terminal && canCheckout ? `<button data-booking-pos="${escapeAttr(item.id)}">فتح في نقطة البيع</button>` : ""}${receiptActionButtons(item.id,"طباعة الإيصال",false,false,false)}${item.status === "pending" ? stateActions.replace(/<button[^>]*data-booking-action="(?:confirmed|rejected)"[^>]*>[^<]*<\/button>/g, "") : stateActions}${state.role === "admin" && item.paymentStatus !== "paid" && item.source !== "pos" ? `<button class="delete" data-secure-delete-booking="${escapeAttr(item.id)}" data-secure-delete-label="الحجز ${escapeAttr(item.code)} للعميل ${escapeAttr(item.customerName)}">حذف نهائي</button>` : ""}</div></details></div></td></tr>`;
  }).join("") || '<tr role="row" class="booking-reference-empty"><td role="cell" colspan="9"><span aria-hidden="true">•••</span><strong>لا توجد بيانات</strong><small>لم يتم العثور على أي حجوزات</small></td></tr>';
}

function renderPosReceipts() {
  const target = $("#posReceipts");
  if (!target) return;
  const query = $("#posReceiptSearch")?.value.trim().toLowerCase() || "";
  const receipts = state.dashboard.bookings.filter(item => item.source === "pos" && (!query || [item.code, item.customerName, item.phone, ...(item.serviceNamesAr || [])].some(value => String(value || "").toLowerCase().includes(query)))).slice(0, 30);
  target.innerHTML = receipts.map(item => `<tr><td><b>${escapeHtml(item.receiptNumber || item.code || item.id)}</b><br><small>${escapeHtml(item.createdAt || "")}</small></td><td>${escapeHtml(item.customerName || "عميل نقدي")}<br><small>${escapeHtml(item.phone || "")}</small></td><td>${escapeHtml((item.serviceNamesAr || []).join(" + "))}</td><td>${escapeHtml(item.staffNameAr || "—")}</td><td><b>${money(item.total)}</b></td><td>${paymentLabel(item.paymentStatus)}</td><td><div class="row-actions">${receiptActionButtons(item.id, "طباعة الإيصال")}${item.paymentStatus === "unpaid" && (state.permissions.has("revenue") || state.role === "admin") ? `<button class="delete" data-booking-action="void" data-booking-id="${escapeAttr(item.id)}">إلغاء الشيك</button>` : ""}</div></td></tr>`).join("") || emptyRow(7);
}

let cashierTransactionsPage = 1;
function renderCashierTransactions() {
  if(typeof serverTransactions!=='undefined'&&serverTransactions?.render())return;
  const target = $("#cashierTransactionsTable");
  if (!target) return;
  const query = $("#cashierTransactionSearch")?.value.trim().toLowerCase() || "";
  const type = $("#cashierTransactionType")?.value || "all";
  const method = $("#cashierTransactionPayment")?.value || "all";
  const staff = $("#cashierTransactionStaff")?.value || "all";
  const select = $("#cashierTransactionStaff");
  const workers = new Map((state.dashboard.bookings || []).filter(item => item.staffId).map(item => [item.staffId, item.staffNameAr || item.staffId]));
  if (select) { select.innerHTML = '<option value="all">كل العاملين</option>' + [...workers].map(([id, name]) => `<option value="${escapeAttr(id)}">${escapeHtml(name)}</option>`).join(""); select.value = workers.has(staff) ? staff : "all"; }
  const rows = (state.dashboard.bookings || []).filter(item =>
    transactionCreatedDate(item.createdAt) === $("#cashierTransactionDate")?.value &&
    (type === "all" || (type === "pos" ? item.source === "pos" : item.source !== "pos")) &&
    (method === "all" || item.paymentMethod === method) &&
    (staff === "all" || item.staffId === staff) &&
    (!query || [item.code, item.receiptNumber, item.customerName, item.phone].some(value => String(value || "").toLowerCase().includes(query))));
  const pageSize = 10;
  const pages = Math.max(1, Math.ceil(rows.length / pageSize));
  cashierTransactionsPage = Math.min(Math.max(1, cashierTransactionsPage), pages);
  target.innerHTML = rows.slice((cashierTransactionsPage - 1) * pageSize, cashierTransactionsPage * pageSize).map((item, index) => `<tr><td>${(cashierTransactionsPage - 1) * pageSize + index + 1}</td><td><b>${escapeHtml(item.receiptNumber || item.code || item.id)}</b></td><td>${escapeHtml(transactionCreatedTime(item.createdAt))}</td><td>${escapeHtml(item.customerName || "عميل")}<small>${escapeHtml(item.staffNameAr || "")}</small></td><td><span class="status-pill">${item.source === "pos" ? "شيك" : "حجز"}</span></td><td>${escapeHtml(item.paymentMethod ? paymentMethod(item.paymentMethod) : paymentLabel(item.paymentStatus))}</td><td><b>${money(item.total)}</b></td><td><button class="transaction-view-button" type="button" data-open-receipt="${escapeAttr(item.id)}" aria-label="عرض العملية">◉</button></td></tr>`).join("") || emptyRow(8);
  $("#cashierTransactionsCount").textContent = isOfflineMode() || navigator.onLine === false ? "المعاملات المحفوظة فقط لهذا التاريخ؛ السجل التاريخي الكامل يحتاج اتصالًا." : rows.length ? `عرض ${(cashierTransactionsPage - 1) * pageSize + 1} إلى ${Math.min(rows.length, cashierTransactionsPage * pageSize)} من ${rows.length} نتيجة` : "0 نتيجة";
  $("#cashierTransactionsPage").textContent = `${cashierTransactionsPage} / ${pages}`;
  $("#cashierTransactionsPrev").disabled = cashierTransactionsPage <= 1;
  $("#cashierTransactionsNext").disabled = cashierTransactionsPage >= pages;
}

function setPosView(view = "new") {
  const pos = $("#pos");
  if (!pos) return;
  pos.dataset.posView = view === "receipts" ? "receipts" : "new";
  if (["manager","cashier"].includes(state.role)) $("#cashierPageTitle").textContent = pos.dataset.posView === "new" ? "فاتورة جديدة" : "المعاملات";
  pos.classList.remove("mobile-ticket-open");
  $$('#pos [data-pos-view], #pos [data-new-pos]').forEach(button => button.classList.toggle("active", (button.hasAttribute("data-new-pos") ? "new" : button.dataset.posView) === pos.dataset.posView));
  if (pos.dataset.posView === "receipts") renderPosReceipts();
}

function hasPosDraft() {
  return Boolean(state.posCart.length || $("#posPhone")?.value.trim() || $("#posFirstName")?.value.trim() || Number($("#posDiscount")?.value || 0));
}

function resetPosDraft({ focus = true } = {}) {
  const form = $("#posForm");
  if (!form) return;
  cashierReferenceUI?.close();cashierReferenceUI?.reset();
  const branchId = $("#posBranch")?.value || state.branchIds[0] || "talkha";
  form.reset();
  if ($(`#posBranch option[value="${CSS.escape(branchId)}"]`)) $("#posBranch").value = branchId;
  $("#posCustomer").value = "";
  clearPosCustomerIntake();
  $("#posPhone").value = "";
  $("#posFirstName").value = "";
  $("#posLastName").value = "";
  $("#posStaff").value = "none";
  $("#posDiscount").value = "0";
  if($("#posDiscountReason")){$("#posDiscountReason").value="";$("#posDiscountReason").setCustomValidity("");}
  if($("#posDiscountReasonWrap"))$("#posDiscountReasonWrap").hidden=true;
  if($("#posDiscountReasonHint"))$("#posDiscountReasonHint").hidden=true;
  if ($("#posCouponCode")) $("#posCouponCode").value = "";
  $("#posPaymentMethod").value = "cash";
  $("#posPaid").checked = true;
  if ($("#posRedeemPoints")) $("#posRedeemPoints").value = "0";
  if ($("#posRedeemCashback")) $("#posRedeemCashback").value = "0";
  if ($("#posItemSearch")) $("#posItemSearch").value = "";
  if ($("#posSectionFilter")) $("#posSectionFilter").value = "service";
  if ($("#posCategoryFilter")) $("#posCategoryFilter").value = "";
  const details = $(".pos-extra-details");
  if (details) details.open = false;
  state.posCart = [];
  state.posIdempotencyKey = "";
  state.posBookingId = "";
  state.posBookingSnapshot=null;
  $("#posSubmit").textContent = "حفظ الطلب وتجهيز الشيك";
  setPosView("new");
  renderPos();
  if(cashierReferenceUI)setPosView('receipts');
  if (focus&&!cashierReferenceUI) requestAnimationFrame(() => $("#posPhone")?.focus());
}

async function openNewPosDraft() {
  if (hasPosDraft() && !confirm("يوجد شيك غير محفوظ. هل تريد مسحه وفتح شيك جديد؟")) return;
  resetPosDraft({ focus: false });
  const session = collectionRequestEpoch;
  const branch = $("#posBranch").value;
  await showSection("pos", { openingPosDraft: true });
  if (state.section !== "pos" || session !== collectionRequestEpoch || branch !== $("#posBranch").value) return;
  setPosView("new");
  if(cashierReferenceUI)cashierReferenceUI.open();else requestAnimationFrame(() => $("#posPhone")?.focus());
}

async function openBookingInPos(id) {
  const booking = (state.section==="calendar"&&findWorkspaceBooking(id))||state.receiptLookup?.get(id)||state.dashboard.bookings.find(item => item.id === id) || state.calendar.bookings.find(item => item.id === id);
  if (!booking) return toast("الحجز غير موجود", true);
  await showSection("pos");
  resetPosDraft({ focus: false });
  state.posBookingId = id;
  state.posBookingSnapshot={...booking,items:(booking.items||[]).map(item=>({...item}))};
  $("#posBranch").value = booking.branchId || "talkha";
  $("#posPhone").value = booking.phone || "";
  $("#posFirstName").value = booking.customer?.firstName || String(booking.customerName || "عميل").split(" ")[0];
  $("#posLastName").value = booking.customer?.lastName || String(booking.customerName || "").split(" ").slice(1).join(" ");
  $("#posStaff").value = booking.staffId || "none";
  state.posCart = (booking.items || []).map(item => ({ id: item.id, kind: item.kind, qty: Number(item.qty || 1), option: item.option || "", workerId: item.workerId || booking.staffId || "none", choices: Array.isArray(item.choices) ? Object.fromEntries(item.choices.map(choice => [choice.groupId, choice.optionId])) : item.choices || {} }));
  $("#posSubmit").textContent = "تحصيل الحجز وتجهيز الشيك";
  renderPos();
  toast(`تم فتح الحجز ${booking.code} بدون إنشاء حجز جديد`);
  cashierReferenceUI?.open({at:3});
}

function rememberPosCustomer(customer, { render = true } = {}) {
  if (!customer?.id) return;
  const customers = state.collections.get("customers") || [];
  state.collections.set("customers", [customer, ...customers.filter(item => item.id !== customer.id)]);
  if (render) renderPos();
  $("#posCustomer").value = customer.id;
  selectPosCustomer(customer.id);
}

function applyPosReceiptLocally(receipt) {
  if (!receipt?.id && !receipt?.code) return false;
  const id = receipt.id || receipt.code;
  receipt.id = id;
  const alreadyPresent = state.dashboard.bookings.some(item => item.id === id || item.code === receipt.code);
  state.dashboard.bookings = [receipt, ...state.dashboard.bookings.filter(item => item.id !== id && item.code !== receipt.code)];
  state.lastBookingCount = state.dashboard.bookings.length;
  state.loadedAt.cashier = Date.now();
  if (!alreadyPresent) {
    const stats = state.dashboard.stats || (state.dashboard.stats = {});
    stats.bookingCount = Number(stats.bookingCount || 0) + 1;
    stats.todayBookings = Number(stats.todayBookings || 0) + 1;
    if (receipt.paymentStatus === "paid") {
      stats.paidCount = Number(stats.paidCount || 0) + 1;
      stats.todayRevenue = Number(stats.todayRevenue || 0) + Number(receipt.total || 0);
      stats.monthRevenue = Number(stats.monthRevenue || 0) + Number(receipt.total || 0);
      stats.totalRevenue = Number(stats.totalRevenue || 0) + Number(receipt.total || 0);
      stats.monthNetProfit = Number(stats.monthNetProfit || 0) + Number(receipt.total || 0);
      stats.lastCollected = Number(receipt.total || 0);
    } else stats.unpaidCount = Number(stats.unpaidCount || 0) + 1;
    const sold = new Map((receipt.items || []).filter(item => item.kind === "inventory").map(item => [item.id, Number(item.qty || 1)]));
    for (const source of [state.collections.get("inventoryItems"), state.business.inventory]) {
      if (!Array.isArray(source)) continue;
      source.forEach(item => { if (sold.has(item.id)) item.stockQty = Math.max(0, Number(item.stockQty || 0) - sold.get(item.id)); });
    }
  }
  renderDashboard();
  return true;
}

function whatsappPhone(value) {
  try { return `2${normalizePhone(value)}`; } catch { return ""; }
}

async function createReceiptCanvas(item) {
  if(document.fonts){await Promise.all(['500','600','700'].map(weight=>document.fonts.load(weight+' 24px Tajawal')));await document.fonts.ready;}
  const lines = Array.isArray(item.items) ? item.items : [];
  const canvas = document.createElement("canvas");
  canvas.width = 900;
  canvas.height = 995 + lines.length * 94;
  const context = canvas.getContext("2d");
  context.direction = "rtl";
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = "#071a2c";
  context.fillRect(0, 0, canvas.width, 165);
  const logo = new Image();
  logo.src = "/assets/el-mezaen-logo.jpeg";
  await new Promise(resolve => { logo.onload = resolve; logo.onerror = resolve; });
  if (logo.complete && logo.naturalWidth) context.drawImage(logo, 65, 28, 108, 108);
  const branch = item.branchNameAr || branchLabel(item.branchId);
  context.textAlign = "right";
  context.fillStyle = "#fff";
  context.font = "700 42px Tajawal, Arial";
  context.fillText("مزين مصر", 835, 70);
  context.font = "500 24px Tajawal, Arial";
  context.fillText(`${branch} — ${item.source === "pos" ? "شيك بيع" : "شيك حجز"}`, 835, 116);
  let y = 220;
  const meta = [
    `رقم الشيك: ${item.code || item.id}`,
    `الكاشير: ${item.cashierName || item.cashierUid || item.finalizedBy || item.createdBy || item.createdByUid || "غير مسجل في الشيك القديم"}`,
    `العميل: ${item.customerName || "عميل نقدي"}`,
    `الهاتف: ${item.phone || "—"}`,
    `التاريخ: ${formatBookingDate(item.bookingDate || String(item.createdAt || "").slice(0, 10) || cairoDateKey())} ${formatBookingTime(item.bookingTime || "")}`,
    `العامل: ${item.staffNameAr || "حسب كل خدمة"}`
  ];
  context.fillStyle = "#172b38";
  context.font = "600 24px Tajawal, Arial";
  for (const text of meta) { context.fillText(text, 835, y); y += 40; }
  context.strokeStyle = "#d7e3e8";
  context.beginPath(); context.moveTo(65, y); context.lineTo(835, y); context.stroke(); y += 45;
  context.font = "700 23px Tajawal, Arial";
  context.fillText("الخدمة / العامل", 835, y);
  context.textAlign = "left";
  context.fillText("السعر", 65, y);
  y += 28;
  for (const line of lines) {
    y += 43;
    context.textAlign = "right";
    context.fillStyle = "#172b38";
    context.font = "600 22px Tajawal, Arial";
    const worker = line.workerNameAr || item.staffNameAr || "";
    const label = `${line.nameAr || "بند"} × ${line.qty || 1}`;
    context.fillText(label.length > 48 ? `${label.slice(0, 45)}…` : label, 835, y);
    context.textAlign = "left";
    context.fillText(money(line.lineTotal ?? line.price), 65, y);
    y += 31;
    context.textAlign = "right";
    context.fillStyle = "#607681";
    context.font = "500 18px Tajawal, Arial";
    context.fillText([line.option ? `التحضير: ${line.option}` : "", worker ? `العامل: ${worker}` : ""].filter(Boolean).join(" • ") || " ", 835, y);
    context.strokeStyle = "#edf2f4";
    context.beginPath(); context.moveTo(65, y + 19); context.lineTo(835, y + 19); context.stroke();
  }
  y += 65;
  context.textAlign = "right";
  context.fillStyle = "#526b78";
  context.font = "500 22px Tajawal, Arial";
  context.fillText(`المجموع الفرعي: ${money(item.subtotal)}`, 835, y);
  y += 39;
  context.fillText(`الخصم: ${money(item.discountAmount)}`, 835, y);
  if (Number(item.walletRedemptionAmount || 0) > 0) {
    y += 39;
    context.fillText(`نقاط / كاش باك مستخدم: ${money(item.walletRedemptionAmount)}`, 835, y);
  }
  y += 54;
  context.fillStyle = "#007f99";
  context.font = "700 37px Tajawal, Arial";
  context.fillText(`الإجمالي: ${money(item.total)}`, 835, y);
  y += 45;
  context.fillStyle = "#172b38";
  context.font = "600 22px Tajawal, Arial";
  context.fillText(`حالة الدفع: ${paymentLabel(item.paymentStatus)} • ${paymentMethod(item.paymentMethod)}`, 835, y);
  const barcode = document.createElement("canvas");
  barcode.width = 640;
  barcode.height = 125;
  try {
    const { default: JsBarcode } = await import("jsbarcode");
    JsBarcode(barcode, String(item.code || item.id), { ...BOOKING_BARCODE_OPTIONS, displayValue: true, fontSize: 18 });
    context.drawImage(barcode, 130, y + 28, 640, 125);
  } catch {}
  context.textAlign = "center";
  context.fillStyle = "#6a7f89";
  context.font = "500 18px Tajawal, Arial";
  context.fillText(globalThis.__SITE_URL__ || "https://el-mezaen-talkha.vercel.app", 450, canvas.height - 38);
  return canvas;
}

function canvasBlob(canvas) {
  return new Promise((resolve, reject) => canvas.toBlob(value => value ? resolve(value) : reject(new Error("تعذر إنشاء صورة الشيك")), "image/png"));
}

async function openReceiptInWhatsapp(id, preparedBlob = null) {
  const item = ((state.section==="calendar"&&findWorkspaceBooking(id))||state.receiptLookup?.get(id)||state.dashboard.bookings.find(value => value.id === id));
  if (!item) return toast("تعذر العثور على الشيك", true);
  const phone = whatsappPhone(item.phone);
  if (!phone) return toast("رقم واتساب العميل غير صحيح", true);
  const message = `أهلًا ${item.customerName || "عميلنا"}، صورة شيك مزين مصر رقم ${item.code || item.id}.`;
  const whatsappUrl = `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
  const nativeFileShare = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) && typeof navigator.share === "function";
  const whatsappWindow = nativeFileShare ? null : window.open("about:blank", "_blank");
  if (whatsappWindow) {
    whatsappWindow.document.write('<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><title>فتح واتساب</title><body style="font-family:Arial;text-align:center;padding:40px">جارٍ تجهيز صورة الشيك وفتح واتساب…</body></html>');
    whatsappWindow.document.close();
    whatsappWindow.blur();
    window.focus();
  }
  try {
    const blob = preparedBlob || await canvasBlob(await createReceiptCanvas(item));
    const file = new File([blob], `el-mezaen-receipt-${item.code || item.id}.png`, { type: "image/png" });
    if (nativeFileShare && navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file], title: `شيك مزين مصر ${item.code || ""}`, text: message }); return; }
      catch (error) { if (error?.name === "AbortError") return; }
    }
    let copied = false;
    if (globalThis.ClipboardItem && navigator.clipboard?.write) try { await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]); copied = true; } catch {}
    if (!copied) {
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = file.name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    }
    if (whatsappWindow) whatsappWindow.location.replace(whatsappUrl);
    else window.open(whatsappUrl, "_blank", "noopener,noreferrer");
    toast(copied ? "تم نسخ نفس صورة الشيك وفتح رقم العميل؛ اضغط Ctrl+V داخل واتساب ثم إرسال" : "تم تنزيل نفس صورة الشيك وفتح رقم العميل؛ أرفق الصورة ثم أرسل");
  } catch (error) {
    whatsappWindow?.close();
    toast(error.message || "تعذر تجهيز صورة الشيك لواتساب", true);
  }
}

async function printReceipt(id) {
  const item = ((state.section==="calendar"&&findWorkspaceBooking(id))||state.receiptLookup?.get(id)||state.dashboard.bookings.find(value => value.id === id));
  if (!item) return toast("تعذر العثور على الشيك", true);
  const popup = window.open("", "_blank", "width=460,height=760");
  if (!popup) return toast("اسمح بالنوافذ المنبثقة لطباعة الشيك", true);
  popup.document.write('<!doctype html><html lang="ar" dir="rtl"><head><title>تجهيز الشيك</title></head><body style="font-family:Arial;text-align:center;padding:30px">جارٍ تجهيز صورة الشيك…</body></html>');
  popup.document.close();
  try {
    const canvas = await createReceiptCanvas(item);
    const preparedBlob = await canvasBlob(canvas);
    const imageUrl = URL.createObjectURL(preparedBlob);
    popup.document.open();
    popup.document.write(`<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>${escapeHtml(item.code || item.id)}</title><style>@page{margin:4mm}*{box-sizing:border-box}body{margin:0;background:#eef2f4;font-family:Arial;text-align:center}main{width:min(100%,420px);margin:auto;padding:12px;background:#fff}img{display:block;width:100%;height:auto}button{margin:12px;padding:10px 26px;border:0;border-radius:8px;background:#007f99;color:#fff;font-weight:700}@media print{body,main{width:100%;background:#fff;padding:0}button{display:none}}</style></head><body><main><img src="${imageUrl}" alt="شيك مزين مصر"><div class="receipt-toolbar"><button type="button" onclick="print()">طباعة</button><button id="receiptWhatsapp" type="button">إرسال الصورة واتساب</button><button id="receiptDownload" type="button">تنزيل الصورة</button></div><p id="receiptShareHint" style="font-size:12px;line-height:1.7">راجع رقم العميل قبل الإرسال. المشاركة تحتاج اختيار المستلم أو إرفاق الصورة داخل واتساب.</p></main></body></html>`);
    popup.document.close();
    popup.document.getElementById('receiptWhatsapp').onclick=()=>openReceiptInWhatsapp(id,preparedBlob);
    popup.addEventListener('pagehide',()=>URL.revokeObjectURL(imageUrl),{once:true});
    popup.document.getElementById('receiptDownload').onclick=()=>{const a=popup.document.createElement('a');a.href=imageUrl;a.download='el-mezaen-'+String(item.code||item.id)+'.png';a.click();};
  } catch (error) {
    popup.close();
    toast(error.message || "تعذر تجهيز صورة الشيك", true);
  }
}

let scanStream;let scanControls;let scanLocked=false;let scanLastValue="";let scanLastAt=0;let scanGeneration=0;
async function acceptScannedValue(value) {
  const normalized = String(value || "").trim();
  if (!normalized || scanLocked || (normalized === scanLastValue && Date.now() - scanLastAt < 3000)) return;
  scanLastValue = normalized; scanLastAt = Date.now(); scanLocked = true;
  $("#scannerCode").value = normalized;
  await findScanned();
}
async function openScanner() {
  if (!$("#scannerDialog").open) $("#scannerDialog").showModal();
  if(matchMedia("(pointer:fine)").matches)$("#scannerCode").focus();
  try {
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error("UNSUPPORTED_CAMERA"), { name: "NotSupportedError" });
    closeScanner(false);
    const generation = scanGeneration;
    scanLocked=false;scanLastValue="";scanLastAt=0;
    const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: $("#scannerCamera").value || "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
    if (generation !== scanGeneration) { stream.getTracks().forEach(track => track.stop()); return; }
    scanStream = stream;
    const video = $("#scannerVideo"); video.srcObject = scanStream; await video.play();
    const controls=await startBookingDecoder({video,stream,NativeDetector:"BarcodeDetector" in window?window.BarcodeDetector:null,isCurrent:()=>generation===scanGeneration&&Boolean(scanStream)&&!scanLocked,onValue:acceptScannedValue,onError:()=>toast('تعذر تشغيل قارئ الباركود؛ أعد فتح الماسح أو اكتب الكود',true),loadFallback:async()=>{const {BrowserMultiFormatReader}=await import('@zxing/browser');return new BrowserMultiFormatReader();}});
    if(generation!==scanGeneration)controls?.stop?.();else scanControls=controls;

  } catch (error) {
    scanControls?.stop?.(); scanControls = null; scanStream?.getTracks().forEach(track => track.stop()); scanStream = null;
    const message = error?.name === "NotAllowedError" ? "تم رفض إذن الكاميرا؛ فعّله من إعدادات الموقع أو استخدم الإدخال اليدوي" : error?.name === "NotFoundError" ? "لا توجد كاميرا متاحة على هذا الجهاز؛ استخدم الإدخال اليدوي" : error?.name === "NotReadableError" ? "الكاميرا مستخدمة في تطبيق آخر؛ أغلق التطبيق ثم حاول مجددًا" : "هذا المتصفح لا يسمح بالكاميرا هنا؛ افتح الموقع في Chrome أو Safari واستخدم الإدخال اليدوي";
    toast(message, true);
  }
}
function closeScanner(closeDialog = true) { ++scanGeneration; scanControls?.stop?.(); scanControls = null; scanStream?.getTracks().forEach(track => track.stop()); scanStream = null;scanLocked=false; const video=$("#scannerVideo");if(video)video.srcObject=null; if(closeDialog && $("#scannerDialog").open)$("#scannerDialog").close(); }
async function findScanned() {
 const raw=$('#scannerCode').value.trim();if(!raw){scanLocked=false;return;}
 if(raw.toLowerCase().startsWith('mzc_')){try{const result=await scanCustomerCode(raw);closeScanner();await showSection('pos');rememberPosCustomer(result.customer);toast(`تم فتح العميل ${result.customer.firstName||''}`);}catch(error){scanLocked=false;toast(error.message||'كود العميل غير صحيح',true);}return;}
 const uid=state.user?.uid,generation=scanGeneration,branchId=$('#headerBranchFilter')?.value||'all';scanLocked=true;
 try{const found=await resolveScannedBooking(raw,{cached:[...(state.receiptLookup?.values()||[]),...(state.calendar.bookings||[]),...(state.dashboard.bookings||[])],allowed:row=>(state.role==='admin'||state.branchIds.includes(row.branchId))&&(branchId==='all'||row.branchId===branchId),lookup:code=>{if(isOfflineMode()||navigator.onLine===false)throw Error('الحجز غير محمّل؛ اتصل بالإنترنت للبحث بالباركود');return getBookingPage({branchId,search:code,take:2});}});
  if(uid!==state.user?.uid||generation!==scanGeneration)return;
  if(!found){scanLocked=false;return toast('لم نجد حجزًا بهذا الباركود في الفرع المحدد',true);}
  state.receiptLookup ||= new Map();state.receiptLookup.set(found.id,found);closeScanner();openReceiptDrawer(found.id);toast('تم فتح الحجز '+(found.code||found.id));
 }catch(error){if(uid===state.user?.uid&&generation===scanGeneration){scanLocked=false;toast(error.message||'تعذر قراءة الحجز؛ حاول مرة أخرى',true);}}
}

const revenueRecords={key:'',snapshot:null,rows:[],cursor:null,busy:false,revision:0,error:''};
function revenueRecordFilters(){return {kind:'revenue',branchId:$('#revenueBranch').value||'all',from:$('#revenueFrom').value,to:$('#revenueTo').value,staff:$('#revenueStaff').value||'all',service:$('#revenueService').value||'all'};}
function bookingRecordFilters(){return {kind:'bookings',branchId:$('#bookingBranchFilter').value||'all',date:$('#bookingDateFilter').value,query:$('#bookingSearch').value.trim(),status:$('#bookingStatusFilter').value,payment:$('#bookingPaymentFilter').value||'all'};}
function revenueHistoryControls(){
 let box=$('#revenueHistoryControls');if(!box){box=document.createElement('div');box.id='revenueHistoryControls';box.className='toolbar';$('#revenueTable').closest('.table-scroll').after(box);}
 box.replaceChildren();const note=document.createElement('span');note.setAttribute('role','status');note.textContent=revenueRecords.error||(revenueRecords.busy?'جاري تحميل السجل…':`المعروض ${revenueRecords.rows.length} حركة مطابقة للفلاتر${revenueRecords.cursor?' · باقي السجل متاح بالزر':''}`);box.append(note);
 if(revenueRecords.cursor||revenueRecords.error){const button=document.createElement('button');button.type='button';button.className='small-button';button.disabled=revenueRecords.busy;button.textContent=revenueRecords.error?'إعادة المحاولة':'تحميل المزيد من السجل';button.addEventListener('click',()=>loadRevenueRecords(Boolean(revenueRecords.cursor)));box.append(button);}
}
async function loadRevenueRecords(more=false){
 if(revenueRecords.busy)return;const filters=revenueRecordFilters(),key=JSON.stringify(filters),revision=++revenueRecords.revision,uid=state.user?.uid;
 revenueRecords.busy=true;revenueRecords.error='';revenueHistoryControls();
 try{
  const page=await getAdminHistory({...filters,...(more&&revenueRecords.cursor?{cursor:revenueRecords.cursor}:{})});
  if(revision!==revenueRecords.revision||uid!==state.user?.uid||key!==JSON.stringify(revenueRecordFilters()))return;
  revenueRecords.rows=more?[...new Map([...revenueRecords.rows,...page.items].map(row=>[row.id,row])).values()]:page.items;revenueRecords.cursor=page.nextCursor;
 }catch(error){if(revision===revenueRecords.revision)revenueRecords.error=error.message||'تعذر تحميل السجل؛ أعد المحاولة';}
 finally{if(revision===revenueRecords.revision){revenueRecords.busy=false;renderRevenue();}}
}
async function exportRecordHistory(kind,button){
 if(button.disabled)return;const filters=kind==='revenue'?revenueRecordFilters():bookingRecordFilters(),uid=state.user?.uid,caption=button.textContent;
 button.disabled=true;
 try{
  const rows=await collectRecordPages(async data=>{if(uid!==state.user?.uid)throw Error('تغير الحساب؛ أعد فتح السجل');return getAdminHistory(data);},filters,{onProgress:count=>{button.textContent=`جاري التجهيز (${count})`;}});
  if(uid!==state.user?.uid)throw Error('تغير الحساب؛ أعد فتح السجل');
  if(kind==='revenue')exportCsv('el-mezaen-revenue.csv',['date','branch','booking','type','method','staff','services','products','drinks','amount'],rows.map(item=>[item.dateKey,branchLabel(item.branchId),item.bookingCode,item.type,item.paymentMethod,item.staffId,item.revenueBreakdown?.services||0,item.revenueBreakdown?.products||0,item.revenueBreakdown?.drinks||0,item.amount]));
  else exportCsv('el-mezaen-bookings.csv',['code','branch','customer','phone','items','staff','date','time','subtotal','discount','total','status','payment'],rows.map(item=>[item.code,item.branchNameAr||branchLabel(item.branchId),item.customerName,item.phone,(item.serviceNamesAr||[]).join(' + '),item.staffNameAr,item.bookingDate,item.bookingTime,item.subtotal,item.discountAmount,item.total,item.status,item.paymentStatus]));
 }catch(error){toast(error.message||'تعذر التصدير؛ لم يتم إنشاء ملف ناقص',true);}
 finally{button.disabled=false;button.textContent=caption;}
}
function renderRevenue() {
  const serviceSelect = $("#revenueService");
  const selectedService = serviceSelect.value || "all";
  const services = (state.collections.get("services") || []).filter(item => item.active !== false);
  serviceSelect.innerHTML = '<option value="all">كل الخدمات</option>' + services.map(item => `<option value="${escapeAttr(item.id)}">${escapeHtml(item.nameAr || item.id)}</option>`).join("");
  serviceSelect.value = services.some(item => item.id === selectedService) ? selectedService : "all";

  const staffSelect = $("#revenueStaff");
  const selectedStaff = staffSelect.value || "all";
  const staffMembers = (state.collections.get("staff") || []).filter(item => item.active !== false);
  const bookingStaff = new Map(state.dashboard.bookings.filter(item => item.staffId).map(item => [item.staffId, item.staffNameAr || item.staffId]));
  staffMembers.forEach(item => bookingStaff.set(item.id, item.nameAr || item.id));
  staffSelect.innerHTML = '<option value="all">كل العاملين</option>' + [...bookingStaff].map(([id, name]) => `<option value="${escapeAttr(id)}">${escapeHtml(name)}</option>`).join("");
  staffSelect.value = bookingStaff.has(selectedStaff) ? selectedStaff : "all";

  const from = $("#revenueFrom").value;
  const to = $("#revenueTo").value;
  const branch = $("#revenueBranch").value;
  const staff = staffSelect.value;
  const service = serviceSelect.value;
  const key=JSON.stringify(revenueRecordFilters());
  if(revenueRecords.key!==key||revenueRecords.snapshot!==state.dashboard){revenueRecords.key=key;revenueRecords.snapshot=state.dashboard;revenueRecords.rows=[];revenueRecords.cursor=null;revenueRecords.error='';++revenueRecords.revision;revenueRecords.busy=false; if(state.section==='revenue')void loadRevenueRecords();else revenueRecords.key='';}
  const rows = revenueRecords.rows;
  $("#revenueTable").innerHTML = rows.map(item => {
    const breakdown = item.revenueBreakdown || {};
    const details = [`خدمات: ${money(breakdown.services)}`, `بضاعة: ${money(breakdown.products)}`, `مشروبات: ${money(breakdown.drinks)}`].join("<br>");
    return `<tr><td>${escapeHtml(item.dateKey || item.createdAt)}</td><td><span class="branch-pill">${escapeHtml(branchLabel(item.branchId))}</span></td><td>${escapeHtml(item.bookingCode)}</td><td>${item.type === "refund" ? "استرداد" : "دفع"}</td><td>${paymentMethod(item.paymentMethod)}</td><td>${escapeHtml(bookingStaff.get(item.staffId) || item.staffId || "—")}</td><td><small>${details}</small></td><td style="color:${Number(item.amount) < 0 ? "var(--danger)" : "var(--success)"}"><b>${money(item.amount)}</b></td><td>سجل مالي محفوظ</td></tr>`;
  }).join("") || emptyRow(9);
  revenuePreview?.update(JSON.stringify({from,to,branch,staff,service}));
  revenueHistoryControls();
}

function expenseLabel(value) { if (value === "inventory") return "مشتريات / شراء مخزون"; return ({ electricity: "كهرباء", water: "مياه", rent: "إيجار", salary: "رواتب", maintenance: "صيانة", tools: "أدوات ومستلزمات", marketing: "تسويق", other: "بند آخر" })[value] || value || "—"; }
function inventoryCategory(value) { return ({ product: "بضاعة", supply: "مستلزم" })[value] || value || "صنف"; }
function drinkType(value) { return ({ hot: "ساخن", cold: "بارد", "soft-drink": "مشروب غازي", other: "أخرى" })[value] || "أخرى"; }

function renderExpenses() {
  if (!$("#expensesTable")) return;
  const from = $("#expenseFrom")?.value || "";
  const to = $("#expenseTo")?.value || "";
  const branch = $("#expenseBranchFilter")?.value || "all";
  const category = $("#expenseCategoryFilter")?.value || "all";
  const items = (state.business.expenses || []).filter(item => (!from || item.dateKey >= from) && (!to || item.dateKey <= to) && (branch === "all" || item.branchId === branch) && (category === "all" || item.category === category));
  $("#expensesTable").innerHTML = items.map(item => {
    const label = item.description || expenseLabel(item.category);
    const editButton = item.payrollPaymentId || item.cashMovementId ? "" : `<button type="button" data-edit-expense="${escapeAttr(item.id)}">تعديل</button>`;
    const deleteButton = state.role === "admin" ? `<button type="button" class="delete" data-secure-delete-expense="${escapeAttr(item.id)}" data-secure-delete-label="الحركة المالية ${escapeAttr(label)}">حذف</button>` : "";
    return `<tr><td data-label="التاريخ">${escapeHtml(item.dateKey)}</td><td data-label="الحركة"><span class="status-pill">${item.kind === "purchase" || item.category === "inventory" ? "مشتريات" : "مصروف"}</span></td><td data-label="التصنيف">${escapeHtml(expenseLabel(item.category))}</td><td data-label="الفرع">${escapeHtml(branchLabel(item.branchId))}</td><td data-label="البيان">${escapeHtml(label)}${item.notes ? `<br><small>${escapeHtml(item.notes)}</small>` : ""}</td><td data-label="الدفع">${escapeHtml(paymentMethod(item.paymentMethod))}</td><td data-label="المسجل">${escapeHtml(item.createdByName || item.createdByEmail || item.createdBy || "—")}</td><td data-label="القيمة"><b>${money(item.amount)}</b></td><td data-label="إجراء"><div class="row-actions">${editButton}${deleteButton || "—"}</div></td></tr>`;
  }).join("") || emptyRow(9);
}

function refreshExpenseInventoryOptions() {
  if (!$("#expenseInventoryItem")) return;
  const current = $("#expenseInventoryItem").value;
  const branchId = $("#expenseBranch")?.value || "talkha";
  const inventory = state.business.inventory || state.collections.get("inventoryItems") || [];
  const filtered = inventory.filter(item => item.branchId === branchId);
  $("#expenseInventoryItem").innerHTML = '<option value="">شراء عام بدون إضافة رصيد</option>' + filtered.map(item => `<option value="${escapeAttr(item.id)}">${escapeHtml(item.nameAr)} • ${escapeHtml(inventoryCategory(item.category))}</option>`).join("");
  $("#expenseInventoryItem").value = filtered.some(item => item.id === current) ? current : "";
}

function renderBusiness() {
  const s = state.business.stats || {};
  if ($("#businessGross")) $("#businessGross").textContent = money(s.grossRevenue);
  if ($("#businessExpenses")) $("#businessExpenses").textContent = money(s.totalExpenses);
  if ($("#businessNet")) $("#businessNet").textContent = money(s.netProfit);
  if ($("#businessStockValue")) $("#businessStockValue").textContent = money(s.inventoryValue);
  if ($("#productPurchaseCost")) $("#productPurchaseCost").textContent = money(s.productPurchaseCost);
  if ($("#productStockValue")) $("#productStockValue").textContent = money(s.productStockValue);
  if ($("#productLowStock")) $("#productLowStock").textContent = Number(s.productLowStock || 0);
  if ($("#drinkRevenue")) $("#drinkRevenue").textContent = money(s.drinkRevenue);
  if ($("#drinkCount")) $("#drinkCount").textContent = Number(s.drinkCount || 0);
  renderExpenses();
  refreshExpenseInventoryOptions();
  renderPayroll();
  renderServiceTargets();
  if (state.section === "pos") renderPos();
  if (state.section === "inventory") renderCollection("inventoryItems");
  if (state.section === "drinks") renderCollection("drinks");
}

function renderPayroll() {
  if (!$("#payrollGrid")) return;
  $("#payrollGrid").innerHTML = (state.business.payroll || []).filter(item => item.active !== false).map(item => {
    const paid = item.payment?.status === "paid";
    const progress = Number(item.progressPercent || 0);
    return `<article class="payroll-card"><header><div class="customer-avatar">${escapeHtml(String(item.nameAr || "ع").charAt(0))}</div><div><h3>${escapeHtml(item.nameAr || item.id)}</h3><span>${escapeHtml(branchScopeLabel(item.branchIds))}</span></div><b class="${item.targetAchieved ? "target-hit" : ""}">${item.targetAchieved ? "تم تحقيق التارجت" : `${progress}% من التارجت`}</b></header><div class="target-progress"><i style="width:${progress}%"></i></div><dl><div><dt>إيراد الشهر</dt><dd>${money(item.revenue)}</dd></div><div><dt>التارجت</dt><dd>${money(item.monthlyTarget)}</dd></div><div><dt>الأساسي</dt><dd>${money(item.baseSalary)}</dd></div><div><dt>زيادة ${Number(item.targetBonusPercent || 0)}%</dt><dd>${money(item.bonus)}</dd></div></dl><div class="payroll-total"><span>الراتب المتوقع</span><strong>${money(item.netSalary)}</strong></div>${paid ? `<p class="salary-paid">المستحق الإجمالي: ${money(item.payment.grossEntitlement ?? item.payment.netSalary)} • خصم السلف ${money(item.payment.advanceDeduction || 0)} • المدفوع ${money(item.payment.netPaid ?? item.payment.netSalary)} • المتبقي من السلف ${money(item.payment.remainingAdvance || 0)} • ${escapeHtml(dateTime(item.payment.paidAt))}${item.payment.fundingBranchId ? `<br>فرع الدرج: ${escapeHtml(branchLabel(item.payment.fundingBranchId))} • النقد المدفوع ${money(item.payment.netCashPaid)}<br>مرجع حركة الدرج: ${escapeHtml(item.payment.cashMovementReference || "—")}` : ""}</p>` : state.role === "admin" ? `<div class="payroll-actions"><label>تسوية + أو -<input type="number" step="any" value="0" data-payroll-adjustment="${escapeAttr(item.id)}"></label><select aria-label="طريقة صرف راتب ${escapeAttr(item.nameAr || item.id)}" data-payroll-method="${escapeAttr(item.id)}"><option value="cash">نقدي</option><option value="vodafone_cash">فودافون كاش</option><option value="instapay">إنستاباي</option></select>${item.branchIds?.length > 1 ? `<label>فرع صرف المرتب<select data-payroll-funding="${escapeAttr(item.id)}"><option value="">اختر الفرع للراتب النقدي</option>${item.branchIds.filter(branch => ["talkha", "mashaya"].includes(branch)).map(branch => `<option value="${escapeAttr(branch)}">${escapeHtml(branchLabel(branch))}</option>`).join("")}</select><small>مصروف الراتب: كل الفروع — الدرج: الفرع المختار فقط</small></label>` : ""}<p data-payroll-info="${escapeAttr(item.id)}" role="status" aria-live="polite"></p><button class="small-button primary" data-pay-salary="${escapeAttr(item.id)}">تسجيل صرف الراتب</button></div>` : ""}</article>`;
  }).join("") || '<div class="entity-card"><p>أضف بيانات الراتب والتارجت من قسم فريق العمل.</p></div>';
}

function serviceTargetCatalogItems() {
  const kind = $("#serviceTargetKind")?.value || "service";
  const branchId = $("#serviceTargetBranch")?.value || "talkha";
  const collection = kind === "package" ? "packages" : kind === "offer" ? "offers" : "services";
  return (state.collections.get(collection) || []).filter(item => item.active !== false && (kind !== "service" || item.type !== "product") && availableAtBranch(item, branchId)).sort((a, b) => String(a.nameAr || "").localeCompare(String(b.nameAr || ""), "ar"));
}

function refreshServiceTargetItems(selected = "") {
  const target = $("#serviceTargetItem");
  if (!target) return;
  const items = serviceTargetCatalogItems();
  target.innerHTML = items.map(item => `<option value="${escapeAttr(item.id)}">${escapeHtml(item.nameAr || item.id)}</option>`).join("") || '<option value="">لا توجد عناصر متاحة لهذا الفرع</option>';
  if (items.some(item => item.id === selected)) target.value = selected;
}

function renderServiceTargets() {
  const grid = $("#serviceTargetGrid");
  if (!grid) return;
  const form = $("#serviceTargetForm");
  const adminOnly = state.role === "admin";
  form.hidden = !adminOnly;
  $("#serviceTargetAdminNote").hidden = adminOnly;
  const allTargets = state.business.serviceTargets || [];
  const itemFilter = $("#serviceTargetItemFilter");
  const selectedItem = itemFilter?.value || "all";
  if (itemFilter) {
    const items = [...new Map(allTargets.map(item => [item.itemId, item.nameAr || item.itemId])).entries()].sort((a, b) => a[1].localeCompare(b[1], "ar"));
    itemFilter.innerHTML = '<option value="all">كل الخدمات والباقات</option>' + items.map(([id, name]) => `<option value="${escapeAttr(id)}">${escapeHtml(name)}</option>`).join("");
    itemFilter.value = items.some(([id]) => id === selectedItem) ? selectedItem : "all";
  }
  const branchId = $("#serviceTargetBranchFilter")?.value || "all";
  const itemId = itemFilter?.value || "all";
  const targets = allTargets.filter(item => (branchId === "all" || item.branchId === branchId) && (itemId === "all" || item.itemId === itemId));
  grid.innerHTML = targets.map(item => {
    const progress = Math.max(0, Math.min(100, Number(item.progressPercent || 0)));
    return `<article class="service-target-card"><header><div><small>${escapeHtml(branchLabel(item.branchId))} • ${item.kind === "package" ? "باقة" : item.kind === "offer" ? "عرض" : "خدمة"}</small><h3>${escapeHtml(item.nameAr || item.itemId)}</h3></div><b>${progress}%</b></header><div class="target-progress" role="progressbar" aria-label="نسبة تحقيق ${escapeAttr(item.nameAr || item.itemId)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${progress}"><i style="width:${progress}%"></i></div><dl><div><dt>المستهدف</dt><dd>${Number(item.targetCount || 0)}</dd></div><div><dt>المحقق</dt><dd>${Number(item.achievedCount || 0)}</dd></div><div><dt>المتبقي</dt><dd>${Number(item.remainingCount || 0)}</dd></div></dl>${adminOnly ? `<button type="button" class="small-button" data-edit-service-target="${escapeAttr(item.id)}">تعديل التارجت</button>` : ""}</article>`;
  }).join("") || '<div class="empty-state">لا يوجد تارجت خدمات مسجل لهذا الشهر والفرع.</div>';
  refreshServiceTargetItems();
}

async function submitServiceTarget(event) {
  event.preventDefault();
  if (state.role !== "admin") return toast("إضافة التارجت متاحة للأدمن فقط", true);
  const form = event.currentTarget;
  const button = form.querySelector('button[type="submit"]');
  const payload = Object.fromEntries(new FormData(form));
  payload.month = $("#payrollMonth").value;
  payload.targetCount = Number(payload.targetCount);
  button.disabled = true;
  button.setAttribute("aria-busy", "true");
  try { await upsertServiceTarget(payload); await loadBusiness(true); toast("تم حفظ تارجت الخدمة"); }
  catch (error) { toast(error.message || "تعذر حفظ التارجت", true); }
  finally { button.disabled = false; button.removeAttribute("aria-busy"); }
}

async function prepareOfflinePos({silent=false,cashRead}={}) {
  try {
    const branchId=$('#posBranch').value;
    const user=state.user, role=state.role, version=cashRequestVersion;
    const result=cashRead?.branchId===branchId && cashRead.current() ? cashRead.result : await getCashOperations(branchId);
    if(user!==state.user || role!==state.role || version!==cashRequestVersion || branchId!==$('#posBranch').value)return;
    if(isOfflineMode())return; // Cached fallback must never renew online preparation.
    const shiftId = authorizedPosShift(result, branchId);
    // Fresh cash/shift state is still required before transaction loading.
    // Service Worker readiness and local storage preparation are optional for
    // online sales, so they continue in the background. Offline enqueue still
    // requires a stored context and a live OFFLINE_READY response.
    void offlineDesk.context({branchId,shift:shiftId?{id:shiftId,status:'OPEN'}:null,dateKey:cairoDateKey()})
      .catch(error => {
        if (!silent && user === state.user && role === state.role && branchId === $('#posBranch').value)
          toast('تجهيز الأوفلاين: '+error.message,true);
      });
    if (state.section === "pos" && branchId === alertBranch()) {
      alertDrawer = {scope:scopeForAlerts(), open:result.state?.status === "OPEN" && result.shift?.status === "OPEN"};
      renderAdminAlerts();
    }
    return shiftId;
  }catch(error){if(!silent)toast('تجهيز الأوفلاين: '+error.message,true);}
}
async function automaticallyPrepareOffline(){
  if(offlinePreparationBusy||isOfflineMode()||!state.user||!canOpenSection('pos'))return;
  offlinePreparationBusy=true;
  try{
    await Promise.all(['categories','services','packages','staff','inventoryItems','drinks'].map(name=>loadCollection(name)));
    await prepareOfflinePos({silent:true});
    await offlineDeskView?.update();
  }finally{offlinePreparationBusy=false;}
}
function posCatalogItems(branchId = $("#posBranch")?.value || "talkha") {
  const categories = new Map((state.collections.get("categories") || []).map(item => [item.id, item.nameAr || item.id]));
  const services = (state.collections.get("services") || []).filter(item => item.active !== false && availableAtBranch(item, branchId)).map(item => ({ id: item.id, kind: item.type === "product" ? "product" : "service", section: item.type === "product" ? "product" : "service", categoryId: item.categoryId || "", nameAr: item.nameAr, price: Number(item.price || 0), startsFrom: item.startsFrom === true, duration: Number(item.duration || 0), category: item.type === "product" ? "بضاعة" : categories.get(item.categoryId) || "بدون تصنيف" }));
  const packages = (state.collections.get("packages") || []).filter(item => item.active !== false && item.status !== "expired" && availableAtBranch(item, branchId)).map(item => ({ id: item.id, kind: "package", section: "package", categoryId: "", nameAr: item.nameAr, price: Number(item.price || 0), duration: Number(item.duration || 0), choiceGroups: Array.isArray(item.choiceGroups) ? item.choiceGroups : [], category: "باقة" }));
  const offers = state.posOffers.filter(item => item.active !== false && availableAtBranch(item, branchId)).map(item => ({ id: item.id, kind: "offer", section: "package", categoryId: "", nameAr: item.nameAr, price: Number(item.newPrice || 0), duration: Number(item.duration || 0), choiceGroups: Array.isArray(item.choiceGroups) ? item.choiceGroups : [], category: "عرض" }));
  const inventory = (state.collections.get("inventoryItems") || state.business.inventory || []).filter(item => item.active !== false && item.category === "product" && item.branchId === branchId).map(item => ({ id: item.id, kind: "inventory", section: "product", categoryId: "", nameAr: item.nameAr, price: Number(item.sellingPrice || 0), stockQty: Number(item.stockQty || 0), category: inventoryCategory(item.category) }));
  const drinks = (state.collections.get("drinks") || state.business.drinks || []).filter(item => item.active !== false && [branchId, "all"].includes(item.branchId)).map(item => ({ id: item.id, kind: "drink", section: "drink", categoryId: "", nameAr: item.nameAr, price: Number(item.price || 0), duration: Number(item.duration || 0), drinkOptions: Array.isArray(item.drinkOptions) ? item.drinkOptions : [], category: `${drinkType(item.type)}${item.branchId === "all" ? " • كل الفروع" : ""}` }));
  return [...new Map([...services,...packages,...offers,...inventory,...drinks,...(state.posPinnedItems||[]).filter(item=>item.branchId===branchId),...(state.posRemoteItems||[]).filter(item=>item.branchId===branchId)].map(item=>[`${item.kind}:${item.id}`,item])).values()];
}

function fillCategoryFilter(selector, currentValue = "") {
  const select = $(selector);
  if (!select) return;
  const categories = (state.collections.get("categories") || []).filter(item => item.active !== false).sort((a, b) => Number(a.sortOrder || 0) - Number(b.sortOrder || 0));
  const firstLabel = selector === "#posCategoryFilter" ? "اختر تصنيف الخدمات" : "اختر التصنيف لعرض خدماته";
  select.innerHTML = `<option value="">${firstLabel}</option><option value="all">كل التصنيفات</option>${categories.map(item => `<option value="${escapeAttr(item.id)}">${escapeHtml(item.nameAr || item.id)}</option>`).join("")}`;
  select.value = categories.some(item => item.id === currentValue) || currentValue === "all" ? currentValue : "";
}

function renderPos() {
  if (!$("#posItems")) return;
  const customers = state.collections.get("customers") || [];
  const customerValue = $("#posCustomer").value;
  $("#posCustomer").innerHTML = '<option value="">عميل جديد</option>' + customers.map(item => `<option value="${escapeAttr(item.id)}">${escapeHtml(`${item.firstName || ""} ${item.lastName || ""}`.trim() || item.phone)} • ${escapeHtml(item.phone)} • ${Number(item.pointsBalance||0)} نقطة • ${money(item.cashbackBalance)}</option>`).join("");
  $("#posCustomer").value = customers.some(item => item.id === customerValue) ? customerValue : "";
  const branchId = $("#posBranch").value;
  const staffValue = $("#posStaff").value;
  const staff = (state.collections.get("staff") || []).filter(item => item.active !== false && item.available !== false && availableAtBranch(item, branchId));
  $("#posStaff").innerHTML = '<option value="none">بدون عامل</option>' + staff.map(item => `<option value="${escapeAttr(item.id)}">${escapeHtml(item.nameAr)} · ${escapeHtml(staffOperationalLabel(item, branchId))}</option>`).join("");
  $("#posStaff").value = staff.some(item => item.id === staffValue) ? staffValue : "none";
  const currentCategory = $("#posCategoryFilter")?.value || "";
  fillCategoryFilter("#posCategoryFilter", currentCategory);
  const section = $("#posSectionFilter")?.value || "service";
  const category = $("#posCategoryFilter")?.value || "";
  // These legacy selects remain the internal catalog query state, but the
  // invoice UI is driven by search and the category accordions. Keep them
  // hidden on every render so section changes cannot reveal a second filter.
  for (const selector of ["#posSectionFilter", "#posCategoryFilter"]) {
    const filter = $(selector);
    if (filter) {
      filter.hidden = true;
      filter.setAttribute("aria-hidden", "true");
      filter.tabIndex = -1;
    }
  }
  const rail = $("#posCategoryRail");
  if (rail) {
    const categories = (state.collections.get("categories") || []).filter(item => item.active !== false).sort((a,b)=>Number(a.sortOrder||0)-Number(b.sortOrder||0));
    rail.hidden = section !== "service";
    rail.innerHTML = section === "service" ? `<button class="${category === "all" ? "active" : ""}" data-pos-category="all">كل الخدمات</button>${categories.map(item=>`<button class="${category === item.id ? "active" : ""}" data-pos-category="${escapeAttr(item.id)}">${escapeHtml(item.nameAr||item.id)}</button>`).join("")}` : "";
  }
  if(!state.posCatalogLoading&&typeof serverPosCatalog!=='undefined')serverPosCatalog?.ensure();
  // The drawer owns #posItems while it is open. Rebuilding the legacy list here
  // destroys native <details> state during the catalog request and makes one
  // category click appear to do nothing. Keep the drawer renderer authoritative.
  if(cashierReferenceUI?.isOpen?.()){renderPosCart();return;}
  const query = $("#posItemSearch").value.trim().toLowerCase();
  if (state.posCatalogLoading) {
    $("#posItems").innerHTML = '<div class="filter-empty" role="status" aria-live="polite">جارٍ تجهيز قائمة الأصناف والأسعار…</div>';
  } else if (section === "service" && !category && !query) {
    $("#posItems").innerHTML = '<div class="filter-empty"><b>اختر تصنيف الخدمات</b><p>أو اكتب اسم الخدمة في البحث لعرضها مباشرة.</p></div>';
  } else {
    const visible = (typeof serverPosCatalog!=='undefined'&&serverPosCatalog?.rows()!==null&&serverPosCatalog?serverPosCatalog.rows():posCatalogItems()).filter(item => (section==='all'||item.section === section) && (section !== "service" || !category || category === "all" || item.categoryId === category) && (!query || `${item.nameAr} ${item.category}`.toLowerCase().includes(query))).slice(0, 30);
    $("#posItems").innerHTML = visible.map(item => `<button type="button" class="pos-item ${item.kind === "inventory" && item.stockQty <= 0 ? "out" : ""}" data-pos-add="${escapeAttr(item.id)}" data-pos-kind="${escapeAttr(item.kind)}" ${item.kind === "inventory" && item.stockQty <= 0 ? "disabled" : ""}><span>${escapeHtml(item.category)}</span><b>${escapeHtml(item.nameAr)}</b><strong>${money(item.price)}</strong>${item.kind === "inventory" ? `<small>المتاح: ${Number(item.stockQty || 0)}</small>` : ""}</button>`).join("") || '<div class="filter-empty"><b>لا توجد نتائج</b><p>غيّر التصنيف أو اكتب جزءًا من الاسم.</p></div>';
  }
  renderPosCart();
}

function renderPosCart() {
  if ($("#posCouponStatus")) $("#posCouponStatus").textContent = "الخصم بيتطبق حسب شروط الكود والأصناف الموجودة في الفاتورة.";
  if (!$("#posCart")) return;
  if(state.posBookingId&&typeof renderStoredPosReview==='function'&&renderStoredPosReview({snapshot:state.posBookingSnapshot,query:$,money,escapeHtml})){cashierReferenceUI?.update();return;}
  const index = new Map(posCatalogItems().map(item => [`${item.kind}:${item.id}`, item]));
  state.posPinnedItems=state.posCart.map(line=>index.get(`${line.kind}:${line.id}`)).filter(Boolean).map(item=>({...item,branchId:$("#posBranch").value}));
  state.posCart = state.posCart.filter(line => index.has(`${line.kind}:${line.id}`));
  $("#posCart").innerHTML = state.posCart.map(line => {
    const item = index.get(`${line.kind}:${line.id}`);
    const options = item.section === "drink" && item.drinkOptions?.length ? `<select data-pos-option="${escapeAttr(line.id)}" data-pos-kind="${escapeAttr(line.kind)}" aria-label="تحضير ${escapeAttr(item.nameAr)}">${item.drinkOptions.map(option => `<option value="${escapeAttr(option)}" ${option === line.option ? "selected" : ""}>${escapeHtml(option)}</option>`).join("")}</select>` : "";
    const quantity = ["inventory", "product", "drink"].includes(line.kind) ? `<input type="number" min="1" max="${line.kind === "inventory" ? Math.max(1, item.stockQty) : 20}" value="${line.qty}" data-pos-qty="${escapeAttr(line.id)}" data-pos-kind="${escapeAttr(line.kind)}" aria-label="الكمية">` : "";
    const staff=(state.collections.get("staff")||[]).filter(member=>member.active!==false&&member.available!==false&&availableAtBranch(member,$("#posBranch").value));const needsWorker=["service","package","offer"].includes(line.kind);const worker=needsWorker?`<select data-pos-worker="${escapeAttr(line.id)}" data-pos-kind="${escapeAttr(line.kind)}" aria-label="العامل لخدمة ${escapeAttr(item.nameAr)}"><option value="none">بدون عامل</option>${staff.map(member=>`<option value="${escapeAttr(member.id)}" ${member.id===(line.workerId||$("#posStaff").value)?"selected":""}>${escapeHtml(member.nameAr)}</option>`).join("")}</select>`:"";
    const serviceWorkerId=line.workerId||$("#posStaff").value;
    const serviceAction=needsWorker&&(state.role==='admin'||['manager','cashier'].includes(state.role)&&state.permissions.has('teamOperations'))&&serviceWorkerId&&serviceWorkerId!=='none'?`<button class="small-button" type="button" data-service-draft-worker="${escapeAttr(serviceWorkerId)}" data-service-draft-id="${escapeAttr(item.id)}" data-service-draft-kind="${escapeAttr(item.kind)}" data-service-draft-duration="${Math.max(5,Math.ceil((Number(item.duration)||30)/5)*5)}">تشغيل الخدمة وحجز وقت العامل</button>`:'';
    const packageChoices = item.choiceGroups?.length ? `<div class="pos-package-choices">${item.choiceGroups.map(group => `<label><span>${escapeHtml(group.labelAr || "اختيار الباقة")}${group.required === false ? "" : " *"}</span><select data-pos-choice="${escapeAttr(line.id)}" data-pos-kind="${escapeAttr(line.kind)}" data-choice-group="${escapeAttr(group.id)}" aria-label="${escapeAttr(group.labelAr || "اختيار الباقة")}" ${group.required === false ? "" : "required"}><option value="">اختر واحدًا</option>${(group.options || []).map(option => `<option value="${escapeAttr(option.id)}" ${line.choices?.[group.id] === option.id ? "selected" : ""}>${escapeHtml(option.labelAr || option.id)}</option>`).join("")}</select></label>`).join("")}</div>` : "";
    return `<div class="pos-cart-line"><div><b>${escapeHtml(item.nameAr)}</b><small>${money(item.price)} × ${line.qty}${line.option ? ` • ${escapeHtml(line.option)}` : ""}</small></div><div class="pos-line-controls">${worker}${serviceAction}${options}${quantity}${packageChoices}</div><strong>${money(item.price * line.qty)}</strong><button type="button" data-pos-remove="${escapeAttr(line.id)}" data-pos-kind="${escapeAttr(line.kind)}" aria-label="حذف ${escapeAttr(item.nameAr)}">×</button></div>`;
  }).join("") || '<p>لم تتم إضافة أصناف بعد.</p>';
  const subtotal = state.posCart.reduce((sum, line) => sum + Number(index.get(`${line.kind}:${line.id}`)?.price || 0) * line.qty, 0);
  const discount = Math.max(0, Math.min(subtotal, Number($("#posDiscount").value || 0)));
  const reasonWrap=$("#posDiscountReasonWrap"), reasonHint=$("#posDiscountReasonHint");
  if(reasonWrap) reasonWrap.hidden=discount<=0;
  if(reasonHint) reasonHint.hidden=discount<=0;
  const total = money(subtotal - discount);
  const count = state.posCart.reduce((sum, line) => sum + Number(line.qty || 1), 0);
  $("#posTotal").textContent = total;
  if ($("#posMobileTotal")) $("#posMobileTotal").textContent = total;
  if ($("#posMobileCount")) $("#posMobileCount").textContent = `${count} ${count === 1 ? "صنف" : "أصناف"}`;
  if ($("#posCartCount")) $("#posCartCount").textContent = `${count} ${count === 1 ? "صنف" : "أصناف"}`;
  cashierReferenceUI?.update();
}

async function applyPosCoupon(button) {
  const code = $("#posCouponCode").value.trim().toUpperCase();
  const status = $("#posCouponStatus");
  if (!code || !state.posCart.length) return toast("أضف صنفًا وكود الخصم أولًا", true);
  if (state.posCart.some(item => !["service", "product", "package", "offer"].includes(item.kind))) {
    status.textContent = "هذه الفاتورة تحتوي أصنافًا تتطلب مراجعة الكود عند الحفظ؛ لن يُحتسب الخصم محليًا.";
    return;
  }
  await withButtonBusy(button, async () => {
    const result = await previewPosCoupon({ code, phone: $("#posPhone").value, branchId: $("#posBranch").value, items: state.posCart.map(item => ({ id: item.id, kind: item.kind, qty: item.qty, choices: item.choices })) });
    status.textContent = result.valid ? `الخصم المتوقع ${money(result.discountAmount)}؛ يراجع الخادم الصلاحية والحدود مرة أخرى عند الحفظ.` : "الكود غير صالح لهذه الأصناف أو لهذا الفرع.";
  }).catch(error => { status.textContent = "تعذر فحص الكود الآن. حاول مرة أخرى قبل الحفظ."; toast(error.message || "تعذر فحص الكود", true); });
}

function addPosItem(id, kind) {
  const item = posCatalogItems().find(value => value.id === id && value.kind === kind);
  if (!item) return;
  const existing = state.posCart.find(line => line.id === id && line.kind === kind);
  if (existing && ["inventory", "product", "drink"].includes(kind)) existing.qty = Math.min(kind === "inventory" ? item.stockQty : 20, existing.qty + 1);
  else if (!existing) state.posCart.push({ id, kind, qty: 1, option: item.section === "drink" ? item.drinkOptions?.[0] || "" : "", choices: {} });
  renderPosCart();
}

async function refreshPosAfterCommit(receiptId) {
  const results = await Promise.allSettled([
    refreshCashierOperations(),
    printReceipt(receiptId)
  ]);
  if (results.some(result => result.status === "rejected")) {
    toast("الشيك اتحفظ بالفعل، لكن تعذر تحديث بعض بيانات الكاشير أو الطباعة. راجع المعاملات قبل أي إعادة محاولة.", true);
  }
}

async function submitPosOrder(event) {
  event.preventDefault();
  if (!state.posCart.length) return toast("أضف خدمة أو منتجًا للشيك", true);
  const posIndex = new Map(posCatalogItems().map(item => [`${item.kind}:${item.id}`, item]));
  const incompletePackage = state.posCart.find(line => (posIndex.get(`${line.kind}:${line.id}`)?.choiceGroups || []).some(group => group.required !== false && !(group.options || []).some(option => option.id === line.choices?.[group.id])));
  if (incompletePackage) return toast("اختر بديلًا واحدًا من كل مجموعة داخل الباقة", true);
  if (!$("#posFirstName").value.trim()) { $(".pos-extra-details").open = true; $("#posFirstName").focus(); return toast("اكتب اسم العميل لإكمال الشيك", true); }
  const button = $("#posSubmit");
  if (button.disabled) return;
  button.disabled = true;
  button.setAttribute("aria-busy", "true");
  state.posIdempotencyKey ||= crypto.randomUUID();
  let operationConfirmed = false;
  let confirmedMessage = "\u062a\u0645 \u062a\u0623\u0643\u064a\u062f \u0627\u0644\u0639\u0645\u0644\u064a\u0629 \u0645\u0646 \u0627\u0644\u0633\u064a\u0631\u0641\u0631";
  try {
    if (state.posBookingId) {
      if(isOfflineMode())throw new Error("تحصيل حجز سابق يحتاج اتصال؛ الأوفلاين يدعم الشيكات الجديدة فقط");
      const booking = state.receiptLookup?.get(state.posBookingId)||state.dashboard.bookings.find(item => item.id === state.posBookingId);
      const result = await changeBooking(state.posBookingId, booking?.paymentStatus === "paid" ? "completed" : "checkout", $("#posPaymentMethod").value,"","",{expectedTotal:Number(state.posBookingSnapshot?.total),expectedOrderRevision:Number(state.posBookingSnapshot?.orderRevision||0)});
      operationConfirmed = true;
      if (booking) Object.assign(booking, { status: "completed", paymentStatus: "paid", paymentMethod: $("#posPaymentMethod").value, orderState: "PAID" });
      const receiptId = state.posBookingId;
      resetPosDraft();
      renderDashboard();
      toast(result.idempotent ? "تم حفظ وطباعة الشيك بالفعل" : "تم تحصيل الحجز وتجهيز الشيك مرة واحدة");
      await refreshPosAfterCommit(receiptId);
      return;
    }
    const manualDiscountAmount=Number($("#posDiscount").value||0);
    const discountReason=$("#posDiscountReason")?.value.trim()||"";
    if(manualDiscountAmount>0&&!discountReason){$("#posDiscountReason")?.setCustomValidity("اكتب سبب الخصم اليدوي");$("#posDiscountReason")?.reportValidity();$("#posDiscountReason")?.focus();return;}
    $("#posDiscountReason")?.setCustomValidity("");
    if(isOfflineMode()) {
      const catalog=new Map(posCatalogItems().map(item=>[`${item.kind}:${item.id}`,item]));
      const prices=state.posCart.map(line=>({id:line.id,kind:line.kind,qty:line.qty,unitPrice:catalog.get(`${line.kind}:${line.id}`)?.price,nameAr:catalog.get(`${line.kind}:${line.id}`)?.nameAr||line.id}));
      await offlineDesk.enqueue({idempotencyKey:state.posIdempotencyKey,branchId:$('#posBranch').value,customer:{firstName:$('#posFirstName').value,lastName:$('#posLastName').value,phone:$('#posPhone').value,intake:readPosCustomerIntake()},staffId:$('#posStaff').value,items:state.posCart.map(line=>({...line,workerId:line.workerId||$('#posStaff').value})),discountAmount:manualDiscountAmount,discountReason,couponCode:$('#posCouponCode')?.value.trim(),redeemPoints:Number($('#posRedeemPoints')?.value||0),redeemCashback:Number($('#posRedeemCashback')?.value||0),paymentMethod:$('#posPaymentMethod').value,paid:$('#posPaid').checked},prices);
      operationConfirmed = true;
      confirmedMessage = "\u062a\u0645 \u062d\u0641\u0638 \u0627\u0644\u0634\u064a\u0643 \u0639\u0644\u0649 \u0627\u0644\u062c\u0647\u0627\u0632";
      resetPosDraft();toast('اتحفظ الشيك على الجهاز؛ في انتظار المزامنة. اطبعه من قسم الشيكات المنتظرة');
      document.querySelector('#offlineSalesDesk').open=true;document.querySelector('#offlineSalesDesk').scrollIntoView({behavior:'smooth',block:'start'});
      await offlineDeskView?.update();return;
    }
    const submitPosOrder = manualDiscountAmount > 0 ? createPosOrderAudited : createPosOrder;
    const result = await routePosOrder({ ...(Number.isFinite(cashierReferenceUI?.pricingTotal?.())?{expectedTotal:cashierReferenceUI.pricingTotal()}:{}), idempotencyKey: state.posIdempotencyKey, branchId: $("#posBranch").value, customer: { firstName: $("#posFirstName").value, lastName: $("#posLastName").value, phone: $("#posPhone").value, intake: readPosCustomerIntake() }, staffId: $("#posStaff").value, items: state.posCart.map(line=>({...line,workerId:line.workerId||$("#posStaff").value})), discountAmount: manualDiscountAmount, discountReason, couponCode: $("#posCouponCode")?.value.trim(), redeemPoints:Number($("#posRedeemPoints")?.value||0), redeemCashback:Number($("#posRedeemCashback")?.value||0), paymentMethod: $("#posPaymentMethod").value, paid: $("#posPaid").checked }, { standard: createPosOrder, audited: createPosOrderAudited });
    operationConfirmed = true;
    const receipt = result.receipt || { id: result.bookingCode, code: result.bookingCode, source: "pos", total: result.total, paymentStatus: result.paymentStatus, bookingDate: cairoDateKey(), createdAt: new Date().toISOString(), items: [] };
    applyPosReceiptLocally(receipt);
    resetPosDraft();
    toast(`تم حفظ الطلب ${result.bookingCode} وتجهيز الشيك`);
    await refreshPosAfterCommit(receipt.id || result.bookingCode);
  } catch (error) { toast(operationConfirmed ? `${confirmedMessage}; \u062a\u062d\u0642\u0642 \u0645\u0646 \u0627\u0644\u0634\u064a\u0643 \u0642\u0628\u0644 \u0623\u064a \u0625\u0639\u0627\u062f\u0629 \u0645\u062d\u0627\u0648\u0644\u0629. ${error.message || "\u062d\u062f\u062b \u062e\u0644\u0644 \u0628\u0639\u062f \u0627\u0644\u062a\u0623\u0643\u064a\u062f"}` : error.message || "\u062a\u0639\u0630\u0631 \u062d\u0641\u0638 \u0637\u0644\u0628 \u0627\u0644\u0645\u062d\u0644", true); }
  finally { button.disabled = false; button.removeAttribute("aria-busy"); }
}

function selectPosCustomer(id) {
  clearPosCustomerIntake();
  const customer = (state.collections.get("customers") || []).find(item => item.id === id);
  if (!customer) {
    $("#posFirstName").value = "";
    $("#posLastName").value = "";
    $("#posPhone").value = "";
    return;
  }
  $("#posFirstName").value = customer.firstName || "";
  $("#posLastName").value = customer.lastName || "";
  $("#posPhone").value = customer.phone || "";
}

function toggleExpenseInventory() {
  const visible = $("#expenseCategory").value === "inventory";
  $("#expenseInventoryWrap").hidden = !visible;
  $("#expenseQuantityWrap").hidden = !visible;
  if (!visible) { $("#expenseInventoryItem").value = ""; const qty = $('#expenseForm [name="stockQuantity"]'); if (qty) qty.value = "0"; }
}

function resetExpenseForm() {
  cashierReferenceUI?.closeExpense();
  const form = $("#expenseForm");
  form.reset();
  form.dataset.idempotencyKey = "";
  form.dataset.submitting = "";
  state.editingExpenseId = "";
  $("#expenseDate").value = cairoDateKey();
  $("#expenseFormTitle").textContent = "تسجيل مصروف أو عملية شراء";
  $("#expenseSubmit").textContent = "تسجيل الحركة";
  $("#expenseCancelEdit").hidden = true;
  toggleExpenseInventory();
  refreshExpenseInventoryOptions();
}

function startExpenseEdit(id) {
  const item = (state.business.expenses || []).find(value => value.id === id);
  if (!item) return toast("المصروف غير موجود أو تم حذفه", true);
  if (item.payrollPaymentId || item.cashMovementId) return toast(item.payrollPaymentId ? "عدّل عملية الراتب من قسم الرواتب" : "المصروف مرتبط بدرج الكاش؛ سجّل حركة عكسية ثم مصروفًا جديدًا", true);
  const form = $("#expenseForm");
  state.editingExpenseId = id;
  form.elements.category.value = item.category || "other";
  form.elements.amount.value = Number(item.amount || 0);
  form.elements.branchId.value = item.branchId || "talkha";
  form.elements.dateKey.value = item.dateKey || cairoDateKey();
  form.elements.description.value = item.description || "";
  form.elements.paymentMethod.value = item.paymentMethod || "cash";
  form.elements.notes.value = item.notes || "";
  toggleExpenseInventory();
  refreshExpenseInventoryOptions();
  form.elements.inventoryItemId.value = item.inventoryItemId || "";
  form.elements.stockQuantity.value = Number(item.stockQuantity || 0);
  $("#expenseFormTitle").textContent = "تعديل الحركة المالية";
  $("#expenseSubmit").textContent = "حفظ التعديل";
  $("#expenseCancelEdit").hidden = false;
  cashierReferenceUI?.openExpense();
  form.scrollIntoView({ behavior: "smooth", block: "start" });
}

async function submitExpense(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const button = form.querySelector('button[type="submit"], button:not([type])');
  if (!button || form.dataset.submitting === "true") return;
  if (!form.reportValidity()) return;
  form.dataset.submitting = "true";
  button.disabled = true;
  try {
    const payload = Object.fromEntries(new FormData(form));
    if (state.editingExpenseId) await updateExpense({ ...payload, id: state.editingExpenseId });
    else {
      form.dataset.idempotencyKey ||= crypto.randomUUID();
      await recordExpense({ ...payload, idempotencyKey: form.dataset.idempotencyKey });
    }
    const wasEditing = Boolean(state.editingExpenseId);
    resetExpenseForm();
    await Promise.all([loadDashboard(), loadBusiness(true)]);
    await refreshCashierOperations();
    toast(wasEditing ? "تم تعديل الحركة وتحديث الحسابات" : "تم تسجيل الحركة وخصمها من صافي دخل الفرع");
  } catch (error) { toast(error.message || "تعذر تسجيل المصروف", true); }
  finally { form.dataset.submitting = ""; button.disabled = false; }
}

async function paySalary(staffId) {
  if (state.role !== "admin") return toast("صرف الرواتب متاح للأدمن فقط", true);
  const item = (state.business.payroll || []).find(value => value.id === staffId);
  if (!item) return;
  const month = state.business.month, epoch = businessRequestVersion;
  const adjustment = Number(document.querySelector(`[data-payroll-adjustment="${CSS.escape(staffId)}"]`)?.value || 0);
  const paymentMethod = document.querySelector(`[data-payroll-method="${CSS.escape(staffId)}"]`)?.value || "cash";
  const info = document.querySelector(`[data-payroll-info="${CSS.escape(staffId)}"]`);
  const fundingBranchId = paymentMethod === "cash" ? (item.branchIds?.length === 1 ? item.branchIds[0] : document.querySelector(`[data-payroll-funding="${CSS.escape(staffId)}"]`)?.value) : null;
  if (paymentMethod === "cash" && !fundingBranchId) return toast("اختر فرع صرف المرتب للعامل المشترك", true);
  const basePayload = { month, staffId, adjustment, paymentMethod, ...(fundingBranchId ? { fundingBranchId } : {}) };
  const attemptKey = JSON.stringify(basePayload);
  state.payrollAttempts ||= new Map();
  let payload = state.payrollAttempts.get(attemptKey);
  try {
    const amount = payload?.expectedEntitlement ?? Math.max(0, Number(item.netSalary || 0) + adjustment);
    const balance = payload ? {balanceVersion:payload.expectedBalanceVersion,outstandingAdvance:payload.expectedOutstandingAdvance} : await getWorkerAdvanceBalance({staffId});
    if (epoch !== businessRequestVersion || month !== state.business.month) return;
    const deduction = Math.min(Math.floor((amount+1e-9)*100)/100, Number(balance.outstandingAdvance));
    const net = amount-deduction;
    let shiftId = payload?.expectedShiftId;
    if (paymentMethod === "cash" && net>0 && !payload) {
      const cash = await getCashOperations(fundingBranchId, { payrollPreview: true });
      if (epoch !== businessRequestVersion || month !== state.business.month) return;
      if (cash.state?.status !== "OPEN" || cash.shift?.status !== "OPEN" || cash.shift.branchId !== fundingBranchId || cash.state.openShiftId !== cash.shift.id) throw Error("لا توجد وردية كاش مؤهلة مفتوحة في فرع الصرف");
      shiftId = cash.shift.id;
    }
    if (info) info.textContent = `المستحق ${money(amount)} • خصم السلف ${money(deduction)} • صافي الدفع ${money(net)} • المتبقي ${money(balance.outstandingAdvance-deduction)}${shiftId?` • الوردية ${shiftId}`:""}`;
    if (!confirm(`تأكيد تسوية راتب ${item.nameAr} عن ${month}؟\nالمستحق ${money(amount)} • خصم السلف ${money(deduction)} • صافي الدفع ${money(net)}\nمصروف الراتب: ${branchScopeLabel(item.branchIds)}${paymentMethod === "cash" ? `\nفرع الدرج: ${branchLabel(fundingBranchId)} • الوردية: ${shiftId || "لا توجد حركة نقدية للصافي صفر"}` : "\nالدفع غير نقدي"}`)) return;
    payload ||= { ...basePayload, expectedEntitlement: amount, expectedBalanceVersion:balance.balanceVersion, expectedOutstandingAdvance:balance.outstandingAdvance, ...(shiftId ? { expectedShiftId: shiftId } : {}) };
    state.payrollAttempts.set(attemptKey, payload);
    const {expectedOutstandingAdvance,...postingPayload}=payload;
    const result = await recordPayrollPayment(postingPayload);
    state.payrollAttempts.delete(attemptKey);
    await Promise.all([loadDashboard(), loadBusiness(true)]);
    toast(result.idempotent ? "التسوية مسجلة بالفعل دون تكرار الخصم" : "تم تسجيل الراتب ومصروفه وحركة الدرج المرتبطة به");
  } catch (error) {
    if (!/unavailable|deadline-exceeded|internal|network/.test(error.code || error.cause?.code || error.message || "")) state.payrollAttempts.delete(attemptKey);
    if (info) info.textContent = error.message || "تعذر تسجيل صرف الراتب";
    toast(error.message || "تعذر تسجيل صرف الراتب", true);
  }
}

let collectionRequestEpoch=0;
let packageLoadFailed=false;
let requiredPackageIds=null;
const collectionLoads = new Map(), collectionLoadVersions = new Map(), collectionCacheScopes = new Map();
function collectionReadScope(collection) {
  return JSON.stringify([collectionRequestEpoch, state.user?.uid || '', state.role, [...state.permissions].sort(), [...state.branchIds].sort(), $("#headerBranchFilter").value, collection, 100, typeof collectionSearchOptions==='function'?collectionSearchOptions(collection):'']);
}
async function loadCollection(collection, refresh = false) {
  if(collection==='packages')packageLoadFailed=false;
  const scope = collectionReadScope(collection), branchId = $("#headerBranchFilter").value;
  if (!refresh && collectionCacheScopes.get(collection) === scope && state.collections.has(collection)) return renderCollection(collection);
  let entry = collectionLoads.get(scope);
  if (!entry || refresh) {
    const filters=typeof collectionSearchOptions==='function'?collectionSearchOptions(collection):{};
    const pageSize=Object.keys(filters).length||["customers","content","reviews","offers","campaigns","walletTransactions","activityLogs","users"].includes(collection)?25:100;
    entry = {pageSize,promise: Promise.resolve().then(() => Object.keys(filters).length?getCollection(collection,pageSize,"",branchId,filters):getCollection(collection,pageSize,"",branchId))};
    collectionLoads.set(scope, entry);
  }
  collectionLoadVersions.set(collection, entry);
  const current = () => collectionReadScope(collection) === scope && collectionLoadVersions.get(collection) === entry;
  try {
    const result = await entry.promise;
    if (!current()) return;
    if(collection==='packages'&&state.role==='admin'&&typeof collectionSearchOptions==='function'){
      requiredPackageIds=null;
      const check=await getCollection('packages',30,'',branchId,{pageMode:'search',ids:newMashayaPackages.map(item=>item.id)});
      if(!current())return;requiredPackageIds=check.items.map(item=>item.id);
    }
    state.collections.set(collection, result.items || []);
    collectionCacheScopes.set(collection, scope);
    state.collectionCursors.set(collection, result.nextCursor || null);
    if(typeof collectionPaging!=='undefined')collectionPaging?.reset(collection,entry.pageSize);
    renderCollection(collection);
    $$(`[data-load-more="${CSS.escape(collection)}"]`).forEach(button => { button.hidden = !result.nextCursor; });
  } catch (error) { if (current()) {
    if(collection==='packages'){packageLoadFailed=true;renderCollection(collection);}
    toast(`تعذر تحميل ${collection}: ${error.message}`, true);
  } }
  finally { if (collectionLoads.get(scope) === entry) collectionLoads.delete(scope); }
}

async function loadPosOffers() {
  const branchId = state.role === "cashier" ? state.branchIds[0] : $("#posBranch").value;
  if (!branchId) return;
  if (state.posOffersBranch === branchId && Date.now() - state.posOffersLoadedAt < 60_000) return;
    if (state.posOffersBranch !== branchId) { state.posOffers = []; if (!state.posCatalogLoading) renderPos(); }
  try {
    const result = await getPosOffers(branchId);
    if ((state.role === "cashier" ? state.branchIds[0] : $("#posBranch").value) !== branchId) return;
    state.posOffers = result.items || [];
    state.posOffersBranch = branchId; state.posOffersLoadedAt = Date.now();
    if (!state.posCatalogLoading) renderPos();
  } catch (error) {
    state.posOffers = []; state.posOffersBranch = ""; state.posOffersLoadedAt = 0;
    toast(`تعذر تحميل عروض البيع: ${error.message}`, true);
  }
}

function renderRequiredPackageStatus() {
  const panel = $("#requiredPackagesStatus");
  if (!panel) return;
  const packages = state.collections.get("packages") || [];
  const existingIds = new Set(requiredPackageIds||packages.map(item => item.id));
  const missing = newMashayaPackages.filter(item => !existingIds.has(item.id));
  panel.hidden = state.role !== "admin";
  if (panel.hidden) return;
  const button = panel.querySelector("[data-install-required-packages]");
  if(typeof collectionSearchOptions==='function'&&requiredPackageIds===null){panel.querySelector('b').textContent='لم يكتمل التحقق من الباقات المطلوبة';$('#requiredPackagesMessage').textContent='أعد فتح القسم للتحقق بالمعرّفات من السيرفر؛ الصفحة الحالية وحدها لا تثبت غياب باقة.';button.hidden=true;return;}
  if (!state.collections.has("packages")) {
    panel.querySelector("b").textContent = packageLoadFailed ? "تعذر تحميل الباقات" : "جاري تحميل الباقات…";
    $("#requiredPackagesMessage").textContent = packageLoadFailed ? "أعد فتح القسم للمحاولة؛ تعذر التحقق من الباقات الموجودة." : "انتظر اكتمال التحميل قبل مراجعة الباقات المتاحة.";
    button.hidden = true;
    return;
  }
  const states = newMashayaPackages.map(item => `${item.nameAr}: ${existingIds.has(item.id) ? "موجودة" : "ناقصة"}`);
  $("#requiredPackagesMessage").textContent = `إجمالي الباقات: ${packages.length}. ${states.join(" • ")}. لن تُحذف أو تُستبدل أي باقة قديمة.`;
  button.hidden = missing.length === 0;
  panel.querySelector("b").textContent = missing.length ? `الباقات المطلوبة: ${3 - missing.length}/3 موجودة` : "الباقات المطلوبة الثلاث موجودة";
}

async function installRequiredPackages(button) {
  if (state.role !== "admin") return toast("إضافة الباقات متاحة للأدمن فقط", true);
  if(!state.collections.has('packages'))return toast('انتظر تحميل الباقات الحالية أولًا',true);
  if(typeof collectionSearchOptions==='function'&&requiredPackageIds===null)return toast('انتظر التحقق من الباقات المطلوبة',true);
  const existingIds = new Set(requiredPackageIds||(state.collections.get("packages") || []).map(item => item.id));
  const missing = newMashayaPackages.filter(item => !existingIds.has(item.id));
  if (!missing.length) return toast("الباقات الثلاث موجودة بالفعل");
  if (!confirm(`سيتم إنشاء ${missing.length} باقات ناقصة بفرع المشاية فقط، دون تعديل الباقات الحالية. متابعة؟`)) return;
  await withButtonBusy(button, async () => {
    await Promise.all(missing.map(item => saveEntity("packages", item.id, item)));
    await loadCollection("packages", true);
    toast("تمت إضافة الباقات الناقصة بالتفاصيل والاختيارات والأسعار");
  }).catch(error => toast(error.message || "تعذر إضافة الباقات", true));
}

async function loadMoreCollection(collection, button) {
  if(typeof collectionPaging!=='undefined'&&collectionPaging?.supports(collection)){await collectionPaging.navigate(collection);return;}
  const cursor = state.collectionCursors.get(collection);
  const epoch = collectionRequestEpoch, branchId = $("#headerBranchFilter").value;
  if (!cursor) return;
  await withButtonBusy(button, async () => {
    const result = await getCollection(collection, 100, cursor, branchId);
    if (epoch !== collectionRequestEpoch || branchId !== $("#headerBranchFilter").value) return;
    const current = state.collections.get(collection) || [];
    const merged = new Map([...current, ...(result.items || [])].map(item => [item.id, item]));
    state.collections.set(collection, boundedCollectionWindow(current,result.items||[],state.posCart.map(item=>item.id)));
    state.collectionCursors.set(collection, result.nextCursor || null);
    button.hidden = !result.nextCursor;
    renderCollection(collection);
  }).catch(error => toast(error.message || "تعذر تحميل المزيد", true));
}

function inventoryRow(item) {
  const id = escapeAttr(item.id);
  const lowStock = Number(item.stockQty || 0) <= Number(item.minStock || 0);
  return `<tr role="row" data-inventory-row="${id}">
    <th scope="row" role="rowheader">${escapeHtml(item.nameAr || item.name || item.id)}</th>
    <td role="cell" data-label="النوع">${escapeHtml(inventoryCategory(item.category))}</td>
    <td role="cell" data-label="الفرع">${escapeHtml(branchLabel(item.branchId))}</td>
    <td role="cell" data-label="الرصيد"><bdi>${Number(item.stockQty || 0)} ${escapeHtml(item.unit || "قطعة")}</bdi>${lowStock ? ` <span class="mz-stock-status" data-tone="warning">الرصيد منخفض</span>` : ""}</td>
    <td role="cell" data-label="سعر البيع"><bdi>${money(item.sellingPrice)}</bdi></td>
    <td role="cell" data-label="الحالة"><span class="mz-stock-status" data-tone="${item.active === false ? "muted" : "active"}">${item.active === false ? "موقوف" : "نشط"}</span></td>
    <td role="cell" class="mz-stock-row-controls"><button class="mz-stock-button" type="button" data-inventory-details="${id}" aria-haspopup="dialog">التفاصيل</button>
      <details class="mz-stock-disclosure" name="inventory-actions" data-native-disclosure><summary class="mz-stock-button">المزيد</summary>
      </details>
    </td>
  </tr>`;
}

function renderInventoryActions(disclosure, open = disclosure.open) {
  if (!open) {
    const summary = disclosure.firstElementChild;
    while (summary?.nextSibling) summary.nextSibling.remove();
    return;
  }
  if (disclosure.children.length > 1) return;
  const item = state.collections.get("inventoryItems")?.find(value => value.id === disclosure.closest("[data-inventory-row]").dataset.inventoryRow);
  if (!item) return;
  const id = escapeAttr(item.id);
  disclosure.insertAdjacentHTML("beforeend", `
        <button class="mz-stock-button" type="button" data-edit-collection="inventoryItems" data-edit-id="${id}">تعديل</button>
        ${"active" in item ? `<button class="mz-stock-button" type="button" data-toggle-collection="inventoryItems" data-toggle-id="${id}">${item.active === false ? "تفعيل" : "إيقاف"}</button>` : ""}
        <button class="mz-stock-button mz-stock-danger" type="button" data-delete-collection="inventoryItems" data-delete-id="${id}">حذف</button>
  `);
}

let inventoryDetailsMarkup = "";
function openInventoryDetails(id) {
  const item = state.collections.get("inventoryItems")?.find(value => value.id === id);
  if (!item) return;
  const title = $("#inventoryDetailsTitle");
  const name = item.nameAr || item.name || item.id;
  if (title.textContent !== name) title.textContent = name;
  const data = [
    ["النوع", inventoryCategory(item.category)],
    ["الفرع", branchLabel(item.branchId)],
    ["الرصيد", `${Number(item.stockQty || 0)} ${item.unit || "قطعة"}`],
    ["سعر البيع", money(item.sellingPrice)],
    ["سعر التكلفة", money(item.costPrice)],
    ["حد تنبيه النقص", Number(item.minStock || 0)],
    ["الحالة", item.active === false ? "موقوف" : "نشط"],
  ];
  const markup = data.map(([label, value]) => `<dt>${label}</dt><dd><bdi>${escapeHtml(value)}</bdi></dd>`).join("");
  if (markup !== inventoryDetailsMarkup) {
    $("#inventoryDetailsBody").innerHTML = markup;
    inventoryDetailsMarkup = markup;
  }
  $("#inventoryDetails").showModal();
}

function renderCollection(collection) {
  if(typeof collectionPaging!=='undefined')collectionPaging?.decorate(collection);
  if (collection === "inventoryItems") {
    const allItems = state.collections.get(collection) || [];
    $$('entity-panel[data-collection="inventoryItems"]').forEach(panel => {
      const view = panel.dataset.inventoryView || "all";
      const viewQuery = panel.querySelector('[data-entity-search="inventoryItems"]')?.value.trim().toLowerCase() || "";
      const visible = allItems.filter(item => (!viewQuery || [item.nameAr, item.nameEn, item.id, item.branchId, inventoryCategory(item.category)].some(value => String(value || "").toLowerCase().includes(viewQuery)))).sort((a, b) => Number(a.sortOrder || 0) - Number(b.sortOrder || 0) || String(a.nameAr || a.id).localeCompare(String(b.nameAr || b.id), "ar"));
      const target = panel.querySelector(`[data-list="inventoryItems-${CSS.escape(view)}"]`) || panel.querySelector('[data-list="inventoryItems"]');
      if (!target) return;
      if (target.matches("#inventory tbody")) {
        target.innerHTML = visible.map(inventoryRow).join("") || '<tr role="row" class="mz-stock-empty"><td role="cell" colspan="7"><p role="status">لا توجد بضاعة مطابقة للبحث.</p></td></tr>';
      } else target.innerHTML = visible.map(item => entityCard("inventoryItems", item)).join("") || '<div class="entity-card filter-empty"><p>لا توجد بضاعة مطابقة للبحث.</p></div>';
    });
    return;
  }
  const query = document.querySelector(`[data-entity-search="${CSS.escape(collection)}"]`)?.value.trim().toLowerCase() || "";
  let canonicalQuery = ""; try { canonicalQuery = normalizePhone(query); } catch {}
  const serverSearch=typeof collectionSearchOptions==='function'&&collectionSearchOptions(collection).pageMode==='search';
  let items = (state.collections.get(collection) || []).filter(item => !query || serverSearch || [item.nameAr, item.nameEn, item.name, item.comment, item.titleAr, item.titleEn, item.specialtyAr, item.code, item.bookingCode, item.id, item.firstName, item.lastName, item.phone, item.email, item.action, item.key, item.questionAr, item.questionEn, `${item.firstName || ""} ${item.lastName || ""}`].some(value => String(value || "").toLowerCase().includes(query)) || (canonicalQuery && whatsappPhone(item.phone) === `2${canonicalQuery}`)).sort((a, b) => Number(b.featured || 0) - Number(a.featured || 0) || Number(a.sortOrder || 0) - Number(b.sortOrder || 0) || String(a.nameAr || a.name || a.titleAr || `${a.firstName || ""} ${a.lastName || ""}`.trim() || a.id || "").localeCompare(String(b.nameAr || b.name || b.titleAr || `${b.firstName || ""} ${b.lastName || ""}`.trim() || b.id || ""), "ar"));
  if (collection === "categories") {
    fillCategoryFilter("#serviceCategoryFilter", $("#serviceCategoryFilter")?.value || "");
  }
  if (collection === "services") {
    const category = $("#serviceCategoryFilter")?.value || "";
    if (!query && !category) items = [];
    else if (category && category !== "all") items = items.filter(item => item.categoryId === category);
    items = items.slice(0, 40);
    if ($("#servicesVisibleCount")) $("#servicesVisibleCount").textContent = items.length ? `${items.length} خدمة ظاهرة` : (!query && !category ? "اختر تصنيفًا أو ابحث" : "لا توجد نتائج");
  }
  if (collection === "categories" || collection === "services") {
    const targets=$$(`[data-list="${collection}"]`);
    const actions=(item)=>`<div class="catalog-row-actions">${collection === "categories" ? `<button class="category-view${$("#serviceCategoryFilter")?.value===item.id?" is-active":""}" data-service-category="${escapeAttr(item.id)}" aria-pressed="${$("#serviceCategoryFilter")?.value===item.id}">عرض الخدمات</button>` : ""}<button data-edit-collection="${collection}" data-edit-id="${escapeAttr(item.id)}">تعديل</button>${"active" in item?`<button data-toggle-collection="${collection}" data-toggle-id="${escapeAttr(item.id)}">${item.active===false?"تفعيل":"إيقاف"}</button>`:""}<button class="delete" data-delete-collection="${collection}" data-delete-id="${escapeAttr(item.id)}">حذف</button></div>`;
    const rows=items.map(item=>collection==="categories"
      ? `<tr><td><strong>${escapeHtml(item.nameAr||item.id)}</strong></td><td>${Number(item.sortOrder||0)}</td><td>${escapeHtml(branchScopeLabel(item.branchIds))}</td><td><span class="catalog-status ${item.active===false?"is-inactive":""}">${item.active===false?"متوقف":"نشط"}</span></td><td>${actions(item)}</td></tr>`
      : `<tr><td><strong>${escapeHtml(item.nameAr||item.id)}</strong></td><td>${escapeHtml((state.collections.get("categories")||[]).find(row=>row.id===item.categoryId)?.nameAr||"—")}</td><td>${money(item.price)}</td><td>${Number(item.duration)||0} د</td><td>${escapeHtml(branchScopeLabel(item.branchIds))}</td><td><span class="catalog-status ${item.active===false?"is-inactive":""}">${item.active===false?"متوقفة":"نشطة"}</span></td><td>${actions(item)}</td></tr>`).join("");
    const headers=collection==="categories"?["التصنيف","الترتيب","الفروع","الحالة","الإجراءات"]:["الخدمة","التصنيف","السعر","المدة","الفروع","الحالة","الإجراءات"];
    targets.forEach(target=>{target.classList.add("catalog-table-host");target.innerHTML=`<div class="table-scroll catalog-table-scroll" tabindex="0" role="region" aria-label="${collection==="categories"?"جدول التصنيفات":"جدول الخدمات"}"><table class="catalog-management-table"><thead><tr>${headers.map(label=>`<th scope="col">${label}</th>`).join("")}</tr></thead><tbody>${rows||`<tr><td colspan="${headers.length}"><p class="empty-state">${collection==="services"&&!query&&!$("#serviceCategoryFilter")?.value?"اختر تصنيفًا أو ابحث لعرض الخدمات.":"لا توجد بيانات مطابقة."}</p></td></tr>`}</tbody></table></div>`;});
    return;
  }
  if (collection === "reviews") {
    const filter = $("#reviewStatusFilter")?.value || "all";
    if (filter !== "all") items = items.filter(item => filter === "featured" ? item.featured === true : (item.status || (item.active ? "published" : "pending")) === filter);
  }
  if (collection === "customers") {
    const allCustomers = state.collections.get("customers") || [];
    const segment = $("#customerSegmentFilter")?.value || "all";
    const cutoff = Date.now() - 60 * 86400000;
    if (segment === "recent") items = items.filter(item => new Date(item.lastBookingAt || 0).getTime() >= cutoff);
    if (segment === "inactive") items = items.filter(item => !item.lastBookingAt || new Date(item.lastBookingAt).getTime() < cutoff);
    if (segment === "vip") items = items.filter(item => Number(item.totalSpent || 0) > 0).sort((a, b) => Number(b.totalSpent || 0) - Number(a.totalSpent || 0)).slice(0, 50);
    if (segment === "rewards") items = items.filter(item => Number(item.pointsBalance || 0) > 0 || Number(item.cashbackBalance || 0) > 0);
    const summary = $("#customerSegmentSummary");
    if (summary) summary.innerHTML = `<span><b>${items.length}</b> نتيجة ظاهرة</span><span><b>${allCustomers.length}</b> عميل في الصفحة الحالية</span><span>البحث من السيرفر ببداية الحقل المختار • تقسيم العملاء حسب الصفحة المعروضة</span>`;
  }
  if (collection === "settings") { fillSettings(items[0] || {}); return; }
  const targets = $$(`[data-list="${collection}"]`);
  if(collection==='packages'&&!state.collections.has(collection)){
    targets.forEach(target=>{target.innerHTML=`<p class="empty-state" role="status">${packageLoadFailed?'تعذر تحميل الباقات؛ أعد فتح القسم للمحاولة.':'جاري تحميل الباقات…'}</p>`;});
    renderRequiredPackageStatus();return;
  }
  targets.forEach(target => { target.innerHTML = items.map(item => entityCard(collection, item, ["customers", "activityLogs", "users"].includes(collection))).join("") || `<div class="entity-card filter-empty"><p>${collection === "services" && !query && !$("#serviceCategoryFilter")?.value ? "اختر تصنيفًا من القائمة أو ابحث باسم الخدمة." : "لا توجد بيانات."}</p></div>`; });
  if (collection === "packages") renderRequiredPackageStatus();
  if (collection === "staff") renderStaffSummary();
  if (collection === "content") {
    ["gallery", "result", "hair-system", "celebrity", "news"].forEach(type => {
      const target = $(`[data-list="content-${type}"]`);
      if (target) target.innerHTML = items.filter(item => item.type === type).map(item => entityCard("content", item)).join("") || '<div class="entity-card"><p>لا توجد بيانات.</p></div>';
    });
  }
}

const staffPresentationFields = new Set(['nameAr','specialtyAr','bioAr','imageUrl','imageFile','sortOrder']);
function staffPresentationCard(item){return `<article class="entity-card"><img class="entity-avatar" src="${escapeAttr(safeMediaUrl(item.imageUrl)||'/assets/el-mezaen-logo.jpeg')}" alt="" loading="lazy" decoding="async"><h3>${escapeHtml(item.nameAr||item.id)}</h3><p>${escapeHtml(item.specialtyAr||'')}</p><p>${escapeHtml(item.bioAr||'')}</p><p>${escapeHtml(item.branchIds?.length?branchScopeLabel(item.branchIds):'غير مربوط بفرع')} • ${item.active===false?'غير نشط':'نشط'}</p><footer><button data-edit-collection="staff" data-edit-id="${escapeAttr(item.id)}">تعديل العرض على الموقع</button></footer></article>`;}
function staffManagementCard(item, health, readonly = false) {
  const name = item.nameAr || item.name || item.id;
  const stateLabel = item.active === false ? "غير نشط" : health?.available ? "متاح" : "نشط";
  const details = health ? `<div class="staff-data-health"><p>الحالة: ${health.active ? "نشط" : "غير نشط"} • التوفر: ${health.available ? "متاح" : "غير متاح"}</p><p>الفروع: ${escapeHtml(health.branchIds.join("، ") || "غير مربوط بفرع")}</p>${health.missing ? '<b class="stock-warning">غير مربوط بفرع</b>' : ""}${health.invalid.length ? '<b class="stock-warning">ربط فرع غير صالح</b>' : ""}<p>الحساب المرتبط: ${escapeHtml(health.linkedUid || "غير مربوط")}</p><p>الصورة: ${health.photo ? "مرفوعة" : "لم تُرفع بعد"}</p>${state.role === "admin" ? `<button data-edit-collection="staff" data-edit-id="${escapeAttr(item.id)}">تحديد فروع العامل</button>` : ""}</div>` : "";
  const actions = readonly ? "" : `<footer><button type="button" data-worker-availability="${escapeAttr(item.id)}" data-worker-branch="${escapeAttr(item.branchIds?.[0] || "")}">إدارة التوفر</button><button data-edit-collection="staff" data-edit-id="${escapeAttr(item.id)}">تعديل</button>${"active" in item ? `<button data-toggle-collection="staff" data-toggle-id="${escapeAttr(item.id)}">${item.active === false ? "تفعيل" : "إيقاف"}</button>` : ""}<button class="delete" data-delete-collection="staff" data-delete-id="${escapeAttr(item.id)}">حذف</button></footer>`;
  return `<article class="entity-card staff-entity-card ${item.active === false || item.available === false ? "inactive" : ""}"><header class="staff-card-identity"><img class="entity-avatar" src="${escapeAttr(safeMediaUrl(item.imageUrl) || "/assets/el-mezaen-logo.jpeg")}" alt="" loading="lazy" decoding="async"><div class="staff-card-name"><h3>${escapeHtml(name)}</h3><p>${escapeHtml(item.specialtyAr || item.role || "فريق العمل")}</p>${item.phone ? `<small>${escapeHtml(item.phone)}</small>` : ""}</div><span class="staff-card-state ${item.active === false ? "is-inactive" : ""}">${stateLabel}</span></header><div class="staff-card-metrics"><div><span>الحجوزات</span><strong>${Number(item.bookingCount || 0)}</strong></div><div><span>الإيراد</span><strong>${money(item.revenueTotal)}</strong></div><div><span>الراتب</span><strong>${money(item.baseSalary)}</strong></div><div><span>الهدف الشهري</span><strong>${money(item.monthlyTarget)}</strong></div></div><details class="staff-operational-details"><summary>تفاصيل الحساب والفروع</summary>${details}<p class="staff-secondary-detail">${escapeHtml(item.addressAr || item.reasonAr || item.bodyAr || item.email || item.id)}</p><p class="staff-secondary-detail">حافز الهدف: ${Number(item.targetBonusPercent || 0)}%</p></details>${actions}</article>`;
}
function entityCard(collection, item, readonly = false) {
  if(collection==='staff'&&state.staffPresentation)return staffPresentationCard(item);
  if(collection==='staff'&&!readonly)return staffManagementCard(item,staffBranchHealth(item,state.collections.get('branches')?.length?state.collections.get('branches').map(b=>b.id):undefined),readonly);
  if (collection === "customers") return customerCard(item);
  if (collection === "activityLogs") return activityCard(item);
  if (collection === "reviews") return reviewCard(item);
  const title = item.nameAr || item.name || item.titleAr || item.code || item.date || item.key || item.customerName || item.email || item.action || item.id;
  const category = collection === "services" ? (state.collections.get("categories") || []).find(value => value.id === item.categoryId) : null;
  const detail = collection === "services" ? `${category?.nameAr || item.categoryId || "بدون تصنيف"} • ${money(item.price)}${Number(item.duration) ? ` • ${Number(item.duration)} دقيقة` : ""} • ${branchScopeLabel(item.branchIds)}`
    : collection === "categories" ? `ترتيب الظهور: ${Number(item.sortOrder || 0)} • ${branchScopeLabel(item.branchIds)}`
    : collection === "packages" ? `${money(item.price)}${Number(item.duration) ? ` • ${Number(item.duration)} دقيقة` : ""}`
    : collection === "offers" ? `${money(item.newPrice)}${Number(item.oldPrice || 0) > Number(item.newPrice || 0) ? ` • التوفير ${money(Number(item.oldPrice) - Number(item.newPrice))}` : ""}${item.endAt ? " • عرض محدد المدة" : ""}`
    : collection === "inventoryItems" ? `${inventoryCategory(item.category)} • بيع ${money(item.sellingPrice)} • رصيد ${Number(item.stockQty || 0)} ${item.unit || "قطعة"} • ${branchLabel(item.branchId)}`
    : collection === "drinks" ? `${drinkType(item.type)} • ${money(item.price)} • ${branchLabel(item.branchId)}${item.drinkOptions?.length ? ` • التحضير: ${item.drinkOptions.join("، ")}` : ""}`
    : collection === "reviews" ? `${"★".repeat(Math.max(1, Math.min(5, Number(item.rating || 5))))} • ${item.comment || "بدون تعليق"}${item.verified ? " • حجز موثّق" : ""}`
    : collection === "branches" ? `${item.addressAr || "بدون عنوان"} • GPS ${item.latitude ?? "غير مضبوط"}, ${item.longitude ?? "غير مضبوط"} • نطاق ${Number(item.attendanceRadiusMeters || 0) || "غير مضبوط"} متر`
    : item.addressAr || item.specialtyAr || item.reasonAr || item.bodyAr || item.phone || item.collection || item.role || item.id;
  const contentPreview = collection === "content" ? `<div class="entity-media">${item.imageUrl ? `<img src="${escapeAttr(safeMediaUrl(item.imageUrl))}" alt="" loading="lazy" decoding="async">` : `<span>${isVideoContent(item) ? "▶" : "▧"}</span>`}${isVideoContent(item) ? '<b>فيديو</b>' : ""}</div><p class="entity-branch">${escapeHtml(branchScopeLabel(item.branchIds))}</p>` : "";
  const packageDetails = collection === "packages" ? `<div class="admin-package-details">
    <span class="admin-package-branch">${escapeHtml(item.branchLabelAr || branchScopeLabel(item.branchIds))}</span>
    ${Number(item.originalPrice || 0) > Number(item.price || 0) ? `<p class="admin-package-price"><del>${money(item.originalPrice)}</del><b>${money(item.price)}</b></p>` : ""}
    ${Array.isArray(item.includedItemsAr) && item.includedItemsAr.length ? `<ul>${item.includedItemsAr.map(value => `<li>${escapeHtml(value)}</li>`).join("")}</ul>` : '<p class="admin-package-warning">الخدمات المضمنة لم تُحدد بعد.</p>'}
    ${(item.choiceGroups || []).map(group => `<p class="admin-package-choice"><b>${escapeHtml(group.labelAr || "اختيار مطلوب")}:</b> ${(group.options || []).map(option => escapeHtml(option.labelAr || option.id)).join(" أو ")}</p>`).join("")}
    ${item.termsAr ? `<small>${escapeHtml(item.termsAr)}</small>` : ""}
  </div>` : "";
  const health=collection==='staff'?staffBranchHealth(item,state.collections.get('branches')?.length?state.collections.get('branches').map(b=>b.id):undefined):null;
  const staffHealth=health?`<div class="staff-data-health"><p>نشط: ${health.active?'نعم':'لا'} • متاح: ${health.available?'نعم':'لا'}</p><p>الفروع: ${escapeHtml(health.branchIds.join('، ')||'غير مربوط بفرع')}</p>${health.missing?'<b class="stock-warning">غير مربوط بفرع</b>':''}${health.invalid.length?'<b class="stock-warning">ربط فرع غير صالح</b>':''}<p>الحساب المرتبط: ${escapeHtml(health.linkedUid||'غير مربوط')}</p><p>الصورة: ${health.photo?'مرفوعة':'لم تُرفع بعد'}</p>${state.role==='admin'?`<button data-edit-collection="staff" data-edit-id="${escapeAttr(item.id)}">تحديد فروع العامل</button>`:''}</div>`:'';
  const selectedCategory = collection === "categories" && $("#serviceCategoryFilter")?.value === item.id;
  const actions = collection === "branches" ? `<footer><button data-edit-collection="branches" data-edit-id="${escapeAttr(item.id)}">تعديل الموقع والنطاق</button></footer>` : `<footer>${collection === "staff" ? `<button type="button" data-worker-availability="${escapeAttr(item.id)}" data-worker-branch="${escapeAttr(item.branchIds?.[0]||'')}">إدارة التوفر</button>` : ""}${collection === "offers" ? `${state.permissions.has("campaigns") || state.role === "admin" ? `<button data-offer-campaign="${escapeAttr(item.id)}">إرسال العرض للعملاء</button>` : ""}${(state.permissions.has("campaigns") && state.permissions.has("customers")) || state.role === "admin" ? `<button class="offer-send" data-prepare-offer-messages="${escapeAttr(item.id)}">إرسال للعملاء يدويًا</button>` : ""}` : ""}${collection === "offers" ? `<button data-preview-offer="${escapeAttr(item.id)}">معاينة</button><button data-book-offer="${escapeAttr(item.id)}">احجز العرض</button>` : ""}${collection === "categories" ? `<button class="category-view${selectedCategory ? " is-active" : ""}" data-service-category="${escapeAttr(item.id)}" aria-pressed="${selectedCategory}">عرض الخدمات</button>` : ""}<button data-edit-collection="${collection}" data-edit-id="${escapeAttr(item.id)}">تعديل</button>${"active" in item ? `<button data-toggle-collection="${collection}" data-toggle-id="${escapeAttr(item.id)}">${collection === "reviews" ? item.active ? "إخفاء" : "نشر" : item.active === false ? "تفعيل" : "إيقاف"}</button>` : ""}<button class="delete" data-delete-collection="${collection}" data-delete-id="${escapeAttr(item.id)}">حذف</button></footer>`;
  return `<article class="entity-card ${item.active === false || item.available === false ? "inactive" : ""}">${collection === "staff" ? `<img class="entity-avatar" src="${escapeAttr(safeMediaUrl(item.imageUrl) || "/assets/el-mezaen-logo.jpeg")}" alt="" loading="lazy" decoding="async">` : ""}${contentPreview}<h3>${escapeHtml(title)}</h3>${staffHealth}<p>${escapeHtml(detail)}</p>${packageDetails}${collection === "coupons" ? `<p>استخدام: ${Number(item.usageCount || 0)} • خصومات: ${money(item.discountTotal || 0)}</p>` : ""}${collection === "staff" ? `<p>حجوزات: ${Number(item.bookingCount || 0)} • إيراد: ${money(item.revenueTotal || 0)}<br>راتب: ${money(item.baseSalary)} • تارجت: ${money(item.monthlyTarget)} • زيادة: ${Number(item.targetBonusPercent || 0)}%</p>` : ""}${collection === "inventoryItems" && Number(item.stockQty || 0) <= Number(item.minStock || 0) ? '<b class="stock-warning">⚠ الرصيد منخفض</b>' : ""}${collection === "reviews" ? `<b class="review-state">${item.active ? "منشور على الموقع" : "بانتظار المراجعة"}</b>` : ""}${readonly ? "" : actions}</article>`;
}

function activityCard(item) {
  const actions = { create: "إضافة سجل", update: "تعديل سجل", delete: "حذف سجل", "booking-created": "إنشاء حجز", "booking-confirmed": "تأكيد حجز", "booking-cancelled": "إلغاء حجز", "booking-completed": "إكمال حجز", "booking-no_show": "عدم حضور", "reschedule-booking": "تغيير موعد حجز", "customer-cancel-booking": "إلغاء العميل للحجز", "open-cash-shift": "فتح وردية", "close-cash-shift": "إغلاق وردية", "cash-in": "إضافة كاش", "cash-out": "سحب كاش", "record-expense": "تسجيل مصروف", "update-expense": "تعديل مصروف", "set-branch-monthly-target": "تعديل هدف الفرع", "report-rebuilt": "إعادة بناء تقرير", "report-generation-failed": "تعذر إنشاء تقرير تلقائي", "password-change-client-confirmed": "تأكيد تغيير كلمة المرور من التطبيق", "set-user-role": "تعديل صلاحيات حساب", "create-user-account": "إنشاء حساب", "secure-delete-user": "حذف حساب", "wallet-adjustment": "تعديل محفظة", "mark-paid": "تسجيل دفع", "refund-order": "استرداد مبلغ", "create-pos-order": "إنشاء شيك", "checkout-booking": "دفع وإكمال حجز" };
  const actor = item.actorName || item.userName || item.userEmail || item.actorUid || item.userId || "عميل الموقع";
  const actorId = item.actorUid || item.userId;
  const actorDetail = [item.actorRole || "", actorId ? `UID: ${actorId}` : "", item.branchId ? branchLabel(item.branchId) : ""].filter(Boolean).join(" • ");
  const target = item.targetUserName || item.targetUserEmail || item.deletedUserName || item.deletedUserEmail || item.entityId || item.targetId || "—";
  const change = item.action === "set-user-role" ? `${({ manager: "مدير", cashier: "كاشير" })[item.beforeRole] || item.beforeRole || "—"} ← ${({ manager: "مدير", cashier: "كاشير" })[item.afterRole] || item.afterRole || "—"}` : (item.collection || "");
  const details = item.action === "report-generation-failed" && item.failedDates?.length ? `أيام ناقصة: ${item.failedDates.join("، ")}` : change;
  return `<article class="activity-card"><div class="activity-action"><b>${escapeHtml(actions[item.action] || item.action || "نشاط")}</b><time>${escapeHtml(dateTime(item.createdAt))}</time></div><div><span>نفّذه</span><strong>${escapeHtml(actor)}</strong>${actorDetail ? `<small>${escapeHtml(actorDetail)}</small>` : ""}</div><div><span>على</span><strong>${escapeHtml(target)}</strong><small>${escapeHtml(details)}</small></div></article>`;
}

function reviewCard(item) {
  const status = item.status || (item.active ? "published" : "pending");
  const statusText = ({ pending: "بانتظار المراجعة", published: "منشور", rejected: "مرفوض" })[status] || status;
  return `<article class="entity-card review-admin-card ${status !== "published" ? "inactive" : ""}"><header><div class="customer-avatar">${escapeHtml(String(item.name || "ع").charAt(0))}</div><div><h3>${escapeHtml(item.name || "عميل")}</h3><span class="review-stars">${"★".repeat(Math.max(1, Math.min(5, Number(item.rating || 5))))}${"☆".repeat(5 - Math.max(1, Math.min(5, Number(item.rating || 5))))}</span></div>${item.featured ? '<b class="featured-review">★ مميز</b>' : ""}</header><p>${escapeHtml(item.comment || "")}</p><div class="review-meta"><span>${escapeHtml(statusText)}</span>${item.verified ? "<b>✓ حجز موثّق</b>" : ""}${item.bookingCode ? `<small>${escapeHtml(item.bookingCode)}</small>` : ""}</div>${item.adminReply ? `<blockquote><b>رد الإدارة:</b> ${escapeHtml(item.adminReply)}</blockquote>` : ""}<footer><button data-edit-collection="reviews" data-edit-id="${escapeAttr(item.id)}">تعديل ورد</button>${status !== "published" ? `<button class="approve" data-review-action="publish" data-review-id="${escapeAttr(item.id)}">نشر</button>` : ""}${status !== "rejected" ? `<button class="delete" data-review-action="reject" data-review-id="${escapeAttr(item.id)}">رفض</button>` : ""}${status === "published" ? `<button data-review-action="feature" data-review-id="${escapeAttr(item.id)}" data-review-featured="${item.featured ? "true" : "false"}">${item.featured ? "إلغاء التثبيت" : "تثبيت كمميز"}</button>` : ""}<button class="delete" data-delete-collection="reviews" data-delete-id="${escapeAttr(item.id)}">حذف</button></footer></article>`;
}

function customerCard(item) {
  const name = `${item.firstName || ""} ${item.lastName || ""}`.trim() || "عميل بدون اسم";
  const initial = name.replace(/^ال/, "").trim().charAt(0) || "ع";
  const phone = String(item.phone || "");
  return `<article class="entity-card customer-card"><div class="customer-avatar">${escapeHtml(initial)}</div><div class="customer-identity"><h3>${escapeHtml(name)}</h3><p><a href="tel:+2${escapeAttr(phone)}">${escapeHtml(phone || "لا يوجد رقم")}</a></p></div><dl class="customer-details"><div><dt>الفرع</dt><dd>${escapeHtml(item.lastBranchId ? branchLabel(item.lastBranchId) : "—")}</dd></div><div><dt>الحجوزات</dt><dd>${Number(item.bookingCount || 0)}</dd></div><div><dt>إجمالي المدفوع</dt><dd>${money(item.totalSpent)}</dd></div><div><dt>آخر زيارة</dt><dd>${escapeHtml(dateTime(item.lastBookingAt))}</dd></div><div><dt>النقاط</dt><dd>${Number(item.pointsBalance||0)}</dd></div><div><dt>الكاش باك</dt><dd>${money(item.cashbackBalance)}</dd></div></dl><footer><button class="customer-open" data-open-customer="${escapeAttr(item.id)}">فتح</button>${(state.permissions.has("campaigns") && state.permissions.has("customers")) || state.role === "admin" ? `<button data-manual-whatsapp-offer="${escapeAttr(item.id)}">إرسال عرض يدوي</button>` : ""}${state.role==="admin"?`<button data-wallet-adjust="${escapeAttr(item.id)}">المحفظة</button>`:""}${state.role==="admin"?`<button data-whatsapp-consent="${escapeAttr(item.id)}" data-current-consent="${item.whatsappOptIn===true}">${item.whatsappOptIn===true?"إلغاء التسويق":"موافقة واتساب"}</button>`:""}</footer></article>`;
}

async function openManualWhatsappOffer(customerId) {
  const customer = (state.collections.get("customers") || []).find(item => item.id === customerId);
  if (!customer) return toast("تعذر العثور على العميل", true);
  const phone = whatsappPhone(customer.phone);
  if (!phone) return toast("رقم واتساب العميل غير صحيح", true);
  const name = `${customer.firstName || ""} ${customer.lastName || ""}`.trim() || "عميلنا";
  const initial = `أهلًا ${name} 👋\nعندنا عرض جديد من مزين مصر.\nللتفاصيل والحجز: https://el-mezaen-talkha.vercel.app/`;
  const message = prompt("راجع رسالة العرض قبل فتح واتساب", initial);
  if (!message?.trim()) return;
  await openCheckedWhatsapp(phone, message.trim(), customerId);
  toast("تم فتح محادثة العميل؛ راجع الرسالة واضغط إرسال يدويًا");
}

async function openCheckedWhatsapp(phone, message, customerId, offerId = "") {
  const tab = window.open("about:blank", "_blank");
  if (tab) tab.opener = null;
  try { await checkWhatsappMarketingRecipient(customerId, offerId); }
  catch (error) { tab?.close(); throw error; }
  const url = `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
  if (tab && !tab.closed) tab.location.href = url;
  else location.href = url;
}

function manualOfferMessage(offer) {
  const endDate = offer.endAt ? new Date(offer.endAt) : null;
  const end = endDate && Number.isFinite(endDate.getTime()) ? new Intl.DateTimeFormat("ar-EG", { dateStyle: "medium", timeZone: "Africa/Cairo" }).format(endDate) : "";
  const price = Number(offer.oldPrice || 0) > Number(offer.newPrice || 0) ? `بدل ${money(offer.oldPrice)} — الآن ${money(offer.newPrice)}` : `السعر ${money(offer.newPrice)}`;
  return [`أهلًا {{name}} 👋`, `عرض جديد من مزين مصر: ${offer.nameAr || "عرض خاص"}`, offer.descriptionAr || "", price, end ? `العرض ساري حتى ${end}` : "", "للتفاصيل والحجز: https://el-mezaen-talkha.vercel.app/"].filter(Boolean).join("\n");
}

function renderManualOfferDialog() {
  const { offer, recipients, nextCursor, opened, message } = state.manualOffer;
  if (!offer) return;
  const valid = recipients.filter(customer => whatsappPhone(customer.phone) && customer.whatsappOptIn === true);
  const consented = valid.filter(customer => customer.whatsappOptIn === true).length;
  const openedCount = valid.filter(customer => opened.has(customer.id)).length;
  $("#manualOfferTitle").textContent = offer.nameAr || "العرض";
  $("#manualOfferMessage").value = message;
  $("#manualOfferSummary").innerHTML = `<b>${valid.length}</b> عميل برقم صالح • <b>${consented}</b> لديهم موافقة تسويق • تم فتح <b>${openedCount}</b> محادثة${nextCursor ? " • توجد دفعة أخرى" : ""}`;
  $("#manualOfferRecipients").innerHTML = valid.map(customer => {
    const name = `${customer.firstName || ""} ${customer.lastName || ""}`.trim() || "عميلنا";
    const wasOpened = opened.has(customer.id);
    return `<article class="manual-offer-recipient ${wasOpened ? "opened" : ""}"><div><b>${escapeHtml(name)}</b><small>${escapeHtml(customer.phone || "")}</small></div><span>${customer.whatsappOptIn === true ? "✓ موافقة مسجلة" : "⚠ بلا موافقة مسجلة"}</span><button type="button" data-open-offer-recipient="${escapeAttr(customer.id)}">${wasOpened ? "فتح مرة أخرى" : "فتح واتساب"}</button></article>`;
  }).join("") || '<p class="empty-state">لا توجد أرقام واتساب صالحة في هذه الدفعة.</p>';
  $("#manualOfferLoadMore").hidden = !nextCursor;
  $("#manualOfferNext").disabled = !valid.some(customer => !opened.has(customer.id));
}

async function loadManualOfferRecipients(cursor = "") {
  const result = await getCollection("customers", 100, cursor);
  const offerBranches = Array.isArray(state.manualOffer.offer?.branchIds) ? state.manualOffer.offer.branchIds : [];
  const eligible = (result.items || []).filter(customer => customer.whatsappOptIn === true && customer.lastBranchId && offerBranches.includes(customer.lastBranchId));
  const merged = new Map([...state.manualOffer.recipients, ...eligible].map(customer => [customer.id, customer]));
  state.manualOffer.recipients = [...merged.values()];
  state.manualOffer.nextCursor = result.nextCursor || null;
  renderManualOfferDialog();
}

async function prepareManualOfferMessages(offerId) {
  const offer = (state.collections.get("offers") || []).find(item => item.id === offerId);
  if (!offer) return toast("تعذر العثور على العرض", true);
  if (offer.active === false || ["expired", "stopped"].includes(offer.status)) return toast("فعّل العرض أولًا قبل تجهيز رسائل العملاء", true);
  if (offer.status === "scheduled" && !confirm("هذا العرض مجدول ولم يصبح نشطًا بعد. هل تريد تجهيز رسائله الآن؟")) return;
  state.manualOffer = { offer, recipients: [], nextCursor: null, opened: new Set(), message: manualOfferMessage(offer) };
  $("#manualOfferTitle").textContent = offer.nameAr || "العرض";
  $("#manualOfferSummary").textContent = "جارٍ تحميل أول دفعة من العملاء…";
  $("#manualOfferRecipients").innerHTML = '<p class="empty-state">جارٍ التحميل…</p>';
  $("#manualOfferMessage").value = state.manualOffer.message;
  if (!$("#manualOfferDialog").open) $("#manualOfferDialog").showModal();
  try { await loadManualOfferRecipients(); }
  catch (error) { toast(error.message || "تعذر تحميل العملاء", true); $("#manualOfferSummary").textContent = "تعذر تحميل العملاء."; }
}

async function openManualOfferRecipient(customerId) {
  const customer = state.manualOffer.recipients.find(item => item.id === customerId);
  if (!customer) return toast("تعذر العثور على العميل", true);
  const phone = whatsappPhone(customer.phone);
  if (!phone) return toast("رقم واتساب العميل غير صحيح", true);
  const name = `${customer.firstName || ""} ${customer.lastName || ""}`.trim() || "عميلنا";
  const message = state.manualOffer.message.replaceAll("{{name}}", name).replaceAll("{name}", name).trim();
  if (!message) return toast("اكتب رسالة العرض أولًا", true);
  await openCheckedWhatsapp(phone, message, customerId, state.manualOffer.offer.id);
  state.manualOffer.opened.add(customer.id);
  renderManualOfferDialog();
  toast("تم فتح المحادثة فقط؛ الكاشير يراجع الرسالة ويضغط إرسال");
}

async function openNextManualOfferRecipient() {
  const next = state.manualOffer.recipients.find(customer => whatsappPhone(customer.phone) && !state.manualOffer.opened.has(customer.id));
  if (!next) return toast(state.manualOffer.nextCursor ? "حمّل الدفعة التالية أولًا" : "تم فتح كل محادثات القائمة الحالية");
  await openManualOfferRecipient(next.id);
}

async function openCustomerDrawer(id) {
  const item = (state.collections.get("customers") || []).find(value => value.id === id);
  if (!item) return toast("تعذر العثور على العميل", true);
  const name = `${item.firstName || ""} ${item.lastName || ""}`.trim() || "عميل بدون اسم";
  $("#customerDrawerTitle").textContent = name;
  $("#customerDrawerBody").innerHTML = '<div class="empty-state">جارٍ تحميل ملف العميل…</div>';
  if (!$("#customerDrawer").open) $("#customerDrawer").showModal();
  let profile;
  try { profile = await getCustomer360(id); }
  catch (error) { return void ($("#customerDrawerBody").innerHTML = `<div class="empty-state">${escapeHtml(error.message || "تعذر تحميل الملف")}</div>`); }
  const customer = profile.customer || item;
  const overview = profile.overview || {};
  const token = customer.qrToken || customer.customerQrToken || "";
  let qr = "";
  if (token) try { const { default: QRCode } = await import("qrcode"); qr = await QRCode.toDataURL(token, { width: 180, margin: 1 }); } catch {}
  const noShowWarning = Number(overview.noShows || 0) >= 3 ? `<p class="customer-warning">⚠ هذا العميل لديه ${Number(overview.noShows)} حالات عدم حضور سابقة</p>` : "";
  const bookingList = items => items.map(row => `<li><b>${escapeHtml(row.code || row.receiptNumber || row.id)}</b><span>${escapeHtml(row.bookingDate || "")} ${escapeHtml(row.bookingTime || "")} • ${escapeHtml(statusLabel(row.status))} • ${money(row.total)}</span></li>`).join("") || "<li>لا توجد بيانات.</li>";
  $("#customerDrawerBody").innerHTML = `<section class="customer-drawer-hero"><div class="customer-avatar">${escapeHtml(name.charAt(0))}</div><div><b>${escapeHtml(name)}</b><a href="tel:+2${escapeAttr(customer.phone || "")}">${escapeHtml(customer.phone || "لا يوجد رقم")}</a><small>ID: ${escapeHtml(customer.id)}</small></div>${qr ? `<img src="${qr}" alt="QR العميل" width="110" height="110">` : ""}</section>${noShowWarning}<dl class="customer-drawer-stats"><div><dt>الفرع المفضل</dt><dd>${escapeHtml(overview.preferredBranch ? branchLabel(overview.preferredBranch) : "—")}</dd></div><div><dt>إجمالي الزيارات</dt><dd>${Number(overview.totalVisits || 0)}</dd></div><div><dt>الزيارات المكتملة</dt><dd>${Number(overview.completedVisits || 0)}</dd></div><div><dt>أول زيارة</dt><dd>${escapeHtml(dateTime(customer.firstVisitAt || customer.createdAt))}</dd></div><div><dt>آخر زيارة</dt><dd>${escapeHtml(dateTime(customer.lastVisitAt || customer.lastBookingAt))}</dd></div><div><dt>الإلغاءات</dt><dd>${Number(overview.cancellations || 0)}</dd></div><div><dt>عدم الحضور</dt><dd>${Number(overview.noShows || 0)}</dd></div><div><dt>إجمالي المدفوع</dt><dd>${money(overview.totalSpent)}</dd></div><div><dt>متوسط الشيك</dt><dd>${money(overview.averageTicket)}</dd></div><div><dt>النقاط</dt><dd>${Number(customer.pointsBalance || 0)}</dd></div><div><dt>الكاش باك</dt><dd>${money(customer.cashbackBalance)}</dd></div><div><dt>الحلاق المفضل</dt><dd>${escapeHtml(customer.favoriteStaffNameAr || overview.favoriteWorkerId || "—")}</dd></div><div><dt>موافقة واتساب</dt><dd>${customer.whatsappOptIn === true ? "مسجلة" : "غير مسجلة"}</dd></div></dl><div class="customer-360-lists"><details open><summary>الحجوزات القادمة (${profile.upcoming.length})</summary><ul>${bookingList(profile.upcoming)}</ul></details><details><summary>آخر الحجوزات</summary><ul>${bookingList(profile.bookingHistory)}</ul></details><details><summary>آخر الشيكات</summary><ul>${bookingList(profile.orders)}</ul></details><details><summary>حركات المحفظة</summary><ul>${(profile.wallet || []).map(row => `<li><b>${escapeHtml(row.type || "حركة")}</b><span>${Number(row.points || 0)} نقطة • ${money(row.cashback)} • ${escapeHtml(dateTime(row.createdAt))}</span></li>`).join("") || "<li>لا توجد حركات.</li>"}</ul></details></div><div class="customer-drawer-actions"><button data-customer-pos="${escapeAttr(customer.id)}">فتح في نقطة البيع</button>${(state.permissions.has("campaigns") && state.permissions.has("customers")) || state.role === "admin" ? `<button data-manual-whatsapp-offer="${escapeAttr(customer.id)}">إرسال عرض يدوي</button>` : ""}${state.role==="admin"?`<button data-rotate-customer-qr="${escapeAttr(customer.id)}">تجديد QR</button>`:""}${state.role==="admin"?`<button data-wallet-adjust="${escapeAttr(customer.id)}">تعديل المحفظة</button>`:""}</div>`;
}

function branchScopeLabel(ids) {
  if (!Array.isArray(ids) || !ids.length || ids.length > 1) return "كل الفروع";
  return branchLabel(ids[0]);
}

function openEditor(collection, id = "", preset = {}) {
  const item = id ? (state.collections.get(collection) || []).find(value => value.id === id) || {} : {};
  state.editor = { collection, id, preset };
  const staffPresentation=collection==='staff'&&state.staffPresentation;
  if(staffPresentation && (state.role!=='admin'||!id||!item.id))return toast('اختر عاملًا موجودًا ومصرحًا به',true);
  state.editor.staffPresentation=staffPresentation;
  $("#editorCollectionLabel").textContent = ({categories:"تصنيفات الخدمات",branches:"الفروع",content:"محتوى الموقع",translations:"الترجمة",inventoryItems:"المخزون",workerLeaves:"إجازات الفريق"})[collection] || sectionTitles[collection] || "إدارة البيانات";
  $("#editorTitle").textContent = id ? "تعديل العنصر" : "إضافة عنصر جديد";
  const schema = staffPresentation ? fields.staff.filter(([name])=>staffPresentationFields.has(name)) : fields[collection];
  if (!schema) return toast("هذا القسم للعرض فقط", true);
  const editorItem = { active: true, available: true, closed: true, mediaType: "image", status: collection === "content" ? "draft" : undefined, ...preset, ...item };
  if (collection === "content" && !item.status && id) editorItem.status = item.active === false ? "hidden" : "published";
  $("#editorFields").innerHTML = schema.map(definition => renderField(definition, editorItem)).join("") + (["content","services","packages","offers","branches","staff"].includes(collection) ? '<div class="editor-media-preview full" id="editorMediaPreview"><span>ستظهر معاينة الصورة أو الفيديو هنا</span></div>' : "");
  if(staffPresentation){$('#editorTitle').textContent='تعديل عرض العامل على الموقع';$('#editorFields').insertAdjacentHTML('beforeend',`<p class="full">الفروع الحالية: ${escapeHtml(item.branchIds?.length?branchScopeLabel(item.branchIds):'غير مربوط بفرع')}. هذا المحرر لا يغيّر الفروع أو إعدادات العمل.</p>`);}
  if (["content","services","packages","offers","branches","staff"].includes(collection)) {
    for (const name of ["beforeFile", "afterFile"]) $("#editorFields").querySelector(`[name="${name}"]`)?.closest("label")?.toggleAttribute("hidden", editorItem.type !== "result");
    $("#editorFields").oninput = updateEditorMediaPreview;
    $("#editorFields").onchange = updateEditorMediaPreview;
    updateEditorMediaPreview();
  }
  const editor = $("#editorDialog");
  editor.classList.toggle("mz-stock-editor", collection === "inventoryItems" && state.section === "inventory");
  editor.showModal();
}

function renderField([name, label, type, required = false, options = null, full = false], item) {
  const value = type === "json" ? JSON.stringify(item[name] || [], null, 2) : Array.isArray(item[name]) ? item[name].join(",") : item[name] ?? "";
  const className = full ? "full" : "";
  if (type === "hidden") return `<input name="${name}" type="hidden" value="${escapeAttr(value)}">`;
  if (type === "textarea") return `<label class="${className}">${label}<textarea name="${name}" ${required ? "required" : ""}>${escapeHtml(value)}</textarea></label>`;
  if (type === "json") return `<label class="${className}">${label}<textarea class="json-editor" name="${name}" dir="ltr" spellcheck="false" ${required ? "required" : ""}>${escapeHtml(value)}</textarea><small>كل مجموعة: id وlabelAr وoptions؛ وكل بديل: id وlabelAr وserviceId.</small></label>`;
  if (type === "select") return `<label class="${className}">${label}<select name="${name}" ${required ? "required" : ""}>${options.map(([key, text]) => `<option value="${escapeAttr(key)}" ${String(value) === String(key) ? "selected" : ""}>${text}</option>`).join("")}</select></label>`;
  if (type === "category-select") {
    const categories = (state.collections.get("categories") || []).filter(category => category.active !== false);
    return `<label class="${className}">${label}<select name="${name}" ${required ? "required" : ""}><option value="">اختر التصنيف</option>${categories.map(category => `<option value="${escapeAttr(category.id)}" ${String(value) === category.id ? "selected" : ""}>${escapeHtml(category.nameAr || category.id)}</option>`).join("")}</select></label>`;
  }
  if (type === "staff-select") {
    const staff = (state.collections.get("staff") || []).filter(member => member.active !== false);
    return `<label class="${className}">${label}<select name="${name}" ${required ? "required" : ""}><option value="">اختر العامل</option>${staff.map(member => `<option value="${escapeAttr(member.id)}" ${String(value) === member.id ? "selected" : ""}>${escapeHtml(member.nameAr || member.id)}</option>`).join("")}</select></label>`;
  }
  if (type === "branch-scope") {
    if(canManageSharedCatalog(state.role,state.permissions,state.editor.collection))return `<label class="${className}">نطاق الكتالوج<select name="${name}" required><option value="talkha,mashaya" selected>موحد لطلخا والمشاية</option></select></label>`;
    const scope = Array.isArray(item[name]) ? item[name].join(",") : String(value);
    const allowed = state.role === "admin" ? ["talkha", "mashaya"] : state.branchIds;
    const options = state.role === "admin" || allowed.length > 1 ? [["talkha,mashaya", "طلخا والمشاية"], ...allowed.map(id => [id, branchLabel(id)])] : allowed.map(id => [id, branchLabel(id)]);
    return `<label class="${className}">${label}<select name="${name}" ${required ? "required" : ""}>${options.map(([id, title]) => `<option value="${escapeAttr(id)}" ${scope === id || (!scope && id === allowed[0]) ? "selected" : ""}>${escapeHtml(title)}</option>`).join("")}</select></label>`;
  }
  if (type === "branch-select") return `<label class="${className}">${label}<select name="${name}" ${required ? "required" : ""}><option value="talkha" ${value === "talkha" ? "selected" : ""}>فرع طلخا</option><option value="mashaya" ${value === "mashaya" ? "selected" : ""}>فرع المشاية</option></select></label>`;
  if (type === "drink-branch-select") return `<label class="${className}">${label}<select name="${name}" ${required ? "required" : ""}><option value="talkha" ${value === "talkha" ? "selected" : ""}>فرع طلخا</option><option value="mashaya" ${value === "mashaya" ? "selected" : ""}>فرع المشاية</option>${state.role === "admin" ? `<option value="all" ${value === "all" ? "selected" : ""}>كل الفروع</option>` : ""}</select></label>`;
  if (type === "boolean") return `<label class="${className}">${label}<select name="${name}"><option value="true" ${value !== false ? "selected" : ""}>نعم</option><option value="false" ${value === false ? "selected" : ""}>لا</option></select></label>`;
  const dateValue = type === "datetime-local" && value ? String(value).slice(0, 16) : value;
  const inputType = ["video-file", "media-file"].includes(type) ? "file" : type;
  const accept = type === "file" ? 'accept="image/jpeg,image/png,image/webp,image/avif"' : type === "video-file" ? 'accept="video/*"' : type === "media-file" ? 'accept="image/*,video/*"' : "";
  const uploadClass = inputType === "file" ? "media-upload-field full" : className;
  const hint = type === "file" ? "JPG أو PNG أو WebP أو AVIF — يتم ضغط الصورة تلقائيًا" : type === "video-file" ? "اختر الفيديو من الهاتف؛ سيتم إنشاء صورة غلاف وحفظ الرابط تلقائيًا" : type === "media-file" ? "صورة، أو فيديو MP4 (H.264) / WebM أقل من 30MB — للفيديو تُنشأ صورة غلاف تلقائيًا" : "";
  return `<label class="${uploadClass}">${label}<input name="${name}" type="${inputType}" value="${inputType === "file" ? "" : escapeAttr(dateValue)}" ${required ? "required" : ""} ${type === "number" ? (name==="duration"? (item.type==='product'||!required?'min="0" max="480" step="5"':'min="5" max="480" step="5"'):'step="any"') : ""} ${accept}>${hint ? `<small>${hint}</small>` : ""}</label>`;
}

let editorPreviewUrls = [];
let editorPreviewVersion=0;
let editorPosterCache=new WeakMap();
function editorPoster(file){let promise=editorPosterCache.get(file);if(!promise){promise=createVideoPoster(file);editorPosterCache.set(file,promise);}return promise;}

function updateEditorMediaPreview() {
  const preview = $("#editorMediaPreview");
  if (!preview) return;
  const version=++editorPreviewVersion;
  editorPreviewUrls.forEach(url => URL.revokeObjectURL(url)); editorPreviewUrls = [];
  const localUrl = file => { const url = URL.createObjectURL(file); editorPreviewUrls.push(url); return url; };
  const mediaFile = $('#editorFields input[name="mediaFile"]')?.files?.[0];
  const imageFile = $('#editorFields input[name="posterFile"]')?.files?.[0] || (mediaFile?.type?.startsWith("image/") ? mediaFile : $('#editorFields input[name="imageFile"]')?.files?.[0]);
  const videoFile = mediaFile?.type?.startsWith("video/") ? mediaFile : $('#editorFields input[name="videoFile"]')?.files?.[0];
  const imageUrl = imageFile ? localUrl(imageFile) : $('#editorFields [name="imageUrl"]')?.value.trim();
  const rawVideoUrl = videoFile ? localUrl(videoFile) : $('#editorFields [name="videoUrl"]')?.value.trim();
  const beforeFile = $('#editorFields input[name="beforeFile"]')?.files?.[0];
  const afterFile = $('#editorFields input[name="afterFile"]')?.files?.[0];
  const beforeUrl = beforeFile ? localUrl(beforeFile) : $('#editorFields [name="beforeImageUrl"]')?.value.trim();
  const afterUrl = afterFile ? localUrl(afterFile) : $('#editorFields [name="afterImageUrl"]')?.value.trim();
  const source = videoSource(rawVideoUrl);
  if(videoFile&&!imageFile)editorPoster(videoFile).then(poster=>{if(version!==editorPreviewVersion)return;const player=preview.querySelector('video');if(player)player.poster=localUrl(poster);}).catch(()=>{if(version===editorPreviewVersion)preview.insertAdjacentHTML('beforeend','<small>تعذر تجهيز الغلاف؛ اختر MP4 بترميز H.264 أو WebM قابل للتشغيل.</small>');});
  if (beforeUrl && afterUrl && (beforeFile || safeMediaUrl(beforeUrl)) && (afterFile || safeMediaUrl(afterUrl))) preview.innerHTML = `<div class="editor-before-after"><figure><img src="${escapeAttr(beforeFile ? beforeUrl : safeMediaUrl(beforeUrl))}" alt="قبل"><figcaption>قبل</figcaption></figure><figure><img src="${escapeAttr(afterFile ? afterUrl : safeMediaUrl(afterUrl))}" alt="بعد"><figcaption>بعد</figcaption></figure></div>`;
  else if (videoFile || source.kind === "direct") preview.innerHTML = `<video src="${escapeAttr(videoFile ? rawVideoUrl : source.url)}" poster="${escapeAttr(imageFile ? imageUrl : safeMediaUrl(imageUrl))}" controls playsinline preload="metadata"></video>`;
  else if (source.kind === "embed") preview.innerHTML = `<iframe src="${escapeAttr(source.url.replace(/autoplay=1/g,"autoplay=0"))}" title="معاينة الفيديو" loading="lazy" allow="encrypted-media; picture-in-picture" allowfullscreen></iframe>`;
  else if (source.kind === "external") preview.innerHTML = `<a href="${escapeAttr(source.url)}" target="_blank" rel="noopener">فتح ومعاينة رابط الفيديو ↗</a>`;
  else if (imageFile || safeMediaUrl(imageUrl)) preview.innerHTML = `<img src="${escapeAttr(imageFile ? imageUrl : safeMediaUrl(imageUrl))}" alt="معاينة الصورة">`;
  else preview.innerHTML = "<span>ستظهر معاينة الصورة أو الفيديو هنا</span>";
}

async function saveEditor(event) {
  event.preventDefault();
  const { collection, id } = state.editor;
  const formData = new FormData(event.currentTarget);
  const staffPresentation=state.editor.staffPresentation===true;
  if(staffPresentation && (collection!=='staff'||state.role!=='admin'||!canOpenSection('staff')||!id||[...formData.keys()].some(name=>!staffPresentationFields.has(name))))return toast('حقول غير مصرح بها في محرر العرض',true);
  const media = formData.get("mediaFile");
  const manualPoster=formData.get("posterFile");
  const image = manualPoster?.size ? manualPoster : media?.type?.startsWith("image/") ? media : formData.get("imageFile");
  const video = media?.type?.startsWith("video/") ? media : formData.get("videoFile");
  const beforeFile = formData.get("beforeFile"), afterFile = formData.get("afterFile");
  formData.delete("beforeFile"); formData.delete("afterFile"); formData.delete("posterFile");
  formData.delete("mediaFile");
  formData.delete("imageFile");
  formData.delete("videoFile");
  const payload = Object.fromEntries(formData.entries());
  const existing = id ? (state.collections.get(collection) || []).find(item => item.id === id) || {} : {};
  if(staffPresentation){if(!existing.id||!Array.isArray(existing.branchIds)||!existing.branchIds.length)return toast('تحقق من ربط العامل بالفروع في إدارة الفريق',true);payload.branchIds=existing.branchIds.join(',');}
  if (collection === "packages" && payload.choiceGroups) {
    try { payload.choiceGroups = JSON.parse(payload.choiceGroups); }
    catch { return toast("صيغة JSON لاختيارات الباقة غير صحيحة", true); }
  }
  if (["services", "packages"].includes(collection)) {
    const normalizeName = value => String(value || "").trim().replace(/^ال/, "").replace(/\s+/g, " ").toLowerCase();
    const normalizedName = normalizeName(payload.nameAr || existing.nameAr);
    const scope = String(payload.branchIds ?? (existing.branchIds || []).join(",")).split(",").filter(Boolean).sort().join(",");
    const category = String(payload.categoryId || existing.categoryId || "");
    const duplicate = (state.collections.get(collection) || []).find(item => item.id !== id && normalizeName(item.nameAr) === normalizedName && String(item.categoryId || "") === category && (item.branchIds || []).slice().sort().join(",") === scope);
    if (duplicate && !confirm(`يوجد عنصر باسم مطابق في نفس الفرع والتصنيف: ${duplicate.nameAr}. هل تريد الحفظ رغم ذلك؟`)) return;
  }
  if (collection === "content" && !image?.size && !video?.size && !beforeFile?.size && !payload.imageUrl && !payload.videoUrl && !payload.beforeImageUrl && !existing.imageUrl && !existing.videoUrl && !existing.beforeImageUrl) return toast("اختر صورة أو فيديو من الجهاز أولًا", true);
  if (collection === "content" && (beforeFile?.size || afterFile?.size) && payload.type !== "result") return toast("صور قبل وبعد مخصصة لنتائج الشغل", true);
  [["nameAr", "nameEn"], ["descriptionAr", "descriptionEn"], ["titleAr", "titleEn"], ["bodyAr", "bodyEn"], ["specialtyAr", "specialtyEn"], ["bioAr", "bioEn"], ["reasonAr", "reasonEn"]].forEach(([ar, en]) => { if (payload[ar] != null) payload[en] = existing[en] || payload[ar]; });
  if(["content","services","packages","offers","staff"].includes(collection)) {
    const requested=String(payload.branchIds||'').split(/[،,]/).map(v=>v.trim()).filter(Boolean);
    if(!requested.length||requested.some(id=>!["talkha","mashaya"].includes(id)||state.role!=="admin"&&!canManageSharedCatalog(state.role,state.permissions,collection)&&!state.branchIds.includes(id)))return toast('اختر فرعًا مصرحًا به قبل الرفع',true);
  }
  const saveButton = $("#editorSave");
  const saveLabel = saveButton.textContent;
  saveButton.disabled = true;
  saveButton.textContent = image?.size || video?.size ? "جاري الرفع…" : "جاري الحفظ…";
  try {
    if (image?.size) {
      const offerBranches = String(payload.branchIds || (existing.branchIds || []).join(",")).split(/[،,]/).map(value => value.trim()).filter(Boolean);
      const folder = collection === "offers" ? `offers/${offerBranches.length === 1 ? offerBranches[0] : "all"}` : collection === "content" ? `content/${payload.type}/${offerBranches[0]}` : collection;
      payload.imageUrl = await uploadImage(image, folder, percent => { saveButton.textContent = `جاري رفع الصورة ${percent}%`; });
      if ($("#editorFields [name=imageUrl]")) $("#editorFields [name=imageUrl]").value=payload.imageUrl;
      if (video?.size) state.editor.pendingVideoPoster = video;
      const chosenImage=manualPoster?.size ? $("#editorFields [name=posterFile]") : $("#editorFields [name=imageFile]") || (media?.type?.startsWith("image/") ? $("#editorFields [name=mediaFile]") : null); if(chosenImage)chosenImage.value="";
    }
    if (video?.size) {
      await validateVideoFile(video);
      saveButton.textContent = "جاري تجهيز صورة الفيديو…";
      let poster;
      try { poster = await editorPoster(video); }
      catch { throw new Error("الفيديو لا يعمل داخل المتصفح أو ترميزه غير مدعوم. اختر MP4 بترميز H.264 (وليس HEVC/MOV)"); }
      const folder = collection === "content" ? `content/${payload.type}/${String(payload.branchIds).split(",")[0]}` : `${collection}/posters`;
      if (!(state.editor.pendingVideoPoster === video && payload.imageUrl)) {
        if (!image?.size) payload.imageUrl = await uploadImage(poster, folder,percent=>{saveButton.textContent=`رفع غلاف الفيديو ${percent}%`;});
        if ($("#editorFields [name=imageUrl]")) $("#editorFields [name=imageUrl]").value = payload.imageUrl;
        state.editor.pendingVideoPoster = video;
      }
      saveButton.textContent = "جاري رفع الفيديو…";
      payload.videoUrl = await uploadVideo(video, collection === "content" ? folder : collection, percent => { saveButton.textContent = `جاري رفع الفيديو ${percent}%`; });
      if (collection === "content") { $("#editorFields [name=videoUrl]").value = payload.videoUrl; $("#editorFields [name=imageUrl]").value = payload.imageUrl; $("#editorFields [name=mediaFile]").value = ""; }
      payload.mediaType = "video";
    }
    if (collection === "content" && (beforeFile?.size || afterFile?.size)) {
      const folder = `content/result/${String(payload.branchIds).split(",")[0]}`;
      if (beforeFile?.size) {
        payload.beforeImageUrl = await uploadImage(beforeFile, folder);
        $("#editorFields [name=beforeImageUrl]").value = payload.beforeImageUrl;
        $("#editorFields [name=beforeFile]").value = "";
      }
      if (afterFile?.size) {
        payload.afterImageUrl = await uploadImage(afterFile, folder);
        $("#editorFields [name=afterImageUrl]").value = payload.afterImageUrl;
        $("#editorFields [name=afterFile]").value = "";
      }
      if (payload.afterImageUrl) payload.imageUrl = payload.afterImageUrl;
      for (const name of ["before", "after"]) if (payload[`${name}ImageUrl`]) { $("#editorFields [name=" + name + "ImageUrl]").value = payload[`${name}ImageUrl`]; $("#editorFields [name=" + name + "File]").value = ""; }
      if (payload.imageUrl) $("#editorFields [name=imageUrl]").value = payload.imageUrl;
    }
    const saveId=id || (state.editor.pendingId ||= crypto.randomUUID());
    await saveEntity(collection, saveId, payload);
    if (["services", "packages", "offers", "inventoryItems", "drinks"].includes(collection)) serverPosCatalog?.invalidate({ reload: state.section === "pos" });
    $("#editorDialog").close();
    await loadCollection(collection, true);
    if (state.section === "mobileContent") renderMobileContent();
    if (["inventoryItems", "drinks", "staff"].includes(collection) && !staffPresentation) await loadBusiness(true);
    toast(collection === "content" ? payload.status === "published" ? "تم حفظ ونشر المحتوى" : "تم حفظ المحتوى دون نشره" : "تم الحفظ بنجاح");
  } catch (error) { toast(error.message || "تعذر الحفظ", true); }
  finally { saveButton.disabled = false; saveButton.textContent = saveLabel; }
}

async function deleteItem(collection, id) {
  if (!confirm("هل تريد حذف هذا العنصر؟ لا يمكن التراجع بعد الحذف.")) return;
  try { await deleteEntity(collection, id); if (["services", "packages", "offers", "inventoryItems", "drinks"].includes(collection)) serverPosCatalog?.invalidate({ reload: state.section === "pos" }); await loadCollection(collection, true); if (state.section === "mobileContent") renderMobileContent(); if (["inventoryItems", "drinks", "staff", "reviews"].includes(collection)) await loadBusiness(true); toast("تم الحذف"); }
  catch (error) { toast(error.message || "تعذر الحذف", true); }
}

function openSecureDelete(kind, id, label) {
  if (state.role !== "admin") return toast("الحذف النهائي متاح للأدمن فقط", true);
  state.secureDelete = { kind, id, label };
  $("#secureDeleteMessage").textContent = `سيتم حذف ${label} نهائيًا وتحديث الحسابات المرتبطة به. هذه العملية لا يمكن التراجع عنها.`;
  $("#secureDeletePassword").value = "";
  $("#secureDeleteReason").value = "";
  $("#secureDeleteDialog").showModal();
  setTimeout(() => $("#secureDeletePassword").focus(), 50);
}

function closeSecureDelete() {
  if ($("#secureDeleteDialog").open) $("#secureDeleteDialog").close();
  $("#secureDeletePassword").value = "";
  $("#secureDeleteReason").value = "";
  state.secureDelete = { kind: "", id: "", label: "" };
}

function secureDeleteError(error) {
  const code = String(error?.code || "");
  if (code.includes("invalid-credential") || code.includes("wrong-password") || code.includes("invalid-login-credentials")) return "باسورد الأدمن غير صحيح";
  if (code.includes("too-many-requests")) return "محاولات كثيرة؛ انتظر قليلًا ثم حاول مرة أخرى";
  if (code.includes("unauthenticated")) return "انتهت صلاحية التأكيد؛ اكتب الباسورد مرة أخرى";
  return error?.message || "تعذر تنفيذ الحذف";
}

async function submitSecureDelete(event) {
  event.preventDefault();
  const password = $("#secureDeletePassword").value;
  const reason = $("#secureDeleteReason").value.trim();
  const pending = { ...state.secureDelete };
  if (!pending.id || !password || (["booking", "expense"].includes(pending.kind) && !reason)) return toast("اكتب سبب الحذف لتسجيل العملية", true);
  $("#secureDeleteConfirm").disabled = true;
  try {
    await verifyAdminPassword(password);
    await secureDeleteRecord(pending.kind, pending.id, reason);
    closeSecureDelete();
    if (pending.kind === "expense" && state.editingExpenseId === pending.id) resetExpenseForm();
    await loadDashboard();
    if (pending.kind === "expense") await loadBusiness(true);
    if (pending.kind === "user") { await loadCollection("users", true); renderUserAccounts(); }
    if (state.collections.has("customers")) await loadCollection("customers", true);
    toast(pending.kind === "booking" ? "تم حذف الحجز وتحديث بيانات العميل والإيرادات" : pending.kind === "expense" ? "تم حذف المصروف وتحديث صافي الربح" : pending.kind === "user" ? "تم حذف حساب العامل وصلاحياته نهائيًا" : "تم حذف عملية الإيراد وتحديث الحسابات");
  } catch (error) { toast(secureDeleteError(error), true); }
  finally { $("#secureDeleteConfirm").disabled = false; }
}

async function toggleItem(collection, id) {
  const item = (state.collections.get(collection) || []).find(value => value.id === id);
  if (!item) return;
  try { await saveEntity(collection, id, { active: item.active === false }); if (["services", "packages", "offers", "inventoryItems", "drinks"].includes(collection)) serverPosCatalog?.invalidate({ reload: state.section === "pos" }); await loadCollection(collection, true); if (state.section === "mobileContent") renderMobileContent(); if (["inventoryItems", "drinks", "staff", "reviews"].includes(collection)) await loadBusiness(true); toast(item.active === false ? "تم التفعيل" : "تم الإيقاف"); }
  catch (error) { toast(error.message || "تعذر تعديل الحالة", true); }
}

async function updateReview(id, action, featured = false) {
  const payload = action === "publish" ? { status: "published" } : action === "reject" ? { status: "rejected", featured: false } : { featured: !featured };
  try { await saveEntity("reviews", id, payload); await loadCollection("reviews", true); toast(action === "publish" ? "تم نشر التقييم على الموقع" : action === "reject" ? "تم رفض التقييم" : featured ? "تم إلغاء تثبيت التقييم" : "تم تثبيت التقييم كمميز"); }
  catch (error) { toast(error.message || "تعذر تحديث التقييم", true); }
}

function openRefundDialog(id) {
  const item = ((state.section==="calendar"&&findWorkspaceBooking(id))||state.receiptLookup?.get(id)||state.dashboard.bookings.find(value => value.id === id));
  if (!item || !canRefundBooking(item)) return toast("الاسترداد يتطلب مديرًا أو صلاحية استرداد، ومعاملة مدفوعة", true);
  const form = $("#cashierRefundForm");
  form.dataset.bookingId = id;
  form.elements.reason.value = "";
  $("#cashierRefundSummary").textContent = `${item.code || item.id} • ${money(item.total)} • ${paymentMethod(item.paymentMethod)}`;
  $("#cashierRefundDialog").showModal();
}

async function submitRefund(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const id = form.dataset.bookingId;
  const reason = form.elements.reason.value.trim();
  if (!reason) return form.reportValidity();
  if (!confirm(`تأكيد استرداد ${$("#cashierRefundSummary").textContent}؟`)) return;
  await withButtonBusy(form.querySelector('[type="submit"]'), async () => {
    if (await updateBookingAction(id, "refund", { reason })) { $("#cashierRefundDialog").close(); form.reset(); }
  });
}

const bookingMutations = new Set();
async function updateBookingAction(id, action, options = {}) {
  if (action === "refund" && !options.reason) return openRefundDialog(id);
  if (bookingMutations.has(id)) { toast("في عملية جارية على نفس الحجز؛ انتظر تأكيدها", true); return false; }
  bookingMutations.add(id);
  const user = state.user, epoch = collectionRequestEpoch;
  const current = () => state.user === user && collectionRequestEpoch === epoch;
  const original = ((state.section==="calendar"&&findWorkspaceBooking(id))||state.receiptLookup?.get(id)||state.dashboard.bookings.find(value => value.id === id));
  const method = action === "refund" ? original?.paymentMethod : (($("#receiptDrawer")?.open ? $("#receiptDrawer").querySelector(`[data-payment-method="${CSS.escape(id)}"]`) : null) || document.querySelector(`[data-payment-method="${CSS.escape(id)}"]`))?.value || "cash";
  try {
    let reason = "";
    let idempotencyKey = "";
    if (["refund", "void"].includes(action)) {
      if (action === "void" && !confirm("تأكيد إلغاء الشيك غير المدفوع؟")) return;
      reason = action === "refund" ? options.reason.trim() : prompt("اكتب سبب العملية (إلزامي)")?.trim() || "";
      if (!reason) return toast("سبب العملية مطلوب", true);
      const operationKey = `${action}:${id}`;
      idempotencyKey = state.bookingActionKeys.get(operationKey) || crypto.randomUUID();
      state.bookingActionKeys.set(operationKey, idempotencyKey);
    }
    const item = ((state.section==="calendar"&&findWorkspaceBooking(id))||state.receiptLookup?.get(id)||state.dashboard.bookings.find(value => value.id === id));
    if(action==='confirmed'&&item){const selected=document.querySelector(`[data-assign-worker-select="${CSS.escape(id)}"]`)?.value;if(selected&&selected!==item.staffId){const key='review-assignment:'+id+':'+selected,requestId=state.bookingActionKeys.get(key)||crypto.randomUUID();state.bookingActionKeys.set(key,requestId);const moved=await rescheduleBooking({id:item.id,date:item.bookingDate,time:item.bookingTime,staffId:selected,requestId});if(!current())return false;Object.assign(item,{staffId:moved.workerId,staffNameAr:moved.workerNameAr,...(moved.items?{items:moved.items,workerIds:moved.workerIds,orderRevision:moved.orderRevision}:{})});state.bookingActionKeys.delete(key);assignmentSuggestions.clear();}}
    const result = await changeBooking(id, action, method, reason, idempotencyKey,{expectedTotal:Number.isFinite(options.expectedTotal)?options.expectedTotal:Number(item?.total),expectedOrderRevision:Number.isFinite(options.expectedOrderRevision)?options.expectedOrderRevision:Number(item?.orderRevision||0)});
    if (!current()) return false;
    // Discard reads started before the committed write. Never unlock on optimistic success.
    ++dashboardRequestVersion; ++cashierRequestVersion; ++calendarRequestVersion;
    invalidateBookingReads();
    if (idempotencyKey) state.bookingActionKeys.delete(`${action}:${id}`);
    if (item) {
      if (["pending", "confirmed", "arrived", "no_show", "rejected", "cancelled", "completed", "void"].includes(action)) item.status = result.status || (action === "void" ? "cancelled" : action);
      if (action === "checkout") { item.status = "completed"; item.paymentStatus = "paid"; item.paymentMethod = method; }
      if (action === "markPaid") { item.paymentStatus = "paid"; item.paymentMethod = method; }
      if (action === "refund") item.paymentStatus = "refunded";
      // Dashboard counts and totals are scoped server aggregates. Reconcile them instead of fabricating deltas.
    }
    if(item)for(const copy of [state.dashboard.bookings.find(row=>row.id===id),state.receiptLookup?.get(id),serverTransactions?.find(id),state.section==="calendar"?findWorkspaceBooking(id):null])if(copy&&copy!==item)Object.assign(copy,item);
    renderDashboard();
    if ($("#receiptDrawer")?.open) openReceiptDrawer(id);
    toast(action === "checkout" ? "تم التحصيل وإكمال الحجز ونقله إلى السجل" : action === "markPaid" ? "تم تسجيل الدفع مرة واحدة" : action === "refund" ? "تم الاسترداد وعكس الآثار المالية والمخزون" : action === "void" ? "تم إلغاء الشيك مع تسجيل السبب" : action === "completed" ? "تم إكمال الحجز ونقله إلى السجل" : "تم تحديث حالة الحجز");
    // Reconcile after confirmation; a rejected booking must not wait on cash/ledger reads.
    void Promise.resolve().then(async()=>{
      if(!current())return;
      // The booking refresh below already owns the dashboard snapshot.
      if(["checkout","markPaid","refund","void","completed"].includes(action))await refreshCashierOperations({ refreshSnapshot: false });
      else if(state.section==='pos'&&serverTransactions)void serverTransactions.load();
      if(!current())return;
      if(bookingSignalPump)bookingSignalPump.refresh();
      else await (['cashier','manager'].includes(state.role)?loadCashierDashboard(true):loadDashboard(true));
      if(current()&&state.section==='calendar'&&!bookingSignalPump)await loadCalendar(true);
    }).catch(()=>{if(current())toast("اتحفظ التعديل؛ تعذر تحديث باقي البيانات مؤقتًا",true);});
    return true;
  }
  catch (error) { if(current())toast(error.message || "تعذر تحديث الحجز", true); return false; }
  finally { bookingMutations.delete(id); }
}

async function promptRescheduleBooking(id) {
  const item = ((state.section==="calendar"&&findWorkspaceBooking(id))||state.receiptLookup?.get(id)||state.dashboard.bookings.find(value => value.id === id));
  if (!item) return;
  const date = prompt("التاريخ الجديد YYYY-MM-DD", item.bookingDate || cairoDateKey())?.trim();
  if (!date) return;
  const time = prompt("الوقت الجديد HH:MM", item.bookingTime || "11:00")?.trim();
  if (!time) return;
  const staffId = prompt("معرّف العامل", item.staffId || "")?.trim();
  if (!staffId || !confirm(`تأكيد نقل الحجز إلى ${date} الساعة ${time}؟`)) return;
  try {
    const result = await rescheduleBooking({ id, date, time, staffId, requestId: crypto.randomUUID() });
    Object.assign(item, { bookingDate: result.date, bookingTime: result.time, staffId: result.workerId, staffNameAr: result.workerNameAr });
    renderDashboard();
    toast("تم تأمين الموعد الجديد ثم تحرير الموعد القديم");
  } catch (error) { toast(error.message || "تعذر إعادة الجدولة", true); }
}

function fillSettings(item) {
  [$("#scheduleSettings"), $("#contactSettings"), $("#siteSettings"), $("#rewardsSettings")].forEach(form => {
    if (!form) return;
    [...form.elements].forEach(input => { if (input.name && item[input.name] != null) input.value = input.name === "whatsappMarketingTemplates" ? JSON.stringify(item[input.name], null, 2) : item[input.name]; });
  });
  refreshSiteMediaEditor(item);
}

async function saveSettingsForm(event) {
  event.preventDefault();
  const form=event.currentTarget,button=form.querySelector('button[type="submit"], button:not([type])');
  if(button?.disabled)return;
  const label=button?.textContent,feedback=form.querySelector('[data-settings-feedback]');
  if(button)button.disabled=true;
  const payload=Object.fromEntries(new FormData(form));
  let saved=false;
  setSiteMediaSaveState(form,'uploading');
  try {
    if(payload.whatsappMarketingTemplates!=null) {
      try {payload.whatsappMarketingTemplates=JSON.parse(payload.whatsappMarketingTemplates||'[]');}catch{throw Error('صيغة JSON لقوالب واتساب غير صحيحة');}
    }
    for(const [field,slot] of Object.entries(siteMediaSlots)) {
      const fileName=field.replace(/Url$/,'File'),file=pendingSiteMediaFile(form,field)||payload[fileName];delete payload[fileName];
      if(file?.size) {
        const progress=percent=>{if(button)button.textContent=`رفع ${slot.label} ${percent}%`;if(feedback)feedback.textContent=`رفع ${slot.label} ${percent}%`;};
        payload[field]=await (field==='brandFaviconUrl'?uploadPngFavicon(file,progress):uploadImage(file,slot.folder,progress));
        // Persist staged URL in the form for retry; never delete an object of unknown ownership.
        const input=form.elements.namedItem(field);if(input)input.value=payload[field];
        if(form.elements.namedItem(fileName))form.elements.namedItem(fileName).value='';
        stageSiteMediaUpload(form,field,payload[field]);
      }
    }
    const existing=(state.collections.get('settings')||[])[0]||{};
    if(payload.businessNameAr!=null)payload.businessNameEn=existing.businessNameEn||payload.businessNameAr;
    if(payload.aboutAr!=null)payload.aboutEn=existing.aboutEn||payload.aboutAr;
    if(button)button.textContent='جاري الحفظ…';
    await saveEntity('settings','public',payload);saved=true;
    state.collections.set('settings',[{...existing,...payload}]);
    completeSiteMediaSave(form,{...existing,...payload});
    await loadCollection('settings',true);
    if(feedback)feedback.textContent='تم حفظ الصور المنشورة. تظهر عند تحديث الكتالوج؛ النسخة المحفوظة دون اتصال قد تتأخر.';
    toast('تم حفظ الإعدادات');
  }catch(error){if(!saved)setSiteMediaSaveState(form,'failed');const message=saved?'تم الحفظ؛ تعذر تحديث العرض، أعد تحميل الإعدادات':error.message||'تعذر الحفظ؛ أعد المحاولة';if(feedback)feedback.textContent=message;toast(message,true);}
  finally{if(button){button.disabled=false;button.textContent=label;}}
}

function exportCsv(filename, headers, rows) {
  const csv = [headers, ...rows].map(row => row.map(value => `"${String(value ?? "").replaceAll('"', '""')}"`).join(",")).join("\n");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" }));
  link.download = filename;
  link.click();
  URL.revokeObjectURL(link.href);
}

let bookingInboxStop=()=>{},bookingSignalPump,bookingInboxEpoch=0;
const bookingLiveUi=mountBookingLiveUi({branchLabel,onOpen:async id=>{
  invalidateBookingReads();
  await showSection('bookings');
  if(['cashier','manager'].includes(state.role))await loadCashierDashboard(true);else await loadDashboard(true);
  if(state.dashboard.bookings.some(item=>item.id===id))openReceiptDrawer(id);
  else toast('وصل الحجز؛ راجع الفلاتر أو ابحث بكوده في قائمة الحجوزات');
}});
const newBookingTracker=createNewBookingTracker(item=>notifyNewBooking(item));
function detectNewBookings(items) {
  newBookingTracker.accept(items,JSON.stringify([state.user?.uid,$('#dashboardBranchFilter')?.value||'all']));
}
function playAdminNotificationSound(){void bookingLiveUi.sound.play();}
function notifyNewBooking(item = {}) {
  const section = operationalPushSection("new_booking");
  if (!section || !authorizedNoticeBranch(item.branchId)) return;
  rememberOperationalNotice({data:{type:"new_booking",entityId:item.id,branchId:item.branchId,createdAt:item.createdAt},
    notification:{title:"حجز جديد",body:[item.bookingDate,item.bookingTime].filter(Boolean).join(" · ")}});
  renderAdminAlerts();
  if(!bookingLiveUi.notify(item))return;
  if("Notification" in window&&Notification.permission==="granted"&&document.hidden)try{new Notification("حجز جديد وصل الآن",{body:branchLabel(item.branchId),icon:"/assets/icon-192.png",tag:item.id});}catch{}
  toast(`حجز جديد: ${item.customerName||'عميل'} • ${item.bookingTime||''} • ${item.code||''}`);
}
function stopBookingInbox(){bookingInboxEpoch++;bookingInboxStop();bookingInboxStop=()=>{};bookingSignalPump?.dispose();bookingSignalPump=null;}
async function startBookingInbox(){
  stopBookingInbox();const epoch=bookingInboxEpoch;
  const allowed=['admin','manager','cashier'].includes(state.role)&&canOpenSection('bookings');
  bookingLiveUi.showControls(allowed);if(!allowed)return;
  bookingLiveUi.status('connecting');
  const pump=createBookingSignalPump({scope:()=>({uid:state.user?.uid,role:state.role,branchIds:state.branchIds,selectedBranch:$('#headerBranchFilter').value}),notify:notifyNewBooking,
    refresh:async()=>{if(epoch!==bookingInboxEpoch||!state.user)return;invalidateBookingReads();const tasks=[['cashier','manager'].includes(state.role)?loadCashierDashboard(true):loadDashboard(true)];if(state.section==='calendar')tasks.push(loadCalendar(true));await Promise.all(tasks);},onError:()=>bookingLiveUi.status('error')});
  bookingSignalPump=pump;
  const unsubscribe=await watchBookingInbox(value=>{if(epoch===bookingInboxEpoch)pump.receive(value);},status=>{if(epoch===bookingInboxEpoch)bookingLiveUi.status(status);});
  if(epoch!==bookingInboxEpoch){unsubscribe();pump.dispose();return;}bookingInboxStop=unsubscribe;
}
window.addEventListener('beforeunload',stopBookingInbox,{once:true});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)bookingSignalPump?.refresh();});
window.addEventListener('online',()=>bookingSignalPump?.refresh());

let pushRegistrationReady = false;
let pushSyncing = false;
let pushConnectionPromise;
const connectAdminPush = () => pushConnectionPromise ||= enablePush().finally(() => { pushConnectionPromise = null; });
const operationalNotices=[];
const branchNeedAlerts=new Map();
const seenOperationalNotices=new Set();
let noticeOwner, alertDashboardScope, alertDrawer, markingAlerts=false;

const alertBranch = () => $("#headerBranchFilter").value;
const scopeForAlerts = () => JSON.stringify([state.user?.uid, state.role, alertBranch(), collectionRequestEpoch]);
const authorizedNoticeBranch = branchId => Boolean(branchId && state.branchIds.includes(branchId)
  && (alertBranch() === "all" || branchId === alertBranch()));

function updateBranchNeedAlerts(branchId, items, append, hasOlder) {
  const current = append ? branchNeedAlerts.get(branchId)?.items || [] : [];
  const unique = [...new Map([...current, ...items].map(row => [row.id, row])).values()];
  const pending = unique.filter(row => ["NEW","IN_PROGRESS"].includes(row.status));
  branchNeedAlerts.set(branchId, {items:pending.slice(0,60),hasOlder:hasOlder || pending.length>60});
  renderAdminAlerts();
}

function updateActiveBranchNeed(branchId, id, status) {
  const cached = branchNeedAlerts.get(branchId);
  if (!cached) return;
  cached.items = cached.items.map(row => row.id === id ? {...row,status} : row)
    .filter(row => ["NEW","IN_PROGRESS"].includes(row.status));
  renderAdminAlerts();
}

function operationalPushSection(type) {
  const section = {
    new_booking:"bookings", booking_changed:"bookings", worker_task:"tasks", worker_request:"workerRequests",
  }[type];
  return section && canOpenSection(section) ? section : null;
}

function rememberOperationalNotice(payload) {
  const { type, branchId, entityId, bookingId } = payload.data || {};
  const section = operationalPushSection(type);
  if (!section || !authorizedNoticeBranch(branchId)) return;
  const id = entityId || bookingId;
  if (!id) return;
  const key = JSON.stringify(type === "new_booking" ? [branchId,type,id]
    : [branchId,type,id,payload.notification?.title,payload.notification?.body]);
  if (operationalNotices.some(row => row.key === key) || seenOperationalNotices.has(key)) return;
  operationalNotices.unshift({type,branchId,id,key,section,title:payload.notification?.title || "تحديث التشغيل",
    body:payload.notification?.body || "",createdAt:payload.data?.createdAt});
  operationalNotices.splice(20);
}

async function markVisibleAdminAlerts() {
  if (markingAlerts) return;
  const owner = state.user?.uid;
  const items = state.role === "admin" ? targetAchievementNotices.filter(row => !row.read && authorizedNoticeBranch(row.branchId)) : [];
  for (const row of operationalNotices) {
    if (authorizedNoticeBranch(row.branchId) && operationalPushSection(row.type)) seenOperationalNotices.add(row.key);
  }
  while (seenOperationalNotices.size > 100) seenOperationalNotices.delete(seenOperationalNotices.values().next().value);
  markingAlerts=true;
  renderAdminAlerts();
  try {
    if (items.length) await markTargetAchievementNotificationsRead(items.map(row => row.id));
    if (owner !== state.user?.uid) return;
    const ids = new Set(items.map(row => row.id));
    for (const row of targetAchievementNotices) if (ids.has(row.id)) row.read=true;
  } catch (error) {
    if (owner === state.user?.uid) toast(error.message || "تعذر حفظ قراءة الإشعار",true);
  } finally {
    markingAlerts=false;
    renderAdminAlerts();
  }
}
let completedNotices=[],completionPollVersion=0,completionPollAt=0,completionPollScope='';
async function pollCompletedServices(){
 if(!['admin','manager','cashier'].includes(state.role)||!canOpenSection('pos'))return;
 const branch=$('#headerBranchFilter').value,scope=JSON.stringify([state.user?.uid,state.role,branch,state.branchIds]);
 if(scope===completionPollScope&&Date.now()-completionPollAt<55000)return;
 completionPollScope=scope;completionPollAt=Date.now();const version=++completionPollVersion;
 const branches=branch==='all'?(state.role==='admin'?['talkha','mashaya']:state.branchIds):[branch];
 try{const result=await Promise.all(branches.map(branchId=>getWorkerServiceSessions({branchId,view:'completed'})));if(version!==completionPollVersion||branch!==$('#headerBranchFilter').value)return;
 completedNotices=result.flatMap(row=>row.items||[]);state.receiptLookup ||= new Map();for(const row of completedNotices)state.receiptLookup.set(row.booking.id,row.booking);renderAdminAlerts();
 }catch{if(version===completionPollVersion){completionPollAt=0;completedNotices=[];renderAdminAlerts();}}
}

let targetAchievementNotices=[],targetNoticeCursor=null,targetNoticesLoadedAt=0;
async function loadTargetAchievementAlerts(full=false){if(state.role!=="admin"){targetAchievementNotices=[];targetNoticeCursor=null;return;}try{const owner=state.user?.uid,previous=targetNoticeCursor;const result=await getTargetAchievementNotifications({branchId:"all",...(!full&&previous?{after:previous}:{})});if(state.role!=="admin"||owner!==state.user?.uid)return;const incoming=result.items||[];if(previous&&!full&&incoming.some(x=>!x.read&&!targetAchievementNotices.some(y=>y.id===x.id)))toast('عامل حقق التارجت — راجع جرس التنبيهات');targetAchievementNotices=(full||!previous?incoming:[...new Map([...incoming,...targetAchievementNotices].map(x=>[x.id,x])).values()]).sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt))).slice(0,50);targetNoticeCursor=result.cursor||previous;targetNoticesLoadedAt=Date.now();renderAdminAlerts();}catch(error){console.warn('Target achievement inbox unavailable',error.message);return false;}}

function renderAdminAlerts() {
  const branchId = alertBranch();
  const stats = alertDashboardScope === scopeForAlerts() ? state.dashboard.stats || {} : {};
  const followups = [];
  const notices = [];
  const addWarning = (key,title,body,section,tone) => followups.push({key,title,body,section,tone,branchId,label:"متابعة التشغيل"});
  if (Number(stats.unpaidCount) > 0 && canOpenSection("bookings"))
    addWarning("unpaid",Number(stats.unpaidCount)+" عملية غير مدفوعة","راجع الحجوزات والشيكات المفتوحة.","bookings","warning");
  if (canOpenSection("inventory")) {
    const lowStock = inventoryBusinessScope === businessReadScope()
      ? state.business.stats?.lowStockCount ?? stats.lowStockCount : stats.lowStockCount;
    if (Number(lowStock) > 0)
      addWarning("inventory",Number(lowStock)+" صنف منخفض المخزون","راجع حد إعادة الطلب قبل نفاد الصنف.","inventory","danger");
  }
  const noShift = alertDrawer?.scope === scopeForAlerts() ? !alertDrawer.open : stats.openShifts === 0;
  if (noShift && canOpenSection("cash"))
    addWarning("cash","لا توجد وردية كاش مفتوحة","افتح الوردية قبل بدء التحصيل النقدي.","cash","warning");
  if (Number(stats.noShowToday) > 0 && canOpenSection("bookings"))
    addWarning("no-show",Number(stats.noShowToday)+" حالة عدم حضور اليوم","راجع الحجوزات والعملاء المتأثرين.","bookings","info");

  const day = cairoDateKey();
  const currentTime = new Intl.DateTimeFormat("en-GB",{timeZone:"Africa/Cairo",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format(new Date());
  const bookingEvents = new Map();
  for (const row of operationalNotices) {
    const section = operationalPushSection(row.type);
    if (!section || !authorizedNoticeBranch(row.branchId)) continue;
    const notice = {...row,label:section === "bookings" ? "الحجوزات" : sectionTitles[section],tone:"info",unread:!seenOperationalNotices.has(row.key)};
    if (section === "bookings") {
      const key = JSON.stringify([row.branchId,row.id]);
      if (!bookingEvents.has(key)) bookingEvents.set(key,notice);
    } else notices.push(notice);
  }

  if (canOpenSection("bookings") && alertDashboardScope === scopeForAlerts()) {
    const bookings = (state.dashboard.bookings || []).filter(item => authorizedNoticeBranch(item.branchId) && item.source !== "pos"
      && (item.status === "pending" || (["confirmed","no_show"].includes(item.status) && item.bookingDate === day)))
      .sort((a,b) => Number(b.status === "pending") - Number(a.status === "pending")
        || (a.bookingDate+" "+a.bookingTime).localeCompare(b.bookingDate+" "+b.bookingTime)).slice(0,15);
    for (const item of bookings) {
      const key = JSON.stringify([item.branchId,item.id]);
      const event = bookingEvents.get(key);
      const attention = item.status === "pending" ? "يحتاج تأكيد" : item.status === "no_show" ? "لم يحضر · متابعة"
        : item.bookingTime < currentTime ? "موعد متأخر" : "موعد اليوم";
      followups.push({ ...event,key:"booking:"+key,bookingId:item.id,branchId:item.branchId,tone:"info",
        label:event ? event.title+" · "+attention : attention,title:item.customerName || "عميل",
        body:[item.phone,item.bookingDate,item.bookingTime].filter(Boolean).join(" · ") });
      bookingEvents.delete(key);
    }
  }
  notices.push(...bookingEvents.values());

  if (canOpenSection("pos")) for (const row of completedNotices) {
    if (authorizedNoticeBranch(row.branchId)) followups.push({...row,key:"completed:"+row.bookingId,tone:"success",label:"التحصيل"});
  }
  if (canOpenSection("orderAdditions")) for (const row of additionNotices) {
    if (authorizedNoticeBranch(row.branchId)) followups.push({key:"addition:"+row.id,requestId:row.id,branchId:row.branchId,
      title:"طلب إضافة من "+(row.staffNameAr || "عامل"),body:[row.customerName,row.bookingId,money(row.quotedTotal)].filter(Boolean).join(" · "),
      createdAt:row.createdAt,tone:"info",label:"طلبات الإضافة"});
  }
  const olderNeeds = [];
  if (canOpenSection("branchNeeds")) for (const id of state.branchIds.filter(authorizedNoticeBranch)) {
    const needs=branchNeedAlerts.get(id);
    if(needs?.hasOlder)olderNeeds.push(id);
    for (const row of needs?.items || []) {
      if (["NEW","IN_PROGRESS"].includes(row.status)) followups.push({key:"fault:"+id+":"+row.id,branchId:id,
        title:row.title,body:row.details,createdAt:row.createdAt,section:"branchNeeds",tone:"warning",
        label:row.type === "SUPPLY" ? "نقص مستلزمات" : "عطل جهاز"});
    }
  }
  if (state.role === "admin") for (const row of targetAchievementNotices) {
    if (authorizedNoticeBranch(row.branchId)) notices.push({...row,key:"target:"+row.id,label:"الأهداف",tone:"success",unread:!row.read,
      section:row.staffId ? "staff" : "dashboard"});
  }

  const unique = rows => [...new Map(rows.map(row => [row.key,row])).values()];
  const events = unique(notices);
  const actions = unique(followups);
  const unread = [...events,...actions].filter(row => row.unread).length;
  const count = $("#adminAlertsCount");
  count.textContent=String(unread);
  count.hidden=unread===0;
  count.setAttribute("aria-label",unread+" إشعار غير مقروء");
  $("#adminAlertsNewCount").textContent=unread+" غير مقروء · "+actions.length+(olderNeeds.length ? " بنود متابعة محمّلة" : " للمتابعة");
  const mark = $("#markAdminAlertsRead");
  mark.hidden=unread===0;
  mark.disabled=markingAlerts;

  const icon = {info:"i",success:"✓",warning:"!",danger:"!"};
  const rowMarkup = row => {
    const attributes = row.requestId ? 'href="#'+additionRoute(row.requestId,row.branchId)+'" data-addition-request="'+escapeAttr(row.requestId)+'" data-addition-branch="'+escapeAttr(row.branchId)+'"'
      : row.bookingId ? 'data-calendar-booking="'+escapeAttr(row.bookingId)+'"'
      : 'data-go="'+escapeAttr(row.section || "pos")+'"'
        +(row.section === "branchNeeds" ? ' data-alert-branch="'+escapeAttr(row.branchId)+'"' : '');
    const tag = row.requestId ? "a" : "button";
    const meta = [row.label,row.branchId === "all" ? "كل الفروع" : branchLabel(row.branchId),row.createdAt && dateTime(row.createdAt)].filter(Boolean);
    return '<'+tag+(tag === "button" ? ' type="button"' : '')+' class="admin-alert-item" data-tone="'+row.tone+'" '+attributes+'>'
      +'<span class="admin-alert-icon" aria-hidden="true">'+icon[row.tone]+'</span>'
      +'<b>'+escapeHtml(row.title)+'</b><span>'+escapeHtml(row.body || "")+'</span>'
      +'<small>'+escapeHtml(meta.join(" · ")+(row.unread ? " · جديد" : ""))+'</small></'+tag+'>';
  };
  const group = (name,rows) => rows.length ? '<section class="admin-alert-group"><h3>'+name+'</h3>'+rows.map(rowMarkup).join("")+'</section>' : "";
  const older = olderNeeds.map(id => '<button type="button" class="small-button" data-go="branchNeeds" data-alert-branch="'
    +escapeAttr(id)+'">عرض باقي الأعطال والنواقص المفتوحة · '+escapeHtml(branchLabel(id))+'</button>').join("");
  const html = group("الإشعارات",events)+group("تحتاج متابعة",actions)+older
    || '<p class="empty-state">لا توجد إشعارات أو عناصر متابعة في البيانات المحمّلة.</p>';
  const target = $("#adminAlertsList");
  if (target.renderedAlerts !== html) {
    target.innerHTML=html;
    target.renderedAlerts=html;
  }
  const health = $("#pushHealth");
  if (health) {
    const permission = "Notification" in window ? Notification.permission : "unsupported";
    health.hidden = permission === "granted" && pushRegistrationReady;
    health.innerHTML = health.hidden ? "" : `<b>${permission === "granted" ? "الإذن متاح ويحتاج إعادة ربط" : permission === "denied" ? "إشعارات المتصفح محظورة" : permission === "default" ? "إشعارات المتصفح لم تُفعّل بعد" : "المتصفح لا يدعم الإشعارات"}</b><span>${deviceNotificationControls({permission}).help}</span>`;
  }
}
function syncPushButtons() {
  const supported = "Notification" in window && "serviceWorker" in navigator;
  const permission = supported ? Notification.permission : "unsupported";
  const copy = pushSyncing ? "جارٍ ربط الإشعارات…" : permission === "granted" && pushRegistrationReady ? "الإشعارات مفعلة" : permission === "granted" ? "إعادة ربط الإشعارات" : permission === "denied" ? "الإشعارات محظورة من إعدادات المتصفح" : permission === "default" ? "تفعيل الإشعارات" : "الإشعارات غير مدعومة";
  const disabled = pushSyncing || ["denied", "unsupported"].includes(permission);
  const controls = deviceNotificationControls({permission,ready:pushRegistrationReady,busy:pushSyncing});
  const activation = $("#enableDevicePush");
  if (activation) { activation.textContent=controls.label; activation.disabled=controls.disabled; activation.hidden=controls.hidden; activation.setAttribute('aria-busy',String(pushSyncing)); }
  const test = $("#testLocalNotification");
  if (test) { test.hidden=!controls.canTest; test.disabled=!controls.canTest; }
  const mobile = $("#mobilePushButton");
  if (mobile) {
    const label = mobile.querySelector("span"); if (label) label.textContent = copy;
    mobile.disabled = disabled;
    mobile.toggleAttribute("aria-busy", pushSyncing);
    mobile.dataset.permission = permission;
  }
  const desktop = $("#pushButton");
  if (desktop) {
    desktop.disabled = false;
    desktop.title = "الإشعارات";
    desktop.setAttribute("aria-label", "الإشعارات");
    desktop.dataset.permission = permission;
  }
  renderAdminAlerts();
}

async function testLocalNotification(button) {
  if (!("Notification" in window)) return toast("الإشعارات غير مدعومة في هذا المتصفح", true);
  if (Notification.permission !== "granted" || !pushRegistrationReady) await requestAdminPush(button);
  if (Notification.permission !== "granted" || !pushRegistrationReady) return;
  await showAdminTestNotification();
  playAdminNotificationSound();
  toast("تم عرض إشعار تجريبي محلي؛ اختبر وصول حجز للتأكد من تنبيهات الخلفية");
}

async function requestAdminPush(button) {
  if (!("Notification" in window)) return toast("الإشعارات غير مدعومة في هذا المتصفح", true);
  if (Notification.permission === "denied") return toast("الإشعارات محظورة من إعدادات المتصفح", true);
  if (pushSyncing) return;
  pushSyncing = true;
  syncPushButtons();
  try { await connectAdminPush(); pushRegistrationReady = true; toast("تم تفعيل الإشعارات وربط هذا الجهاز"); }
  catch (error) {
    pushRegistrationReady = false;
    const message = ({ PUSH_NOT_CONFIGURED: "الإشعارات غير متاحة على هذا المتصفح أو إعداداتها غير مكتملة", PUSH_DENIED: "اسمح بالإشعارات من إعدادات الموقع في المتصفح، ثم أعد التفعيل", PUSH_DISMISSED: "لم يتم تفعيل الإشعارات؛ يمكنك المحاولة وقتما تحب", PUSH_TOKEN_FAILED: "تعذر إنشاء رمز الإشعارات؛ أعد المحاولة" })[error.message] || error.message || "تعذر تفعيل الإشعارات الآن";
    toast(message, true);
  }
  finally { pushSyncing = false; syncPushButtons(); }
}

async function handlePushButton(button) {
  renderAdminAlerts();
  const dialog=$("#adminAlertsDialog");if(!dialog.open)dialog.showModal();
  const status=$("#adminAlertsLoadState");
  const scope=scopeForAlerts();
  status.hidden=false;status.textContent='جاري تحديث الإشعارات…';dialog.setAttribute('aria-busy','true');
  try{
    const tasks=[];
    if(canOpenSection("orderAdditions"))tasks.push(orderAdditionView?.poll());
    if(canOpenSection("branchNeeds")) for(const branchId of state.branchIds.filter(authorizedNoticeBranch))
      tasks.push(branchWorkspace.loadNeeds(branchId));
    const dashboardFresh = alertDashboardScope === scope && Date.now() - state.loadedAt.dashboard <= 30_000;
    if (canOpenSection("inventory") && !(dashboardFresh && Number.isFinite(state.dashboard.stats?.lowStockCount))
        && (state.role === "manager" || !canOpenSection("dashboard"))
        && !(inventoryBusinessScope === businessReadScope() && Date.now() - state.loadedAt.inventoryBusiness < 45_000))
      tasks.push(loadBusiness(true,"inventory"));
    if (["cashier","manager"].includes(state.role)) {
      if (alertDashboardScope !== scope || Date.now() - state.loadedAt.cashier > 30_000) tasks.push(loadCashierDashboard(true));
    } else if (canOpenSection("dashboard") && (alertDashboardScope !== scope || Date.now() - state.loadedAt.dashboard > 30_000)) {
      tasks.push(loadDashboard(true));
    } else if (state.role === "admin" && Date.now()-targetNoticesLoadedAt>30_000) tasks.push(loadTargetAchievementAlerts());
    const results=await Promise.allSettled(tasks);
    if (scope !== scopeForAlerts()) { status.hidden=true; return; }
    renderAdminAlerts();
    status.hidden=!results.some(result=>result.status==="rejected" || result.value===false);
    status.textContent=status.hidden?'':'تعذر تحديث بعض الإشعارات؛ المعروض من آخر بيانات محمّلة.';
  }finally{dialog.setAttribute('aria-busy','false');}
}

function goBackInAdmin() {
  if (Math.max(0, Number(history.state?.adminDepth || 0)) > 0) return history.back();
  if (state.section !== "workspaceHome") return showWorkspaceHome({ historyMode: "replace" });
}

function statusLabel(value) { return ({ pending: "جديد", confirmed: "مؤكد", arrived: "وصل", no_show: "عدم حضور", rejected: "مرفوض", cancelled: "ملغي", completed: "مكتمل" })[value] || value || "—"; }
function paymentLabel(value) { return ({ unpaid: "لم يدفع", paid: "مدفوع", refunded: "مسترد" })[value] || value || "—"; }
function paymentMethod(value) { return ({ cash: "نقدي", card: "بطاقة", vodafone_cash: "فودافون كاش", instapay: "إنستاباي", other: "أخرى" })[value] || value || "—"; }
function emptyRow(columns) { return `<tr><td colspan="${columns}">لا توجد بيانات.</td></tr>`; }

async function withButtonBusy(button, task, { spinnerOnly = false, loadingLabel = "جارٍ..." } = {}) {
  if (!button || button.disabled) return;
  const label = button.innerHTML;
  const ariaLabel = button.getAttribute?.("aria-label");
  button.disabled = true;
  button.setAttribute("aria-busy", "true");
  if (spinnerOnly) { button.innerHTML = ""; button.setAttribute("aria-label", loadingLabel); }
  else button.innerHTML = `<span>${loadingLabel}</span>`;
  try { return await task(); }
  finally { button.disabled = false; button.removeAttribute("aria-busy"); button.innerHTML = label; if (ariaLabel == null) button.removeAttribute("aria-label"); else button.setAttribute("aria-label", ariaLabel); }
}

function renderAdminSearch() {
  const input = $("#adminGlobalSearch");
  const results = $("#adminSearchResults");
  const query = input.value.trim().toLowerCase();
  let canonicalQuery = ""; try { canonicalQuery = normalizePhone(query); } catch {}
  if (!query) { results.hidden = true; results.innerHTML = ""; return; }
  const sections = Object.entries(sectionTitles).filter(([id, label]) => canOpenSection(id) && label.toLowerCase().includes(query)).slice(0, 5);
  const customers = (state.collections.get("customers") || []).filter(item => [item.firstName, item.lastName, item.phone, item.email, item.action, item.key, item.questionAr, item.questionEn, `${item.firstName || ""} ${item.lastName || ""}`].some(value => String(value || "").toLowerCase().includes(query)) || (canonicalQuery && whatsappPhone(item.phone) === `2${canonicalQuery}`)).slice(0, 5);
  const operations = state.dashboard.bookings.filter(item => [item.code, item.customerName, item.phone].some(value => String(value || "").toLowerCase().includes(query))).slice(0, 6);
  results.innerHTML = sections.map(([id, label]) => `<button type="button" data-admin-search-section="${escapeAttr(id)}"><span>قسم</span><b>${escapeHtml(label)}</b></button>`).join("") + customers.map(item => `<button type="button" data-admin-search-customer="${escapeAttr(item.id)}"><span>عميل</span><b>${escapeHtml(`${item.firstName || ""} ${item.lastName || ""}`.trim() || item.phone)}</b><small>${escapeHtml(item.phone || "")}</small></button>`).join("") + operations.map(item => `<button type="button" data-admin-search-operation="${escapeAttr(item.id)}" data-operation-kind="${item.source === "pos" ? "pos" : "booking"}"><span>${item.source === "pos" ? "شيك" : "حجز"}</span><b>${escapeHtml(item.code || item.id)}</b><small>${escapeHtml(item.customerName || item.phone || "")}</small></button>`).join("") || '<p>لا توجد نتيجة. جرّب اسم قسم أو رقم عميل أو شيك أو حجز.</p>';
  results.hidden = false;
}

document.addEventListener("click", async event => {
  const workspaceButton = event.target.closest('[data-unified-workspace]');
  if (workspaceButton) {
    const workspace = UNIFIED_WORKSPACES.find(item => item.id === workspaceButton.dataset.unifiedWorkspace);
    const destination = workspaceDefaultSection(workspace?.id);
    if (!destination) return toast('لا توجد صفحات متاحة في مساحة العمل دي', true);
    return withButtonBusy(workspaceButton, () => navigateUnifiedWorkspace(destination));
  }
  const cashierJump = event.target.closest("[data-cashier-jump]");
  if(cashierJump&&state.role==='manager'){await showSection(cashierJump.dataset.cashierJump==='tasks'?'tasks':'branchOperations');return;}
  if (cashierJump && state.role === "cashier") {
    if (state.section !== "calendar") await showSection("calendar");
    (cashierJump.dataset.cashierJump === "tasks" ? $("#cashierTaskForm") : $("#cashierTeamGrid"))?.scrollIntoView({ behavior: "smooth", block: "start" });
    if (cashierJump.dataset.cashierJump === "tasks") $("#cashierTaskForm")?.closest("details")?.setAttribute("open", "");
    return;
  }
  const workerJump = event.target.closest("[data-worker-jump]");
  if (workerJump && state.role === "worker") {
    if (state.section !== "worker") await showSection("worker");
    const target = ({ attendance: ".worker-attendance-card", bookings: ".worker-bookings-panel", tasks: ".worker-tasks-panel", profile: ".worker-profile-card" })[workerJump.dataset.workerJump];
    $(target)?.scrollIntoView({ behavior: "smooth", block: "start" });
    return;
  }
  if (event.target.closest("#ownerBranchOpen, #managerBranchOpen") && ["admin", "manager"].includes(state.role)) {
    $$("[data-owner-branch]").forEach(button => { button.hidden = state.role === "manager" && (button.dataset.ownerBranch === "all" ? state.branchIds.length < 2 : !state.branchIds.includes(button.dataset.ownerBranch)); });
    $("#ownerBranchSheet").showModal();
  }
  const ownerBranch = event.target.closest("[data-owner-branch]");
  if (ownerBranch && ["admin", "manager"].includes(state.role)) {
    const branchId = ownerBranch.dataset.ownerBranch;
    if (state.role === "manager" && (branchId === "all" ? state.branchIds.length < 2 : !state.branchIds.includes(branchId))) return toast("هذا الفرع غير مصرح به", true);
    $("#ownerBranchSheet").close();
    if (branchId !== $("#dashboardBranchFilter").value) {
      ++dashboardRequestVersion; ++calendarRequestVersion; ++teamRequestVersion; ++attendanceRequestVersion;
      ++ownerHistoryVersion;
      state.dashboard = { bookings: [], ledger: [], expenses: [], stats: {} };
      $("#ownerMonthRevenue").textContent = $("#ownerMonthTransactions").textContent = $("#ownerMonthAverage").textContent = $("#ownerMonthCustomers").textContent = "—";
      $("#ownerSalesCards").textContent = $("#ownerExpenseCards").textContent = "جاري تحميل الفرع…";
      $("#ownerBranchLabel").textContent = branchLabel(branchId);
      $("#managerBranchLabel").textContent = branchLabel(branchId);
      $("#dashboardBranchFilter").value = branchId;
      $("#headerBranchFilter").value = branchId;
      $("#calendarBranchFilter").value = branchId;
      $("#bookingBranchFilter").value = branchId;
      $("#attendanceBranch").value = branchId;
      if ($("#revenueBranch")) $("#revenueBranch").value = branchId;
      if ($("#expenseBranchFilter")) $("#expenseBranchFilter").value = branchId;
      if (branchId !== "all" && $("#expenseBranch")) $("#expenseBranch").value = branchId;
      await loadDashboard();
      if (state.section === "expenses") renderExpenses();
      if (state.section === "revenue") renderRevenue();
      if (state.section === "calendar") await loadCalendar();
      if (state.section === "attendance") await loadAttendance();
      if (["revenue", "expenses"].includes(state.section)) await loadOwnerHistory(state.section === "revenue" ? "sales" : "expenses");
    }
  }
  if (event.target.closest("[data-cashier-more]") && ["manager","cashier"].includes(state.role)) { $("#cashierMoreSheet").showModal(); return; }
  if(event.target.closest("[data-section=workerTargets]"))$("#cashierMoreSheet")?.close();
  const staffSettings = event.target.closest("[data-staff-settings]");
  if (staffSettings) {
    staffSettings.closest("dialog")?.close();
    return withButtonBusy(staffSettings, () => showSection(canOpenSection("settings") ? "settings" : "personalSettings"));
  }
  if (event.target.closest("#ownerMoreNotifications")) return void $("#pushButton").click();
  if (event.target.closest("#mobileContentAdd")) return void $("#mobileContentTypes").showModal();
  const contentTypeButton = event.target.closest("[data-mobile-content-create]");
  if (contentTypeButton) {
    const type = contentTypeButton.dataset.mobileContentCreate;
    if (!canManageContent(type)) return toast("لا تملك صلاحية هذا النوع من المحتوى", true);
    $("#mobileContentTypes").close();
    const branch = $("#dashboardBranchFilter").value;
    openEditor(type === "offer" ? "offers" : "content", "", type === "offer" ? { branchIds: [branch === "all" ? (state.branchIds[0] || "talkha") : branch] } : { type, branchIds: [branch === "all" ? (state.branchIds[0] || "talkha") : branch], mediaType: type === "hair-system" ? "video" : "image" });
    return;
  }
  const saleDetail = event.target.closest("[data-owner-sale-detail]");
  if (saleDetail) {
    const row = ownerHistory.sales.items.find(item => item.id === saleDetail.dataset.ownerSaleDetail);
    if (!row) return;
    $("#receiptDrawerTitle").textContent = row.bookingCode || row.id;
    $("#receiptDrawerBody").innerHTML = `<p class="receipt-section-eyebrow">تفاصيل الحركة المالية</p><dl class="receipt-details"><div><dt>العميل</dt><dd>${escapeHtml(row.customerName || "—")}</dd></div><div><dt>الفرع</dt><dd>${escapeHtml(branchLabel(row.branchId))}</dd></div><div><dt>الخدمات</dt><dd>${escapeHtml((row.itemNames || []).join("، ") || "—")}</dd></div><div><dt>التاريخ</dt><dd>${escapeHtml(dateTime(row.createdAt))}</dd></div><div><dt>طريقة الدفع</dt><dd>${escapeHtml(paymentMethod(row.paymentMethod))}</dd></div><div><dt>النوع</dt><dd>${row.type === "refund" ? "استرداد" : "دفع"}</dd></div><div><dt>القيمة</dt><dd>${money(row.amount)}</dd></div></dl>`;
    $("#receiptDrawer").showModal(); return;
  }
  const previewContent = event.target.closest("[data-content-preview]");
  if (previewContent) {
    const [collection, id] = previewContent.dataset.contentPreview.split(":");
    const row = (state.collections.get(collection) || []).find(item => item.id === id);
    if (!row || (collection === "content" && !canManageContent(row.type)) || (collection === "offers" && !canManageContent("offer"))) return;
    const media = row.beforeImageUrl && row.afterImageUrl ? `<div class="editor-before-after"><figure><img src="${escapeAttr(safeMediaUrl(row.beforeImageUrl))}" alt="قبل"><figcaption>قبل</figcaption></figure><figure><img src="${escapeAttr(safeMediaUrl(row.afterImageUrl))}" alt="بعد"><figcaption>بعد</figcaption></figure></div>` : row.videoUrl ? `<video src="${escapeAttr(videoSource(row.videoUrl).kind === "direct" ? videoSource(row.videoUrl).url : "")}" poster="${escapeAttr(safeMediaUrl(row.imageUrl))}" controls playsinline preload="metadata"></video>` : row.imageUrl ? `<img src="${escapeAttr(safeMediaUrl(row.imageUrl))}" alt="${escapeAttr(row.titleAr || row.nameAr)}">` : "";
    $("#mobileContentPreviewBody").innerHTML = `${media}<h3>${escapeHtml(row.titleAr || row.nameAr || "")}</h3><p>${escapeHtml(row.bodyAr || row.descriptionAr || "")}</p><small>${escapeHtml(branchScopeLabel(row.branchIds))} • ${row.active === false ? "مسودة / مخفي" : "منشور"}</small>`;
    $("#mobileContentPreview").showModal(); return;
  }
  const adminBack = event.target.closest("[data-admin-back]"); if (adminBack) return goBackInAdmin();
  const workspaceHome = event.target.closest("[data-open-workspace-home]"); if (workspaceHome) return showWorkspaceHome();
  const cmsAnchor=event.target.closest('[data-cms-anchor]');if(cmsAnchor&&state.role==='admin'){const target=document.getElementById(cmsAnchor.dataset.cmsAnchor);target?.scrollIntoView({block:'start'});target?.querySelector('input[type=file]')?.focus();return;}
  const cmsTarget=event.target.closest('[data-cms-target]');
  if(cmsTarget){const id=cmsTarget.dataset.cmsTarget;if(!canOpenSection(id)||cmsTarget.hasAttribute('data-cms-staff-media')&&state.role!=='admin')return toast('لا تملك صلاحية هذا القسم',true);state.hub=sectionHub(id);$('#adminApp').dataset.hub=state.hub;applyAccess();return withButtonBusy(cmsTarget,()=>showSection(id,{staffPresentation:cmsTarget.hasAttribute('data-cms-staff-media')}));}
  const hub = event.target.closest("[data-open-hub]"); if (hub) return withButtonBusy(hub, () => openHub(hub.dataset.openHub));
  const shiftShortcut = event.target.closest(".sidebar-end-shift"); if (shiftShortcut) {
    if (!canOpenSection("cash")) return;
    state.hub = "management"; $("#adminApp").dataset.hub = "management"; applyAccess();
    return withButtonBusy(shiftShortcut, async () => {
      const selected = $("#dashboardBranchFilter")?.value;
      if (selected && selected !== "all" && state.branchIds.includes(selected)) $("#openShiftForm [name=branchId]").value = selected;
      await showSection("cash");
      if (!state.loadedAt.cash) return toast("تعذر تحميل حالة الوردية؛ أعد المحاولة", true);
      if (state.cash.state?.status === "OPEN" && state.cash.shift?.status === "OPEN") openCloseShiftDialog();
      else $("#openShiftDialog").showModal();
    });
  }
  const startShift = event.target.closest("[data-start-shift]"); if (startShift) { await showSection("cash"); if (state.loadedAt.cash && state.cash.state?.status !== "OPEN") $("#openShiftDialog").showModal(); return; }
  const searchSection = event.target.closest("[data-admin-search-section]");
  if (searchSection) {
    const id = searchSection.dataset.adminSearchSection;
    if (!canOpenSection(id)) return;
    $("#adminSearchResults").hidden = true;
    $("#adminGlobalSearch").value = "";
    await navigateUnifiedWorkspace(id);
    return;
  }
  const searchCustomer = event.target.closest("[data-admin-search-customer]"); if (searchCustomer) { $("#adminSearchResults").hidden = true; $("#adminGlobalSearch").value = ""; await showSection("customers"); openCustomerDrawer(searchCustomer.dataset.adminSearchCustomer); }
  const searchOperation = event.target.closest("[data-admin-search-operation]"); if (searchOperation) { $("#adminSearchResults").hidden = true; $("#adminGlobalSearch").value = ""; if (searchOperation.dataset.operationKind === "pos") { await showSection("pos"); setPosView("receipts"); $("#posReceiptSearch").value = searchOperation.querySelector("b")?.textContent || ""; renderPosReceipts(); } else { await showSection("bookings"); $("#bookingSearch").value = searchOperation.querySelector("b")?.textContent || ""; renderBookings(); } }
  const section = event.target.closest("[data-section]"); if (section) {
    await withButtonBusy(section, async()=>{if (section.dataset.section === "expenses") state.expenseInventoryKind = "all";await navigateUnifiedWorkspace(section.dataset.section)});
  }
  const publicBooking = event.target.closest("[data-open-public-booking]"); if (publicBooking) {
    if(!canOpenSection('bookings'))return toast('لا تملك صلاحية إضافة حجز',true);
    return openBranchBooking(publicBooking);
  }
  const todayBookings = event.target.closest("[data-booking-today]"); if (todayBookings) { $("#bookingDateFilter").value = cairoDateKey(); renderBookings(); return; }
  const cashShortcut = event.target.closest("[data-cash-shortcut]");
  if (cashShortcut) {
    const type = cashShortcut.dataset.cashShortcut;
    if (!cashierReferenceUI || type === "ADVANCE") await showSection("cash");
    else await loadCashOperations(true);
    $(`[data-cash-movement="${cashShortcut.dataset.cashShortcut}"]`)?.click();
    return;
  }
  const cashierPayments = event.target.closest("[data-cashier-payments]"); if (cashierPayments) { await showSection("bookings"); $("#bookingPaymentFilter").value = "unpaid"; $("#bookingStatusFilter").value = "active"; renderBookings(); return; }
  const go = event.target.closest("[data-go]"); if (go) {
    go.closest("dialog")?.close(); await withButtonBusy(go,()=>navigateUnifiedWorkspace(go.dataset.go, "", {workspaceBranch:go.dataset.alertBranch}));
  }
  const cashierTarget = event.target.closest("[data-cashier-target]"); if (cashierTarget) await withButtonBusy(cashierTarget, openCashierTargets);
  const todayCalendar = event.target.closest("[data-calendar-today]"); if (todayCalendar) { $("#calendarDate").value = cairoDateKey(); $("#calendarView").value = "day"; await loadCalendar(); }
  const cashMovement = event.target.closest("[data-cash-movement]"); if (cashMovement) {
    if (state.cash.state?.status !== "OPEN" || state.cash.shift?.status !== "OPEN") return toast("افتح الوردية أولًا", true);
    const type = cashMovement.dataset.cashMovement;
    if(type === "ADVANCE") { const center=await ensureCashierAdvanceCenter(); await center?.show(); return; }
    const form = $("#cashMovementForm");
    const mode = type === "ADVANCE" ? "advance" : type;
    if (form.dataset.mode !== mode) form.dataset.key = "";
    form.dataset.mode = mode;
    form.elements.type.value = type === "ADVANCE" ? "CASH_OUT" : type;
    $("#advanceStaffRow").hidden = type !== "ADVANCE";
    $("#advanceStaff").required = type === "ADVANCE";
    form.elements.category.closest("label").hidden = type === "ADVANCE";
    $("#cashMovementTitle").textContent = type === "ADVANCE" ? "سلفة موظف" : type === "CASH_IN" ? "إضافة كاش" : "سحب كاش";
    form.querySelector('[type="submit"]').className = `small-button ${type === "CASH_IN" ? "success" : "danger"}`;
    form.querySelector('[type="submit"]').textContent = type === "CASH_IN" ? "إضافة" : "سحب";
    $("#cashMovementDialog").showModal();
  }
  const openReceipts = event.target.closest("[data-open-receipts]"); if (openReceipts) await withButtonBusy(openReceipts, async () => { await showSection("pos"); setPosView("receipts"); });
  const newPos = event.target.closest("[data-new-pos]"); if (newPos) await withButtonBusy(newPos, openNewPosDraft);
  const installPackages = event.target.closest("[data-install-required-packages]"); if (installPackages) await installRequiredPackages(installPackages);
  const loadMore = event.target.closest("[data-load-more]"); if (loadMore) await loadMoreCollection(loadMore.dataset.loadMore, loadMore);
  const calendarBooking = event.target.closest("[data-calendar-booking]"); if (calendarBooking) { calendarBooking.closest("dialog")?.close(); return openReceiptDrawer(calendarBooking.dataset.calendarBooking); }
  const posView = event.target.closest("#pos [data-pos-view]"); if (posView) setPosView(posView.dataset.posView);
  const add = event.target.closest("[data-new]"); if (add) openEditor(add.dataset.new, "", add.dataset.presetType ? { type: add.dataset.presetType, mediaType: add.dataset.presetMedia || "image" } : add.dataset.presetCategory ? { category: add.dataset.presetCategory } : {});
  const stockExpense = event.target.closest("[data-open-stock-expense]"); if (stockExpense) { state.expenseInventoryKind = stockExpense.dataset.openStockExpense; await showSection("expenses"); $("#expenseCategory").value = "inventory"; toggleExpenseInventory(); renderBusiness(); $("#expenseForm")?.scrollIntoView({ behavior: "smooth", block: "start" }); }
  const serviceDraft=event.target.closest('[data-service-draft-worker]');if(serviceDraft){const draft={staffId:serviceDraft.dataset.serviceDraftWorker,serviceId:serviceDraft.dataset.serviceDraftId,serviceKind:serviceDraft.dataset.serviceDraftKind,branchId:$("#posBranch").value,durationMinutes:Number(serviceDraft.dataset.serviceDraftDuration),bookingId:state.posBookingId||''};await showSection('teamAvailability');document.dispatchEvent(new CustomEvent('mz:service-start-draft',{detail:draft}));return;}
  const availabilityButton=event.target.closest('[data-worker-availability]');if(availabilityButton){await showSection('teamAvailability');document.dispatchEvent(new CustomEvent('mz:worker-availability',{detail:{staffId:availabilityButton.dataset.workerAvailability,branchId:availabilityButton.dataset.workerBranch}}));return;}
  const inventoryDetails = event.target.closest("#inventory [data-inventory-details]");
  if (inventoryDetails) return openInventoryDetails(inventoryDetails.dataset.inventoryDetails);
  const edit = event.target.closest("[data-edit-collection]"); if (edit) openEditor(edit.dataset.editCollection, edit.dataset.editId);
  const remove = event.target.closest("[data-delete-collection]"); if (remove) await withButtonBusy(remove,()=>deleteItem(remove.dataset.deleteCollection, remove.dataset.deleteId));
  const toggle = event.target.closest("[data-toggle-collection]"); if (toggle) await withButtonBusy(toggle,()=>toggleItem(toggle.dataset.toggleCollection, toggle.dataset.toggleId));
  const booking = event.target.closest("[data-booking-action]"); if (booking) await withButtonBusy(booking,()=>updateBookingAction(booking.dataset.bookingId, booking.dataset.bookingAction,{expectedTotal:Number(booking.dataset.expectedTotal),expectedOrderRevision:Number(booking.dataset.expectedRevision)}));
  const notify = event.target.closest("[data-notify-worker]"); if (notify) await sendWorkerAlert(notify);
  const openAssignment=event.target.closest("[data-open-booking-assignment]");if(openAssignment)openBookingAssignmentDialog(openAssignment.dataset.openBookingAssignment);
  const suggest=event.target.closest("[data-suggest-worker]");if(suggest)await suggestBookingWorker(suggest.dataset.suggestWorker,suggest);
  const assign = event.target.closest("[data-assign-booking]"); if (assign) { const select = $("#bookingAssignmentDialog")?.querySelector(`[data-assign-worker-select="${CSS.escape(assign.dataset.assignBooking)}"]`); await assignBookingToWorker(assign.dataset.assignBooking, select?.value || "", assign); }
  const workerTaskStatus = event.target.closest("[data-worker-task-status]"); if (workerTaskStatus) await withButtonBusy(workerTaskStatus, async () => { await updateWorkerTask(workerTaskStatus.dataset.taskId, workerTaskStatus.dataset.workerTaskStatus); await loadWorkerWorkspace(); toast("تم تحديث حالة المهمة"); });
  const adminTaskCancel = event.target.closest("[data-admin-task-cancel]"); if (adminTaskCancel && confirm("إلغاء هذه المهمة؟")) await withButtonBusy(adminTaskCancel, async () => { await updateWorkerTask(adminTaskCancel.dataset.adminTaskCancel, "CANCELLED"); await Promise.all([loadAttendance(),loadWorkerRanking()]); toast("تم إلغاء المهمة"); });
  const reschedule = event.target.closest("[data-reschedule-booking]"); if (reschedule) await withButtonBusy(reschedule,()=>promptRescheduleBooking(reschedule.dataset.rescheduleBooking));
  const bookingPos = event.target.closest("[data-booking-pos]"); if (bookingPos) await withButtonBusy(bookingPos,()=>openBookingInPos(bookingPos.dataset.bookingPos));
  const printButton = event.target.closest("[data-print-booking]"); if (printButton) await withButtonBusy(printButton, () => printReceipt(printButton.dataset.printBooking));
  const reprintButton = event.target.closest("[data-reprint-booking]"); if (reprintButton) await withButtonBusy(reprintButton, () => printReceipt(reprintButton.dataset.reprintBooking));
  const reportTab = event.target.closest("[data-cashier-report-tab]"); if (reportTab) selectCashierReportTab(reportTab.dataset.cashierReportTab);
  const dialogClose = event.target.closest("[data-close-dialog]"); if (dialogClose) $("#" + dialogClose.dataset.closeDialog)?.close();
  const receipt=event.target.closest("[data-whatsapp-receipt]");if(receipt)await withButtonBusy(receipt,()=>openReceiptInWhatsapp(receipt.dataset.whatsappReceipt));
  const completedBooking=event.target.closest('[data-completed-booking]');if(completedBooking){const id=completedBooking.dataset.completedBooking;$('#adminAlertsDialog')?.close();openReceiptDrawer(id);}
  const receiptDetails=event.target.closest("[data-open-receipt]");if(receiptDetails)openReceiptDrawer(receiptDetails.dataset.openReceipt);
  const manualOffer=event.target.closest("[data-manual-whatsapp-offer]");if(manualOffer)await withButtonBusy(manualOffer,()=>openManualWhatsappOffer(manualOffer.dataset.manualWhatsappOffer)).catch(error=>toast(error.message,true));
  const offerPreview=event.target.closest("[data-preview-offer]");if(offerPreview){const offer=(state.collections.get("offers")||[]).find(item=>item.id===offerPreview.dataset.previewOffer);if(offer)alert(`${offer.nameAr}\n${offer.descriptionAr||""}\n${branchScopeLabel(offer.branchIds)}\nالسعر: ${money(offer.newPrice)}`);}
  const bookOffer=event.target.closest("[data-book-offer]");if(bookOffer){const offer=(state.collections.get("offers")||[]).find(item=>item.id===bookOffer.dataset.bookOffer);const selected=$("#headerBranchFilter")?.value;const branchId=offer?.branchIds?.includes(selected)?selected:offer?.branchIds?.[0];if(offer&&branchId){sessionStorage.setItem("mz-repeat-booking",JSON.stringify({branchId,staffId:"any",items:[{id:offer.id,kind:"offer",qty:1}]}));location.href="/#services";}}
  const offerCampaign=event.target.closest("[data-offer-campaign]");if(offerCampaign){await showSection("campaigns");$("#campaignForm").elements.offerId.value=offerCampaign.dataset.offerCampaign;const selectedOffer=campaignOptions?.offers.find(item=>item.id===offerCampaign.dataset.offerCampaign);$("#campaignForm").elements.name.value=(selectedOffer?.nameAr||"عرض")+" — واتساب";if(selectedOffer)$("#campaignForm").elements.branchId.value=state.role==="admin"&&selectedOffer.branchIds?.length===2?"all":selectedOffer.branchIds?.[0]||"";}
  const prepareOffer=event.target.closest("[data-prepare-offer-messages]");if(prepareOffer)await withButtonBusy(prepareOffer,()=>prepareManualOfferMessages(prepareOffer.dataset.prepareOfferMessages));
  const offerRecipient=event.target.closest("[data-open-offer-recipient]");if(offerRecipient)await withButtonBusy(offerRecipient,()=>openManualOfferRecipient(offerRecipient.dataset.openOfferRecipient)).catch(error=>toast(error.message,true));
  if(event.target.closest("#manualOfferNext"))await withButtonBusy(event.target.closest("#manualOfferNext"),()=>openNextManualOfferRecipient()).catch(error=>toast(error.message,true));
  const loadOfferRecipients=event.target.closest("#manualOfferLoadMore");if(loadOfferRecipients)await withButtonBusy(loadOfferRecipients,()=>loadManualOfferRecipients(state.manualOffer.nextCursor));
  const openCustomer=event.target.closest("[data-open-customer]");if(openCustomer)openCustomerDrawer(openCustomer.dataset.openCustomer);
  const customerPos=event.target.closest("[data-customer-pos]");if(customerPos){$("#customerDrawer").close();await showSection("pos");$("#posCustomer").value=customerPos.dataset.customerPos;$("#posCustomer").dispatchEvent(new Event("change"))}
  const posCategory=event.target.closest("[data-pos-category]");if(posCategory){$("#posCategoryFilter").value=posCategory.dataset.posCategory;renderPos()}
  const deleteBooking = event.target.closest("[data-secure-delete-booking]"); if (deleteBooking) openSecureDelete("booking", deleteBooking.dataset.secureDeleteBooking, deleteBooking.dataset.secureDeleteLabel);
  const deleteRevenue = event.target.closest("[data-secure-delete-revenue]"); if (deleteRevenue) openSecureDelete("revenue", deleteRevenue.dataset.secureDeleteRevenue, deleteRevenue.dataset.secureDeleteLabel);
  const deleteExpense = event.target.closest("[data-secure-delete-expense]"); if (deleteExpense) openSecureDelete("expense", deleteExpense.dataset.secureDeleteExpense, deleteExpense.dataset.secureDeleteLabel);
  const deleteUser = event.target.closest("[data-secure-delete-user]"); if (deleteUser) openSecureDelete("user", deleteUser.dataset.secureDeleteUser, deleteUser.dataset.secureDeleteLabel);
  const editUserAccess = event.target.closest("[data-edit-user-access]"); if (editUserAccess) openAccessEditor(editUserAccess.dataset.editUserAccess);
  const editExpense = event.target.closest("[data-edit-expense]"); if (editExpense) startExpenseEdit(editExpense.dataset.editExpense);
  const posAdd = event.target.closest("[data-pos-add]"); if (posAdd) addPosItem(posAdd.dataset.posAdd, posAdd.dataset.posKind);
  const posRemove = event.target.closest("[data-pos-remove]"); if (posRemove) { state.posCart = state.posCart.filter(line => line.id !== posRemove.dataset.posRemove || line.kind !== posRemove.dataset.posKind); renderPosCart(); }
  const serviceCategory = event.target.closest("#services [data-service-category]"); if (serviceCategory) { $("#serviceCategoryFilter").value = serviceCategory.dataset.serviceCategory; $$('#services [data-service-category]').forEach(button => { const selected = button === serviceCategory; button.classList.toggle('is-active', selected); button.setAttribute('aria-pressed', String(selected)); }); void loadCollection("services",true); $(".services-column")?.scrollIntoView({ behavior: "smooth", block: "start" }); }
  const salary = event.target.closest("[data-pay-salary]"); if (salary) await withButtonBusy(salary,()=>paySalary(salary.dataset.paySalary));
  const editServiceTarget = event.target.closest("[data-edit-service-target]"); if (editServiceTarget) {
    const item = (state.business.serviceTargets || []).find(value => value.id === editServiceTarget.dataset.editServiceTarget);
    const form = $("#serviceTargetForm");
    if (item && form) { form.elements.branchId.value = item.branchId; form.elements.kind.value = item.kind; refreshServiceTargetItems(item.itemId); form.elements.targetCount.value = item.targetCount; form.scrollIntoView({ behavior: "smooth", block: "center" }); }
  }
  const review = event.target.closest("[data-review-action]"); if (review) await withButtonBusy(review,()=>updateReview(review.dataset.reviewId, review.dataset.reviewAction, review.dataset.reviewFeatured === "true"));
  const wallet=event.target.closest("[data-wallet-adjust]");if(wallet){const points=Number(prompt("تعديل النقاط (+ أو -)","0")||0);const cashback=Number(prompt("تعديل الكاش باك (+ أو -)","0")||0);const reason=prompt("سبب التعديل")||"";if(reason&&(points||cashback))await withButtonBusy(wallet,async()=>{try{await adjustCustomerWallet({customerId:wallet.dataset.walletAdjust,points,cashback,reason,idempotencyKey:crypto.randomUUID()});await loadCollection("customers",true);toast("تم تعديل المحفظة وتسجيل الحركة")}catch(error){toast(error.message||"تعذر التعديل",true)}})}
  const rotateQr=event.target.closest("[data-rotate-customer-qr]");if(rotateQr){const reason=prompt("سبب إلغاء QR القديم وإصدار كود جديد")||"";if(reason&&confirm("سيصبح QR القديم غير صالح فورًا. هل تريد المتابعة؟"))await withButtonBusy(rotateQr,async()=>{try{await rotateCustomerQr({customerId:rotateQr.dataset.rotateCustomerQr,reason,requestId:crypto.randomUUID()});await openCustomerDrawer(rotateQr.dataset.rotateCustomerQr);toast("تم إلغاء QR القديم وإصدار كود جديد")}catch(error){toast(error.message||"تعذر تجديد QR",true)}})}
  const campaignRecipients=event.target.closest("[data-campaign-recipients], [data-more-campaign-recipients]");if(campaignRecipients)await withButtonBusy(campaignRecipients,()=>showCampaignRecipients(campaignRecipients.dataset.campaignRecipients||campaignRecipients.dataset.moreCampaignRecipients,campaignRecipients.dataset.cursor||"")).catch(error=>toast(error.message,true));
  const campaignAction=event.target.closest("[data-campaign-action]");if(campaignAction)await withButtonBusy(campaignAction,async()=>{try{await updateWhatsappCampaignState(campaignAction.dataset.campaignId,campaignAction.dataset.campaignAction);await loadCollection("campaigns",true);renderCampaigns();toast("تم تحديث الحملة")}catch(error){toast(error.message,true)}});
  const consent=event.target.closest("[data-whatsapp-consent]");if(consent){const optedIn=consent.dataset.currentConsent!=="true";if(confirm(optedIn?"أكد أن العميل وافق صراحة على رسائل واتساب التسويقية":"إلغاء موافقة العميل على التسويق؟"))await withButtonBusy(consent,async()=>{try{await updateWhatsappConsent(consent.dataset.whatsappConsent,optedIn);await loadCollection("customers",true);toast("تم تحديث الموافقة وحفظ سجلها")}catch(error){toast(error.message,true)}})}
});
document.addEventListener("input", event => {
  if (event.target.id === "posDiscountReason" && event.target.value.trim()) event.target.setCustomValidity("");
  if (event.target.id === "manualOfferMessage") state.manualOffer.message = event.target.value;
  if (event.target.id === "adminGlobalSearch") renderAdminSearch();
  if (event.target.matches("[data-entity-search]")&&!event.target.dataset.serverSearch) renderCollection(event.target.dataset.entitySearch);
  if (event.target.id === "posReceiptSearch") renderPosReceipts();
  if (event.target.id === "dashboardOperationSearch") { dashboardPage = 1; renderRecentOperations(); }
  if (event.target.id === "posDiscount" && Number(event.target.value || 0) <= 0) $("#posDiscountReason")?.setCustomValidity("");
  if (event.target.id === "posItemSearch" || event.target.id === "posDiscount") event.target.id === "posItemSearch" ? renderPos() : renderPosCart();
  if (event.target.matches("[data-pos-qty]")) { const line = state.posCart.find(item => item.id === event.target.dataset.posQty && item.kind === event.target.dataset.posKind); if (line) { const catalogItem = posCatalogItems().find(item => item.id === line.id && item.kind === line.kind); const max = line.kind === "inventory" ? Math.max(1, Number(catalogItem?.stockQty || 1)) : 20; line.qty = Math.max(1, Math.min(max, Math.floor(Number(event.target.value || 1)))); renderPosCart(); } }
});
document.addEventListener("change", async event => {
  if (["headerBranchFilter", "calendarBranchFilter", "calendarDate", "calendarView"].includes(event.target.id)) cancelCalendarSearch();
  if (event.target.id === "customerSegmentFilter") renderCollection("customers");
  if(event.target.matches("[data-pos-worker]")){const line=state.posCart.find(item=>item.id===event.target.dataset.posWorker&&item.kind===event.target.dataset.posKind);if(line){line.workerId=event.target.value;renderPosCart()}}
  if (event.target.matches("[data-pos-option]")) { const line = state.posCart.find(item => item.id === event.target.dataset.posOption && item.kind === event.target.dataset.posKind); if (line) { line.option = event.target.value; renderPosCart(); } }
  if (event.target.matches("[data-pos-choice]")) { const line = state.posCart.find(item => item.id === event.target.dataset.posChoice && item.kind === event.target.dataset.posKind); if (line) { line.choices ||= {}; if (event.target.value) line.choices[event.target.dataset.choiceGroup] = event.target.value; else delete line.choices[event.target.dataset.choiceGroup]; } }
  if (["expenseFrom", "expenseTo", "expenseBranchFilter", "expenseCategoryFilter"].includes(event.target.id)) renderExpenses();
  if (event.target.id === "expenseBranch") refreshExpenseInventoryOptions();
  if (["serviceTargetKind", "serviceTargetBranch"].includes(event.target.id)) refreshServiceTargetItems();
  if (["serviceTargetBranchFilter", "serviceTargetItemFilter"].includes(event.target.id)) renderServiceTargets();
  if (event.target.id === "taskBranch") renderAdminTasks();
  if (event.target.id === "dashboardBranchFilter") { dashboardPage = 1; $("#headerBranchFilter").value = event.target.value; $("#calendarBranchFilter").value = event.target.value; [$("#dashboardTargetBranch"), $("#desktopTargetBranch")].filter(Boolean).forEach(targetBranch => { if ([...targetBranch.options].some(option => option.value === event.target.value)) targetBranch.value = event.target.value; }); void $("#headerBranchFilter").dispatchEvent(new Event("change", {bubbles:true})); }
  if (event.target.id === "headerBranchFilter") {
    $("#headerBranchLabel").textContent = branchLabel(event.target.value);
    $("#dashboardBranchFilter").value = event.target.value;
    $("#calendarBranchFilter").value = event.target.value;
    dashboardPage = 1;
    collectionRequestEpoch++;packageLoadFailed=false;businessRequestVersion++;rankingRequest++;
    attendanceRequestVersion++;calendarRequestVersion++;teamRequestVersion++;cashRequestVersion++;auditRequestVersion++;
    state.workerRankingKey=null;
    state.dashboard={bookings:[],ledger:[],expenses:[],stats:{}};
    state.cash={state:null,shift:null,snapshot:null,movements:[]};
    state.posCart=[];state.posOffers=[];state.posOffersBranch="";state.posIdempotencyKey="";state.posBookingId="";
    renderPosCart();renderDashboard();
    state.workerRankingRows=[];
    state.business = {payroll:[],serviceTargets:[],expenses:[],inventory:[],drinks:[],reviews:[],stats:{}};
    state.attendance = {rows:[],tasks:[]};
    state.calendar = {bookings:[],staff:[]};
    for (const key of [...state.collections.keys()]) if (!['users','branches','settings','categories','translations'].includes(key)) {state.collections.delete(key);renderCollection(key);}
    for (const id of ['attendanceBranch','taskBranch','expenseBranchFilter','serviceTargetBranchFilter','reportBranch','auditBranch','posBranch','campaignBranchFilter']) if ($( '#'+id ) && [...$( '#'+id ).options].some(o=>o.value===event.target.value)) $( '#'+id ).value=event.target.value;
    Object.keys(state.loadedAt).forEach(key=>state.loadedAt[key]=0);
    renderBusiness();renderAdminTasks();renderAttendance();renderCalendar();renderCashOperations();renderCashierTeam();
    for(const id of ['auditResults','reportResult','cashierReportResult']) $('#'+id)?.replaceChildren();
    if($('#reportPrint'))$('#reportPrint').disabled=true;
    if(globalThis.Notification?.permission === "granted") void enablePush().catch(()=>{});
    // Reload only branch-scoped data consumed by the active workspace. The
    // previous eager trio blocked unrelated sections on payroll/leaderboard
    // reads (notably inventory, which has its own narrower request scope).
    if (state.section === "dashboard") {
      await loadDashboard();
      if(state.role!=="admin")void loadWorkerRanking();
    }
    if ((managementSections.has(state.section) || socialSections.has(state.section)) && !['dashboard','users','calendar'].includes(state.section)) await showSection(state.section);
    if (state.role === "cashier") await loadCashierDashboard(true);
    if (state.section === "calendar") await loadCalendar(true);
  }
  if (event.target.id === "calendarBranchFilter") {
    if (!bookingWorkspace.isHistory()) await loadCalendar();
  }
  if (["dashboardOperationFilter", "dashboardPaymentMethodFilter", "dashboardDateFilter", "dashboardStaffFilter", "dashboardPageSize"].includes(event.target.id)) { dashboardPage = 1; renderRecentOperations(); }
});

const sidebarController=createSidebarController({app:$("#adminApp"),sidebar:$("#sidebar"),menu:$("#adminMenu"),backdrop:$("#sidebarBackdrop"),collapse:$("#sidebarCollapse"),save:collapsed=>saveStaffTabPreference("mz-admin-sidebar-collapsed",collapsed?"true":"false")});
function closeAdminMenu(selectRoute = false) {
  if (selectRoute === true) syncUnifiedWorkspaceNavigation(document, canOpenSection, state.section);
  sidebarController.close();
}
function toggleAdminMenu() { sidebarController.toggle(); }
function setSidebarCollapsed(collapsed, options = {}) { sidebarController.setCollapsed(collapsed, options); }
$("#adminMenu").addEventListener("click", toggleAdminMenu);
$("#sidebarCollapse").addEventListener("click", () => setSidebarCollapsed(!$("#adminApp").classList.contains("sidebar-collapsed")));
$("#sidebarBackdrop").addEventListener("click", closeAdminMenu);
document.addEventListener("keydown", event => {
  if (event.key === "Escape") closeAdminMenu();
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
    event.preventDefault();
    const input = $("#adminGlobalSearch");
    input?.focus();
    input?.select();
  }
});
$("#adminTheme").addEventListener("click", () => setTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark"));
$("#mobileThemeToggle")?.addEventListener("click", () => setTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark"));
$("#logoutButton").addEventListener("click", async () => {
  try{const pending=(await offlineDesk.list()).filter(sale=>sale.status!=='confirmed');if(pending.length&&!confirm(`فيه ${pending.length} شيك محفوظ على الجهاز ولسه مش متأكد على السيرفر. الشيكات هتفضل مرتبطة بالحساب ده وتحتاج تدخل بنفسه علشان تتزامن. تسجيل خروج؟`))return;}catch(error){if(!confirm('تعذر فحص الشيكات المحفوظة على الجهاز. الخروج قد يؤجل مزامنتها لحد دخول نفس الحساب بالإنترنت. تسجيل خروج؟'))return;}
  stopBookingInbox();await logout();location.replace('/login/');
});
$("#pushButton").addEventListener("click", event => handlePushButton(event.currentTarget));
$("#mobilePushButton")?.addEventListener("click", event => requestAdminPush(event.currentTarget));
$("#enableDevicePush")?.addEventListener("click", event => requestAdminPush(event.currentTarget));
$("#editorClose").addEventListener("click", () => $("#editorDialog").close());
$("#editorCancel").addEventListener("click", () => $("#editorDialog").close());
$("#accessClose").addEventListener("click", () => $("#accessDialog").close());
$("#accessCancel").addEventListener("click", () => $("#accessDialog").close());
$("#accessRole").addEventListener("change", event => { renderAccessPermissionPicker(event.target.value); syncAccessWorkerField(event.target.value); });
$("#accessForm").addEventListener("submit", submitAccessEdit);
$("#customerDrawerClose").addEventListener("click", () => $("#customerDrawer").close());
$("#receiptDrawerClose")?.addEventListener("click", () => $("#receiptDrawer").close());
$("#adminAlertsClose")?.addEventListener("click", () => $("#adminAlertsDialog").close());
$("#editBranchTarget")?.addEventListener("click", openBranchTargetEditor);
$("#branchTargetClose")?.addEventListener("click", () => $("#branchTargetDialog").close());
$("#branchTargetCancel")?.addEventListener("click", () => $("#branchTargetDialog").close());
$("#branchTargetForm")?.addEventListener("submit", submitBranchTarget);
$("#cashMovementClose")?.addEventListener("click", () => $("#cashMovementDialog").close());
$("#cashMovementCancel")?.addEventListener("click", () => $("#cashMovementDialog").close());
$("#closeShiftClose")?.addEventListener("click", () => $("#closeShiftDialog").close());
$("#closeShiftCancel")?.addEventListener("click", () => $("#closeShiftDialog").close());
$("#openShiftTrigger")?.addEventListener("click", () => $("#openShiftDialog").showModal());
$("#refreshShiftSnapshot")?.addEventListener("click", event => withButtonBusy(event.currentTarget, () => loadCashOperations()));
$("#openShiftClose")?.addEventListener("click", () => $("#openShiftDialog").close());
$("#openShiftCancel")?.addEventListener("click", () => $("#openShiftDialog").close());
$("#closeShiftForm [name=actualCash]")?.addEventListener("input", event => {
  const variance = cashVariance(event.target.value, state.cash.shift?.expectedCash);
  $("#closeShiftVariance").textContent = variance === null ? "—" : money(variance);
});
$("#closeShiftForm [name=reason]")?.addEventListener("input", event => event.target.setCustomValidity(""));
$("#branchTargetForm")?.elements.branchId.addEventListener("change", event => {
  $("#branchTargetForm").elements.targetAmount.value = state.dashboard.stats?.monthlyTargetByBranch?.[event.target.value]?.target ?? 0;
});
$("#testLocalNotification")?.addEventListener("click", event => withButtonBusy(event.currentTarget, () => testLocalNotification(event.currentTarget)));
$("#dashboardPagePrev")?.addEventListener("click", () => { dashboardPage = Math.max(1, dashboardPage - 1); renderRecentOperations(); });
$("#dashboardPageNext")?.addEventListener("click", () => { dashboardPage += 1; renderRecentOperations(); });
$("#manualOfferClose").addEventListener("click", () => $("#manualOfferDialog").close());
$("#manualOfferCancel").addEventListener("click", () => $("#manualOfferDialog").close());
$("#entityForm").addEventListener("submit", saveEditor);
$("#editorDialog").addEventListener('close',()=>{editorPreviewVersion++;editorPreviewUrls.forEach(url=>URL.revokeObjectURL(url));editorPreviewUrls=[];editorPosterCache=new WeakMap();});
mountSiteMediaEditor();
[$("#scheduleSettings"), $("#siteSettings"), $("#rewardsSettings"), $("#cmsSiteMedia"), $("#cmsBrandMedia")].filter(Boolean).forEach(form => form.addEventListener("submit", saveSettingsForm));
function campaignData() { const form = $("#campaignForm"); const data = Object.fromEntries(new FormData(form)); return { ...data, testMode: data.testMode === "true", recipientCap: Number(data.recipientCap) }; }
async function previewCampaign(button) {
  return withButtonBusy(button, async () => {
    const data = campaignData();
    const preview = await previewWhatsappCampaign(data);
    $("#campaignPreview").innerHTML = `${preview.offer.imageUrl ? `<img src="${escapeAttr(safeMediaUrl(preview.offer.imageUrl))}" alt="" width="100" height="80" loading="lazy" decoding="async">` : ""}<strong>${escapeHtml(preview.offer.nameAr)}</strong><p>${escapeHtml(branchLabel(preview.branchId))} • القالب ${escapeHtml(preview.template.name)} • ${preview.imageIncluded ? "يرسل صورة العرض" : "هذا القالب لا يرسل صورة"}</p><p>المؤهلون: ${Number(preview.eligibleCount || 0)} • حد المستلمين: ${Number(data.recipientCap || 0)} • ${preview.testMode ? "وضع تجريبي للمستلمين المحددين فقط" : "إرسال فعلي"}</p><p>${preview.killSwitchEnabled ? "الحملات مفعلة" : "إرسال الحملات متوقف"} • ${preview.metaConfigured ? "Meta جاهز" : "إعداد Meta غير مكتمل"} • الموافقة مفحوصة</p>`;
    return preview;
  });
}
$("#campaignPreviewButton")?.addEventListener("click", event => previewCampaign(event.currentTarget).catch(error => toast(error.message || "تعذر معاينة الحملة", true)));
[$("#campaignBranchFilter"), $("#campaignStateFilter"), $("#campaignDateFilter")].forEach(input => input?.addEventListener("change", renderCampaigns));
$("#campaignForm")?.elements.testMode.addEventListener("change", event => { $("#campaignSubmitButton").textContent = event.target.value === "true" ? "إرسال تجريبي" : "بدء الحملة"; });
$("#campaignForm")?.addEventListener("submit", async event => {
  event.preventDefault(); const form = event.currentTarget, button = $("#campaignSubmitButton");
  await withButtonBusy(button, async () => {
    const data = campaignData(); const preview = await previewWhatsappCampaign(data);
    if (!preview.killSwitchEnabled) throw new Error("إرسال الحملات متوقف من إعدادات النظام");
    if (!preview.metaConfigured) throw new Error("إعداد Meta غير مكتمل");
    if (!preview.recipientCapValid) throw new Error("حد المستلمين يتجاوز عدد العملاء المؤهلين أو الحد الأعلى 1000");
    if (!confirm(`تأكيد ${data.testMode ? "الإرسال التجريبي" : "بدء حملة فعلية"}؟\nالعرض: ${preview.offer.nameAr}\nالفرع: ${branchLabel(data.branchId)}\nالمؤهلون: ${preview.eligibleCount}\nحد المستلمين: ${data.recipientCap}\nالقالب: ${preview.template.name}\nالصورة: ${preview.imageIncluded ? "نعم" : "لا"}`)) return;
    const result = await createWhatsappCampaign({ ...data, idempotencyKey: form.dataset.key ||= crypto.randomUUID() });
    form.dataset.key = "";
    await loadCollection("campaigns", true); renderCampaigns(); toast(`تم وضع الحملة ${result.campaignId} في قائمة الإرسال`);
  }).catch(error => toast(error.message || "تعذر إنشاء الحملة", true));
});
$("#bookingSearch").addEventListener("input", renderBookings);
$("#bookingStatusFilter").addEventListener("change", renderBookings);
$("#bookingBranchFilter").addEventListener("change", renderBookings);
$("#bookingPaymentFilter")?.addEventListener("change", renderBookings);
$("#bookingDateFilter")?.addEventListener("change", renderBookings);
[$("#cashierTransactionSearch"), $("#cashierTransactionType"), $("#cashierTransactionPayment"), $("#cashierTransactionStaff")].filter(Boolean).forEach(input => input.addEventListener(input.tagName === "INPUT" ? "input" : "change", () => { cashierTransactionsPage = 1; renderCashierTransactions(); }));
$("#cashierTransactionsPrev")?.addEventListener("click", () => { cashierTransactionsPage--; renderCashierTransactions(); });
$("#cashierTransactionsNext")?.addEventListener("click", () => { cashierTransactionsPage++; renderCashierTransactions(); });
serverTransactions=mountTransactionPages({getPage:getBookingPage,getBranch:()=>$('#headerBranchFilter')?.value||'all',getSession:()=>JSON.stringify([state.user?.uid||'',state.role,[...state.permissions].sort(),[...state.branchIds].sort(),collectionRequestEpoch]),getWorkers:()=>state.collections.get('staff')||[],canNotifyWorker:()=>state.role==='admin'||state.permissions.has('tasks')||state.permissions.has('bookings'),onOfflineRender:renderCashierTransactions,offline:()=>isOfflineMode()||navigator.onLine===false,onRows:rows=>state.receiptLookup=new Map(rows.map(row=>[row.id,row])),money,dateTime:transactionCreatedTime,paymentMethod,paymentLabel});
const additionPage=document.createElement('section');additionPage.id='orderAdditions';additionPage.className='admin-section';$('#pos').after(additionPage);
function openAdditionRequest(row){$('#adminAlertsDialog').close();if(!row)return void showSection('pos');const url=new URL(location.href);url.hash=additionRoute(row.id,row.branchId);history.pushState({...history.state,adminSection:'orderAdditions',adminDepth:Math.max(0,Number(history.state?.adminDepth||0))+1},'',url);state.hub='';void showSection('orderAdditions',{historyMode:'none'});}
orderAdditionView=mountAdditionInbox({anchor:additionPage,context:()=>{const route=new URLSearchParams(location.hash.slice(1)),selected=$('#headerBranchFilter').value,allowedBranches=state.role==='admin'?['talkha','mashaya']:state.branchIds.filter(id=>['talkha','mashaya'].includes(id));return {uid:state.user?.uid,allowed:canOpenSection('orderAdditions'),branches:selected==='all'?allowedBranches:allowedBranches.filter(id=>id===selected),branchId:route.get('branch')||$('#posBranch').value,requestId:route.get('admin')==='orderAdditions'?route.get('request')||'':''};},api:{get:getOrderAdditions,decide:decideOrderAddition},onNotices:rows=>{additionNotices=rows;renderAdminAlerts();},onOpen:openAdditionRequest,onChanged:()=>refreshCashierOperations()});
document.addEventListener('click',event=>{const link=event.target.closest('[data-addition-request]');if(link){event.preventDefault();openAdditionRequest({id:link.dataset.additionRequest,branchId:link.dataset.additionBranch});}});
$('#headerBranchFilter').addEventListener('change',()=>{orderAdditionView.contextChanged();if(state.user)void orderAdditionView.poll(true);if(state.section==='orderAdditions')void orderAdditionView.load();});
serverPosCatalog=mountPosCatalogPaging({target:$('#posItems'),decorateRow:item=>({...item,category:item.section==='service'?((state.collections.get('categories')||[]).find(row=>row.id===item.categoryId)?.nameAr||item.category||'خدمات'):item.section==='package'?(item.kind==='offer'?'العروض':'الباقات'):item.section==='product'?'المنتجات':item.section==='drink'?'المشروبات':item.category}),getContext:()=>({branchId:$('#posBranch').value,section:$('#posSectionFilter').value||'all',category:$('#posCategoryFilter').value||'',search:$('#posItemSearch').value.trim(),uid:state.user?.uid||''}),getPage:options=>getCollection('posCatalog',options.take,options.cursor||'',options.branchId,options),offline:()=>isOfflineMode()||navigator.onLine===false,onRows:(rows,context)=>{const pinned=new Set(state.posCart.map(x=>`${x.kind}:${x.id}`));state.posRemoteItems=[...new Map([...(state.posRemoteItems||[]).filter(x=>x.branchId===context.branchId&&pinned.has(`${x.kind}:${x.id}`)),...rows].map(x=>[`${x.kind}:${x.id}`,x])).values()];},onRender:renderPos});
collectionPaging=collectionPageNavigation({state,scope:collectionReadScope,getPage:getCollection,getBranch:()=>$('#headerBranchFilter').value,render:renderCollection,getOptions:collectionSearchOptions,onError:message=>toast(message,true)});
mountCollectionSearch({reload:loadCollection,render:collection=>{for(const target of $$(`[data-list="${collection}"]`))target.innerHTML='<p role="status">جاري البحث في السجلات…</p>';}});
const bookingWorkspace=mountBookingWorkspace({
  getContext:()=>state.user&&state.section==="calendar"&&canOpenSection("calendar")
    ? JSON.stringify([state.user.uid,state.role,state.branchIds,[...state.permissions].sort(),collectionRequestEpoch]) : "",
  getPage:options=>getBookingPage({...options,strictWorkspace:true}),loadCalendar,renderCalendar,
  formatDate:formatBookingDate,formatTime:formatBookingTime,escapeHtml,money,branchLabel,statusLabel,paymentLabel,cairoDateKey
});
calendarPhoneLayout.addEventListener("change", renderCalendar);
$("#calendarMobileStatus")?.addEventListener("change", renderCalendar);
$("#calendarSearch")?.addEventListener("input", scheduleCalendarSearch);
[$("#calendarStaffFilter"), $("#calendarPaymentFilter")].filter(Boolean).forEach(input => input.addEventListener("change", renderCalendar));
$("#applyRevenueFilter").addEventListener("click", renderRevenue);
$("#exportBookings").addEventListener("click", event => void exportRecordHistory("bookings",event.currentTarget));
$("#exportRevenue").addEventListener("click", event => void exportRecordHistory("revenue",event.currentTarget));
$("#openScanner").addEventListener("click", openScanner);
$("#scannerClose").addEventListener("click", closeScanner);
$("#scannerDialog").addEventListener("close", () => closeScanner(false));
$("#editorDialog").addEventListener("close", () => { editorPreviewUrls.forEach(url => URL.revokeObjectURL(url)); editorPreviewUrls = []; });
window.addEventListener("pagehide", () => closeScanner(false));
$("#scannerCamera").addEventListener("change", openScanner);
$("#findScannedBooking").addEventListener("click", event => withButtonBusy(event.currentTarget, findScanned));
$("#scannerCode").addEventListener("keydown",event=>{if(event.key==="Enter"){event.preventDefault();$("#findScannedBooking").click();}});
$("#secureDeleteClose").addEventListener("click", closeSecureDelete);
$("#secureDeleteCancel").addEventListener("click", closeSecureDelete);
$("#secureDeleteForm").addEventListener("submit", submitSecureDelete);
$("#posForm").addEventListener("submit", submitPosOrder);
$("#posApplyCoupon")?.addEventListener("click", event => applyPosCoupon(event.currentTarget));
$("#posCouponCode")?.addEventListener("input", () => { $("#posCouponStatus").textContent = "اضغط تطبيق الكود للتحقق من صلاحيته."; });
$("#cashierTaskForm")?.addEventListener("submit", submitCashierTask);
$("#ownerSalesFilters")?.addEventListener("submit", event => { event.preventDefault(); void loadOwnerHistory("sales"); });
$("#ownerExpenseFilters")?.addEventListener("submit", event => { event.preventDefault(); void loadOwnerHistory("expenses"); });
$("#ownerSalesMore")?.addEventListener("click", event => withButtonBusy(event.currentTarget, () => loadOwnerHistory("sales", true)));
$("#ownerExpenseMore")?.addEventListener("click", event => withButtonBusy(event.currentTarget, () => loadOwnerHistory("expenses", true)));
$("#mobileContentType")?.addEventListener("change", renderMobileContent);
$("#mobileContentStatus")?.addEventListener("change", renderMobileContent);
$("#mobileContentMore")?.addEventListener("click", async event => { for (const collection of ["content", "offers"]) if (state.collectionCursors.get(collection) && (collection !== "offers" || canManageContent("offer"))) await loadMoreCollection(collection, event.currentTarget); renderMobileContent(); });
$("#refreshCashierTeam")?.addEventListener("click", event => withButtonBusy(event.currentTarget, loadCashierTeam));
$("#refreshCalendar")?.addEventListener("click", () => loadCalendar());
$("#calendarView")?.addEventListener("change", () => loadCalendar());
$("#calendarDate")?.addEventListener("change", () => loadCalendar());
$("#openShiftForm")?.addEventListener("submit", submitOpenShift);
$("#cashMovementForm")?.addEventListener("submit", submitCashMovement);
$("#closeShiftForm")?.addEventListener("submit", submitCloseShift);
$("#shiftReportLoad")?.addEventListener("click", event => loadShiftReport(event.currentTarget));
$("#currentShiftReport")?.addEventListener("click", showCurrentShiftReport);
$("#previousShiftReports")?.addEventListener("change", event => { if (event.currentTarget.value) { $("#shiftReportId").value = event.currentTarget.value; loadShiftReport(); } });
$("#shiftReportPrint")?.addEventListener("click", () => printReport($("#shiftReportResult")));
$("#reportType")?.addEventListener("change", () => { const monthly = $("#reportType").value === "monthly"; $("#reportMonth").hidden = !monthly; $("#reportDate").hidden = monthly; $("#reportResult").textContent = "اختر الفترة لعرض تقرير محفوظ."; $("#reportPrint").disabled = true; });
$("#reportDate").value = cairoDateKey();
$("#reportMonth").value = cairoDateKey().slice(0, 7);
$("#reportLoad")?.addEventListener("click", event => loadBusinessReport(event.currentTarget));
$("#reportRebuild")?.addEventListener("click", event => withButtonBusy(event.currentTarget, async () => {
  if (state.role !== "admin") return;
  const branchId = $("#reportBranch").value, periodKey = reportKey();
  if (branchId === "all" || !periodKey) return toast("حدد فرعًا واحدًا وفترة لإعادة البناء", true);
  try { const result = await rebuildBusinessReport({ branchId, type: $("#reportType").value, periodKey }); showBusinessReports([result.report], []); toast("تم إنشاء التقرير من مصدر البيانات"); }
  catch (error) { toast(error.message, true); }
}));
$("#reportPrint")?.addEventListener("click", () => printReport($("#reportResult")));
$$("[data-report-save]").forEach(button => button.addEventListener("click", () =>
  saveBranchReport(button.dataset.reportSave).catch(error => toast(error.message || "تعذر حفظ التقرير", true))));
$$("[data-report-share]").forEach(button => button.addEventListener("click", () =>
  shareBranchReport(button.dataset.reportShare).catch(error => toast(error.message || "تعذرت مشاركة التقرير", true))));
for (const id of ["cashierReportType", "cashierReportDate", "cashierReportMonth"]) {
  $(`#${id}`)?.addEventListener("change", () => {
    setReportExport("cashierReport");
    $("#cashierReportPrint").disabled = true;
    $("#cashierReportResult").textContent = "اضغط عرض لتحميل التقرير للفترة المختارة.";
  });
}
$("#shiftReportId")?.addEventListener("input", () => {
  setReportExport("shiftReport");
  $("#shiftReportPrint").disabled = true;
});
$("#cashierReportType")?.addEventListener("change", () => { const monthly = $("#cashierReportType").value === "monthly"; $("#cashierReportDate").hidden = monthly; $("#cashierReportMonth").hidden = !monthly; $("#cashierReportPrint").disabled = true; });
$("#cashierReportDate").value = cairoDateKey();
$("#cashierReportMonth").value = cairoDateKey().slice(0, 7);
$("#cashierReportLoad")?.addEventListener("click", event => loadCashierPeriodReport(event.currentTarget));
$("#cashierReportPrint")?.addEventListener("click", () => printReport($("#cashierReportResult")));
$("#auditRefresh")?.addEventListener("click", event => withButtonBusy(event.currentTarget, () => loadAuditEvents("")));
$("#auditNext")?.addEventListener("click", event => withButtonBusy(event.currentTarget, () => loadAuditEvents(auditCursor)));
$("#adminPasswordForm")?.addEventListener("submit", submitOwnPassword);
$("#staffPasswordForm")?.addEventListener("submit", submitOwnPassword);
$("#cashierRefundForm")?.addEventListener("submit", submitRefund);
$("#openAdminPassword")?.addEventListener("click", async () => { if (state.role === "admin") { await showSection("users"); $("#adminPasswordForm")?.scrollIntoView({ behavior: "smooth", block: "center" }); } else $("#staffPasswordDialog").showModal(); });
$("#dailyClosingForm")?.addEventListener("submit", submitDailyClosing);
$("#dailyClosingForm [name=branchId]")?.addEventListener("change", syncDailyClosingScope);
$("#openShiftForm [name=branchId]")?.addEventListener("change", () => loadCashOperations());
$("#posMobileSummary").addEventListener("click", () => $("#pos").classList.add("mobile-ticket-open"));
$("#posTicketClose").addEventListener("click", () => $("#pos").classList.remove("mobile-ticket-open"));
$("#posBranch").addEventListener("change", () => { state.posCart = []; renderPos(); void loadPosOffers(); if(!isOfflineMode())void prepareOfflinePos(); });
$("#posSectionFilter").addEventListener("change", () => { $("#posItemSearch").value = ""; renderPos(); });
$("#posCategoryFilter").addEventListener("change", renderPos);
$("#serviceCategoryFilter").addEventListener("change", () => void loadCollection("services",true));
$("#posCustomer").addEventListener("change", event => selectPosCustomer(event.target.value));
let phoneLookupTimer,phoneLookupVersion=0;
$("#posPhone").addEventListener("input",event=>{
 clearTimeout(phoneLookupTimer);const version=++phoneLookupVersion,phone=event.target.value,uid=state.user?.uid;
 try{normalizePhone(phone)}catch{return}
 phoneLookupTimer=setTimeout(async()=>{try{
  const result=await findCustomerByPhone(phone);
  if(version!==phoneLookupVersion||uid!==state.user?.uid||normalizePhone($("#posPhone").value)!==normalizePhone(phone))return;
  if(result.customer){rememberPosCustomer(result.customer);toast("تم العثور على العميل بدون تحميل قاعدة العملاء كاملة")}
 }catch{}},350);
});
$("#expenseForm").addEventListener("submit", submitExpense);
$("#expenseCategory").addEventListener("change", toggleExpenseInventory);
$("#expenseCancelEdit").addEventListener("click", resetExpenseForm);
$("#clearExpenseFilters").addEventListener("click", () => { $("#expenseFrom").value = ""; $("#expenseTo").value = ""; $("#expenseBranchFilter").value = "all"; $("#expenseCategoryFilter").value = "all"; renderExpenses(); });
$("#refreshPayroll").addEventListener("click", () => loadBusiness());
$("#payrollMonth").addEventListener("change", () => loadBusiness());
$("#dashboardTargetBranch")?.addEventListener("change", event => {
  $("#dashboardBranchFilter").value = event.target.value;
  void loadDashboard();
});
$("#desktopTargetBranch")?.addEventListener("change", event => {
  const dashboardBranch = $("#dashboardBranchFilter");
  if (dashboardBranch) dashboardBranch.value = event.target.value;
  void loadDashboard();
});
$("#serviceTargetForm")?.addEventListener("submit", submitServiceTarget);
$("#exportPayroll").addEventListener("click", () => exportCsv(`el-mezaen-payroll-${state.business.month}.csv`, ["العامل", "الإيراد", "التارجت", "الأساسي", "نسبة الزيادة", "الزيادة", "الراتب", "الحالة"], (state.business.payroll || []).map(item => [item.nameAr, item.revenue, item.monthlyTarget, item.baseSalary, item.targetBonusPercent, item.bonus, item.payment?.netSalary ?? item.netSalary, item.payment ? "تم الصرف" : "لم يصرف"])));
$("#accountRole").addEventListener("change", event => { renderPermissionPicker(event.target.value); syncWorkerAccountFields(event.target.value); });
$("#userAccountForm").addEventListener("submit", submitUserAccount);
$("#refreshUsers").addEventListener("click", () => loadAccessCenter(true));
$("#refreshAttendance")?.addEventListener("click", event => withButtonBusy(event.currentTarget, () => loadAttendance()));
$("#retryDashboard")?.addEventListener("click", event => withButtonBusy(event.currentTarget, () => loadDashboard()));
$("#retryDashboardShift")?.addEventListener("click", event => withButtonBusy(event.currentTarget, () => loadDashboardShiftState($("#dashboardBranchFilter")?.value || "all")));
$("#attendanceDate")?.addEventListener("change", () => loadAttendance());
$("#attendanceBranch")?.addEventListener("change", () => loadAttendance());
$("#workerTaskForm")?.addEventListener("submit", submitWorkerTask);
$("#refreshTasks")?.addEventListener("click", event => withButtonBusy(event.currentTarget, () => loadAttendance()));
$("#workerCheckIn")?.addEventListener("click", event => submitAttendance("checkIn", event.currentTarget));
$("#workerCheckOut")?.addEventListener("click", event => submitAttendance("checkOut", event.currentTarget));
$("#workerPhotoInput")?.addEventListener("change", event => updateWorkerPhoto(event.target.files?.[0], event.target));
renderPermissionPicker();
syncWorkerAccountFields("cashier");

let deferredInstallPrompt = null;
window.addEventListener("beforeinstallprompt", event => { event.preventDefault(); deferredInstallPrompt = event; $("#installAdmin").hidden = false; });
window.addEventListener("appinstalled", () => { deferredInstallPrompt = null; $("#installAdmin").hidden = true; toast("تم تثبيت لوحة الإدارة"); });
$("#installAdmin").addEventListener("click", async () => { if (!deferredInstallPrompt) return toast("استخدم تثبيت التطبيق من قائمة المتصفح", true); deferredInstallPrompt.prompt(); await deferredInstallPrompt.userChoice; deferredInstallPrompt = null; $("#installAdmin").hidden = true; });

setupPanels();
$("#inventory").addEventListener("click", event => {
  const disclosure = event.target.closest(".mz-stock-disclosure > summary")?.parentElement;
  if (disclosure && !disclosure.open) renderInventoryActions(disclosure, true);
});
$("#inventory").addEventListener("toggle", event => {
  if (event.target.matches(".mz-stock-disclosure")) renderInventoryActions(event.target);
}, true);
mountAdminClarity();
initializeLineIcons();
function initializeInventoryIcons() {
  const inventoryIcons = {
    purchase: '#sidebar [data-section="expenses"] svg',
    stock: '#sidebar [data-section="inventory"] svg',
    alert: '#pushButton svg',
    search: '.admin-command-search svg',
  };
  $$('#inventory [data-inventory-icon]').forEach(container => {
    const icon = $(inventoryIcons[container.dataset.inventoryIcon]);
    if (icon) container.append(icon.cloneNode(true));
  });
}
$("#reviewStatusFilter").addEventListener("change", () => renderCollection("reviews"));
setTheme(sessionStorage.getItem("mz-admin-theme") || "light");
syncPushButtons();
setSidebarCollapsed(false, { persist: false });
$("#expenseDate").value = cairoDateKey();
$("#payrollMonth").value = cairoDateKey().slice(0, 7);
$("#calendarDate").value = cairoDateKey();
$("#attendanceDate").value = cairoDateKey();
$("#dailyClosingForm [name=businessDate]").value = cairoDateKey();
toggleExpenseInventory();
const updateConnectionState = () => { const target = $("#connectionState"); if (!target) return; target.textContent = isOfflineMode() ? "● وضع الأوفلاين" : "● متصل"; target.classList.toggle("offline", isOfflineMode()); };
window.addEventListener("online", updateConnectionState);
window.addEventListener("offline", updateConnectionState);
window.addEventListener("offline-mode-changed", updateConnectionState);
window.addEventListener("popstate", event => {
  if (!state.user) return;
  const section = event.state?.adminSection || new URLSearchParams(location.hash.slice(1)).get("admin") || "workspaceHome";
  if (section === "workspaceHome" || !canOpenSection(section)) return state.role === "cashier" ? void showSection("calendar", { historyMode: "replace" }) : showWorkspaceHome({ historyMode: "none" });
  state.hub = sectionHub(section);
  void showSection(section, { historyMode: "none" });
});
updateConnectionState();
if ("serviceWorker" in navigator) {
  const localHost = ["localhost", "127.0.0.1"].includes(location.hostname);
  const localOfflinePreview = localHost && globalThis.__USE_EMULATORS__ === true;
  const offlineQA = new URLSearchParams(location.search).has("offlineQA");
  const offlineShellAllowed = location.protocol === "https:" || offlineQA || localOfflinePreview;
  if (localHost && !offlineShellAllowed) navigator.serviceWorker.getRegistrations().then(registrations => Promise.all(registrations.filter(item => new URL(item.scope).origin === location.origin).map(item => item.unregister()))).catch(() => {});
  else if (offlineShellAllowed) navigator.serviceWorker.register("/sw.js").catch(() => {});
}
let dashboardRefreshTimer;
const temporaryPasswordGate=$('#temporaryPasswordGate'),temporaryPasswordForm=$('#temporaryPasswordForm');
temporaryPasswordForm?.addEventListener('submit',async event=>{
  event.preventDefault();if(!temporaryPasswordForm.reportValidity())return;
  const data=new FormData(temporaryPasswordForm),status=$('#temporaryPasswordStatus'),button=temporaryPasswordForm.querySelector('[type="submit"]');
  if(data.get('newPassword')!==data.get('confirmPassword')){status.textContent='تأكيد كلمة المرور غير مطابق.';return;}
  button.disabled=true;status.textContent='جارٍ تحديث كلمة المرور والتحقق من الحساب…';
  try{
    const result=await changeOwnPassword(data.get('currentPassword'),data.get('newPassword'));
    if(!result?.mustChangePasswordCleared)throw new Error('لم يكتمل التحقق من تغيير كلمة المرور.');
    location.replace('/login/');
  }catch(error){status.textContent=error?.message||'تعذر تغيير كلمة المرور؛ راجع البيانات وحاول مرة أخرى.';}
  finally{temporaryPasswordForm.reset();button.disabled=false;}
});
$('#temporaryPasswordLogout')?.addEventListener('click',async()=>{await logout();location.replace('/login/');});
async function bootstrapAdmin(user) {
  cancelCalendarSearch();
  cashRequestVersion++; // Auth changes invalidate any cash read from a previous session immediately.
  pageGuide.refresh({uid:'',role:'admin',section:''});
  stopBookingInbox();newBookingTracker.reset();bookingLiveUi.reset();
  branchBookingView?.dispose();branchBookingView=null;
  collectionRequestEpoch++;
  collectionLoads.clear(); collectionLoadVersions.clear(); collectionCacheScopes.clear();
  if (!user) { location.replace("/login/"); return; }
  try {
    const access = await currentAccess(user);
    if((access.mustChangePassword||access.passwordChangePending)&&access.role!=='worker'){
      $('#authLoading').hidden=true;$('#adminApp').hidden=true;temporaryPasswordGate.hidden=false;
      temporaryPasswordForm?.querySelector('[name="currentPassword"]')?.focus();return;
    }
    const destination=staffRouteGuard(location.pathname,access.role); if(destination){location.replace(destination);return;}
    if (!["admin", "manager", "cashier", "worker", "media"].includes(access.role) || (access.role !== "admin" && !access.branchIds?.length)) {
      await logout();
      location.replace("/login/?reason=access");
      return;
    }
    if (noticeOwner !== user.uid) {
      noticeOwner=user.uid;
      operationalNotices.length=0;
      seenOperationalNotices.clear();
      branchNeedAlerts.clear();
      completedNotices=[];
      completionPollVersion++;
      targetAchievementNotices=[];
      targetNoticeCursor=null;
      targetNoticesLoadedAt=0;
      alertDashboardScope=null;
      alertDrawer=null;
    }
    state.user = user; state.role = access.role; state.staffId = access.staffId || ""; document.documentElement.dataset.adminRole = access.role || "unknown"; state.permissions = effectivePermissions(access.role, access.permissions); state.branchIds = access.role === "admin" ? ["talkha", "mashaya"] : access.branchIds;
    for(const id of ['headerBranchFilter','dashboardBranchFilter','calendarBranchFilter','attendanceBranch','taskBranch','reportBranch','auditBranch','expenseBranchFilter','serviceTargetBranchFilter','posBranch','campaignBranchFilter']) if($('#'+id)) $('#'+id).value=state.branchIds[0];
    $$('#adminPasswordForm [name="username"], #staffPasswordForm [name="username"], #secureDeleteForm [name="username"]').forEach(input => { input.value = user.email || ""; });
    const roleName = ({ admin: "أدمن", manager: "مسؤول الفرع", cashier: "كاشير", worker: "عامل", media: "الميديا" })[access.role] || access.role;
    const userName = user.displayName || user.email || "حساب مزين";
    $("#welcomeText").textContent = `مزين مصر • ${roleName}`;
    $("#workspaceUserName").textContent = userName;
    $("#workspaceRoleName").textContent = `${roleName} • ${state.branchIds.map(branchLabel).join(" / ")}`;
    $("#headerUserName").textContent = userName;
    $("#headerUserRole").textContent = roleName;
    $("#headerBranchLabel").textContent = branchLabel($("#headerBranchFilter").value);
    $(".header-user-avatar").textContent = String(userName).trim().charAt(0) || "م";
    $("#cashierBranchLabel").textContent = state.branchIds.map(branchLabel).join(" / ") || "الفرع";
    $("#managerBranchLabel").textContent = state.branchIds.length === 1 ? branchLabel(state.branchIds[0]) : "الفروع المصرح بها";
    $("#cashierBranchLabel").hidden = !["manager","cashier"].includes(access.role);
    $("#logoutButton").dataset.avatar = String(userName).trim().charAt(0) || "م";
    personalAttendanceView?.dispose();personalAttendanceView=null;attendanceManagementView=null;attendanceComponentsUser=null;
    for(const [id,label] of [['myAttendance','حضوري وساعات عملي'],['attendanceManagement','مدد وسجل الحضور']]){
      managementSections.add(id);sectionTitles[id]=label;
      if(!document.getElementById(id)){const section=document.createElement('section');section.id=id;section.className='admin-section';$('.admin-main').append(section);const button=document.createElement('button');button.type='button';button.dataset.section=id;button.textContent=label;$('#sidebar nav[aria-label="أقسام لوحة الإدارة"] .sidebar-primary').append(button);}
    }
    renderRoleShell();
    offlineDeskView ||= mountOfflineDesk({desk:offlineDesk,onError:error=>toast(error.message,true)});
    const connectionHost=document.querySelector(document.documentElement.dataset.adminLayout==='cashier'?'#cashierHeader .cashier-header-tools':'.admin-header .header-actions');
    if(connectionHost&&$('#offlineSalesDesk'))connectionHost.append($('#offlineSalesDesk'));
    void offlineDeskView.update();
    $("#authLoading").hidden = true; $("#adminApp").hidden = false;
    if (state.role === 'worker') {
      document.documentElement.dataset.theme = 'dark';
      void watchWorkerPush(() => loadWorkerWorkspace(true));
      document.querySelector('#workerMobileNav').hidden = false;
      const linked = new URLSearchParams(location.search).get('workerEvent');
      if (linked) { await loadWorkerWorkspace(); setTimeout(() => document.querySelector('#workerNotificationInbox')?.scrollIntoView({ block: 'center' }), 100); }
    }

    applyAccess();
    mountAdminAdvisor({role:state.role});
    if(state.role==="admin"){const ranking=$("#workerRanking")?.closest("article");if(ranking)$("#staff").append(ranking);}
    Object.assign(sectionTitles,branchWorkspace.labels);
    if(['admin','cashier','manager'].includes(state.role))mountMonthlyTargetPanel({anchor:$('#branchTargetPanel'),role:state.role,branchIds:state.branchIds});
    if(state.role==='admin'||['manager','cashier'].includes(state.role)&&state.permissions.has('teamOperations'))mountMonthlyTargetPanel({anchor:$('#workerTargetPanel'),role:state.role,branchIds:state.branchIds,mode:'workers'});
    if(state.role==="admin"||state.role==="manager")mountDashboardScope();
    if (["manager","cashier"].includes(state.role) && state.branchIds.length === 1) {
      $("#dashboardBranchFilter").value = state.branchIds[0];
      $("#headerBranchFilter").value = state.branchIds[0];
      $("#calendarBranchFilter").value = state.branchIds[0];
      $("#posBranch").value = state.branchIds[0];
      $("#posBranch").disabled = true;
      $("#openShiftForm [name=branchId]").value = state.branchIds[0];
      $("#openShiftForm [name=branchId]").disabled = true;
    }
    syncDashboardTargetBranchOptions();
    syncPushButtons();
    if ("Notification" in window && Notification.permission === "granted") void connectAdminPush().then(() => { pushRegistrationReady = true; syncPushButtons(); }).catch(error => console.debug("Push token refresh deferred", error?.message || error));
    if(canOpenSection('pos'))cashierReferenceUI ||= mountCashierReference({
      getCustomers:()=>recentCashierCustomers(state.collections.get('customers')||[],state.dashboard.bookings||[]),
      getBookings:()=>state.dashboard.bookings||[],getCatalog:()=>posCatalogItems(),getVisibleCatalog:()=>serverPosCatalog?.rows()??posCatalogItems(),getCatalogStatus:()=>serverPosCatalog?.status()||{},getCategories:()=>state.collections.get('categories')||[],onCategorySelect:(categoryId,section='service',retry=false)=>{const category=section==='service'?categoryId:'all',changed=$('#posCategoryFilter').value!==category||$('#posSectionFilter').value!==section;$('#posSectionFilter').value=section;$('#posCategoryFilter').value=category;if(retry)serverPosCatalog?.refresh({immediate:true});else if(changed)serverPosCatalog?.ensure({immediate:true});else renderPos();},
      searchCustomers:options=>getCollection('posCustomers',options.take,options.cursor||'',$('#posBranch').value,options),isOffline:()=>isOfflineMode()||navigator.onLine===false,getCustomerScope:()=>JSON.stringify([state.user?.uid,$('#posBranch').value]),
      getDraft:()=>({firstName:$('#posFirstName').value,phone:$('#posPhone').value,existingOrder:Boolean(state.posBookingId),paymentStatus:state.posBookingSnapshot?.paymentStatus,items:state.posBookingId&&state.posBookingSnapshot?state.posBookingSnapshot.items:state.posCart}),
      getPricingContext:()=>({uid:state.user?.uid,branchId:$('#posBranch').value,customer:{firstName:$('#posFirstName').value,lastName:$('#posLastName').value,phone:$('#posPhone').value},staffId:$('#posStaff').value,items:state.posCart.map(line=>({...line,workerId:line.workerId||$('#posStaff').value})),discountAmount:Number($('#posDiscount').value||0),couponCode:$('#posCouponCode').value.trim(),redeemPoints:Number($('#posRedeemPoints')?.value||0),redeemCashback:Number($('#posRedeemCashback')?.value||0),paymentMethod:$('#posPaymentMethod').value,paid:$('#posPaid').checked}),
      previewOrder:()=>previewPosOrder({branchId:$('#posBranch').value,customer:{firstName:$('#posFirstName').value,lastName:$('#posLastName').value,phone:$('#posPhone').value},staffId:$('#posStaff').value,items:state.posCart.map(line=>({...line,workerId:line.workerId||$('#posStaff').value})),discountAmount:Number($('#posDiscount').value||0),couponCode:$('#posCouponCode').value.trim(),redeemPoints:Number($('#posRedeemPoints')?.value||0),redeemCashback:Number($('#posRedeemCashback')?.value||0),paymentMethod:$('#posPaymentMethod').value,paid:$('#posPaid').checked}),
      validatePhone:phone=>Boolean(normalizePhone(phone)),
      selectCustomer:(customer,{deferRender=false}={})=>{clearPosCustomerIntake();if(customer.id)rememberPosCustomer(customer,{render:!deferRender});else{$('#posCustomer').value='';$('#posFirstName').value=customer.firstName||'';$('#posLastName').value=customer.lastName||'';$('#posPhone').value=customer.phone||'';}},
      lookupCustomer:async phone=>{const uid=state.user?.uid;if(isOfflineMode())return recentCashierCustomers(state.collections.get('customers')||[],state.dashboard.bookings||[]).find(c=>normalizePhone(c.phone)===normalizePhone(phone))||null;const result=await findCustomerByPhone(phone);if(uid!==state.user?.uid)throw Error('الحساب اتغير؛ افتح الفاتورة من الحساب الحالي');return result.customer;},
      onClose:()=>setPosView('receipts'),onError:error=>toast(error.message,true),
      onExpense:()=>{if(state.role!=='admin'&&!state.permissions.has('expenses'))throw Error('حسابك لا يملك صلاحية تسجيل مصروف');resetExpenseForm();$('#expenseForm [name="branchId"]').value=$('#posBranch').value;}
    });
    if(cashierReferenceUI)setPosView('receipts');
    const desktopInitialSection = access.role === "worker" ? "worker" : access.role === "media" ? ["mobileContent","offers","campaigns"].find(canOpenSection) : ["manager","cashier"].includes(access.role) ? ["pos", "calendar", "bookings"].find(canOpenSection) : (access.role === "admin" && adminMobileViewport.matches) || (matchMedia("(min-width: 1024px)").matches && access.role !== "worker") ? ["dashboard", "pos", "bookings", "attendance", "customers"].find(canOpenSection) : "";
    const requestedSection = new URLSearchParams(location.hash.slice(1)).get("admin");
    const initialSection = requestedSection && canOpenSection(requestedSection) ? requestedSection : desktopInitialSection;
    if (initialSection !== "pos" && ["manager","cashier"].includes(state.role)) void loadCashOperations(true);
    if (initialSection) {
      state.hub = sectionHub(initialSection);
      $("#adminApp").dataset.hub = state.hub;
      applyAccess();
      await showSection(initialSection, { historyMode: "replace" });
    }
    else {
      showWorkspaceHome({ historyMode: "replace" });
      if (access.role !== "worker" && (state.role === "admin" || state.permissions.has("dashboard") || state.permissions.has("revenue") || state.permissions.has("pos"))) void loadDashboard(true);
    }
    pageGuide.refresh({uid:state.user.uid,role:state.role,section:state.section});
    offlineConnectionMonitor?.stop();
    if(canOpenSection('pos')){
      offlineConnectionMonitor=createConnectionMonitor({
        probe:async()=>await networkReachable()&&(!isOfflineMode()||await probeOfflineBackend($('#posBranch').value)),
        onAvailable:async()=>{await offlineDesk.sync({force:true});await automaticallyPrepareOffline();}
      });
      offlineConnectionMonitor.start();
    }
    void startBookingInbox();
    if(!['worker','media'].includes(state.role)) void watchWorkerPush(payload=>{
      const branch=payload.data?.branchId, selected=$("#headerBranchFilter").value;
      if(branch && (selected!=='all' && branch!==selected || state.role!=='admin' && !state.branchIds.includes(branch)))return;
      if(payload.data?.type==='service_completed'){completionPollAt=0;void pollCompletedServices();}
      if(payload.data?.type==='order_addition'){void orderAdditionView?.poll(true);if(state.section==='orderAdditions')void orderAdditionView?.load();}
      if(['new_booking','booking_changed'].includes(payload.data?.type)){
        const bookingId=payload.data.bookingId||payload.data.entityId;
        bookingSignalPump?.refresh();
        if(payload.data.type==='new_booking')notifyNewBooking({id:bookingId,branchId:branch});
      }
      rememberOperationalNotice(payload);
      renderAdminAlerts();
      state.workerRankingKey=null;
      if(['branchOperations','teamAvailability'].includes(state.section))document.dispatchEvent(new Event('mz:service-board-refresh'));
      else if(['attendance','tasks'].includes(state.section))void loadAttendance(true);
      else if(state.section==='calendar')void loadCalendar(true);
      else if(['dashboard','bookings','revenue','expenses'].includes(state.section))void loadDashboard(true);
      if(payload.data?.type==='worker_task'&&['staff','workerTargets'].includes(state.section))void loadWorkerRanking();
    }).then(unsub=>window.addEventListener('beforeunload',unsub,{once:true})).catch(()=>{});
    if(canOpenSection('orderAdditions'))void orderAdditionView?.poll(true);
    void pollCompletedServices();
    clearInterval(dashboardRefreshTimer);
    dashboardRefreshTimer = state.role === "worker" ? null : setInterval(() => {
      if (document.hidden || navigator.onLine===false) return;
      void pollCompletedServices();
      if(canOpenSection('orderAdditions'))void orderAdditionView?.poll();
      if(state.role==="admin"&&!["dashboard","bookings","revenue","expenses"].includes(state.section))void loadTargetAchievementAlerts();
      if (state.section === "bookings" && state.role === "cashier") loadCashierDashboard(true);
      else if (state.section === "calendar") loadCalendar(true);
      else if (["dashboard", "bookings", "revenue", "expenses"].includes(state.section)) loadDashboard(true);
      else if (["attendance", "tasks"].includes(state.section)) loadAttendance(true);
      else if (state.section === "worker") loadWorkerWorkspace(true);
      else if (["branchOperations","teamAvailability"].includes(state.section))document.dispatchEvent(new Event("mz:service-board-refresh"));
    }, 60000);
  } catch (error) {
    if (isInvalidAuthSession(error)) {
      await logout(); location.replace("/login/"); return;
    }
    const loading = $("#authLoading");
    loading.hidden = false;
    loading.replaceChildren();
    const message = document.createElement("p");
    message.textContent = error?.message || "تعذر التحقق من الجلسة الآن. حاول مرة أخرى.";
    const retry = document.createElement("button");
    retry.type = "button"; retry.className = "small-button primary"; retry.id = "retryAdminSession"; retry.textContent = "إعادة المحاولة";
    retry.addEventListener("click", async () => {
      retry.disabled = true; retry.textContent = "جاري التحقق…";
      try { await ensureAdminAppCheckReady(true); await bootstrapAdmin(user); }
      catch (retryError) { message.textContent = retryError?.message || "تعذر التحقق. حاول مرة أخرى."; retry.disabled = false; retry.textContent = "إعادة المحاولة"; }
    });
    loading.classList.add('branded-auth-error');
    const logo=document.createElement('img');logo.src='/assets/el-mezaen-mark-v2.webp';logo.alt='مزين مصر';logo.width=68;logo.height=80;
    const title=document.createElement('h1');title.textContent=isLocalEnvironment()?'تعذر فتح لوحة الإدارة محليًا':'تعذر فتح لوحة الإدارة';
    loading.append(logo,title,message,retry);
    if(isLocalEnvironment())loading.append(localAppCheckSetup());
    $("#adminApp").hidden = true;
  }
}
watchAuth(bootstrapAdmin);
window.addEventListener("beforeunload", () => clearInterval(dashboardRefreshTimer), { once: true });


document.querySelector('#createWorkerInviteButton').addEventListener('click', async event => {
  const button = event.currentTarget; if (button.disabled) return; button.disabled = true;
  try {
    const password = prompt('أدخل كلمة مرور الأدمن لتأكيد إنشاء الدعوة'); if (!password) return;
    await verifyAdminPassword(password);
    const result = await createWorkerInvitation({ staffId: document.querySelector('#inviteStaffId').value.trim(), email: document.querySelector('#inviteEmail').value.trim(), phone: document.querySelector('#invitePhone').value.trim(), hours:48 });
    document.querySelector('#workerInviteSecret').textContent = result.secret;
  } catch (error) { toast(error.message, true); } finally { button.disabled = false; }
});
document.addEventListener('click', async event => {
  const access = event.target.closest('[data-access-action]');
  if (access && !access.disabled) {
    access.disabled = true;
    try { const password = prompt('أدخل كلمة مرور الأدمن لتوثيق تغيير الحساب'); if (!password) return; await verifyAdminPassword(password); const identity = {};
      if(access.dataset.accessAction==='username'){identity.username=prompt('اسم المستخدم الجديد (3–32 حرفًا إنجليزيًا)');if(!identity.username)return;identity.temporaryPassword=prompt('كلمة مرور مؤقتة (8–128 حرفًا)');if(!identity.temporaryPassword)return;}
      await manageAccessAccount({ uid:access.dataset.uid, action:access.dataset.accessAction, ...identity }); await loadCollection('users',true);renderUserAccounts(); }
    catch(error){toast(error.message,true);}finally{access.disabled=false;}
  }
  const notification = event.target.closest('[data-read-worker-notification]');
  if (notification && !notification.disabled) {
    notification.disabled = true;
    try { await markWorkerNotificationRead(notification.dataset.readWorkerNotification); const kind=notification.dataset.notificationKind, entity=notification.dataset.notificationEntity; await loadWorkerWorkspace(); const target=kind === 'task' ? document.querySelector(`[data-task-id="${CSS.escape(entity)}"]`) : document.querySelector(`[data-worker-booking="${CSS.escape(entity)}"]`); (target || document.querySelector(kind === 'task' ? '#workerTaskGrid' : '#workerBookings'))?.scrollIntoView({block:'center'}); }
    catch(error){toast(error.message,true);}finally{notification.disabled=false;}
  }
  const nav = event.target.closest('[data-worker-target]');
  if(nav){await showSection('worker');document.querySelector(nav.dataset.workerTarget)?.scrollIntoView({block:'start'});}
});

let accessCenterRequest=0;
const accessPagination={cursor:null,next:null,history:[],category:'staff'};
async function loadAccessCenter(reset=false) {
  const version=++accessCenterRequest;
  if(reset){accessPagination.cursor=null;accessPagination.history=[];}
  const button=document.querySelector('#accountNext'); if(button)button.disabled=true;
  try {
    const result=await getAccessAccountCenter({category:accessPagination.category,cursor:accessPagination.cursor||'',limit:25,branchId:document.querySelector('#accountBranchFilter').value,search:(document.querySelector('#accountSearchMode').value==='username'&&document.querySelector('#accountSearch').value.trim()?'username: ':'')+document.querySelector('#accountSearch').value.trim()});
    if(version!==accessCenterRequest)return;
    state.collections.set('users',result.staff||[]);renderUserAccounts();accessPagination.next=result.nextCursor||null;
    document.querySelector('#accountNext').disabled=!accessPagination.next;document.querySelector('#accountPrevious').disabled=!accessPagination.history.length;
    document.querySelector('#accountPageStatus').textContent=`صفحة ${accessPagination.history.length+1} • ${(result.staff||[]).length+(result.customers||[]).length} حساب`;
    document.querySelector('#customerAccessList').innerHTML=(result.customers||[]).map(c=>`<article class="entity-card"><h3>${escapeHtml(c.name||c.phone)}</h3><p>${escapeHtml(c.phone||c.email)} • ${c.linked?(c.active?'فعال':'معطل'):'غير مرتبط بحساب دخول'}</p><p>عدد الحجوزات: ${Number(c.bookingCount||0)}</p>${c.linked?`<div class="entity-actions"><button class="small-button" data-access-action="${c.active?'disable':'activate'}" data-uid="${escapeAttr(c.id)}">${c.active?'تعطيل':'تفعيل'}</button><button class="small-button" data-access-action="revoke" data-uid="${escapeAttr(c.id)}">إبطال الجلسات</button></div>`:''}</article>`).join('');
  }catch(error){toast(error.message,true);}
}
document.querySelectorAll('[data-account-category]').forEach(button=>button.addEventListener('click',()=>{accessPagination.category=button.dataset.accountCategory;document.querySelectorAll('[data-account-category]').forEach(b=>b.setAttribute('aria-selected',String(b===button)));void loadAccessCenter(true);}));
document.querySelector('#accountSearchForm').addEventListener('submit',e=>{e.preventDefault();void loadAccessCenter(true);});
document.querySelector('#accountNext').addEventListener('click',()=>{if(!accessPagination.next)return;accessPagination.history.push(accessPagination.cursor);accessPagination.cursor=accessPagination.next;void loadAccessCenter();});
document.querySelector('#accountPrevious').addEventListener('click',()=>{if(!accessPagination.history.length)return;accessPagination.cursor=accessPagination.history.pop();void loadAccessCenter();});

const workerClockTimer = setInterval(() => {
  if (state.role !== 'worker' || document.hidden) return;
  const clock = document.querySelector('#workerClock');
  if (clock) clock.textContent = new Intl.DateTimeFormat('ar-EG',{timeZone:'Africa/Cairo',hour:'numeric',minute:'2-digit'}).format(new Date());
},1000);
window.addEventListener('beforeunload',()=>clearInterval(workerClockTimer),{once:true});

document.querySelector("#accountStatusFilter")?.addEventListener("change",renderUserAccounts);

let rankingRequest=0;
async function loadWorkerRanking() {
  if (state.role!=='admin' && !state.permissions.has('dashboard') && !state.permissions.has('payroll')) return;
  const version=++rankingRequest, branchId=$("#headerBranchFilter").value;
  const target=$("#workerRanking"); if(!target)return;
  target.setAttribute('aria-busy','true'); target.replaceChildren();
  try {
    const result=await getWorkerLeaderboard(cairoDateKey().slice(0,7),branchId);
    if(version!==rankingRequest||branchId!==$("#headerBranchFilter").value)return;
    state.workerRankingKey=`${branchId}|${result.month}`;
    state.workerRankingRows=result.rows||[];
    if(state.collections.has("users"))renderUserAccounts();
    target.innerHTML=(result.rows||[]).map(row=>`<article class="worker-ranking-row"><b>#${Number(row.rank)}</b><div><strong>${escapeHtml(row.name)}</strong><small>${(row.branchIds||[]).map(id=>escapeHtml(branchLabel(id))).join(' • ')} • ${row.active?'فعال':'غير فعال'}</small></div><span>${money(row.achieved)} / ${money(row.target)}<small>${row.achievementPercent==null?'بدون هدف':Math.round(row.achievementPercent)+'%'} • ${Number(row.completedBookings)} حجز • ${Number(row.completedTasks)} مهمة</small></span></article>`).join('')||'<p class="empty-state">لا يوجد فريق مربوط بهذا الفرع.</p>';
  } catch(error){if(version===rankingRequest)target.textContent=error.message||'تعذر تحميل ترتيب الفريق';}
  finally{if(version===rankingRequest)target.removeAttribute('aria-busy');}
}


// Operational selectors share the canonical workspace branch. Account management remains global.
document.addEventListener("change",event=>{
  if(!["attendanceBranch","taskBranch","expenseBranchFilter","serviceTargetBranchFilter","reportBranch","auditBranch","posBranch","calendarBranch","campaignBranchFilter"].includes(event.target.id))return;
  const header=document.querySelector("#headerBranchFilter");
  if(header&&header.value!==event.target.value&&[...header.options].some(o=>o.value===event.target.value)){
    header.value=event.target.value;header.dispatchEvent(new Event("change",{bubbles:true}));
  }
},true);

$("#markAdminAlertsRead").addEventListener("click",markVisibleAdminAlerts);

let offlineRefreshTimer;
window.addEventListener('offline-pos-confirmed',()=>{clearTimeout(offlineRefreshTimer);offlineRefreshTimer=setTimeout(()=>{if(navigator.onLine!==false)void refreshCashierOperations().catch(error=>toast(error.message,true));},1000);});

document.addEventListener('click',async event=>{const button=event.target.closest('[data-manual-attendance]');if(!button)return;const user=state.user,role=state.role;button.disabled=true;try{const {openManualAttendance}=await import('./manual-attendance.js');if(user!==state.user||role!==state.role)return;openManualAttendance({staffId:button.dataset.manualStaff,branchId:button.dataset.manualBranch,label:button.dataset.manualName,action:button.dataset.manualAttendance,uid:user?.uid,currentUid:()=>state.user?.uid,onRecorded:async()=>{await loadAttendance();await personalAttendanceView?.load();}});}catch(error){if(user===state.user)toast(error.message||'تعذر فتح التسجيل اليدوي',true);}finally{button.disabled=false;}});

$('#headerBranchFilter').addEventListener('change',()=>{completionPollVersion++;completionPollAt=0;completedNotices=[];renderAdminAlerts();void pollCompletedServices();});
