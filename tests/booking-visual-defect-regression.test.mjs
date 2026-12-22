import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const [html, liveCss, managementCss, interiorCss, workspaceCss, clarityJs, workspaceJs] = await Promise.all([
  readFile(new URL('../admin/index.html', import.meta.url), 'utf8'),
  readFile(new URL('../src/booking-live.css', import.meta.url), 'utf8'),
  readFile(new URL('../src/booking-management.css', import.meta.url), 'utf8'),
  readFile(new URL('../src/admin-interior-redesign.css', import.meta.url), 'utf8'),
  readFile(new URL('../src/booking-workspace.css', import.meta.url), 'utf8'),
  readFile(new URL('../src/admin-clarity.js', import.meta.url), 'utf8'),
  readFile(new URL('../src/booking-workspace.js', import.meta.url), 'utf8'),
]);

test('booking scan and CSV remain functional controls in the compact primary toolbar', () => {
  const primary = html.match(/<div class="booking-reference-primary">([\s\S]*?)<\/div>\s*<\/div>\s*<div class="booking-reference-dates">/)?.[1] || '';
  assert.match(primary, /data-open-public-booking/);
  assert.match(primary, /id="openScanner"[^>]*aria-label="[^"]+"/);
  assert.match(primary, /id="exportBookings"[^>]*aria-label="[^"]+"/);
  assert.doesNotMatch(html.slice(html.indexOf('class="booking-reference-dates"'), html.indexOf('class="booking-reference-filters"')), /booking-reference-compact-actions/);
});

test('booking row action disclosure uses compact accessible SVG control without nowrap clipping', () => {
  assert.match(clarityJs, /details\.matches\('#adminApp #bookings \.booking-primary-actions > \.booking-row-menu'\)/);
  assert.match(clarityJs, /classList\.add\('booking-actions-disclosure'\)/);
  assert.match(clarityJs, /aria-label',accessible/);
  assert.match(clarityJs, /<svg viewBox="0 0 24 24"/);
  assert.match(liveCss, /min-width:0;max-width:100%;white-space:normal;overflow-wrap:anywhere/);
  assert.match(liveCss, /white-space:normal;overflow-wrap:anywhere/);
  assert.match(interiorCss, /\.booking-primary-actions>\.booking-actions-disclosure \{[^}]*grid-column:1\/-1!important/);
});

test('booking payment and action controls use bounded aligned rows', () => {
  assert.match(interiorCss, /\.payment-controls \{ align-content:start; justify-items:stretch; gap:4px; \}/);
  assert.match(interiorCss, /\.payment-controls \.row-actions \{ display:grid; grid-template-columns:minmax\(0,1fr\)/);
});

test('calendar filters use consistent responsive tracks and day list removes board whitespace', () => {
  assert.match(workspaceCss, /booking-workspace-filter-grid \{display:grid;grid-template-columns:repeat\(6,minmax\(0,1fr\)\)/);
  assert.match(workspaceCss, /@media\(max-width:1100px\).*repeat\(3,minmax\(0,1fr\)\)/s);
  assert.match(workspaceCss, /@media\(max-width:720px\).*repeat\(2,minmax\(0,1fr\)\)/s);
  assert.match(managementCss, /#bookingCalendar\.booking-calendar-list \{ display:grid; grid-template-columns:minmax\(0,1fr\);[^}]*min-height:0/);
  assert.match(workspaceJs, /calendar\.classList\.add\('booking-calendar-list'\)/);
});

test('history search has distinct guidance and no-match empty states', () => {
  assert.match(workspaceJs, /historyEmptyState/);
  assert.match(workspaceJs, /لا توجد حجوزات مطابقة/);
  assert.match(workspaceCss, /\.booking-history-empty/);
});
