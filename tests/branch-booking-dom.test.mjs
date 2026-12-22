import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {setTimeout as delay} from 'node:timers/promises';
import {connectedDom} from './helpers/connected-dom.mjs';

const source = await readFile(new URL('../src/branch-booking.js', import.meta.url), 'utf8');
const futureDate = offset => new Intl.DateTimeFormat('sv-SE', {timeZone:'Africa/Cairo', dateStyle:'short'}).format(new Date(Date.now()+offset*86400000));
async function until(condition) {
 for(let i=0;i<100;i++){
  if(condition())return;
  await delay(10);
 }
 assert.fail('Booking UI did not reach the expected state');
}

async function mount(branchId) {
 const html=source.match(/dialog.innerHTML=`([\s\S]*?)`;/)[1];
 const {document,Option}=connectedDom('<main id="adminApp"><dialog>'+html+'</dialog></main>');
 const dialog=document.querySelector('dialog'), form=dialog.querySelector('form'), createElement=document.createElement;
 document.createElement=tag=>tag==='dialog'?dialog:createElement(tag);
 form.reset=()=>{};
 form.reportValidity=()=>true;
 const old={document:globalThis.document,Option:globalThis.Option};
 Object.assign(globalThis,{document,Option});
 const calls=[],created=[],pending=[];
 globalThis.__branchFixture={
  catalog(payload){
   calls.push(['catalog',payload]);
   if(payload.collection==='staff')return {items:[{id:'worker1',nameAr:'Worker 1'},{id:'worker2',nameAr:'Worker 2'}]};
   return {items:Array.from({length:11},(_,i)=>({id:'service'+(i+1),nameAr:'Service '+(i+1),price:100,duration:30}))};
  },
  slots(payload){
   calls.push(['slots',payload]);
   return new Promise((resolve,reject)=>pending.push({payload,resolve,reject}));
  },
  async create(payload){
   calls.push(['create',payload]);
   await delay(0);
   return {bookingCode:'booking-created',date:payload.bookingDate,branchId:payload.branchId};
  }
 };
 const api=`export const getBranchBookingCatalog=p=>globalThis.__branchFixture.catalog(p);
 export const getBranchBookingSlots=p=>globalThis.__branchFixture.slots(p);
 export const findCustomerByPhone=async()=>({customer:null});
 export const createBranchBooking=p=>globalThis.__branchFixture.create(p);`;
 const code=source.replace("'./admin-api.js'",JSON.stringify('data:text/javascript;base64,'+Buffer.from(api).toString('base64'))).replace("import './branch-booking.css';",'');
 const {mountBranchBooking}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
 const view=mountBranchBooking({getContext:()=>({uid:'qa',role:branchId==='talkha'?'manager':'cashier',branchIds:['talkha','mashaya'],branchId,date:futureDate(2)}),onCreated:async result=>created.push(result)});
 await view.open();
 return {dialog,form,calls,created,pending,$:value=>dialog.querySelector(value),cleanup(){
  view.dispose();Object.assign(globalThis,old);delete globalThis.__branchFixture;
 }};
}

for(const branchId of ['talkha','mashaya'])test(`${branchId}: automatic availability, stale response protection, retry and one booking`,async()=>{
 const {dialog,form,calls,created,pending,$,cleanup}=await mount(branchId);
 try{
  const staff=$('[name=staffId]'),date=$('[name=bookingDate]'),grid=$('[data-slot-grid]'),save=$('[data-save]'),retry=$('[data-slot-retry]');
  assert.equal(dialog.open,true);
  assert.equal($('[data-catalog]').children.length,8);
  const catalogReads=calls.filter(([kind])=>kind==='catalog').length;
  $('[data-catalog-more]').onclick();
  assert.equal($('[data-catalog]').children.length,11);
  assert.equal(calls.filter(([kind])=>kind==='catalog').length,catalogReads);
  staff.value='worker1';staff.onchange();
  await delay(190);
  assert.equal(pending.length,0,'worker alone must not request slots');
  const first=$('[data-catalog] button');
  first.onclick();first.onclick();
  assert.equal($('[data-cart]').children.length,1);
  assert.equal(first.getAttribute('aria-pressed'),'true');
  assert.equal($('[data-footer-total]').textContent,Number(100).toLocaleString('ar-EG')+' ج.م');
  $('[data-cart] button').onclick();
  assert.equal($('[data-cart]').children.length,0);
  assert.equal(first.getAttribute('aria-pressed'),'false');
  assert.equal($('[data-footer-total]').textContent,'—');
  first.onclick();
  await until(()=>pending.length===1);
  assert.equal(grid.getAttribute('aria-busy'),'true');
  assert.equal(pending[0].payload.staffId,'worker1');
  staff.value='worker2';staff.onchange();
  await until(()=>pending.length===2);
  staff.onchange();
  pending[1].resolve({slots:['19:30'],duration:30});
  await until(()=>grid.children.length===1);
  pending[0].resolve({slots:['18:00'],duration:30});
  await delay(190);
  assert.equal(pending.length,2,'identical selection must not request slots again');
  assert.equal(grid.querySelector('[data-slot-value]').textContent,'\u0667:\u0663\u0660 \u0645');
  assert.equal(grid.querySelector('[data-slot-value]').getAttribute('aria-pressed'),'false');
  assert.equal(save.disabled,true,'never auto-select a slot');
  grid.querySelector('[data-slot-value]').onclick();
  assert.equal(grid.querySelector('[data-slot-value]').getAttribute('aria-pressed'),'true');
  assert.equal(save.disabled,false);
  date.value='';date.onchange();
  assert.equal(save.disabled,true);
  assert.equal(grid.children.length,0);
  await delay(190);
  assert.equal(pending.length,2,'blank date must not request slots');
  date.value=futureDate(3);date.onchange();
  await until(()=>pending.length===3);
  pending[2].resolve({slots:[],reason:'staff_not_present',duration:30});
  await until(()=>!retry.hidden);
  assert.match($('[data-slot-status]').textContent,/حضور/);
  assert.equal(save.disabled,true);
  retry.onclick();retry.onclick();
  await until(()=>pending.length===4);
  pending[3].reject(new Error('network'));
  await until(()=>!retry.hidden);
  assert.match($('[data-slot-status]').textContent,/تعذّر/);
  retry.onclick();
  await until(()=>pending.length===5);
  pending[4].resolve({slots:['20:00'],duration:30});
  await until(()=>grid.children.length===1);
  grid.querySelector('[data-slot-value]').onclick();
  $('[data-catalog]').children[1].onclick();
  assert.equal(save.disabled,true);
  await until(()=>pending.length===6);
  assert.equal(pending[5].payload.items.length,2);
  pending[5].resolve({slots:['20:30'],duration:60});
  await until(()=>grid.children.length===1);
  grid.querySelector('[data-slot-value]').onclick();
  const nextBranch=branchId==='talkha'?'mashaya':'talkha';
  const branch=$('[name=branchId]');
  branch.value=nextBranch;branch.onchange();
  assert.equal(save.disabled,true);
  assert.equal($('[data-cart]').children.length,0);
  await until(()=>$('[data-catalog]').children.length===8);
  await delay(190);
  assert.equal(pending.length,6,'changing branch clears the old cart before loading availability');
  staff.value='worker2';staff.onchange();
  $('[data-catalog]').children[0].onclick();
  $('[data-catalog]').children[1].onclick();
  await until(()=>pending.length===7);
  assert.equal(pending[6].payload.branchId,nextBranch);
  assert.equal(pending[6].payload.items.length,2);
  pending[6].resolve({slots:['20:30'],duration:60});
  await until(()=>grid.children.length===1);
  grid.querySelector('[data-slot-value]').onclick();
  form.reportValidity=()=>false;
  await form.onsubmit({preventDefault(){}});
  assert.equal(calls.filter(([kind])=>kind==='create').length,0);
  form.reportValidity=()=>true;
  await Promise.all([form.onsubmit({preventDefault(){}}),form.onsubmit({preventDefault(){}})]);
  const writes=calls.filter(([kind])=>kind==='create');
  assert.equal(writes.length,1);
  assert.equal(writes[0][1].branchId,nextBranch);
  assert.equal(writes[0][1].staffId,'worker2');
  assert.equal(writes[0][1].bookingTime,'20:30');
  assert.equal(created[0].bookingCode,'booking-created');
  assert.equal(dialog.open,false);
  console.log(`${branchId}: ${pending.length} availability requests, 1 create request`);
 }finally{cleanup();}
});

test('returning to a pending set of inputs does not issue another identical request',async()=>{
 const {pending,$,cleanup}=await mount('talkha');
 try{
  const staff=$('[name=staffId]'),grid=$('[data-slot-grid]');
  staff.value='worker1';staff.onchange();
  $('[data-catalog]').children[0].onclick();
  await until(()=>pending.length===1);
  staff.value='worker2';staff.onchange();
  await until(()=>pending.length===2);
  staff.value='worker1';staff.onchange();
  await delay(190);
  assert.equal(pending.length,2);
  pending[1].resolve({slots:['17:00'],duration:30});
  pending[0].resolve({slots:['18:00'],duration:30});
  await until(()=>grid.children.length===1);
  assert.equal(grid.querySelector('[data-slot-value]').textContent,'\u0666:\u0660\u0660 \u0645');
  assert.equal($('[data-save]').disabled,true);
  console.log('Revisiting an in-flight selection: 2 distinct requests, 0 duplicate requests');
 }finally{cleanup();}
});

for(const [season,month,utcHour] of [['winter','01','10'],['summer','07','09']]){
 test(`Cairo ${season}: accordion groups local times and submits the canonical slot`,async()=>{
  const {cairoAppointmentMillis}=await import('../functions/src/cairo-time.js');
  const bookingDate=new Date().getUTCFullYear()+1+'-'+month+'-15';
  assert.equal(new Date(cairoAppointmentMillis(bookingDate,'12:00')).toISOString(),bookingDate+'T'+utcHour+':00:00.000Z');
  const {form,pending,calls,$,cleanup}=await mount('talkha');
  try{
   const date=$('[name=bookingDate]');
   date.value=bookingDate;date.onchange();
   $('[data-catalog]').children[0].onclick();
   await until(()=>pending.length===1);
   pending[0].resolve({slots:['00:00','11:59','12:00','17:59','18:00','23:59'],duration:30});
   const root=$('[data-slot-grid]');
   await until(()=>root.children.length===3);
   const rows=root.children,buttons=rows.map(row=>row.querySelector('[data-period-toggle]'));
   const grids=rows.map(row=>row.querySelector('[data-period-slots]'));
   assert.deepEqual(rows.map(row=>row.getAttribute('data-slot-period')),['morning','afternoon','evening']);
   assert.deepEqual(buttons.map(button=>button.getAttribute('aria-expanded')),['true','false','false']);
   assert.ok(buttons.every(button=>button.textContent.includes('٢ موعد')));
   assert.deepEqual(grids.map(grid=>grid.children.map(slot=>slot.textContent)),[
    ['١٢:٠٠ ص','١١:٥٩ ص'],['١٢:٠٠ م','٥:٥٩ م'],['٦:٠٠ م','١١:٥٩ م']
   ]);
   assert.equal($('[data-save]').disabled,true);
   buttons[1].onclick();
   assert.deepEqual(grids.map(grid=>grid.hidden),[true,false,true]);
   const noon=grids[1].children[0];
   noon.onclick();
   assert.equal($('[data-selected-appointment]').textContent,'الموعد: ١٢:٠٠ م');
   buttons[2].onclick();
   buttons[2].onclick();
   assert.deepEqual(grids.map(grid=>grid.hidden),[true,true,true]);
   assert.equal(noon.getAttribute('aria-pressed'),'true');
   assert.equal($('[data-selected-appointment]').hidden,false);
   assert.equal(pending.length,1);
   await form.onsubmit({preventDefault(){}});
   const writes=calls.filter(([kind])=>kind==='create');
   assert.equal(writes.length,1);
   assert.equal(writes[0][1].bookingDate,bookingDate);
   assert.equal(writes[0][1].bookingTime,'12:00');
  }finally{cleanup();}
 });
}
