import test from 'node:test';
import assert from 'node:assert/strict';
import {orderAdditionHandlers} from '../functions/src/order-additions.js';
import {fakeTimestamp,memoryStore} from './helpers/memory-store.mjs';

class HttpError extends Error {
  constructor(code,message) { super(message); this.code=code; }
}

test('existing addition handlers preserve branch authority, approval totals, rejection and retry semantics', async () => {
  const store=memoryStore({
    'branches/talkha':{active:true},
    'staff/staff-a':{userUid:'worker-a',branchIds:['talkha'],nameAr:'Worker'},
    'bookings/check-a':{source:'website',status:'confirmed',paymentStatus:'unpaid',branchId:'talkha',staffId:'staff-a',
      bookingDate:'2026-11-27',subtotal:100,total:100,items:[{id:'existing',qty:1,lineTotal:100,workerId:'staff-a'}]},
  });
  const queries=[];
  const handlers=orderAdditionHandlers({...store,FieldValue:{serverTimestamp:()=>fakeTimestamp(100)},HttpsError:HttpError,
    requireLiveStaff:async()=>{},requireRole:r=>r.auth.token.role,requirePermission:()=>{},linkedStaffId:async()=>'staff-a',
    requireBranchAccess(r,branch){if(!r.auth.token.branches.includes(branch))throw new HttpError('permission-denied');},
    catalog:async(data,branch)=>{queries.push([data.search,data.take,branch]);return {items:[{id:'extra'}]};},
    rateLimit:async()=>{},cleanDoc:doc=>({id:doc.id,...doc.data()}),today:()=>'2026-11-27',
    priceCatalog:async items=>items.map(item=>({...item,nameAr:'Extra',unitPrice:30,lineTotal:item.qty*30,staffRequired:true})),
  });
  const request=(role,data,branch='talkha')=>({auth:{uid:role==='worker'?'worker-a':'cashier-a',token:{role,branches:[branch]}},data});
  const worker=data=>request('worker',data);
  const cashier=data=>request('cashier',data);
  await handlers.list(worker({branchId:'talkha',view:'catalog',search:'Extra'}));
  assert.deepEqual(queries,[['Extra',25,'talkha']]);
  assert.equal((await handlers.list(worker({branchId:'talkha',view:'orders',bookingId:'check-a'}))).items[0].id,'check-a');
  const submit=idempotencyKey=>handlers.submit(worker({bookingId:'check-a',items:[{id:'extra',kind:'service',qty:1}],idempotencyKey}));
  const created=await submit('request-000000000001');
  assert.equal((await submit('request-000000000001')).idempotent,true);
  assert.equal((await handlers.list(cashier({branchId:'talkha'}))).items[0].quotedTotal,30);
  assert.equal(store.rows.get('bookings/check-a').total,100);
  const approval={requestId:created.id,action:'APPROVE'};
  await assert.rejects(handlers.decide(worker(approval)),{code:'permission-denied'});
  await assert.rejects(handlers.decide(request('cashier',approval,'mashaya')),{code:'permission-denied'});
  await handlers.decide(cashier(approval));
  assert.equal((await handlers.decide(cashier(approval))).idempotent,true);
  assert.equal(store.rows.get('bookings/check-a').total,130);
  assert.equal(store.rows.get('bookings/check-a').items.length,2);
  const second=await submit('request-000000000002');
  await handlers.decide(cashier({requestId:second.id,action:'REJECT'}));
  assert.equal(store.rows.get('bookings/check-a').total,130);
  const feedback=await handlers.list(worker({branchId:'talkha'}));
  assert.deepEqual(new Set(feedback.items.map(item=>item.status)),new Set(['APPROVED','REJECTED']));
  assert.ok(store.writes.every(write=>!write.path.startsWith('revenueLedger/')&&!write.path.startsWith('cashMovements/')));
});
