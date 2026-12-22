// Test-only behavioral contracts. No Firebase initialization, network, or writes.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {createHash} from 'node:crypto';
import {bookingPresence,attendanceQueueId,appointmentDuration} from '../../functions/src/booking-readiness.js';
const backend=fs.readFileSync(new URL('../../functions/src/index.js',import.meta.url),'utf8').replace(/\r\n/g,'\n');
const admin=fs.readFileSync(new URL('../../src/admin.js',import.meta.url),'utf8').replace(/\r\n/g,'\n');
function fn(source,name){
 const match=new RegExp('(?:async )?function '+name+'\\(').exec(source);assert.ok(match,'Missing actual function '+name);
 const lineEnd=source.indexOf('\n',match.index),first=source.slice(match.index,lineEnd);
 return first.endsWith('}')?first:source.slice(match.index,source.indexOf('\n}',match.index)+2);
}
function handler(name){
 const start=backend.indexOf('export const '+name+' = onCall(');assert.ok(start>=0);
 const end=backend.indexOf('\n});',start);assert.ok(end>start);
 return backend.slice(start,end+4).replace('export const ','const ')+'\n'+name;
}
export async function verifyBookingEligibilityContract(){
 const now=Date.parse('2026-11-19T10:00:00Z'),today='2026-11-19',future='2026-11-20';
 for(const branch of ['talkha','mashaya']){
  const other=branch==='talkha'?'mashaya':'talkha';
  const staff=[{id:'present',userUid:'uid-present',active:true,branchIds:[branch],sortOrder:1},{id:'absent',userUid:'uid-absent',active:true,branchIds:[branch],sortOrder:2},{id:'inactive',userUid:'uid-inactive',active:false,branchIds:[branch]},{id:'unavailable',userUid:'uid-unavailable',active:true,available:false,branchIds:[branch]},{id:'foreign',userUid:'uid-foreign',active:true,branchIds:[other]}];
  const queue={uid:'uid-present',staffId:'present',branchId:branch,state:'ACTIVE',startedAt:now-3600000,dueAt:now+3600000};
  const snapshot=row=>({id:row?.id,exists:!!row,data:()=>row});
  const db={
   doc:path=>({path,get:async()=>snapshot(staff.find(s=>'staff/'+s.id===path))}),
   getAll:async(...refs)=>refs.map(ref=>({id:ref.path.split('/').at(-1),data:()=>ref.path.endsWith(attendanceQueueId(queue.uid))?queue:undefined})),
   collection(name){
    assert.equal(name,'staff');const conditions=[];let cap=Infinity;
    return {
     where(k,op,v){conditions.push([k,op,v]);return this},
     limit(n){cap=n;return this},
     async get(){return {docs:staff.filter(row=>conditions.every(([k,op,v])=>op==='=='?row[k]===v:row[k]?.includes(v))).slice(0,cap).map(snapshot)}}
    };
   }
  };
  const context={db,cleanDoc:s=>({...s.data(),id:s.id}),bookingPresence:(db,rows,branch,date)=>bookingPresence(db,rows,branch,date,now)};
  vm.createContext(context);vm.runInContext(fn(backend,'bookingCandidateLimit')+'\n'+fn(backend,'loadBookingCandidates'),context);
  const ids=async(id,date)=>(await context.loadBookingCandidates(branch,id,30,date)).map(row=>row.id);
  assert.deepEqual(Array.from(await ids('any',today)),['present']);
  assert.deepEqual(Array.from(await ids('any',future)),['present','absent']);
  assert.deepEqual(Array.from(await ids('absent',today)),[]);
  assert.deepEqual(Array.from(await ids('absent',future)),['absent']);
  for(const id of ['foreign','inactive','unavailable','missing'])assert.deepEqual(Array.from(await ids(id,future)),[]);
  queue.dueAt=now;assert.deepEqual(Array.from(await ids('present',today)),[]);queue.dueAt=now+3600000;
  queue.branchId=other;assert.deepEqual(Array.from(await ids('present',today)),[]);
  for(const date of [today,future])for(const staffId of ['any','present'])for(const name of ['getAvailableSlots','createBooking']){
   const seen=[],stop=new Error('fixture stops at candidate lookup; no transaction or writes');
   const holidayDb={doc:()=>({get:async()=>({exists:false})})};
   const ctx={onCall:(_,run)=>run,publicOptions:{},db:holidayDb,readBranch:async id=>({id}),sanitizeText:(v,n)=>String(v||'').trim().slice(0,n),isValidDateKey:()=>true,businessDateParts:(value)=>({dateKey:value?new Date(value).toISOString().slice(0,10):today}),normalizeBookingLines:x=>x,fetchPricedItems:async()=>[{id:'service-a',kind:'service',staffRequired:true,duration:30}],appointmentDuration,readSettings:async()=>({openingTime:'09:00',closingTime:'23:00'}),normalizePhone:x=>x,enforceBookingRateLimits:async()=>{},validateAppointment:()=>{},loadBookingCandidates:async(...args)=>{seen.push(args);throw stop}};
   const callback=vm.runInNewContext(handler(name),ctx);
   await assert.rejects(callback({data:{branchId:branch,bookingDate:date,bookingTime:'12:00',staffId,clientRequestId:'synthetic-request',customer:{firstName:'Synthetic',lastName:'Fixture',phone:'01000000000'},items:[{id:'service-a',kind:'service'}]}}),error=>error===stop);
   assert.deepEqual(Array.from(seen[0]),[branch,staffId,30,date],name+' must forward the actual selected booking date');assert.equal(seen.length,1);
  }
 }
}
export async function verifyCashierBranchContract(){
 for(const role of ['cashier','manager'])for(const branch of ['talkha','mashaya'])for(const type of ['daily','weekly','monthly']){
  const other=branch==='talkha'?'mashaya':'talkha',expected=role==='cashier'?branch:other,fields=new Map(),calls=[],shown=[];
  const $=id=>{if(!fields.has(id))fields.set(id,{value:({'#cashierReportType':type,'#cashierReportDate':'2026-11-19','#cashierReportMonth':'2026-11','#openShiftForm [name=branchId]':other})[id]||''});return fields.get(id)};
  const context={state:{role,branchIds:role==='cashier'?[branch]:[branch,other],user:{uid:'synthetic'},permissions:new Set(['pos'])},$,weekStart:()=> '2026-11-16',withButtonBusy:async(_,run)=>run(),setReportExport(){},toast(){assert.fail('Unexpected input rejection')},getBusinessReport:async payload=>{calls.push(payload);return {reports:[{branchId:expected}],missingBranches:[]}},showBusinessReports:reports=>shown.push(reports)};
  vm.createContext(context);vm.runInContext(fn(admin,'cashBranch')+'\n'+fn(admin,'loadCashierPeriodReport'),context);
  await context.loadCashierPeriodReport({});assert.equal(calls.length,1);assert.deepEqual({...calls[0]},{type,branchId:expected,periodKey:type==='daily'?'2026-11-19':type==='weekly'?'2026-11-16':'2026-11'});assert.equal(shown.length,1);assert.equal(shown[0][0].branchId,expected);
  for(const change of ['user','branch','date']){
   let resolve;shown.length=0;context.getBusinessReport=()=>new Promise(r=>resolve=r);
   const pending=context.loadCashierPeriodReport({});await Promise.resolve();
   if(change==='user')context.state.user={uid:'new-session'};
   if(change==='branch')context.state.branchIds=[other];
   if(change==='date')$('#cashierReportDate').value='2026-11-18';
   // Cashier branch mutation must invalidate; for admin/manager use the active selector.
   if(change==='branch'&&role!=='cashier')$('#openShiftForm [name=branchId]').value=branch;
   resolve({reports:[{branchId:expected}],missingBranches:[]});await pending;assert.equal(shown.length,0,'stale '+change+' report must not render');
   context.state.user={uid:'synthetic'};context.state.branchIds=role==='cashier'?[branch]:[branch,other];$('#cashierReportDate').value='2026-11-19';$('#openShiftForm [name=branchId]').value=other;
  }
 }
 for(const [role,permissions]of [['admin',['pos']],['worker',['pos']],['customer',['pos']],['media',['pos']],['guest',['pos']],['cashier',[]],['manager',[]]]){
  let calls=0;const context={state:{role,permissions:new Set(permissions)},getBusinessReport:()=>calls++,$:()=>({})};
  vm.createContext(context);vm.runInContext(fn(admin,'loadCashierPeriodReport'),context);await context.loadCashierPeriodReport({});assert.equal(calls,0,'unauthorized caller must not load cashier period report');
 }
}
export function assertApprovedAdminCssSequence(raw){
 const approved=Buffer.from('LnBvcy1jYXJ0LWxpbmU+YnV0dG9uW2RhdGEtcG9zLXJlbW92ZV17d2lkdGg6MzJweDtoZWlnaHQ6MzJweDtib3JkZXI6MDtib3JkZXItcmFkaXVzOjhweDtjb2xvcjojZmZmO2JhY2tncm91bmQ6dmFyKC0tZGFuZ2VyKX0NCiNhZG1pbkFwcCAjcG9zIC5wb3MtbGluZS1jb250cm9scywNCiNhZG1pbkFwcCAjY2FzaGllclBvc0RyYXdlciAucG9zLWxpbmUtY29udHJvbHMgew0KICAgIG1pbi1pbmxpbmUtc2l6ZTogMDsNCn0NCg0KI2FkbWluQXBwICNwb3MgLnBvcy1saW5lLWNvbnRyb2xzIGJ1dHRvbltkYXRhLXNlcnZpY2UtZHJhZnQtd29ya2VyXSwNCiNhZG1pbkFwcCAjY2FzaGllclBvc0RyYXdlciAucG9zLWxpbmUtY29udHJvbHMgYnV0dG9uW2RhdGEtc2VydmljZS1kcmFmdC13b3JrZXJdIHsNCiAgICBncmlkLWNvbHVtbjogMSAvIC0xOw0KICAgIGlubGluZS1zaXplOiAxMDAlOw0KICAgIG1pbi1pbmxpbmUtc2l6ZTogMDsNCiAgICBtYXgtaW5saW5lLXNpemU6IDEwMCU7DQogICAgbWluLWJsb2NrLXNpemU6IDQ0cHg7DQogICAgYmxvY2stc2l6ZTogYXV0bzsNCiAgICBwYWRkaW5nOiA4cHggMTBweDsNCiAgICBib3gtc2l6aW5nOiBib3JkZXItYm94Ow0KICAgIHdoaXRlLXNwYWNlOiBub3JtYWw7DQogICAgb3ZlcmZsb3ctd3JhcDogbm9ybWFsOw0KICAgIHdvcmQtYnJlYWs6IG5vcm1hbDsNCiAgICB0ZXh0LWFsaWduOiBjZW50ZXI7DQogICAganVzdGlmeS1jb250ZW50OiBjZW50ZXI7DQogICAgbGluZS1oZWlnaHQ6IDEuNDsNCn0=','base64');
 const legacyRule=Buffer.from('LnBvcy1jYXJ0LWxpbmUgYnV0dG9ue3dpZHRoOjMycHg7aGVpZ2h0OjMycHg7Ym9yZGVyOjA7Ym9yZGVyLXJhZGl1czo4cHg7Y29sb3I6I2ZmZjtiYWNrZ3JvdW5kOnZhcigtLWRhbmdlcil9','base64');
 raw=Buffer.from(raw);
 const patchOffset=raw.indexOf(approved);
 assert.ok(patchOffset>=0,'Exact approved P0 POS CSS patch required');
 assert.equal(raw.indexOf(approved,patchOffset+approved.length),-1,'P0 patch must be unique');
 raw=Buffer.concat([raw.subarray(0,patchOffset),legacyRule,raw.subarray(patchOffset+approved.length)]);

 raw=Buffer.from(raw);
 const faq=raw.subarray(-2788),beforeFaq=raw.subarray(0,-2788);
 assert.equal(createHash('sha256').update(faq).digest('hex'),'8789dc9a7ae98c24b93406dfa490a4dff47bb7eda043ef0eb5bfb70108a590f7','Exact approved FAQ suffix required at EOF');
 const pos=beforeFaq.subarray(-314),original=beforeFaq.subarray(0,-314);
 assert.equal(createHash('sha256').update(pos).digest('hex'),'bc998efc94ea56646d1fbd07f9d230c18c4f035e52ff50cd494febfc5a1f9fc1','Exact approved POS suffix required before FAQ');
 // Reconstruct only the owner-approved install button change.
 const marker=Buffer.from('@media(max-width:720px){.business-panels');
 const legacy=Buffer.from('@media(max-width:720px){#installAdmin{width:40px;padding:0;font-size:0}#installAdmin::after{content:"\u21e9";font-size:18px}.business-panels');
 const offset=original.indexOf(marker);
 assert.ok(offset>=0,'Approved install button change required');
 assert.equal(original.indexOf(marker,offset+marker.length),-1,'Approved marker must be unique');
 const historicalOriginal=Buffer.concat([original.subarray(0,offset),legacy,original.subarray(offset+marker.length)]);
 assert.equal(createHash('sha256').update(historicalOriginal).digest('hex'),'9bedcd52f2b659d55af63c256608f7192186ec18a67a81c9cc2d181c64a68363','Original locked CSS bytes must remain unchanged except approved install button change');
 return Buffer.concat([historicalOriginal,pos]);
}
export function verifyApprovedPosCssContract(){
 const css=assertApprovedAdminCssSequence(fs.readFileSync(new URL('../../src/admin.css',import.meta.url))).toString('utf8').replace(/\r\n/g,'\n').replaceAll('data-admin-layout="cashier"','data-admin-role="cashier"');
 const suffix='\n/* Creation-date control belongs only to the POS transaction toolbar. */\n.cashier-transactions-filter .transaction-created-date{display:grid;gap:4px;flex:1;min-width:150px;font-size:11px;color:#25313a}\n.cashier-transactions-filter .transaction-created-date input{width:100%;min-width:0;box-sizing:border-box}\n';
 assert.ok(css.endsWith(suffix),'Only the explicitly approved POS suffix can extend the locked CSS baseline');
 assert.equal(css.split(suffix).length,2,'Approved suffix must occur exactly once');
 assert.equal(createHash('sha256').update(css.slice(0,-suffix.length)).digest('hex'),'8675375d5ddc4305b4b4d085d75554de4dfc5964e89b2143e13feaf72442d808');
}
