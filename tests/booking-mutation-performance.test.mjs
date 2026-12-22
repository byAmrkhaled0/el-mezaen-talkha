import test from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';import {readFileSync} from 'node:fs';import {clientSecretKinds} from '../scripts/verify-client-secrets.mjs';
const source=readFileSync(new URL('../src/admin.js',import.meta.url),'utf8');
function harness(change){const row={id:'one',status:'pending',paymentStatus:'unpaid',orderRevision:0,total:170},copy={...row},notes=[],reads=[];const context=vm.createContext({state:{user:{uid:'cashier'},role:'cashier',section:'pos',dashboard:{bookings:[copy],stats:{}},receiptLookup:new Map([['one',row]]),bookingActionKeys:new Map(),loadedAt:{}},$:()=>null,CSS:{escape:v=>v},document:{querySelector:()=>null},changeBooking:change,toast:(...x)=>notes.push(x),invalidateBookingReads:()=>reads.push('invalidate'),renderDashboard:()=>{},serverTransactions:{find:()=>copy,load:()=>{reads.push('history');return new Promise(()=>{});}},bookingSignalPump:{refresh:()=>reads.push('snapshot')},collectionRequestEpoch:0,dashboardRequestVersion:0,cashierRequestVersion:0,calendarRequestVersion:0,loadCashOperations:async()=>{reads.push('cash');},openRefundDialog(){},openReceiptDrawer(){},loadCalendar(){},loadCashierDashboard(){reads.push('snapshot');},loadDashboard(){}});vm.runInContext(source.slice(source.indexOf('async function refreshCashierOperations('),source.indexOf('let businessRequestVersion')),context);vm.runInContext(source.slice(source.indexOf('const bookingMutations ='),source.indexOf('async function promptRescheduleBooking')),context);return {context,row,copy,notes,reads,run:(...args)=>context.updateBookingAction(...args)};}
test('rejection confirms only after commit, does not wait for history/cash and updates both copies',async()=>{let resolve;const h=harness(()=>new Promise(done=>resolve=done));const result=h.run('one','rejected');assert.equal(h.row.status,'pending');assert.equal(await h.run('one','confirmed'),false);resolve({ok:true,status:'rejected'});assert.equal(await result,true);assert.equal(h.row.status,'rejected');assert.equal(h.copy.status,'rejected');await Promise.resolve();assert(!h.reads.includes('cash'));assert(h.reads.includes('snapshot'));assert.equal(h.context.cashierRequestVersion,1);});
test('failed write does not change local state or report success and unlocks the booking',async()=>{let attempts=0;const h=harness(async()=>{if(++attempts===1)throw Error('server rejected');return {ok:true,status:'rejected'};});assert.equal(await h.run('one','rejected'),false);assert.equal(h.row.status,'pending');assert.deepEqual(h.reads,[]);assert.equal(await h.run('one','rejected'),true);});
test('financial actions still schedule cash reconciliation, without holding the completed write open',async()=>{const h=harness(async()=>({ok:true,status:'completed'}));assert.equal(await h.run('one','checkout'),true);assert.equal(h.row.paymentStatus,'paid');assert(h.reads.includes('cash'));});
test('client secret gate distinguishes public Firebase configuration from private credentials',()=>{assert.deepEqual(clientSecretKinds('apiKey: "AIzaPublicIdentifier", projectId:"public-project"'),[]);assert(clientSecretKinds('-----BEGIN '+'PRIVATE KEY-----').includes('private-key'));assert(clientSecretKinds('sk-proj-'+ 'a'.repeat(30)).includes('openai-secret'));assert(clientSecretKinds('github_pat_'+ 'b'.repeat(45)).includes('github-secret'));});

test('historical payment keeps authoritative report totals until reconciliation',async()=>{
 const h=harness(async()=>({ok:true,status:'completed'}));
 h.row.bookingDate='2024-01-01';
 const totals={paidCount:31,unpaidCount:7,todayRevenue:400,monthRevenue:900,totalRevenue:1400,monthNetProfit:720};
 h.context.state.dashboard.stats={...totals};
 assert.equal(await h.run('one','checkout'),true);
 assert.equal(h.row.paymentStatus,'paid');
 assert.deepEqual(h.context.state.dashboard.stats,totals);
 assert.equal(h.context.state.loadedAt.cashier,undefined);
 assert.ok(h.reads.includes('cash'));
});

test('late response from previous signed-in account does not update current workspace',async()=>{
 let resolve;
 const h=harness(()=>new Promise(done=>resolve=done));
 const pending=h.run('one','checkout');
 h.context.state.user={uid:'other-account'};
 h.context.state.dashboard={bookings:[],stats:{todayRevenue:34}};
 resolve({ok:true,status:'completed'});
 await pending;
 assert.equal(h.context.state.dashboard.stats.todayRevenue,34);
 assert.equal(h.row.paymentStatus,'unpaid');
 assert.deepEqual(h.reads,[]);
 assert.deepEqual(h.notes,[]);
});

test('POS KPIs distinguish missing server totals from an explicit zero',()=>{
 const fields=new Map();
 const statements=source.split('\n').filter(line=>line.includes('if ($("#posTodayRevenue"))')||line.includes('if ($("#posTodayOrders"))'));
 assert.equal(statements.length,2);
 const $=id=>{if(!fields.has(id))fields.set(id,{});return fields.get(id)};
 const render=s=>vm.runInNewContext(statements.join('\n'),{$,s,money:value=>value+' EGP'});
 render({});
 assert.equal($('#posTodayRevenue').textContent,'\u2014');
 assert.equal($('#posTodayOrders').textContent,'\u2014');
 render({todayRevenue:0,ledgerTransactions:0});
 assert.equal($('#posTodayRevenue').textContent,'0 EGP');
 assert.equal($('#posTodayOrders').textContent,'0');
});

for (const liveInbox of [true, false]) {
 test(`checkout schedules one fresh snapshot with live inbox ${liveInbox ? 'enabled' : 'disabled'}`, async () => {
  const h = harness(async () => ({ok:true,status:'completed'}));
  if (!liveInbox) h.context.bookingSignalPump = null;
  assert.equal(await h.run('one','checkout'), true);
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(h.reads, ['invalidate','history','cash','snapshot']);
 });
}
