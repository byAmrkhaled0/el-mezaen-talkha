import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {performance} from 'node:perf_hooks';
import {businessFixture,fixtureData,currentSource} from './helpers/business-dashboard-fixture.mjs';
const oldSource=process.env.BUSINESS_BASELINE_SOURCE?fs.readFileSync(process.env.BUSINESS_BASELINE_SOURCE,'utf8'):currentSource;
const inventoryKeys=['inventoryValue','productPurchaseCost','productStockValue','productLowStock','lowStockCount'];
const metrics=[];
for(const role of ['admin','manager'])for(const branchId of ['talkha','mashaya'])for(const n of [0,100,500,1000])test(`${role}/${branchId}/${n}: complete inventory and identical full finances; no inventory ledger reads`,async()=>{
 const before=businessFixture({source:oldSource,role,branchId,n}),full=businessFixture({role,branchId,n}),partial=businessFixture({role,branchId,n});
 const t=performance.now(),expected=await before.run(),baselineMs=performance.now()-t;const start=performance.now(),actual=await partial.run({scope:'inventory'}),inventoryMs=performance.now()-start;
 assert.deepEqual(actual.inventory,expected.inventory);assert.equal(actual.inventory.length,2);assert.ok(actual.inventory.every(x=>x.branchId===branchId));
 assert.deepEqual(actual.stats,Object.fromEntries(inventoryKeys.map(k=>[k,expected.stats[k]])));assert.equal(actual.stats.productStockValue,70);assert.equal(actual.stats.productPurchaseCost,500);assert.equal(actual.stats.productLowStock,1);
 for(const key of ['payroll','expenses','drinks','reviews','serviceTargets'])assert.ok(!(key in actual));assert.ok(!('grossRevenue' in actual.stats));
 assert.equal(partial.calls.filter(x=>x.collection==='revenueLedger').length,0);assert.deepEqual(await full.run(),expected);assert.equal(expected.stats.grossRevenue,n*100);assert.equal(expected.payroll[0].revenue,n*100);assert.equal(expected.payroll[0].netSalary,n>=100?1100:1000);
 const explicit=businessFixture({role,branchId,n});assert.deepEqual(await explicit.run({scope:'full'}),expected);
 metrics.push({role,branchId,n,environment:'Actual handler/helpers with in-memory Firestore fixture; NOT Emulator/SDK/billable reads',before:{queryOperations:before.calls.length,ledgerPages:before.calls.filter(x=>x.collection==='revenueLedger'&&x.kind==='query').length,ledgerDocuments:before.calls.filter(x=>x.collection==='revenueLedger'&&x.kind==='query').reduce((a,x)=>a+x.documents,0),responseBytes:Buffer.byteLength(JSON.stringify(expected)),handlerMs:baselineMs},after:{queryOperations:partial.calls.length,ledgerPages:0,ledgerDocuments:0,responseBytes:Buffer.byteLength(JSON.stringify(actual)),handlerMs:inventoryMs},completeInventory:true});
});
for(const scope of [null,'',{},[],1,'payroll','INVENTORY'])test(`reject invalid scope ${JSON.stringify(scope)}`,async()=>{const f=businessFixture();await assert.rejects(f.run({scope}),{code:'invalid-argument'});assert.equal(f.calls.filter(x=>x.kind==='query').length,0)});
for(const role of ['cashier','worker','customer','media'])test(`${role} cannot elevate access with inventory scope`,async()=>{const f=businessFixture({role,permissions:['inventory','payroll']});await assert.rejects(f.run({scope:'inventory'}),{code:'permission-denied'});assert.equal(f.calls.filter(x=>x.kind==='query').length,0)});
test('manager without inventory grant is rejected, even with payroll',async()=>{const f=businessFixture({role:'manager',permissions:['payroll']});await assert.rejects(f.run({scope:'inventory'}),{code:'permission-denied'})});
test('inventory-only grant retains stock costs and purchase aggregate, without gaining financial fields',async()=>{const f=businessFixture({role:'manager',permissions:['inventory']});const r=await f.run({scope:'inventory'});assert.equal(r.inventory[0].costPrice,10);assert.equal(r.stats.productPurchaseCost,500);assert.equal(f.calls.filter(x=>x.collection==='revenueLedger').length,0);assert.ok(!('payroll'in r))});
test('manager cross-branch request is denied before any collection query',async()=>{const f=businessFixture({role:'manager',branches:['talkha']});await assert.rejects(f.run({scope:'inventory',branchId:'mashaya'}),{code:'permission-denied'});assert.equal(f.calls.filter(x=>x.kind==='query').length,0)});
test('admin all branches and authorized manager all branches retain inventory scope',async()=>{for(const role of ['admin','manager']){const f=businessFixture({role,branchId:'all',branches:['talkha','mashaya']});const r=await f.run({scope:'inventory'});assert.equal(r.inventory.length,4);assert.equal(r.stats.productStockValue,140);assert.equal(r.stats.productPurchaseCost,1000)}});
test('disabled live auth fixture cannot access any inventory scope',async()=>{const f=businessFixture();f.disableUser();await assert.rejects(f.run({scope:'inventory'}),{code:'permission-denied'});assert.equal(f.calls.length,1)});
test('refund, legacy lookup, multiple workers and excluded month/branch preserve exact full financial result',async()=>{
 const data=fixtureData(501);data.staff.push({id:'w2',branchIds:['talkha'],nameAr:'Second',baseSalary:700,monthlyTarget:0});
 data.revenueLedger.push({id:'refund',branchId:'talkha',dateKey:'2026-11-18',amount:-30,staffId:'worker-talkha',workerBreakdown:{'worker-talkha':-20,w2:-10},revenueBreakdown:{services:-30}}, {id:'legacy',branchId:'talkha',dateKey:'2026-11-18',amount:100,staffId:'worker-talkha',bookingId:'legacy-b'}, {id:'excluded-old',branchId:'talkha',dateKey:'2026-10-18',amount:99999});
 data.bookings.push({id:'legacy-b',branchId:'talkha',items:[{kind:'service',price:100,quantity:1}]});
 data.payrollPayments.push({id:'payment',branchId:'talkha',staffId:'worker-talkha',month:'2026-11',status:'paid',netSalary:1100});
 const before=businessFixture({source:oldSource,data}),after=businessFixture({data});const expected=await before.run(),actual=await after.run();assert.deepEqual(actual,expected);assert.equal(actual.stats.grossRevenue,50170);assert.equal(actual.payroll.find(x=>x.id==='w2').revenue,-10);assert.equal(actual.payroll.find(x=>x.id==='worker-talkha').revenue,50180);
 const partial=businessFixture({data});await partial.run({scope:'inventory'});assert.equal(partial.calls.filter(x=>x.collection==='bookings'||x.collection==='revenueLedger'||x.collection==='payrollPayments').length,0);
});
test('payroll revenue aggregation preserves worker allocations, zero allocations, refunds and legacy fallback',async()=>{
 const data=fixtureData();
 data.staff.push({id:'w2',branchIds:['talkha'],nameAr:'Second',baseSalary:700,monthlyTarget:0});
 data.revenueLedger.push(
  {id:'split',branchId:'talkha',dateKey:'2026-11-18',amount:100,staffId:'worker-talkha',workerBreakdown:{'worker-talkha':80,w2:20},revenueBreakdown:{services:100}},
  {id:'zero-allocation',branchId:'talkha',dateKey:'2026-11-18',amount:50,staffId:'worker-talkha',workerBreakdown:{'worker-talkha':0},revenueBreakdown:{services:50}},
  {id:'legacy-fallback',branchId:'talkha',dateKey:'2026-11-18',amount:25,staffId:'worker-talkha'},
  {id:'refund',branchId:'talkha',dateKey:'2026-11-18',amount:-5,staffId:'w2',workerBreakdown:{w2:-5},revenueBreakdown:{services:-5}},
  {id:'other-branch',branchId:'mashaya',dateKey:'2026-11-18',amount:9999,staffId:'worker-talkha',workerBreakdown:{'worker-talkha':9999},revenueBreakdown:{services:9999}}
 );
 const result=await businessFixture({data}).run();
 assert.equal(result.payroll.find(row=>row.id==='worker-talkha').revenue,105);
 assert.equal(result.payroll.find(row=>row.id==='w2').revenue,15);
});
test('a purchase/stock fixture update refreshes every inventory KPI without changing ledger data',async()=>{const data=fixtureData(100),f=businessFixture({data});const ledger=JSON.stringify(data.revenueLedger);const a=await f.run({scope:'inventory'});data.inventoryItems.find(x=>x.id==='talkha-p').stockQty+=10;data.expenses.push({id:'purchase-new',branchId:'talkha',category:'inventory',dateKey:'2026-11-20',amount:100});const b=await f.run({scope:'inventory'});assert.equal(b.stats.productStockValue,a.stats.productStockValue+100);assert.equal(b.stats.productPurchaseCost,a.stats.productPurchaseCost+100);assert.equal(b.stats.productLowStock,0);assert.equal(JSON.stringify(data.revenueLedger),ledger)});
test.after(()=>{if(process.env.INVENTORY_METRICS)fs.writeFileSync(process.env.INVENTORY_METRICS,JSON.stringify(metrics,null,2))});
