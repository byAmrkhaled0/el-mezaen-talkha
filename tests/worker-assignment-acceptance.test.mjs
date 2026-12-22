import test from 'node:test';
import assert from 'node:assert/strict';
import { assignedWorkerIds, assignmentRevision, currentWorkerNotificationStatus, createWorkerAssignmentAcceptance } from '../functions/src/worker-assignment-acceptance.js';
import { renderWorkerNotificationIndicators } from '../src/worker-notification-status.js';

function setup(booking) {
  const rows = new Map([['bookings/order-1', structuredClone(booking)],['staff/w1',{active:true,userUid:'uid-w1',branchIds:['talkha']}],['staff/w2',{active:true,userUid:'uid-w2',branchIds:['talkha']}]]); let stamps = 0;
  const db = { doc: path => ({ path }), async runTransaction(fn) { const tx = { get: async ref => ({ exists: rows.has(ref.path), data: () => rows.get(ref.path) }), update(ref, patch) { const row = rows.get(ref.path); for (const [key, value] of Object.entries(patch)) { const [group, staffId] = key.split('.'); row[group] ||= {}; row[group][staffId] = value; } } }; return fn(tx); } };
  const denied = (code, text) => Object.assign(new Error(text), { code });
  const handler = createWorkerAssignmentAcceptance({ db, FieldValue: { serverTimestamp: () => ({ stamp: ++stamps }) }, HttpsError: class extends Error { constructor(code, message) { super(message); this.code = code; } }, requireLiveStaff: async () => {}, requireRole: (request, roles) => { if (!roles.includes(request.auth?.token?.role)) throw denied('permission-denied', 'role'); }, linkedStaffId: async request => request.auth.token.staffId, requireBranchAccess: (request, branch) => { if (!request.auth.token.branchIds.includes(branch)) throw denied('permission-denied', 'branch'); } });
  return { handler, rows, stamps: () => stamps };
}
const request=(staffId='w1',branchIds=['talkha'])=>({auth:{uid:'uid-'+staffId,token:{role:'worker',staffId,branchIds}} ,data:{bookingId:'order-1'}});

test('only a currently assigned worker in the booking branch can accept; acceptance does not change booking service or payment state', async()=>{
  const f=setup({branchId:'talkha',status:'confirmed',paymentStatus:'unpaid',staffId:'w1',workerIds:['w1','w2'],orderRevision:3});
  await assert.rejects(f.handler(request('outsider')), {code:'permission-denied'});
  await assert.rejects(f.handler(request('w1',['mashaya'])), {code:'permission-denied'});
  const result=await f.handler(request('w1'));assert.equal(result.accepted,true);assert.equal(result.assignmentRevision,3);assert.equal(f.rows.get('bookings/order-1').status,'confirmed');assert.equal(f.rows.get('bookings/order-1').paymentStatus,'unpaid');assert.ok(f.rows.get('bookings/order-1').workerAssignmentAcceptances.w1.acceptedAt);
});

test('acceptance is idempotent and another assigned worker has an independent acceptance', async()=>{
  const f=setup({branchId:'talkha',status:'confirmed',staffId:'w1',workerIds:['w1','w2'],orderRevision:1});
  const first=await f.handler(request('w1')),retry=await f.handler(request('w1')),second=await f.handler(request('w2'));
  assert.equal(first.idempotent,false);assert.equal(retry.idempotent,true);assert.equal(second.idempotent,false);assert.equal(f.stamps(),2);assert.ok(f.rows.get('bookings/order-1').workerAssignmentAcceptances.w2.acceptedAt);
});

test('reassignment revision invalidates prior acceptance and terminal bookings cannot be accepted', async()=>{
  const f=setup({branchId:'talkha',status:'confirmed',staffId:'w1',workerIds:['w1'],orderRevision:1});
  await f.handler(request('w1'));f.rows.get('bookings/order-1').orderRevision=2;
  const again=await f.handler(request('w1'));assert.equal(again.assignmentRevision,2);assert.equal(again.idempotent,false);
  f.rows.get('bookings/order-1').status='cancelled';await assert.rejects(f.handler(request('w1')),{code:'failed-precondition'});
  assert.deepEqual(assignedWorkerIds({items:[{workerId:'w1'},{workerId:'w2'}],staffId:'none'}),['w1','w2']);
  assert.equal(currentWorkerNotificationStatus({orderRevision:2,workerAssignmentAcceptances:{w1:{assignmentRevision:1,acceptedAt:{}}}},'w1'),'UNSENT');
  assert.equal(assignmentRevision({orderRevision:2}),2);
});

test('notification states distinguish send, confirmed receipt, explicit acceptance and unassigned workers',()=>{
  const base={id:'order-1',branchId:'talkha',workerIds:['w1','w2'],orderRevision:4};
  const render=booking=>renderWorkerNotificationIndicators(booking,{canNotify:true});
  assert.match(render(base),/class="worker-notification-indicators" role="group" aria-label="حالة إشعارات العاملين"/);
  assert.match(render(base),/is-unsent/);
  assert.match(render({...base,workerNotificationStatus:{w1:{status:'PENDING_DELIVERY',assignmentRevision:4},w2:{status:'FAILED',assignmentRevision:4}}}),/is-pending_delivery/);
  assert.match(render({...base,workerNotificationStatus:{w1:{status:'ACKNOWLEDGED',assignmentRevision:4},w2:{status:'FAILED',assignmentRevision:4}}}),/is-acknowledged/);
  assert.match(render({...base,workerAssignmentAcceptances:{w2:{acceptedAt:{},assignmentRevision:4}}}),/is-accepted/);
  assert.equal((render({...base,workerAssignmentAcceptances:{w2:{acceptedAt:{},assignmentRevision:4}}}).match(/data-notify-worker=/g)||[]).length,1);
  assert.match(render({branchId:'talkha'}),/is-na/);
  assert.doesNotMatch(render({...base,orderRevision:5,workerNotificationStatus:{w1:{status:'ACKNOWLEDGED',assignmentRevision:4}}}),/is-acknowledged/);
});
