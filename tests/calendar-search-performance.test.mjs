import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {formatBookingDate,formatBookingTime} from '../src/booking-management-display.js';

const source=fs.readFileSync(new URL('../src/admin.js',import.meta.url),'utf8');
const cut=(a,b)=>source.slice(source.indexOf(a),source.indexOf(b,source.indexOf(a)));
const block=cut('const calendarPhoneLayout =','\nfunction cashBranch()');
const dependencies=source.split('\n').filter(x=>x.startsWith('const money =')||x.startsWith('const escapeHtml =')||x.startsWith('const escapeAttr =')||x.startsWith('function branchLabel(')||x.startsWith('function statusLabel(')).join('\n');
const bindings=source.split('\n').filter(x=>x.startsWith('$("#calendarSearch")?.addEventListener')||x.startsWith('[$("#calendarStaffFilter")')||x.startsWith('$("#calendarMobileStatus")?.addEventListener')||x.startsWith('calendarPhoneLayout.addEventListener')).join('\n');
const make=n=>Array.from({length:n},(_,i)=>({id:'b'+i,code:'CODE'+i,customerName:'Customer '+i,phone:'010'+i,branchId:i%2?'mashaya':'talkha',staffId:i%2?'w2':'w1',paymentStatus:i%2?'paid':'unpaid',status:['pending','confirmed','arrived','completed','cancelled','no_show','rejected'][i%7],bookingDate:'2026-11-18',bookingTime:'13:00',serviceNamesAr:['خدمة'],total:100,orderRevision:3}));
function fixture({n=20,mobile=false,role='admin'}={}){
 const timers=new Map(),fields=new Map();let clock=0,seq=0,renders=0,fetches=0;
 const element=id=>{if(!fields.has(id)){const listeners=new Map();fields.set(id,{value:'all',tagName:'SELECT',innerHTML:'',classList:{toggle(){}},listeners,addEventListener(e,f){assert.ok(!listeners.has(e),'duplicate '+id+' '+e);listeners.set(e,f)},emit(e){listeners.get(e)?.({target:this})}})}return fields.get(id)};
 const media=element('media');media.matches=mobile;
 element('#calendarStaffFilter').options=[{value:'all'},{value:'w1'},{value:'w2'}];
 const state={user:{uid:'u1'},role,branchIds:['talkha','mashaya'],section:'calendar',permissions:new Set(role==='customer'?[]:['pos']),calendar:{bookings:make(n),staff:[{id:'w1',nameAr:'عامل 1'},{id:'w2',nameAr:'عامل 2'}]},loadedAt:{}};
 for(const [k,v] of Object.entries({calendarSearch:'',calendarDate:'2026-11-18',calendarView:'day'}))element('#'+k).value=v;
 const c={state,formatBookingDate,formatBookingTime,collectionRequestEpoch:0,calendarRequestVersion:0,matchMedia:()=>media,$:element,Intl,Date,Map,Set,
 document:{createElement(){return {textContent:'',get innerHTML(){return String(this.textContent).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')}}}},
 setTimeout(fn,ms){const id=++seq;timers.set(id,{at:clock+ms,fn});return id},clearTimeout:id=>timers.delete(id),
 getBookingCalendar:async()=>{fetches++;return {bookings:make(n),staff:[]}},cairoDateKey:()=> '2026-11-18',toast(){}};
 vm.createContext(c);vm.runInContext(dependencies+'\n'+block+'\nconst rawRenderCalendar=renderCalendar;renderCalendar=function(){recordRender();return rawRenderCalendar()};\n'+bindings+'\n'+cut('async function loadCalendar(','\nconst calendarPhoneLayout ='),c);
 c.recordRender=()=>renders++;
 const changeGuard=source.split('\n').find(x=>x.includes('["headerBranchFilter", "calendarBranchFilter", "calendarDate", "calendarView"].includes(event.target.id)'));
 vm.runInContext('function scopeChanged(event){'+changeGuard+'}',c);
 const advance=ms=>{const end=clock+ms;for(;;){const next=[...timers].filter(([,v])=>v.at<=end).sort((a,b)=>a[1].at-b[1].at)[0];if(!next)break;clock=next[1].at;timers.delete(next[0]);next[1].fn()}clock=end};
 const input=v=>{element('#calendarSearch').value=v;element('#calendarSearch').emit('input')};
 const ids=()=>[...element('#bookingCalendar').innerHTML.matchAll(/data-calendar-booking="([^"]+)"/g)].map(m=>m[1]);
 return {c,state,element,input,advance,ids,timers,media,render:()=>c.renderCalendar(),get renders(){return renders},get fetches(){return fetches},html:()=>element('#bookingCalendar').innerHTML};
}

for(const n of [0,20,100,500])for(const mobile of [false,true])test(`${n} bookings / ${mobile?'mobile':'desktop'}: ten events yield one correct render without mutating data`,()=>{
 const f=fixture({n,mobile}),before=JSON.stringify(f.state.calendar);for(const value of ['C','Cu','Cus','Cust','Custo','Custom','Custome','Customer','Customer ','Customer'])f.input(value);
 assert.equal(f.renders,0);assert.equal(f.timers.size,1);f.advance(149);assert.equal(f.renders,0);f.advance(1);assert.equal(f.renders,1);
 assert.equal(f.ids().length,n);assert.equal(new Set(f.ids()).size,n);assert.equal(JSON.stringify(f.state.calendar),before);assert.equal(f.fetches,0);assert.equal(f.timers.size,0);
});
test('debounce restarts from final event; slower typing remains responsive',()=>{
 const f=fixture();f.input('Customer 1');f.advance(140);f.input('Customer 19');f.advance(149);assert.equal(f.renders,0);f.advance(1);assert.deepEqual(f.ids(),['b19']);f.input('Customer 2');f.advance(150);assert.deepEqual(f.ids(),['b2']);assert.equal(f.renders,2);
});
test('clearing search is immediate and cancels pending work',()=>{const f=fixture();f.input('no match');f.input('');assert.equal(f.renders,1);assert.equal(f.ids().length,20);assert.equal(f.timers.size,0);f.advance(1000);assert.equal(f.renders,1)});
test('no matches returns existing empty state, then clearing restores every booking',()=>{const f=fixture();f.input('NOT FOUND');f.advance(150);assert.equal(f.ids().length,0);assert.match(f.html(),/booking-board-empty/);f.input('');assert.equal(f.ids().length,20)});
for(const id of ['calendarStaffFilter','calendarPaymentFilter','calendarMobileStatus'])test(`${id}: immediate filter render cancels search timer`,()=>{
 const f=fixture({mobile:id==='calendarMobileStatus'});f.input('Customer');f.element('#'+id).value=({calendarStaffFilter:'w1',calendarPaymentFilter:'unpaid',calendarMobileStatus:'confirmed'})[id];f.element('#'+id).emit('change');assert.equal(f.renders,1);assert.equal(f.timers.size,0);
 const expected=f.state.calendar.bookings.filter(b=>id==='calendarStaffFilter'?b.staffId==='w1':id==='calendarPaymentFilter'?b.paymentStatus==='unpaid':b.status==='confirmed').map(b=>b.id).sort();assert.deepEqual(f.ids().sort(),expected);f.advance(200);assert.equal(f.renders,1);
});
test('viewport change is immediate and preserves actions and booking IDs',()=>{const f=fixture();f.input('Customer');f.media.matches=true;f.media.emit('change');assert.equal(f.renders,1);assert.equal(f.ids().length,20);assert.match(f.html(),/data-booking-action="checkout"/);assert.match(f.html(),/data-booking-pos=/);assert.equal(f.timers.size,0)});
for(const change of ['user','epoch','section','role','permission','branches','headerBranchFilter','calendarBranchFilter','calendarDate','calendarView'])test(`pending callback rejects changed ${change} context`,()=>{
 const f=fixture();f.input('Customer');
 if(change==='user')f.state.user={uid:'other'};else if(change==='epoch')f.c.collectionRequestEpoch++;else if(change==='section')f.state.section='pos';else if(change==='role')f.state.role='worker';else if(change==='permission')f.state.permissions.clear();else if(change==='branches')f.state.branchIds=['mashaya'];else if(change==='request')f.c.calendarRequestVersion++;else f.element('#'+change).value=change==='calendarDate'?'2026-11-19':change==='calendarView'?'week':'mashaya';
 f.advance(150);assert.equal(f.renders,0);assert.equal(f.timers.size,0);assert.equal(f.fetches,0);
});
for(const role of ['admin','manager','cashier'])test(`${role}: scheduling preserves exact immediate-render markup and all action attributes`,()=>{
 const f=fixture({role,n:100});f.input('Customer 1');f.advance(150);const actual=f.html();f.render();assert.equal(f.html(),actual);assert.match(actual,/data-calendar-booking=/);assert.match(actual,/data-expected-revision="3"/);
});
test('booking/Push update renders current data immediately and does not render again from old search timer',()=>{const f=fixture();f.input('Customer');f.state.calendar.bookings[0].customerName='Updated';f.state.calendar.bookings[1].status='completed';f.render();assert.ok(!f.ids().includes('b0'));assert.match(f.html(),/data-booking-status="completed"/);assert.equal(f.timers.size,0);f.advance(200);assert.equal(f.renders,1)});
test('a slow or failed same-scope Push refresh must not swallow the pending local search',async()=>{
 const f=fixture();let reject;f.c.getBookingCalendar=()=>new Promise((_,r)=>{reject=r});f.input('Customer 19');const loading=f.c.loadCalendar(true);f.advance(150);
 const rendered=f.renders,ids=f.ids();reject(Error('Synthetic refresh failure'));await loading;
 assert.equal(rendered,1);assert.deepEqual(ids,['b19']);assert.equal(f.renders,1);
});
test('returned calendar data immediately renders latest search and cancels its pending timer',async()=>{const f=fixture();f.input('Customer 1');await f.c.loadCalendar();assert.equal(f.fetches,1);assert.equal(f.renders,1);assert.equal(f.timers.size,0);assert.deepEqual(f.ids().sort(),make(20).filter(b=>b.customerName.includes('Customer 1')).map(b=>b.id).sort());f.advance(200);assert.equal(f.renders,1)});
test('explicit lifecycle cancellation prevents away-and-back callback and allows new search',()=>{const f=fixture();f.input('Customer');f.c.cancelCalendarSearch();f.state.section='pos';f.state.section='calendar';f.advance(200);assert.equal(f.renders,0);f.input('Customer 19');f.advance(150);assert.deepEqual(f.ids(),['b19'])});
for(const id of ['headerBranchFilter','calendarBranchFilter','calendarDate','calendarView'])test(`${id}: actual delegated scope guard removes pending timer immediately`,()=>{const f=fixture();f.input('Customer');f.c.scopeChanged({target:{id}});assert.equal(f.timers.size,0);f.advance(200);assert.equal(f.renders,0)});
for(const view of ['day','week'])test(`${view}: existing calendar request boundaries and returned bookings stay unchanged`,async()=>{const f=fixture();let args;f.element('#calendarView').value=view;f.c.getBookingCalendar=async(...v)=>{args=v;return f.state.calendar};f.input('Customer');await f.c.loadCalendar();assert.deepEqual(args,['2026-11-18',view==='week'?'2026-11-24':'2026-11-18','all']);assert.equal(f.ids().length,20);assert.equal(f.renders,1);assert.equal(f.timers.size,0)});
test('unauthenticated and inactive sections never enqueue search work',()=>{const f=fixture();f.state.user=null;f.input('Customer');assert.equal(f.timers.size,0);f.state.user={uid:'u'};f.state.section='pos';f.input('Customer');assert.equal(f.timers.size,0)});
test('actual navigation/auth/render lifecycle owns cancellation; action delegation remains registered once',()=>{
 assert.match(cut('async function showSection(','\nlet campaignOptions'),/if \(state.section === "calendar" && id !== "calendar"\) cancelCalendarSearch\(\)/);
 assert.match(cut('function showWorkspaceHome(','\nasync function'),/if \(state.section === "calendar"\) cancelCalendarSearch\(\)/);
 assert.match(source,/async function bootstrapAdmin\(user\) \{\s*cancelCalendarSearch\(\)/);
 assert.equal(source.split('addEventListener("input", scheduleCalendarSearch)').length-1,1);
 assert.match(source,/closest\("\[data-calendar-booking\]"\)/);assert.match(source,/closest\("\[data-booking-action\]"\)/);assert.match(source,/closest\("\[data-booking-pos\]"\)/);
});
