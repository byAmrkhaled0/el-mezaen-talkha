import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {formatBookingDate,formatBookingTime,formatBookingCreatedAt} from '../src/booking-management-display.js';
import {renderWorkerNotificationIndicators} from '../src/worker-notification-status.js';

test('Cairo date keys and local appointment labels retain their day and time over DST',()=>{
 for(const date of ['2026-01-15','2026-07-15']){
  const expected=new Intl.DateTimeFormat('ar-EG',{timeZone:'Africa/Cairo',dateStyle:'medium'}).format(new Date(date+'T00:00:00Z'));
  assert.equal(formatBookingDate(date),expected);
 }
 assert.equal(formatBookingTime('00:00'),'\u0661\u0662:\u0660\u0660 \u0635');
 assert.equal(formatBookingTime('12:00'),'\u0661\u0662:\u0660\u0660 \u0645');
 assert.equal(formatBookingTime('18:30'),'\u0666:\u0663\u0660 \u0645');
 assert.equal(formatBookingCreatedAt('2026-01-15T10:00:00Z').split('،').at(-1).trim(),formatBookingCreatedAt('2026-07-15T09:00:00Z').split('،').at(-1).trim());
});

const source=fs.readFileSync(new URL('../src/admin.js',import.meta.url),'utf8');
const render=source.slice(source.indexOf('function renderBookings()'),source.indexOf('function renderPosReceipts()'));
const escape=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
for(const role of ['admin','manager','cashier'])for(const branch of ['talkha','mashaya']){
 test(`${role} ${branch}: booking rows retain field labels, action payloads and filters`,()=>{
  const branchOther=branch==='talkha'?'mashaya':'talkha';
  const sample={id:'b1',code:'CODE1',branchId:branch,customerName:'Customer',staffNameAr:'Worker',staffId:'w1',serviceNamesAr:['Service'],bookingDate:'2026-07-15',bookingTime:'18:30',status:'pending',paymentStatus:'unpaid',total:120,orderRevision:3};
  const rows=[
   sample,{...sample,id:'b2',code:'CODE2',branchId:branchOther},
   {...sample,id:'b3',code:'CODE3',status:'completed',paymentStatus:'paid'},
   {...sample,id:'b4',code:'CODE4',bookingDate:'2026-07-16'},
   {...sample,id:'b5',code:'CODE5',source:'pos'}
  ];
  const values={bookingSearch:'',bookingStatusFilter:'active',bookingBranchFilter:branch,bookingPaymentFilter:'all',bookingDateFilter:'2026-07-15'};
  const fields=new Map();
  const get=selector=>{if(!fields.has(selector))fields.set(selector,{value:values[selector.slice(1)]||'',innerHTML:''});return fields.get(selector);};
  const c=vm.createContext({
   $:get,state:{role,permissions:new Set(['bookings','pos']),attendance:{},dashboard:{bookings:rows}},
   formatBookingDate,formatBookingTime,formatBookingCreatedAt,escapeHtml:escape,escapeAttr:escape,normalizePhone:()=>{throw Error('not a phone');},
   cairoDateKey:()=>'2026-07-15',branchLabel:x=>x,bookingActionIcon:()=>'',canRefundBooking:item=>item.paymentStatus==='paid'&&role==='admin',
   assignmentSuggestions:new Map(),assignmentContext:item=>item.id,renderWorkerNotificationIndicators,money:String,receiptActionButtons:()=>'<button data-print-receipt>Print</button>',
   statusLabel:x=>x,paymentLabel:x=>x
  });
  vm.runInContext(render,c);c.renderBookings();
  const html=get('#bookingsTable').innerHTML;
  assert.deepEqual([...html.matchAll(/data-booking-row="([^"]+)"/g)].map(match=>match[1]),['CODE1']);
  assert.equal((html.match(/class="booking-mobile-label"/g)||[]).length,9);
  assert.equal((get('#bookingListSummary').innerHTML.match(/class="metric-card/g)||[]).length,7);
  assert.match(html,/data-booking-action="checkout" data-booking-id="b1"/);
  assert.match(html,/data-expected-total="120" data-expected-revision="3"/);
  for(const marker of ['data-open-receipt','data-whatsapp-receipt','data-reschedule-booking','data-payment-method','data-open-booking-assignment','data-notify-worker','data-booking-pos','data-print-receipt']) assert.ok(html.includes(marker),marker);
  assert.doesNotMatch(html,/data-suggest-worker|data-assign-booking|data-assign-worker-select/,'assignment controls stay outside the table row');
  assert.match(html,/data-booking-action="cancelled"/);
  assert.equal(html.includes('data-secure-delete-booking'),role==='admin');
  assert.ok(html.includes(formatBookingTime('18:30')));
  get('#bookingStatusFilter').value='all';get('#bookingPaymentFilter').value='paid';c.renderBookings();
  assert.match(get('#bookingsTable').innerHTML,/data-booking-row="CODE3"/);
  assert.doesNotMatch(get('#bookingsTable').innerHTML,/data-booking-row="CODE1"/);
  get('#bookingSearch').value='no match';c.renderBookings();
  assert.match(get('#bookingsTable').innerHTML,/booking-reference-empty/);
  assert.deepEqual(rows[0],sample);
 });
}


test('assignment dialog retains scoped availability and transfer controls outside the table',()=>{
 const controls=source.slice(source.indexOf('function renderBookingAssignmentControls('),source.indexOf('\nfunction openBookingAssignmentDialog('));
 const html=fs.readFileSync(new URL('../admin/index.html',import.meta.url),'utf8');
 assert.match(controls,/state\.attendance\.dateKey===cairoDateKey\(\)/);
 assert.match(controls,/state\.attendance\.branchId===item\.branchId/);
 assert.match(controls,/data-suggest-worker="\$\{escapeAttr\(item\.id\)\}"/);
 assert.match(controls,/data-assign-booking="\$\{escapeAttr\(item\.id\)\}"/);
 assert.match(html,/<dialog\b(?=[^>]*id="bookingAssignmentDialog")(?=[^>]*aria-labelledby="bookingAssignmentTitle")[^>]*>/);
 assert.match(html,/id="bookingAssignmentBody"/);
 assert.match(source,/openAssignment\)openBookingAssignmentDialog/);
 assert.match(source,/\$\("#bookingAssignmentDialog"\)\?\.querySelector\(`\[data-assign-worker-select=/);
});