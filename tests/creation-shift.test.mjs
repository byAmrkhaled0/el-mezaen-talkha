import test from 'node:test';
import assert from 'node:assert/strict';
import {bookingPages, bookingCreationShiftKey} from '../functions/src/booking-pages.js';

class HttpError extends Error {
  constructor(code,message) { super(message); this.code=code; }
}
test('shift paging uses a single indexed field and isolates two shifts, branches and historical rows',async()=>{
  const row=(id,branch,shift,i,extra={})=>({id,data:()=>({
    branchId:branch,source:'pos',code:('MZ-'+id).toUpperCase(),paymentMethod:'card',staffId:'worker',phone:'01012345678',
    customerName:'Ahmed',creationShiftKey:shift&&bookingCreationShiftKey(branch,shift,Date.UTC(2026,10,27,23,59)+i*1000,'MZ-'+id),...extra,
  })});
  const docs=[
    ...Array.from({length:27},(_,i)=>row('prior-'+i,'talkha','previous',i)),
    ...Array.from({length:26},(_,i)=>row('actual-'+i,'talkha','current',i)),
    row('legacy','talkha',null,1),row('foreign','mashaya','current',1),
    row('filter','talkha','current',99,{customerName:'Other',staffId:'someone',paymentMethod:'cash'}),
  ];
  let reads=0;
  const make=(rows)=>({
    where(field,op,value){
      assert.equal(field,'creationShiftKey');
      return make(rows.filter(d=>d.data()[field]&&(op==='>='?d.data()[field]>=value:d.data()[field]<value)));
    },
    orderBy(field,direction){
      assert.deepEqual([field,direction],['creationShiftKey','desc']);
      return make(rows.toSorted((a,b)=>b.data()[field].localeCompare(a.data()[field])));
    },
    startAfter(key){return make(rows.filter(d=>d.data().creationShiftKey<key));},
    limit(limit){assert.ok(limit<=101);return make(rows.slice(0,limit));},
    async get(){reads++;return {docs:rows,size:rows.length};},
  });
  const read=bookingPages({db:{collection:()=>make(docs)},HttpsError:HttpError,cleanDoc:d=>({id:d.id,...d.data()}),normalizePhone:s=>s});
  const opts={transactionScope:'currentShift',take:25};
  const page=(o={},shift='current',branch='talkha')=>read({...opts,...o},[branch],{uid:'cashier'},shift);
  assert.equal((await page({},'new-empty')).items.length,0);
  const first=await page(), second=await page({skip:25,cursor:first.nextCursor});
  assert.equal(first.items.length,25);
  assert.equal(second.items.length,2);
  assert.equal(new Set([...first.items,...second.items].map(x=>x.id)).size,27);
  assert.ok(first.items.every(x=>x.branchId==='talkha'&&!x.id.startsWith('prior')));
  assert.equal((await page({},'current','mashaya')).items[0].id,'foreign');
  await assert.rejects(page({skip:25,cursor:first.nextCursor},'previous'),{code:'invalid-argument'});
  assert.equal((await page({search:'MZ-actual-0'})).items.length,1);
  assert.equal((await page({search:'Ahmed',staffId:'worker',paymentMethod:'cash'})).items.length,0);
  assert.equal((await page({search:'01012345678',paymentMethod:'card'})).items.length,25);
  assert.equal((await page({source:'booking'})).items.length,0);
  assert.ok(reads>0);
});
