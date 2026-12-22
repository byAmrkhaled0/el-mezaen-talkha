import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const html = await readFile(new URL('../admin/index.html', import.meta.url), 'utf8');
const admin = await readFile(new URL('../src/admin.js', import.meta.url), 'utf8');
const functions = await readFile(new URL('../functions/src/index.js', import.meta.url), 'utf8');
const adminCss = await readFile(new URL('../src/admin.css', import.meta.url), 'utf8');
const css = await readFile(new URL('../src/admin-interior-redesign.css', import.meta.url), 'utf8');

test('Bookings scan and export are direct accessible actions with existing handlers', () => {
  const bookings = html.slice(html.indexOf('id="bookings"'), html.indexOf('id="calendar"'));
  assert.doesNotMatch(bookings, /خيارات العرض/);
  assert.match(bookings, /id="openScanner"[^>]*title="مسح الباركود"[^>]*aria-label="مسح الباركود"/);
  assert.match(bookings, /id="exportBookings"[^>]*title="تصدير الحجوزات المصرح بها إلى CSV"[^>]*aria-label="تصدير الحجوزات المصرح بها إلى CSV"/);
  assert.match(admin, /\$\("#exportBookings"\)\.addEventListener\("click", event => void exportRecordHistory\("bookings",event\.currentTarget\)\)/);
  assert.match(admin, /\$\("#openScanner"\)\.addEventListener\("click", openScanner\)/);
  assert.match(admin, /function bookingRecordFilters\(\)\{return \{kind:'bookings',branchId:\$\('#bookingBranchFilter'\)\.value/);
  assert.match(functions, /export const getAdminHistory = onCall\(adminOptions/);
});

test('Calendar controls are visible without a disclosure and retain all filter IDs', () => {
  const calendar = html.slice(html.indexOf('id="calendar"'), html.indexOf('id="workerTargets"'));
  assert.match(calendar, /class="booking-workspace-filters"/);
  assert.doesNotMatch(calendar, /<details[^>]*booking-workspace-filters/);
  for (const id of ['calendarDate','calendarBranchFilter','calendarStaffFilter','calendarPaymentFilter','calendarMobileStatus','calendarView','refreshCalendar','bookingWorkspaceReset']) {
    assert.ok(calendar.includes(`id="${id}"`), `missing visible calendar control ${id}`);
  }
});

test('Catalog management keeps bounded category/service workflow and surfaces operational metadata', () => {
  const catalog = html.slice(html.indexOf('id="services"'), html.indexOf('id="packages"'));
  assert.match(catalog, /data-list="categories"/);
  assert.match(catalog, /data-list="services"/);
  assert.match(catalog, /data-entity-search="services"/);
  assert.match(admin, /const selectedCategory = collection === "categories"/);
  assert.match(admin, /aria-pressed="\$\{selectedCategory\}"/);
  assert.match(admin, /collection === "services" \? `\$\{category\?\.nameAr[\s\S]*?branchScopeLabel\(item\.branchIds\)/);
  assert.match(admin, /items = items\.slice\(0, 40\)/);
});

test('Payroll presentation uses existing server values and preserves payment actions', () => {
  assert.match(admin, /function renderPayroll\(\)/);
  for (const value of ['item.revenue','item.monthlyTarget','item.baseSalary','item.bonus','item.netSalary','data-pay-salary']) assert.ok(admin.includes(value), `missing payroll value/action ${value}`);
  assert.match(html, /id="serviceTargetGrid"/);
  assert.match(html, /id="exportPayroll"/);
});

test('Interior polish remains scoped away from POS, Transactions, shell and invoice controls', () => {
  const rules = css.replace(/\/\*[\s\S]*?\*\//g, '');
  for (const forbidden of [/#pos\b/i, /#transactions\b/i, /#sidebar\b/i, /#cashierHeader\b/i, /pos-(?:drawer|invoice|layout)/i, /transaction-(?:actions|kpi|toolbar)/i]) assert.doesNotMatch(rules, forbidden);
  assert.match(rules, /prefers-reduced-motion:\s*reduce/);
});

test('Daily shift enforcement is limited to new POS order execution and retains offline protocol', () => {
  const helper = functions.slice(functions.indexOf('async function ledgerShiftInTransaction('), functions.indexOf('\nexport const openCashShift', functions.indexOf('async function ledgerShiftInTransaction(')));
  assert.match(helper, /requiredBusinessDate/);
  assert.match(helper, /snapshot\.data\(\)\?\.businessDate !== requiredBusinessDate/);
  const posStart = functions.indexOf('const createPosOrderHandler =');
  const pos = functions.slice(posStart, functions.indexOf('\n};', posStart));
  assert.match(pos, /const enforceTodayShift = !offlineOrder && request\.data\?\.previewOnly !== true/);
  assert.match(pos, /offlineProtocol\.check\(offlineOrder, \{items, total:beforeWalletTotal, activeShift, dateKey\}\)/);
  assert.match(pos, /existingGuard\.exists/);
  assert.match(functions, /export const syncOfflinePosOrder/);
});

test('POS and shift opening derive Cairo business date inside the transaction and recheck before writes', () => {
  const openShift = functions.slice(functions.indexOf('export const openCashShift ='), functions.indexOf('\nexport const addCashMovement', functions.indexOf('export const openCashShift =')));
  assert.match(openShift, /runTransaction\(async transaction => \{\s*const \{ dateKey \} = businessDateParts\(\)/);
  assert.match(openShift, /businessDateParts\(\)\.dateKey !== dateKey/);
  assert.match(openShift, /prior\.businessDate !== dateKey/);
  const posStart = functions.indexOf('const createPosOrderHandler =');
  const pos = functions.slice(posStart, functions.indexOf('\n};', posStart));
  assert.match(pos, /runTransaction\(async transaction => \{\s*const \{ dateKey, time \} = businessDateParts\(\)/);
  assert.match(pos, /businessDateParts\(\)\.dateKey !== dateKey/);
  assert.match(pos, /!offlineOrder && request\.data\?\.previewOnly !== true/);
  assert.match(pos, /offlineProtocol\.check\(offlineOrder, \{items, total:beforeWalletTotal, activeShift, dateKey\}\)/);
});

test('Tablet dashboard monthly target no longer uses four desktop minimum-width tracks', () => {
  assert.match(adminCss, /@media\s*\(min-width:\s*721px\)\s*and\s*\(max-width:\s*820px\)[\s\S]*?dashboard \.desktop-monthly-target\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
  assert.match(adminCss, /dashboard \.desktop-monthly-target>header[\s\S]*?grid-column:1\/-1/);
});
