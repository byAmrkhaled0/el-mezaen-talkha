import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { getPosShiftDisplayState } from '../src/cashier-shift-display.js';
import { getPosShiftCopy } from '../src/cashier-shift-copy.js';

const source = await readFile(new URL('../src/admin.js', import.meta.url), 'utf8');
const dashboardStart = source.indexOf('async function loadDashboard(silent = false)');
const dashboardEnd = source.indexOf('\nfunction setDashboardMetricsUnavailable', dashboardStart);
const shiftStart = source.indexOf('async function loadDashboardShiftState(', dashboardEnd);
const shiftEnd = source.indexOf('\nasync function submitOpenShift', shiftStart);
assert.ok(dashboardStart >= 0 && dashboardEnd > dashboardStart && shiftStart > dashboardEnd && shiftEnd > shiftStart);

function deferred() {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

function fixture({ branch = 'talkha', cashResult, dashboardResult } = {}) {
  const starts = [];
  const elements = new Map();
  const element = (id, extra = {}) => {
    const row = { id, hidden: false, textContent: '', value: '', attributes: new Set(), classes: new Set(),
      setAttribute(name) { this.attributes.add(name); }, removeAttribute(name) { this.attributes.delete(name); },
      classList: { add: name => row.classes.add(name), remove: name => row.classes.delete(name), toggle: (name, on) => on ? row.classes.add(name) : row.classes.delete(name) },
      querySelector() { return { textContent: '' }; }, ...extra };
    elements.set(id, row); return row;
  };
  element('#dashboard'); element('.mobile-monthly-target'); element('.desktop-monthly-target');
  element('#dashboardBranchFilter', { value: branch }); element('#dashboardDataError', { hidden: true }); element('#dashboardUpcomingList');
  element('#dashboardShiftLabel'); element('#dashboardShiftDetails'); element('#dashboardShiftState'); element('#retryDashboardShift', { hidden: true });
  const context = {
    state: { role: 'admin', section: 'dashboard', loadedAt: { dashboard: 0 }, dashboard: { stats: {}, bookings: [] } },
    dashboardRequestVersion: 0, dashboardShiftRequestVersion: 0, alertDashboardScope: null,
    getPosShiftDisplayState, getPosShiftCopy, cairoDateKey: () => '2026-10-20',
    $: selector => elements.get(selector) || null,
    getDashboard: async () => { starts.push('dashboard'); return dashboardResult.promise; },
    getCashOperations: async selected => { starts.push(`shift:${selected}`); return cashResult.promise; },
    canOpenSection: () => true, scopeForAlerts: () => `scope:${elements.get('#dashboardBranchFilter').value}`,
    branchLabel: value => value, money: value => String(value), dateTime: value => String(value),
    renderAdminAlerts() {}, detectNewBookings() {}, renderDashboard() {}, renderBookings() {},
    loadTargetAchievementAlerts: async () => {}, setDashboardMetricsUnavailable(message) { elements.get('#dashboardDataError').hidden = !message; },
    document: { dispatchEvent() {} }, CustomEvent: class { constructor(name, init) { this.name = name; this.detail = init?.detail; } },
    console, Date, Promise, Number, String, Object, Array
  };
  vm.createContext(context);
  vm.runInContext(`${source.slice(dashboardStart, dashboardEnd)}\n${source.slice(shiftStart, shiftEnd)}\nglobalThis.runDashboard=loadDashboard;globalThis.runShift=loadDashboardShiftState;`, context);
  return { context, elements, starts };
}

test('single-branch shift verification starts independently before dashboard data resolves', async () => {
  const cash = deferred(), dashboard = deferred(), f = fixture({ cashResult: cash, dashboardResult: dashboard });
  const pending = f.context.runDashboard();
  await Promise.resolve();
  assert.deepEqual(f.starts, ['shift:talkha', 'dashboard']);
  cash.resolve({ shift: { id: 'shift-qa', status: 'OPEN', branchId: 'talkha', businessDate: '2026-10-20', cashierName: 'QA', expectedCash: 150 }, state: { status: 'OPEN', openShiftId: 'shift-qa' } });
  await new Promise(resolve => setImmediate(resolve));
  assert.match(f.elements.get('#dashboardShiftLabel').textContent, /مفتوحة/);
  dashboard.resolve({ bookings: [], stats: { todayRevenue: 150 } });
  await pending;
});

test('shift request failure becomes explicit and exposes a retry while dashboard request remains independent', async () => {
  const cash = deferred(), dashboard = deferred(), f = fixture({ cashResult: cash, dashboardResult: dashboard });
  const pending = f.context.runDashboard();
  await Promise.resolve();
  cash.reject(new Error('SHIFT_READ_FAILED'));
  await new Promise(resolve => setImmediate(resolve));
  assert.match(f.elements.get('#dashboardShiftLabel').textContent, /تعذر التحقق/);
  assert.equal(f.elements.get('#retryDashboardShift').hidden, false);
  dashboard.resolve({ bookings: [], stats: { todayRevenue: 150 } });
  await pending;
});

test('stale shift response after branch change cannot replace current verification state', async () => {
  const firstCash = deferred(), secondCash = deferred(), f = fixture({ cashResult: firstCash, dashboardResult: deferred() });
  f.context.getCashOperations = async selected => { f.starts.push(`shift:${selected}`); return selected === 'talkha' ? firstCash.promise : secondCash.promise; };
  const old = f.context.runShift('talkha');
  f.elements.get('#dashboardBranchFilter').value = 'mashaya';
  const current = f.context.runShift('mashaya');
  secondCash.resolve({ shift: { id: 'shift-new', status: 'OPEN', branchId: 'mashaya', businessDate: '2026-10-20', cashierName: 'New', expectedCash: 200 }, state: { status: 'OPEN', openShiftId: 'shift-new' } });
  await current;
  firstCash.resolve({ shift: { id: 'shift-old', status: 'OPEN', branchId: 'talkha', businessDate: '2026-10-20', cashierName: 'Old', expectedCash: 10 }, state: { status: 'OPEN', openShiftId: 'shift-old' } });
  await old;
  assert.match(f.elements.get('#dashboardShiftDetails').textContent, /New/);
  assert.doesNotMatch(f.elements.get('#dashboardShiftDetails').textContent, /Old/);
});

test('Dashboard aggregate queries use one concurrent wave without adding reads', async () => {
  const backend = await readFile(new URL('../functions/src/index.js', import.meta.url), 'utf8');
  const start = backend.indexOf('export const getAdminDashboard =');
  const end = backend.indexOf('\nexport const setBranchMonthlyTarget', start);
  const handler = backend.slice(start, end);
  assert.match(handler, /\] = await Promise\.all\(\[/);
  assert.doesNotMatch(handler, /\]\s*=\s*await Promise\.all\(\[[\s\S]*?\]\);\s*const \[[\s\S]*?\]\s*=\s*await Promise\.all/);
  assert.equal((handler.match(/aggregateScoped\(/g) || []).length, 18);
});
