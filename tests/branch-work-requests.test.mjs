import test from 'node:test';
import assert from 'node:assert/strict';
import {branchRequestHandlers} from '../functions/src/branch-requests.js';
import {memoryStore,fakeTimestamp} from './helpers/memory-store.mjs';
class HttpError extends Error {constructor(code,message){super(message);this.code=code}}
function setup(){
 const store=memoryStore({'branches/talkha':{active:true},'branches/mashaya':{active:true},'bookings/own':{branchId:'talkha'},'bookings/foreign':{branchId:'mashaya'}});
 const handlers=branchRequestHandlers({...store,FieldValue:{serverTimestamp:()=>fakeTimestamp(100)},HttpsError:HttpError,
  requireLiveStaff:async r=>{if(r.auth.token.active===false)throw new HttpError('permission-denied')},
  requirePermission:(r,p)=>{if(r.auth.token.role!=='admin'&&!r.auth.token.permissions.includes(p))throw new HttpError('permission-denied')},
  requireBranchAccess:(r,b)=>{if(!r.auth.token.branchIds.includes(b))throw new HttpError('permission-denied')}
 });
 const request=(data={},role='cashier',overrides={})=>({auth:{uid:role,token:{role,permissions:['pos','bookings'],branchIds:['talkha'],...overrides}},data:{branchId:'talkha',...data}});
 const submit=(data={},role)=>handlers.submit(request({type:'SUPPLY',title:'نقص مناشف',details:'طلب تشغيل تجريبي',idempotencyKey:'branch-request-unique-key-001',...data},role));
 return {...store,handlers,request,submit};
}
test('branch requests are idempotent and never post money, inventory or booking writes',async()=>{const t=setup();const first=await t.submit(),second=await t.submit();assert.equal(first.id,second.id);assert.equal(second.idempotent,true);assert.equal(t.writes.filter(w=>w.path.startsWith('branchWorkRequests/')).length,1);assert.ok(t.writes.every(w=>/^(branchWorkRequests|activityLogs)\//.test(w.path)));await assert.rejects(t.submit({title:'نقص آخر'}),{code:'already-exists'})});
test('customer requests require an actual booking in the selected branch',async()=>{const t=setup();await assert.rejects(t.submit({type:'REFUND',bookingId:'foreign'}),{code:'permission-denied'});await assert.rejects(t.submit({type:'RESCHEDULE',bookingId:'missing'}),{code:'permission-denied'});const first=await t.submit({type:'CANCELLATION',bookingId:'own'});assert.equal(t.rows.get('branchWorkRequests/'+first.id).group,'customer');assert.deepEqual(t.rows.get('bookings/own'),{branchId:'talkha'})});
test('roles, live status, permissions and branch scope fail closed',async()=>{for(const role of ['worker','media']){const t=setup();await assert.rejects(t.submit({},role),{code:'permission-denied'})}for(const role of ['cashier','manager'])for(const overrides of [{active:false},{permissions:[]},{branchIds:['mashaya']}]){const t=setup();await assert.rejects(t.handlers.submit(t.request({type:'SUPPLY'},role,overrides)),{code:'permission-denied'})}});
test('branch manager submits an operating request only within the granted branch',async()=>{const t=setup();const result=await t.submit({},'manager');assert.equal(t.rows.get('branchWorkRequests/'+result.id).branchId,'talkha')});
test('a cashier cannot approve or resolve their own request',async()=>{const t=setup(),created=await t.submit();await assert.rejects(t.handlers.update(t.request({id:created.id,status:'RESOLVED',expectedVersion:1,resolution:'تمت المتابعة'})),{code:'permission-denied'});assert.equal(t.rows.get('branchWorkRequests/'+created.id).status,'NEW')});
test('admin follow-up is versioned, auditable, terminal and does not execute the financial request',async()=>{const t=setup(),created=await t.submit({type:'REFUND',bookingId:'own'});const payload={id:created.id,status:'IN_PROGRESS',expectedVersion:1,resolution:'جارٍ مراجعة العملية'};await t.handlers.update(t.request(payload,'admin'));await assert.rejects(t.handlers.update(t.request(payload,'admin')),{code:'aborted'});await t.handlers.update(t.request({...payload,status:'RESOLVED',expectedVersion:2,resolution:'متابعة الاختبار فقط'},'admin'));await assert.rejects(t.handlers.update(t.request({...payload,expectedVersion:3},'admin')),{code:'failed-precondition'});assert.deepEqual(t.rows.get('bookings/own'),{branchId:'talkha'});assert.ok(t.writes.every(w=>/^(branchWorkRequests|activityLogs)\//.test(w.path)))});
test('request projection and pagination do not leak internal fields or another branch',async()=>{const t=setup();for(let i=0;i<47;i++)t.rows.set('branchWorkRequests/r'+String(i).padStart(3,'0'),{branchId:'talkha',group:'needs',type:'SUPPLY',title:'طلب',details:'تفاصيل',status:'NEW',version:1,createdBy:'cashier',createdAt:fakeTimestamp(200+i),salary:999999,fingerprint:'PRIVATE_SENTINEL'});t.rows.set('branchWorkRequests/foreign',{branchId:'mashaya',group:'needs',createdAt:fakeTimestamp(999)});const first=await t.handlers.list(t.request({group:'needs'})),second=await t.handlers.list(t.request({group:'needs',cursor:first.nextCursor})),third=await t.handlers.list(t.request({group:'needs',cursor:second.nextCursor}));assert.deepEqual([first.items.length,second.items.length,third.items.length],[20,20,7]);assert.equal(new Set([...first.items,...second.items,...third.items].map(r=>r.id)).size,47);assert.ok(!JSON.stringify(first).includes('PRIVATE_SENTINEL'));assert.ok(first.items.every(r=>r.branchId==='talkha'));await assert.rejects(t.handlers.list(t.request({group:'needs',cursor:'foreign'})),{code:'permission-denied'})});
test('parallel retries create one request, and malformed payloads never write',async()=>{const t=setup(),results=await Promise.all([t.submit(),t.submit()]);assert.equal(results[0].id,results[1].id);for(const data of [{type:'PAYROLL'},{title:''},{idempotencyKey:'short'},{branchId:'all'}]){const x=setup();await assert.rejects(x.submit(data),{code:'invalid-argument'});assert.equal(x.writes.length,0)}});

test('the next day still shows a pending fault and the resolved item stays in branch history',async()=>{
 const t=setup();
 const created=await t.submit({type:'EQUIPMENT',details:'عطل مستمر في الجهاز'},'manager');
 const document=t.rows.get('branchWorkRequests/'+created.id);
 document.createdAt=fakeTimestamp(Date.now()/1000-86400);
 const list=()=>t.handlers.list(t.request({group:'needs'},'manager'));
 assert.equal((await list()).items[0].status,'NEW');
 const update=t.request({id:created.id,status:'RESOLVED',expectedVersion:1,resolution:'تم الإصلاح'},'admin');
 await t.handlers.update(update);
 await assert.rejects(t.handlers.update(update),{code:'aborted'});
 const row=(await list()).items[0];
 assert.equal(row.status,'RESOLVED');
 assert.equal(row.details,'عطل مستمر في الجهاز');
 assert.equal(row.createdBy,'manager');
 assert.deepEqual((await t.handlers.list(t.request({group:'needs',branchId:'mashaya'},'manager',{branchIds:['mashaya']}))).items,[]);
 assert.ok(t.writes.some(write=>write.value.action==='branch-request-update'&&write.value.actorUid==='admin'));
});

test('open listing bypasses recent resolved history for each permitted role', async () => {
 const t = setup();
 for (let i=0; i<27; i++) t.rows.set('branchWorkRequests/done'+i,{branchId:'talkha',group:'needs',status:'RESOLVED',createdAt:fakeTimestamp(300+i)});
 t.rows.set('branchWorkRequests/old',{branchId:'talkha',group:'needs',status:'IN_PROGRESS',createdAt:fakeTimestamp(10)});
 t.rows.set('branchWorkRequests/other',{branchId:'mashaya',group:'needs',status:'NEW',createdAt:fakeTimestamp(10)});
 t.rows.set('branchWorkRequests/complaint',{branchId:'talkha',group:'customer',status:'NEW',createdAt:fakeTimestamp(10)});
 for (const role of ['admin','manager','cashier']) {
  const page = await t.handlers.list(t.request({group:'needs',status:'open'},role));
  assert.equal(page.status,'open');
  assert.deepEqual(page.items.map(row=>row.id),['old']);
  assert.equal(page.nextCursor,null);
  await assert.rejects(t.handlers.list(t.request({group:'needs',status:'open',branchId:'mashaya'},role)),{code:'permission-denied'});
 }
 for (const overrides of [{active:false},{permissions:[]}])
  await assert.rejects(t.handlers.list(t.request({group:'needs',status:'open'},'manager',overrides)),{code:'permission-denied'});
 await assert.rejects(t.handlers.list(t.request({group:'customer',status:'open'})),{code:'invalid-argument'});
 const history = await t.handlers.list(t.request({group:'needs'}));
 assert.equal(history.status,undefined);
 assert.equal(history.items.length,20);
 assert.ok(history.items.every(row=>row.status==='RESOLVED'));
 assert.equal(t.writes.length,0);
});

test('open pages merge both statuses without repeats even when the cursor is resolved', async () => {
 const t = setup();
 const ids = Array.from({length:47},(_,i)=>'req'+String(i).padStart(3,'0'));
 for (const [i,id] of [...ids].reverse().entries()) t.rows.set('branchWorkRequests/'+id,{
  branchId:'talkha',group:'needs',status:i%2?'NEW':'IN_PROGRESS',createdAt:fakeTimestamp(i),version:1
 });
 const list = cursor => t.handlers.list(t.request({group:'needs',status:'open',cursor},'manager'));
 const first = await list();
 assert.deepEqual(first.items.map(row=>row.id),ids.slice(0,20));
 await t.handlers.update(t.request({id:first.nextCursor,expectedVersion:1,status:'RESOLVED',resolution:'Done'},'admin'));
 const second = await list(first.nextCursor);
 const third = await list(second.nextCursor);
 assert.deepEqual([...second.items,...third.items].map(row=>row.id),ids.slice(20));
 assert.equal(third.nextCursor,null);
 assert.ok(!(await list()).items.some(row=>row.id===first.nextCursor));
 assert.equal(t.rows.get('branchWorkRequests/'+first.nextCursor).status,'RESOLVED');
 t.rows.set('branchWorkRequests/foreign',{branchId:'mashaya',group:'needs',status:'NEW'});
 await assert.rejects(list('foreign'),{code:'permission-denied'});
});
