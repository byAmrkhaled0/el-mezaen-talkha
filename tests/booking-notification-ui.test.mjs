import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { exposeAdminDisclosure } from '../src/admin-clarity.js';

const [bookingCss, calendarCss, workerCss, workerSource, notificationSource, adminSource, adminInterfaceCss] = await Promise.all([
  readFile(new URL('../src/admin-original-pilot.css', import.meta.url), 'utf8'),
  readFile(new URL('../src/booking-workspace.css', import.meta.url), 'utf8'),
  readFile(new URL('../src/worker-polish.css', import.meta.url), 'utf8'),
  readFile(new URL('../src/worker.js', import.meta.url), 'utf8'),
  readFile(new URL('../src/worker-notification-status.js', import.meta.url), 'utf8'),
  readFile(new URL('../src/admin.js', import.meta.url), 'utf8'),
  readFile(new URL('../src/admin-interface.css', import.meta.url), 'utf8'),
]);

test('booking desktop/tablet corrections stay scoped to the booking table', () => {
  assert.match(bookingCss, /#adminApp #bookings \.booking-table-shell[^\n]*overflow-x: clip/);
  assert.match(bookingCss, /@media \(min-width: 721px\) and \(max-width: 1100px\)/);
  assert.match(bookingCss, /#adminApp #bookings #bookingsTable tr \{ display: grid/);
  assert.match(bookingCss, /#adminApp #bookings \.payment-controls \{ display: grid/);
  assert.match(bookingCss, /#adminApp #bookings \.booking-reference-filters \{ grid-column: 1 \/ -1/);
  assert.doesNotMatch(bookingCss, /#(?:transactions|pos)\b/);
});

test('calendar date, search and filters have shrinkable responsive toolbar tracks', () => {
  assert.match(calendarCss, /\.booking-workspace-toolbar \{display:grid;grid-template-columns:minmax\(180px,1fr\) auto auto/);
  assert.match(calendarCss, /\.booking-workspace-day \{display:grid;grid-template-columns:repeat\(3,minmax\(0,auto\)\)/);
  assert.match(calendarCss, /#calendarDate \{grid-column:1\/-1;width:100%\}/);
  assert.match(calendarCss, /booking-workspace-filter-grid > \* \{min-width:0;max-width:100%\}/);
});

test('worker assignment cards show request type, reference, branch and an explicit acceptance control', () => {
  for (const token of ['worker-booking-kind','worker-booking-reference','worker-booking-meta','worker-assignment-acceptance','branchName(b.branchId)','acceptWorkerAssignment(row.id)']) {
    assert.ok(workerSource.includes(token), `missing worker request card behavior: ${token}`);
  }
  assert.match(workerCss, /\.worker-app \.worker-booking-heading/);
  assert.match(workerCss, /\.worker-app \.worker-assignment-acceptance/);
});

test('notification indicators remain per-worker and expose actual state labels accessibly', () => {
  for (const state of ['UNSENT','FAILED','PENDING_DELIVERY','ACKNOWLEDGED','ACCEPTED','NOT_APPLICABLE']) assert.ok(notificationSource.includes(state));
  assert.match(notificationSource, /worker-notification-indicators.*role="group"/);
  assert.match(notificationSource, /aria-label=/);
});

test('compact worker assignment disclosure retains its full accessible label without a browser dependency', () => {
  const summary = { tagName: 'SUMMARY', textContent: 'Worker and notification', dataset: { disclosureLabel: 'Assign worker' }, hidden: false };
  const button = { dataset: {}, setAttribute(name, value) { this[name] = value; }, getAttribute(name) { return this[name] ?? null; } };
  const details = {
    dataset: {}, children: [summary], id: '', open: false,
    classList: { add() {} }, setAttribute(name, value) { if (name === 'id') this.id = value; },
    before(node) { this.button = node; }, addEventListener() {},
  };
  const doc = { createElement: () => button, getElementById: () => null };
  const rendered = exposeAdminDisclosure(details, doc);
  assert.ok(rendered.textContent.endsWith('Assign worker'));
  assert.equal(rendered.getAttribute('aria-label'), 'Worker and notification');
  assert.equal(rendered.title, 'Worker and notification');
});

test('global admin feedback announces errors accessibly and keeps them visible until dismissed or replaced', () => {
  assert.match(adminSource, /kind === "error" \? "alert" : "status"/);
  assert.match(adminSource, /if \(kind !== "error"\) toast\.timer = setTimeout/);
  assert.match(adminSource, /admin-toast-dismiss/);
  for (const kind of ['success','error','warning','info']) assert.match(adminInterfaceCss, new RegExp(`#adminApp #adminToast\\.${kind}`));
});
