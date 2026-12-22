import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {createOfflinePos} from '../src/offline-pos.js';
const source=fs.readFileSync(process.env.POS_CASH_SOURCE||new URL('../src/admin.js',import.meta.url),'utf8');
const before=process.env.POS_CASH_BASELINE==='true';
const slice=(a,b)=>{const start=source.indexOf(a),end=source.indexOf(b,start);assert.ok(start>=0&&end>start);return source.slice(start,end)};
const functions=[slice('async function showSection(','\nlet campaignOptions'),slice('function authorizedPosShift(','\nfunction renderCashOperations('),slice('async function prepareOfflinePos(','\nasync function automaticallyPrepareOffline('),slice('async function refreshCashierOperations(','\nlet businessRequestVersion')].join('\n');
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b});return {promise,resolve,reject}};
function fixture({role='cashier',branch='talkha',reply,waitForCatalog=false,warm=false}={}){
  const calls=[],contexts=[],contextTasks=[],renders=[],toasts=[],catalog=deferred(),elements=new Map();
  const noop=()=>{};
  const element=id=>{if(!elements.has(id)){const classes=new Set();elements.set(id,{value:branch,hidden:false,classList:{add:x=>classes.add(x),remove:x=>classes.delete(x),contains:x=>classes.has(x),toggle:noop},setAttribute:noop})}return elements.get(id)};
  const result=(b=branch,id='shift-one',cashierUid='local')=>({state:{status:'OPEN',openShiftId:id},shift:{id,branchId:b,status:'OPEN',cashierUid,expectedCash:125},snapshot:{expectedCash:125},movements:[{id:'movement-one',amount:25}]});
  const state={role,section:'bookings',hub:'',branchIds:[branch],permissions:new Set(['pos']),user:{uid:'local'},loadedAt:{cashier:Date.now(),cash:warm?Date.now():0},cash:{state:null,shift:null}};
  const saved=new Map(),desk=createOfflinePos({store:{put:async(owner,type,key,value)=>saved.set(JSON.stringify([owner,type,key]),value),get:async(owner,type,key)=>saved.get(JSON.stringify([owner,type,key]))},identity:()=>state.user?.uid,invoke:async()=>{throw Error('Not used: no financial writes in this fixture')},ready:async()=>true,online:()=>true});
  const c={state,Date,collectionRequestEpoch:0,navigator:{onLine:true},document:{dispatchEvent:noop},$:element,$$:()=>[],canOpenSection:()=>true,closeScanner:noop,sectionHub:()=>'',commitAdminHistory:noop,closeAdminMenu:noop,recordLocalPerformance:noop,syncUnifiedWorkspaceNavigation:noop,syncUnifiedWorkspaceTabs:noop,navigateUnifiedWorkspace:noop,
    syncExtraWorkspaceTabs:noop,sectionTitles:{pos:'POS'},branchWorkspace:{open:async()=>{}},loadCollection:async()=>{if(waitForCatalog)await catalog.promise},loadPosOffers:async()=>{},syncCashHandover:noop,
    serverTransactions:null,orderAdditionView:null,setPosView:noop,renderPos:()=>renders.push({kind:'pos',cash:state.cash}),pageGuide:{refresh:noop},canEditSiteMedia:()=>false,canManageContent:()=>false,
    isOfflineMode:()=>false,cashBranch:()=>element('#openShiftForm [name=branchId]').value,
    renderCashOperations:()=>renders.push({kind:'cash',cash:state.cash}),loadCashierDashboard:async()=>{},
    getCashOperations:async(b,opts)=>{calls.push({branchId:b,includeReports:opts?.includeReports===true,uid:state.user?.uid});return reply?await reply(b,calls.length,result):result(b)},
    offlineDesk:{context:value=>{contexts.push(value);const task=desk.context(value);contextTasks.push(task);return task}},cairoDateKey:()=> '2026-11-18',toast:(message,error)=>toasts.push({message,error}),cashRequestVersion:0,alertDashboardScope:undefined,alertDrawer:null,alertBranch:()=>element("#headerBranchFilter").value,scopeForAlerts:()=>"current",renderAdminAlerts:noop};
  vm.createContext(c);vm.runInContext(functions,c);
  return {c,state,calls,contexts,renders,toasts,catalog,result,element,desk,open:()=>c.showSection('pos'),awaitContexts:()=>Promise.all(contextTasks)};
}
test('cash handover reads are limited to the active cash workspace',()=>{
  const f=fixture();let calls=0;f.c.loadCashHandoverForActiveWorkspace=()=>{calls++;return Promise.resolve();};
  vm.runInContext(slice('function refreshCashHandover()','\nfunction renderCashOperations()'),f.c);
  f.state.section='pos';f.c.refreshCashHandover();assert.equal(calls,0);
  f.state.section='cash';f.c.refreshCashHandover();assert.equal(calls,1);
  f.state.role='manager';f.c.refreshCashHandover();assert.equal(calls,1);
  f.state.role='admin';f.c.refreshCashHandover();assert.equal(calls,2);
});
for(const role of ['manager','cashier'])for(const branch of ['talkha','mashaya'])test(`${role} ${branch}: one opening shares identical cash read and preserves UI/offline context`,async()=>{
  const f=fixture({role,branch});await f.open();assert.equal(f.calls.length,before?2:1);
  assert.equal(f.state.cash.shift.id,'shift-one');assert.equal(f.state.cash.shift.branchId,branch);assert.equal(f.state.cash.snapshot.expectedCash,125);
  assert.equal(f.contexts.length,1);assert.deepEqual(JSON.parse(JSON.stringify(f.contexts[0])),{branchId:branch,shift:{id:'shift-one',status:'OPEN'},dateKey:'2026-11-18'});
  assert.ok(f.renders.some(r=>r.kind==='cash'));assert.ok(f.renders.some(r=>r.kind==='pos'));
  await f.awaitContexts();assert.equal((await f.desk.readiness(branch)).ready,true);assert.equal(f.element('#pos').classList.contains('section-loading'),false);
});
for(const kind of ['closed','other-cashier','wrong-branch','pending-handover'])test(`${kind} state never enables offline sales`,async()=>{
  const f=fixture({reply:(branch,n,make)=>{const r=make(branch);if(kind==='closed')r.shift.status=r.state.status='CLOSED';if(kind==='other-cashier')r.shift.cashierUid='someone-else';if(kind==='wrong-branch')r.shift.branchId='mashaya';if(kind==='pending-handover')r.state.pendingHandoverId='pending';return r}});
  await f.open();assert.equal(f.calls.length,before?2:1);assert.equal(f.contexts.length,1);assert.equal(f.contexts[0].shift,null);
  assert.ok(f.state.cash.shift);assert.equal(f.state.cash.snapshot.expectedCash,125);
  await f.awaitContexts();assert.equal((await f.desk.readiness('talkha')).ready,false);
});
test('branch switch pending read discards old UI data and prepares only the newly selected branch',async()=>{
  const pending=deferred(),f=fixture({reply:(b,n,make)=>n===1?pending.promise:make(b)});const opening=f.open();
  f.element('#posBranch').value=f.element('#openShiftForm [name=branchId]').value='mashaya';f.state.branchIds=['mashaya'];pending.resolve(f.result('talkha'));await opening;
  assert.equal(f.calls.length,2);assert.equal(f.state.cash.shift,null);assert.equal(f.contexts.length,1);assert.equal(f.contexts[0].branchId,'mashaya');
});
test('user switch pending read cannot apply previous user cash or offline ownership',async()=>{
  const pending=deferred(),f=fixture({reply:(b,n,make)=>n===1?pending.promise:make(b,'new-user-shift','new-user')});const opening=f.open();
  f.state.user={uid:'new-user'};pending.resolve(f.result());await opening;
  assert.equal(f.state.cash.shift,null);assert.equal(f.calls.length,2);assert.equal(f.calls[1].uid,'new-user');assert.equal(f.contexts[0].shift.id,'new-user-shift');
});
test('failed first read preserves retry behavior and uses the fresh result for offline preparation',async()=>{
  const f=fixture({reply:(b,n,make)=>{if(n===1)throw Error('READ_FAILED');return make(b)}});await f.open();
  assert.equal(f.calls.length,2);assert.equal(f.state.cash.shift,null);assert.equal(f.state.loadedAt.cash,0);assert.equal(f.contexts[0].shift.id,'shift-one');
});
test('both reads failing cannot prepare offline and retain visible error handling',async()=>{
  const f=fixture({reply:()=>{throw Error('READ_FAILED')}});await f.open();assert.equal(f.calls.length,2);assert.equal(f.contexts.length,0);assert.equal(f.state.cash.shift,null);assert.equal(f.toasts.length,1);
});
test('warm UI data is not used as persistent financial cache',async()=>{const f=fixture({warm:true});await f.open();assert.equal(f.calls.length,1);assert.equal(f.contexts[0].shift.id,'shift-one')});
test('new shift read during opening invalidates the older snapshot and keeps latest UI state',async()=>{
  const f=fixture({waitForCatalog:true,reply:(b,n,make)=>make(b,n===1?'old-shift':'new-shift')});const opening=f.open();
  await new Promise(resolve=>setImmediate(resolve));await f.c.loadCashOperations();f.catalog.resolve();await opening;
  assert.equal(f.calls.length,3);assert.equal(f.state.cash.shift.id,'new-shift');assert.equal(f.contexts[0].shift.id,'new-shift');
});
test('changed permissions during opening prevent reuse',async()=>{
  const f=fixture({waitForCatalog:true});const opening=f.open();await new Promise(resolve=>setImmediate(resolve));f.state.permissions.add('expenses');f.catalog.resolve();await opening;assert.equal(f.calls.length,2);assert.equal(f.contexts.length,1);
});
test('legitimate post-financial-operation refresh still fetches and updates cash UI',async()=>{
  const f=fixture({reply:(b,n,make)=>{const r=make(b);r.shift.expectedCash=n===1?125:250;return r}});await f.open();const previous=f.calls.length;
  await f.c.refreshCashierOperations();assert.equal(f.calls.length,previous+1);assert.equal(f.state.cash.shift.expectedCash,250);
});
test('user changes during fallback read cannot initialize offline under the new user',async()=>{
  const p=deferred(),f=fixture({warm:true,reply:()=>p.promise});const opening=f.open();await new Promise(resolve=>setImmediate(resolve));f.state.user={uid:'other'};p.resolve(f.result());await opening;assert.equal(f.contexts.length,0);
});
test('in-place shift change while other POS dependencies load prevents reuse',async()=>{
  const f=fixture({waitForCatalog:true});const opening=f.open();await new Promise(resolve=>setImmediate(resolve));
  f.state.cash.shift.id='changed-locally';f.catalog.resolve();await opening;
  assert.equal(f.calls.length,2);assert.equal(f.contexts[0].shift.id,'shift-one');assert.equal((await f.desk.readiness('talkha')).ready,true);
});
test('POS branch differing from cash screen branch cannot reuse cash from that screen',async()=>{
  const f=fixture();f.element('#posBranch').value='mashaya';await f.open();assert.equal(f.calls.length,2);
  assert.equal(f.state.cash.shift.branchId,'talkha');assert.equal(f.contexts[0].branchId,'mashaya');assert.equal((await f.desk.readiness('mashaya')).ready,true);
});
test('newer cash refresh pending forces a separate read instead of reusing the older snapshot',async()=>{
  const newer=deferred(),f=fixture({waitForCatalog:true,reply:(b,n,make)=>n===2?newer.promise:make(b,n===3?'fallback-fresh':'shift-one')});
  const opening=f.open();await new Promise(resolve=>setImmediate(resolve));const refresh=f.c.loadCashOperations();f.catalog.resolve();await opening;
  newer.resolve(f.result('talkha','new-shift'));await refresh;assert.equal(f.calls.length,3);assert.equal(f.state.cash.shift.id,'new-shift');assert.equal(f.contexts[0].shift.id,'fallback-fresh');
});
test('existing offline mode never renews preparation from a cached cash response',async()=>{
  const f=fixture();f.c.isOfflineMode=()=>true;await f.open();assert.equal(f.calls.length,1);
  assert.equal(f.contexts.length,0);assert.equal((await f.desk.readiness('talkha')).ready,false);assert.equal(f.state.cash.shift.id,'shift-one');
});

test('POS first page resolves the current drawer from the same branch read',async()=>{
  const f=fixture(), loads=[];
  f.c.serverTransactions={load:(...args)=>loads.push(args),refreshShift:()=>{}};
  await f.open();
  assert.equal(f.calls.length,1);
  assert.deepEqual(loads,[['reset','shift-one']]);
});
test('POS defaults to the date when its cashier is not the active drawer owner',async()=>{
  const f=fixture({reply:(branch,n,make)=>make(branch,'open-for-someone-else','different-user')}), loads=[];
  f.c.serverTransactions={load:(...args)=>loads.push(args),refreshShift:()=>{}};
  await f.open();
  assert.equal(f.calls.length,1);
  assert.deepEqual(loads,[['reset',null]]);
});

test('new draft waits for fresh cash preparation while the transaction request stays pending', async () => {
  const cash = deferred();
  const transactions = deferred();
  const f = fixture({reply: () => cash.promise});
  const loads = [];
  f.c.serverTransactions = {
    load: (...args) => { loads.push(args); return transactions.promise; },
    refreshShift: () => {}
  };
  let opened = false;
  const opening = f.c.showSection('pos', {openingPosDraft: true}).then(() => { opened = true; });
  try {
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(opened, false);
    assert.equal(f.contexts.length, 0);
    cash.resolve(f.result());
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(opened, true);
    assert.equal((await f.desk.readiness('talkha')).ready, true);
    assert.deepEqual(loads, [['reset', 'shift-one']]);
    assert.equal(f.calls.length, 1);
  } finally {
    cash.resolve(f.result());
    transactions.resolve();
    await opening;
  }
});

test('new draft opens after fresh cash readiness while catalog requests finish in the background', async () => {
  const f = fixture({waitForCatalog:true});
  const loads = [];
  f.c.serverTransactions = {load:(...args)=>{loads.push(args);return Promise.resolve();},refreshShift:()=>{}};
  const opening = f.c.showSection('pos', {openingPosDraft:true});
  await opening;
  assert.equal(f.state.section, 'pos');
  assert.equal(f.state.posCatalogLoading, true);
  assert.equal(f.calls.length, 1);
  assert.equal(f.contexts.length, 1);
  await f.awaitContexts();assert.equal((await f.desk.readiness('talkha')).ready, true);
  assert.deepEqual(loads, [['reset','shift-one']]);
  assert.ok(f.renders.some(row=>row.kind==='pos'));
  assert.equal(f.element('#pos').classList.contains('section-loading'), false);
  f.catalog.resolve();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(f.state.posCatalogLoading, false);
});

test('online POS avoids hidden snapshot reads and does not wait for offline shell preparation', async () => {
  const f=fixture({role:'manager'}), offline=deferred();
  f.state.loadedAt.cashier=0;
  let snapshotCalls=0,opened=false;
  f.c.loadCashierDashboard=()=>{snapshotCalls++;return Promise.resolve();};
  f.c.offlineDesk.context=value=>{f.contexts.push(value);return offline.promise;};
  const loads=[];
  f.c.serverTransactions={load:(...args)=>{loads.push(args);return Promise.resolve();},refreshShift:()=>{}};
  const opening=f.open().then(()=>{opened=true;});
  try {
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(opened,true);
    assert.equal(snapshotCalls,0);
    assert.equal(f.contexts.length,1);
    assert.equal(f.element('#pos').classList.contains('section-loading'),false);
    assert.deepEqual(loads,[['reset','shift-one']]);
  } finally {
    offline.resolve();await opening;
  }
});
