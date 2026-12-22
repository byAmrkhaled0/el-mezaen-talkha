import test from 'node:test';
import assert from 'node:assert/strict';
import {createOfflinePos} from '../src/offline-pos.js';
import {offlinePosProtocol} from '../functions/src/offline-pos-protocol.js';
const payload={idempotencyKey:'offline-idempotent-sale-00001',branchId:'talkha',customer:{firstName:'Test',phone:'01012345678'},items:[{id:'hair',kind:'service',qty:1}],paymentMethod:'cash',paid:true};
const prices=[{id:'hair',kind:'service',qty:1,unitPrice:100}];
function setup(){let owner='a',isOnline=true,clock=1000,fail=null,sends=0;const records=new Map();const store={get:async(u,t,k)=>structuredClone(records.get(JSON.stringify([u,t,k]))),put:async(u,t,k,v)=>records.set(JSON.stringify([u,t,k]),structuredClone(v)),updateSale:async(u,k,change)=>{const key=JSON.stringify([u,'sale',k]),current=records.get(key);if(!current)return false;const next=change(structuredClone(current));if(!next)return false;records.set(key,structuredClone(next));return true;},list:async(u,t)=>[...records.entries()].filter(([k])=>{const a=JSON.parse(k);return a[0]===u&&a[1]===t;}).map(([,v])=>structuredClone(v)),insertSale:async(u,k,v)=>{const key=JSON.stringify([u,'sale',k]);if(records.has(key))throw new Error('duplicate');records.set(key,structuredClone(v));}};
const desk=createOfflinePos({store,identity:()=>owner,online:()=>isOnline,now:()=>clock,invoke:async data=>{sends++;if(fail)throw fail;return {ok:true,bookingCode:'canonical-1',offlineVersion:1,offlineOperationId:data.idempotencyKey};}});return {desk,store,get sends(){return sends;},set owner(v){owner=v;},set online(v){isOnline=v;},set clock(v){clock=v;},set fail(v){fail=v;}};}
const prepare=s=>s.desk.context({branchId:'talkha',shift:{id:'shift-1',status:'OPEN'},dateKey:'2026-10-24'});
test('offline sale commits before it is reported saved and is never sent while offline',async()=>{const s=setup();await prepare(s);s.online=false;await s.desk.enqueue(payload,prices);await s.desk.sync();assert.equal(s.sends,0);assert.equal((await s.desk.list())[0].status,'pending');});
test('reconnection confirms once, repeat sync does not send again',async()=>{const s=setup();await prepare(s);await s.desk.enqueue(payload,prices);await Promise.all([s.desk.sync(),s.desk.sync()]);await s.desk.sync();assert.equal(s.sends,1);assert.equal((await s.desk.list())[0].result.bookingCode,'canonical-1');});
test('lost response retains immutable operation id, retry waits and recovers',async()=>{const s=setup();await prepare(s);await s.desk.enqueue(payload,prices);s.fail=Object.assign(new Error('network'),{code:'functions/unavailable'});await s.desk.sync();const first=(await s.desk.list())[0];assert.equal(first.status,'pending');await s.desk.sync();assert.equal(s.sends,1);s.fail=null;s.clock=100000;await s.desk.sync();assert.equal((await s.desk.list())[0].payload.idempotencyKey,payload.idempotencyKey);assert.equal((await s.desk.list())[0].status,'confirmed');});
test('permission/shift/stock rejection stays visible, not retried automatically',async()=>{const s=setup();await prepare(s);await s.desk.enqueue(payload,prices);s.fail=Object.assign(new Error('shift closed'),{code:'functions/failed-precondition'});await s.desk.sync();await s.desk.sync();assert.equal(s.sends,1);assert.equal((await s.desk.list())[0].status,'conflict');assert.match((await s.desk.list())[0].error,/shift/);});
test('different account cannot list or synchronize another account pending sale',async()=>{const s=setup();await prepare(s);await s.desk.enqueue(payload,prices);s.owner='b';assert.equal((await s.desk.list()).length,0);await s.desk.sync();assert.equal(s.sends,0);});
test('expired preparation, missing context, invalid phone and unsupported tenders fail before enqueue',async()=>{const s=setup();await assert.rejects(s.desk.enqueue(payload,prices));await prepare(s);for(const bad of [{paymentMethod:'card'},{discountAmount:1},{redeemPoints:1},{paid:false},{customer:{firstName:'T',phone:'bad'}}])await assert.rejects(s.desk.enqueue({...payload,...bad},prices));s.clock=100000000;await assert.rejects(s.desk.enqueue(payload,prices));assert.equal((await s.desk.list()).length,0);});
test('storage quota failure cannot become a successful offline sale',async()=>{const s=setup();await prepare(s);s.store.insertSale=async()=>{throw new Error('quota');};await assert.rejects(s.desk.enqueue(payload,prices),/quota/);assert.equal((await s.desk.list()).length,0);});
class HttpsError extends Error {constructor(code,message){super(message);this.code=code;}}
const protocol=offlinePosProtocol({HttpsError});const wire={...payload,offline:{version:1,shiftId:'shift-1',dateKey:'2026-10-24',total:100,prices}};
const check={items:prices,total:100,activeShift:{ref:{id:'shift-1'},snapshot:{data:()=>({status:'OPEN'})}},dateKey:'2026-10-24'};
test('server rejects changed totals, item price, date or original shift',()=>{const parsed=protocol.parse(wire);protocol.check(parsed,check);for(const bad of [{total:99},{items:[{...prices[0],unitPrice:99}]},{dateKey:'2026-10-25'},{activeShift:null}])assert.throws(()=>protocol.check(parsed,{...check,...bad}),{code:'failed-precondition'});});
test('server retry fingerprint binds entire payload, is key-order independent, and rejects mismatched retry',()=>{const parsed=protocol.parse(wire);protocol.match(parsed,{offlineFingerprint:parsed.fingerprint});assert.throws(()=>protocol.match(parsed,{offlineFingerprint:'other'}));assert.equal(protocol.parse({...wire,customer:{phone:payload.customer.phone,firstName:'Test'}}).fingerprint,parsed.fingerprint);assert.notEqual(protocol.parse({...wire,customer:{...payload.customer,firstName:'Other'}}).fingerprint,parsed.fingerprint);});
test('server enforces cash-only full settlement and bypasses offline checks for existing online flow',()=>{assert.equal(protocol.parse(payload),null);assert.throws(()=>protocol.parse({...wire,paymentMethod:'card'}));assert.throws(()=>protocol.parse({...wire,redeemCashback:1}));});

test('readiness expires and clearing a known closed shift invalidates the old offline preparation',async()=>{const s=setup();assert.equal((await s.desk.readiness('talkha')).ready,false);await prepare(s);assert.equal((await s.desk.readiness('talkha')).ready,true);await s.desk.context({branchId:'talkha',shift:null,dateKey:'2026-10-24'});assert.equal((await s.desk.readiness('talkha')).ready,false);await assert.rejects(s.desk.enqueue(payload,prices));await prepare(s);s.clock=100000000;assert.equal((await s.desk.readiness('talkha')).ready,false);});

test('manual synchronization can bypass transport backoff without changing the operation id',async()=>{const s=setup();await prepare(s);await s.desk.enqueue(payload,prices);s.fail=Object.assign(new Error('network'),{code:'functions/unavailable'});await s.desk.sync();s.fail=null;await s.desk.sync({force:true});assert.equal(s.sends,2);const sale=(await s.desk.list())[0];assert.equal(sale.status,'confirmed');assert.equal(sale.payload.idempotencyKey,payload.idempotencyKey);});
test('known closed shift can be invalidated with unavailable shell assets without deleting an existing pending sale',async()=>{const s=setup();await prepare(s);await s.desk.enqueue(payload,prices);const desk=createOfflinePos({store:s.store,identity:()=> 'a',invoke:()=>{throw Error('unexpected');},online:()=>true,ready:async()=>false,now:()=>1000});await desk.context({branchId:'talkha',shift:null,dateKey:'2026-10-24'});assert.equal((await desk.readiness('talkha')).ready,false);assert.equal((await desk.list()).length,1);assert.equal((await desk.list())[0].status,'pending');await assert.rejects(desk.enqueue({...payload,idempotencyKey:'another-sale-id-0000001'},prices));});

test('session change keeps a queued sale pending under its original account',async()=>{
  const s=setup();
  await prepare(s);
  await s.desk.enqueue(payload,prices);
  s.fail=Object.assign(new Error('account changed'),{code:'functions/session-changed'});
  await s.desk.sync();
  const sale=(await s.desk.list())[0];
  assert.equal(sale.status,'pending');
  assert.equal(sale.attempts,0);
  s.fail=null;
  await s.desk.sync();
  assert.equal((await s.desk.list())[0].status,'confirmed');
});
