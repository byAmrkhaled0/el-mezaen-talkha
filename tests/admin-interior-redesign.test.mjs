import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const css = await readFile(new URL('../src/admin-interior-redesign.css', import.meta.url), 'utf8');
const admin = await readFile(new URL('../src/admin.js', import.meta.url), 'utf8');

test('interior redesign is scoped to approved content sections, not shell, POS, or Transactions', () => {
  const rules = css.replace(/\/\*[\s\S]*?\*\//g, '');
  assert.match(rules, /#adminApp/);
  for (const forbidden of [/#pos\b/i, /#transactions\b/i, /#sidebar\b/i, /#cashierHeader\b/i, /transaction-(?:actions|kpi|toolbar)/i, /pos-(?:drawer|invoice|layout)/i]) {
    assert.doesNotMatch(rules, forbidden);
  }
  for (const section of ['dashboard','bookings','calendar','customers','rewards','staff','cash','expenses','dailyClosing','payroll','workerRequests','services','packages','offers','coupons','inventory','drinks','branchNeeds','revenue','campaigns','adminAssistant','websiteContent','mobileContent','gallery','results','hairMedia','celebrities','posts','reviews','faqs','settings','personalSettings','users','activity','schedule']) {
    assert.ok(css.includes(`#${section}`), `missing scoped interior rules for #${section}`);
  }
});

test('staff cards surface operational KPIs and keep account and branch details behind disclosure', () => {
  assert.match(admin, /function staffManagementCard\(item, health, readonly = false\)/);
  assert.match(admin, /class="staff-operational-details"><summary>تفاصيل الحساب والفروع<\/summary>/);
  for (const action of ['data-worker-availability','data-edit-collection="staff"','data-toggle-collection="staff"','data-delete-collection="staff"']) {
    assert.ok(admin.includes(action), `staff action binding missing: ${action}`);
  }
  for (const metric of ['الحجوزات','الإيراد','الراتب','الهدف الشهري']) assert.ok(admin.includes(metric));
});

test('catalog renderer uses compact management tables and keeps delegated actions intact', () => {
  assert.match(admin, /collection === "categories" \|\| collection === "services"/);
  assert.match(admin, /class="catalog-management-table"/);
  for (const action of ['data-service-category','data-edit-collection','data-toggle-collection','data-delete-collection']) assert.ok(admin.includes(action));
  for (const field of ['السعر','المدة','الفروع','الحالة','الإجراءات']) assert.ok(admin.includes(field));
  assert.match(css, /#adminApp #services \.catalog-row-actions button[^\n]*height:30px/);
});

test('booking, calendar, reports and CMS interior polish remains scoped and preserves protected surfaces', () => {
  for (const selector of ['#adminApp #bookings .booking-reference-toolbar','#adminApp #calendar :is(.booking-workspace-views','#adminApp #revenue :is(.v7-report-controls','#adminApp #websiteContent .cms-workspace-nav']) assert.ok(css.includes(selector));
  for (const forbidden of [/#pos\b/i,/#transactions\b/i,/#sidebar\b/i,/#adminHeader\b/i]) assert.doesNotMatch(css.replace(/\/\*[\s\S]*?\*\//g,''),forbidden);
});
