import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source=fs.readFileSync(new URL('../src/admin.js',import.meta.url),'utf8');
function actual(name){
 const match=source.match(new RegExp('(?:async )?function '+name+'\\([^]*?\\n\\}'));
 assert.ok(match,`missing ${name}`);
 return match[0];
}
function button(){return{disabled:false,innerHTML:'تعيين',attrs:{},dataset:{},setAttribute(k,v){this.attrs[k]=v;},getAttribute(k){return this.attrs[k]??null;},removeAttribute(k){delete this.attrs[k];}};}
function fixture(reschedule){
 const item={id:'booking-1',staffId:'old-worker',staffNameAr:'العامل السابق',bookingDate:'2026-12-07',bookingTime:'13:30',orderRevision:4};
 const dialog={dataset:{bookingId:item.id},open:true,close(){this.open=false;}};
 const events=[];
 const context=vm.createContext({
  state:{dashboard:{bookings:[item]}},
  assignmentSuggestions:new Map([['old','cached']]),
  crypto:{randomUUID:()=> 'retry-key'},
  rescheduleBooking:async payload=>{events.push(['request',payload]);return reschedule(payload);},
  $:selector=>selector==='#bookingAssignmentDialog'?dialog:null,
  renderBookings:()=>events.push(['render']),
  toast:(...args)=>events.push(['toast',...args]),
  withButtonBusy:async(button,task)=>{if(button.disabled)return;button.disabled=true;button.setAttribute('aria-busy','true');try{return await task();}finally{button.disabled=false;button.removeAttribute('aria-busy');}}
 });
 vm.runInContext(actual('assignBookingToWorker'),context);
 return{context,item,dialog,events};
}

test('successful worker transfer persists the server result, closes dialog and restores pending control',async()=>{
 const f=fixture(async payload=>({workerId:payload.staffId,workerNameAr:'عامل جديد',items:[{serviceId:'svc-1'}],workerIds:['new-worker'],orderRevision:5}));
 const control=button();
 await f.context.assignBookingToWorker('booking-1','new-worker',control);
 assert.equal(f.events[0][0],'request');
 assert.equal(f.events[0][1].requestId,'retry-key');
 assert.equal(f.item.staffId,'new-worker');
 assert.equal(f.item.staffNameAr,'عامل جديد');
 assert.equal(f.item.orderRevision,5);
 assert.equal(f.dialog.open,false);
 assert.equal(f.context.assignmentSuggestions.size,0);
 assert.equal(control.disabled,false);
 assert.equal(control.attrs['aria-busy'],undefined);
 assert.ok(f.events.some(event=>event[0]==='render'));
 assert.ok(f.events.some(event=>event[0]==='toast'&&String(event[1]).includes('عامل جديد')));
});

test('failed worker transfer preserves assignment and leaves dialog available for retry',async()=>{
 const f=fixture(async()=>{throw Error('synthetic assignment failure');});
 const control=button();
 await f.context.assignBookingToWorker('booking-1','new-worker',control);
 assert.equal(f.item.staffId,'old-worker');
 assert.equal(f.item.staffNameAr,'العامل السابق');
 assert.equal(f.dialog.open,true);
 assert.equal(control.disabled,false);
 assert.equal(control.attrs['aria-busy'],undefined);
 assert.ok(f.events.some(event=>event[0]==='toast'&&event[2]===true));
});

test('assignment dialog renderer uses branch-scoped readiness and concise non-wrapping loading copy',()=>{
 const renderer=source.slice(source.indexOf('function renderBookingAssignmentControls('),source.indexOf('\nfunction openBookingAssignmentDialog('));
 assert.match(renderer,/state\.attendance\.branchId===item\.branchId/);
 assert.match(renderer,/بيانات التواجد غير جاهزة؛ التعيين متوقف لحين التحقق/);
 assert.doesNotMatch(renderer,/جاري تحميل بيانات التواجد/);
 assert.match(source,/openAssignment\)openBookingAssignmentDialog/);
});

test('spinner-only assignment feedback exposes one accessible pending control and always restores it',async()=>{
 const match=source.match(/async function withButtonBusy\([^]*?\n\}/);assert.ok(match);
 const context=vm.createContext({});vm.runInContext(match[0],context);
 const control=button();control.attrs['aria-label']='اقتراح عامل متاح';
 let release;const pending=new Promise(resolve=>release=resolve);
 const running=context.withButtonBusy(control,()=>pending,{spinnerOnly:true,loadingLabel:'جارٍ التحقق من التواجد'});
 assert.equal(control.innerHTML,'');assert.equal(control.disabled,true);assert.equal(control.attrs['aria-busy'],'true');assert.equal(control.attrs['aria-label'],'جارٍ التحقق من التواجد');
 release();await running;
 assert.equal(control.innerHTML,'تعيين');assert.equal(control.disabled,false);assert.equal(control.attrs['aria-busy'],undefined);assert.equal(control.attrs['aria-label'],'اقتراح عامل متاح');
 await assert.rejects(context.withButtonBusy(control,async()=>{throw Error('temporary failure');},{spinnerOnly:true,loadingLabel:'جارٍ التحويل'}),/temporary failure/);
 assert.equal(control.innerHTML,'تعيين');assert.equal(control.disabled,false);assert.equal(control.attrs['aria-busy'],undefined);assert.equal(control.attrs['aria-label'],'اقتراح عامل متاح');
});