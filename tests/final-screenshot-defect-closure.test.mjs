import { getPosShiftCopy } from '../src/cashier-shift-copy.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { getPosShiftDisplayState } from '../src/cashier-shift-display.js';
import { renderWorkerNotificationIndicators } from '../src/worker-notification-status.js';

const [calmCss, interiorCss, calendarCss, calendarSource, adminSource] = await Promise.all([
  readFile(new URL('../src/admin-calm.css', import.meta.url), 'utf8'),
  readFile(new URL('../src/admin-interior-redesign.css', import.meta.url), 'utf8'),
  readFile(new URL('../src/booking-workspace.css', import.meta.url), 'utf8'),
  readFile(new URL('../src/booking-workspace.js', import.meta.url), 'utf8'),
  readFile(new URL('../src/admin.js', import.meta.url), 'utf8'),
]);

test('booking desktop toolbar uses two compact rows and filters use bounded grid tracks', () => {
  assert.match(calmCss, /grid-template-areas:"primary dates" "filters filters"/);
  assert.match(calmCss, /booking-reference-filters\{grid-area:filters;grid-column:auto;display:grid;grid-template-columns:minmax\(0,2fr\) repeat\(2,minmax\(130px,1fr\)\)/);
  assert.doesNotMatch(calmCss, /@media\(max-width:1280px\)[^{]*\{[^}]*booking-reference-toolbar[^}]*repeat\(4,minmax/);
  assert.match(interiorCss, /\.booking-primary-actions>\.booking-actions-disclosure \{[^}]*overflow-wrap:anywhere/);
});

test('calendar appointment names and time labels wrap without changing scheduler geometry', () => {
  assert.match(calendarCss, /booking-timeline-event b \{font-size:12px;line-height:1\.3;-webkit-line-clamp:2\}/);
  assert.match(calendarCss, /booking-timeline-event small \{font-size:11px;line-height:1\.3;-webkit-line-clamp:2/);
  assert.match(calendarCss, /inset-block-start:var\(--top\);inline-size:var\(--width\);block-size:var\(--span\)/);
  assert.match(calendarSource, /aria-label="\$\{text\(\[row\.customerName/);
  assert.match(calendarSource, /formatTime\(row\.bookingTime\)/);
});

test('notification states render a consistent SVG bell instead of a yellow emoji', () => {
  const html = renderWorkerNotificationIndicators({ id: 'b1', branchId: 'talkha', workerIds: ['w1'] });
  assert.match(html, /<svg class="worker-notification-bell"/);
  assert.doesNotMatch(html, /128276|🔔/);
  assert.match(html, /is-unsent/);
  assert.match(html, /aria-label=/);
});

test('previous-day open shift is display-blocked while current shift remains available', () => {
  const base = { state: { status: 'OPEN', openShiftId: 's1' }, shift: { id: 's1', status: 'OPEN', branchId: 'talkha', cashierUid: 'c1', businessDate: '2026-12-06' } };
  const options = { branchId: 'talkha', today: '2026-12-07', role: 'cashier', uid: 'c1' };
  assert.equal(getPosShiftDisplayState(base, options).kind, 'previous-day');
  assert.equal(getPosShiftDisplayState({ ...base, shift: { ...base.shift, businessDate: options.today } }, options).kind, 'current-day');
  assert.equal(getPosShiftDisplayState({ ...base, shift: { ...base.shift, branchId: 'mashaya', businessDate: options.today } }, options).kind, 'inconsistent');
  assert.equal(getPosShiftDisplayState({ ...base, state: { ...base.state, pendingHandoverId: 'h1' } }, options).kind, 'handover');
  const copy = getPosShiftCopy('previous-day', base.shift, 'Talkha');
  assert.ok(copy.notice.includes(base.shift.businessDate));
  assert.equal(copy.action, String.fromCharCode(1605,1585,1575,1580,1593,1577,32,1575,1604,1608,1585,1583,1610,1577));
  assert.match(adminSource, /currentDayShift \? current\?\.transactionsCount : null/);
});

test('previous-day shift warning labels a missing work date and keeps the global notice concise', () => {
  const copy = getPosShiftCopy('previous-day', { status: 'OPEN', cashierName: 'Synthetic cashier' }, 'Talkha');
  assert.doesNotMatch(copy.notice, /\(\)/);
  assert.match(copy.notice, /غير مسجل/);
  assert.ok(copy.notice.length < copy.cashStatus.length);
  assert.match(copy.cashStatus, /غير مسجل/);
  assert.match(copy.cashStatus, /لن تُغلق تلقائيًا/);
});
