import test from 'node:test';
import assert from 'node:assert/strict';
import {buildCalendarTimeline,groupCalendarBookings} from '../src/booking-workspace-layout.js';
import {mountBookingWorkspace} from '../src/booking-workspace.js';

test('schedule uses Cairo wall-clock minutes, configured hours and nonoverlapping hit targets',()=>{
 const roster=[{id:'w',nameAr:'Worker',branchIds:['talkha'],shiftStart:'10:00',shiftEnd:'19:00',workDays:[3]}];
 const branches=[{id:'talkha',openingTime:'09:00',closingTime:'20:00'}];
 for(const date of ['2026-01-14','2026-07-15']){
  const base={bookingDate:date,branchId:'talkha',staffId:'w'};
  const output=buildCalendarTimeline([{...base,id:'a',bookingTime:'10:10',duration:5},{...base,id:'b',bookingTime:'10:15',duration:15},{...base,id:'c',bookingTime:'11:30',duration:30},{...base,id:'d'}],roster,branches,date,'talkha','all');
  assert.equal(output.start,600);
  assert.equal(output.end,1140);
  assert.equal(output.columns[0].off,false);
  assert.deepEqual(output.columns[0].items.map(x=>[x.start,x.duration,x.track]),[[610,5,0],[615,15,1],[690,30,0]]);
  assert.equal(output.unscheduled[0].id,'d');
 }
 assert.equal(buildCalendarTimeline([],roster,branches,'2026-01-15','talkha','all').columns[0].off,true);
});

function fixture(){
 const fields=new Map(),events=new Map(),pending=[],loads=[];
 const values={calendarSearch:'',calendarBranchFilter:'talkha',calendarStaffFilter:'all',calendarDate:'2026-07-15',calendarView:'day'};
 function get(selector){
  if(!fields.has(selector))fields.set(selector,{
   value:values[selector.slice(1)]||'',innerHTML:'',textContent:'',options:[{value:'all'},{value:'w'}],
   addEventListener(event,fn){events.set(selector+':'+event,fn);},
   querySelectorAll(){return [];},querySelector(){return null;},contains(){return true;},replaceChildren(){this.innerHTML='';},classList:{add(){}}
  });
  return fields.get(selector);
 }
 let context='manager1';
 const old=globalThis.document;globalThis.document={querySelector:get};
 const workspace=mountBookingWorkspace({getContext:()=>context,getPage:payload=>new Promise(resolve=>pending.push({payload,resolve})),
  loadCalendar:async()=>loads.push([get('#calendarBranchFilter').value,get('#calendarDate').value]),
  renderCalendar(){},formatDate:String,formatTime:String,escapeHtml:String,money:String,branchLabel:String,statusLabel:String,paymentLabel:String,cairoDateKey:()=> '2026-07-15'});
 const click=(selector,match,dataset={})=>events.get(selector+':click')({target:{closest:key=>key===match?{dataset}:null}});
 return {workspace,get,pending,loads,click,events,changeContext(value){context=value;workspace.checkContext();},restore(){globalThis.document=old;}};
}
const tick=async()=>new Promise(resolve=>setImmediate(resolve));

test('history is lazy, paginated, scope-bound and opens the actual appointment date',async()=>{
 const f=fixture(),row={id:'id-old',bookingDate:'2025-01-21',bookingTime:'12:00',staffId:'w',branchId:'talkha',status:'completed'};
 try{
  f.workspace.setMode('history');
  assert.equal(f.pending.length,0);
  f.get('#calendarSearch').value='Name';
  f.get('#bookingWorkspaceSearch').onclick();
  f.get('#bookingWorkspaceSearch').onclick();
  await tick();
  assert.equal(f.pending.length,1);
  assert.deepEqual(f.pending[0].payload,{branchId:'talkha',staffId:'all',source:'booking',search:'Name',take:25});
  f.pending[0].resolve({items:[row],hasMore:true,nextCursor:'cursor1'});
  await tick();
  assert.equal(f.workspace.find(row.id),row);
  void f.click('#bookingWorkspaceHistory','[data-workspace-next]');
  await tick();
  assert.equal(f.pending[1].payload.cursor,'cursor1');
  f.pending[1].resolve({items:[row],hasMore:false});
  await tick();
  await f.click('#bookingWorkspaceHistory','[data-workspace-original]',{workspaceOriginal:row.id});
  assert.deepEqual(f.loads,[['talkha','2025-01-21']]);
  assert.equal(f.get('#calendarStaffFilter').value,'w');
  f.get('#calendarSearch').value='Late';
  f.get('#bookingWorkspaceSearch').onclick();
  await tick();
  f.changeContext('manager2');
  f.pending[2].resolve({items:[row],hasMore:false});
  await tick();
  assert.equal(f.workspace.find(row.id),undefined);
 }finally{f.restore();}
});

for(const count of [10,20,30,50])test(`${count} workers and 500 bookings: compact group view is lazy and complete`,()=>{
 const f=fixture();
 try{
  const staff=Array.from({length:count},(_,i)=>({id:'staff'+i,nameAr:'Worker '+i,branchIds:['talkha']}));
  const rows=Array.from({length:500},(_,i)=>({id:'r'+i,bookingDate:'2026-07-15',branchId:'talkha',staffId:'staff'+i%(count-1),bookingTime:i%2?'10:00':'09:00',status:i%2?'pending':'completed'}));
  const data={from:'2026-07-15',staff,schedule:[]};
  const cards=[];
  const card=(row,mobile)=>{assert.equal(mobile,true);cards.push(row.id);return `<button data-calendar-booking="${row.id}">${row.status}</button>`;};
  assert.equal(f.workspace.render(rows,data,card,false),true);
  const calendar=f.get('#bookingCalendar');
  assert.equal((calendar.innerHTML.match(/data-compact-worker="/g)||[]).length,count-1);
  assert.doesNotMatch(calendar.innerHTML,/booking-timeline-worker/);
  assert.equal(cards.length,0);
  const groups=groupCalendarBookings(rows,staff);
  assert.equal(new Set(groups.flatMap(group=>group.rows.map(row=>row.id))).size,500);
  assert.equal(groups.flatMap(group=>group.rows).length,500);
  const content={innerHTML:'',firstChild:null,replaceChildren(){this.innerHTML='';}};
  const details={dataset:{compactWorker:'0'},open:true,matches:()=>true,querySelector:()=>content};
  f.events.get('#bookingCalendar:toggle')({target:details});
  assert.deepEqual(cards,groups[0].rows.slice(0,24).map(row=>row.id));
  const more={closest:()=>details,remove(){this.removed=true;},insertAdjacentHTML(where,markup){assert.equal(where,'beforebegin');content.innerHTML+=markup;}};
  while(cards.length<groups[0].rows.length)f.events.get('#bookingCalendar:click')({target:{closest:()=>more}});
  assert.deepEqual(cards,groups[0].rows.map(row=>row.id));
  details.open=false;
  f.events.get('#bookingCalendar:toggle')({target:details});
  assert.equal(content.innerHTML,'');
  assert.deepEqual(f.loads,[]);
  assert.equal(f.pending.length,0);
 }finally{f.restore();}
});
