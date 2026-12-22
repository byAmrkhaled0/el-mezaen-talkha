import test,{after} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRequire} from 'node:module';
import {connectedDom} from './helpers/connected-dom.mjs';
import {mountTransactionPages} from '../src/cashier-transaction-pages.js';
import {transactionCreatedDate,transactionDayBounds,compareTransactionText} from '../functions/src/transaction-created-date.js';
import {addDays} from '../functions/src/reporting.js';
assert.equal(process.env.GCLOUD_PROJECT,'demo-el-mezaen-gate');
assert.equal(process.env.FIRESTORE_EMULATOR_HOST,'127.0.0.1:18087');
assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST,'127.0.0.1:19097');
const require=createRequire(new URL('../functions/package.json',import.meta.url));
const h=await import('../functions/src/index.js');
const {getFirestore,Timestamp,Query}=require('firebase-admin/firestore');
const auth=require('firebase-admin/auth').getAuth(),db=getFirestore(),today=transactionCreatedDate();
const actors={},fixtures=new Map(),evidence=[],boundaries=[20,100,500,1000],html=fs.readFileSync(new URL('../admin/index.html',import.meta.url),'utf8');
let metric;
const originalGet=Query.prototype.get;
Query.prototype.get=async function(...args){const snapshot=await originalGet.apply(this,args);if(metric&&this._queryOptions.collectionId==='bookings'){metric.queryPages++;metric.documentResults+=snapshot.size;}return snapshot;};
after(()=>{Query.prototype.get=originalGet;if(process.env.POS_DATE_EVIDENCE)fs.writeFileSync(process.env.POS_DATE_EVIDENCE,JSON.stringify(evidence,null,2));});
const call=(actor,branchId,data={})=>h.getAdminCollection.run({auth:actor,data:{collection:'bookings',branchId,take:25,...data},rawRequest:{ip:'127.0.0.1',headers:{}}});
async function identity(role,branch){
 const uid='created-date-'+role+'-'+(branch||'all'),email=uid+'@example.test',password='SyntheticLocal123!';const claims={role,branchIds:branch?[branch]:['talkha','mashaya']};
 await auth.createUser({uid,email,password});await auth.setCustomUserClaims(uid,claims);await db.doc('users/'+uid).set({...claims,active:true});
 const response=await fetch('http://127.0.0.1:19097/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo-key',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password,returnSecureToken:true})});assert.equal(response.status,200);return {uid,token:await auth.verifyIdToken((await response.json()).idToken)};
}
async function write(entries){for(let offset=0;offset<entries.length;offset+=400){const batch=db.batch();for(const [path,row]of entries.slice(offset,offset+400))batch.set(db.doc(path),row);await batch.commit();}}
const financialPaths=['cashShiftState/talkha','cashShifts/created-date-sentinel','revenueLedger/created-date-sentinel','payrollPayments/created-date-sentinel','businessReports/created-date-sentinel'];
const readFinancial=async()=>JSON.stringify((await db.getAll(...financialPaths.map(path=>db.doc(path)))).map(doc=>doc.data()));
let financialBefore;
test('seed synthetic fixtures and verified emulator identities only',async()=>{
 actors.admin=await identity('admin');
 for(const branch of ['talkha','mashaya']){
  actors['manager-'+branch]=await identity('manager',branch);actors['cashier-'+branch]=await identity('cashier',branch);
  for(const [index,n]of boundaries.entries()){
   const date=addDays(today,-index*3),{start,end}=transactionDayBounds(date),rows=[];
   for(let i=0;i<n;i++){
    const id=`created-date-${branch}-${n}-${String(i).padStart(5,'0')}`,time=i===n-1?end-1:start+Math.floor(((i*37)%n)*86400000/n),source=i%3?'pos':['website','admin','manual','branch'][Math.floor(i/3)%4];
    rows.push({id,branchId:branch,createdAt:Timestamp.fromMillis(time),bookingDate:addDays(date,i%2?4:-4),customerName:i%7<5?'Same Customer':'Other Customer',code:(source==='pos'?'POS-':'MZ-')+branch.toUpperCase()+'-'+n+'-'+i,receiptNumber:'receipt-'+id,phone:'0101234'+String(i%11).padStart(4,'0'),staffId:i%5<3?'worker-a':i%5===3?'worker-b':'none',workerIds:['worker-a','worker-b'],staffNameAr:'عامل اصطناعي',source,paymentMethod:i%4<2?'cash':'card',status:'completed',paymentStatus:'paid',total:100,items:[{kind:'service',nameAr:'خدمة اصطناعية',workerId:'worker-a',qty:1,unitPrice:100}]});
   }
   await write(rows.map(({id,...data})=>['bookings/'+id,data]));
   await write([['bookings/outside-before-'+branch+'-'+n,{...rows[0],id:undefined,createdAt:Timestamp.fromMillis(start-1)}],['bookings/outside-end-'+branch+'-'+n,{...rows[0],id:undefined,createdAt:Timestamp.fromMillis(end)}]].map(([path,data])=>[path,Object.fromEntries(Object.entries(data).filter(([,v])=>v!==undefined))]));
   fixtures.set(branch+'-'+n,{date,rows});
  }
 }
 for(const path of financialPaths)await db.doc(path).set({sentinel:true,value:1234});financialBefore=await readFinancial();
});
for(const branch of ['talkha','mashaya'])for(const n of boundaries)test(`${branch} ${n}: complete server pagination and exact creation-date boundaries`,async()=>{
 const fixture=fixtures.get(branch+'-'+n),rows=[];let cursor,skip=0;const m={branch,n,scenario:'dated-pagination',apiCalls:0,queryPages:0,documentResults:0,jsonBytes:0};metric=m;const begin=performance.now();
 try{do{const response=await call(actors.admin,branch,{createdDate:fixture.date,cursor,skip});m.apiCalls++;m.jsonBytes+=Buffer.byteLength(JSON.stringify(response));assert.ok(response.items.length<=25);rows.push(...response.items);cursor=response.nextCursor;skip+=25;}while(cursor);}finally{metric=null;}
 m.elapsedMs=performance.now()-begin;assert.equal(rows.length,n);assert.equal(new Set(rows.map(row=>row.id)).size,n);assert.deepEqual(new Set(rows.map(row=>row.id)),new Set(fixture.rows.map(row=>row.id)));assert.ok(rows.every(row=>transactionCreatedDate(row.createdAt)===fixture.date));assert.equal(m.documentResults,n+Math.ceil(n/25)-1);evidence.push(m);
});
for(const n of boundaries)for(const combined of [false,true])test(`actual controller and handler: ${n} complete ${combined?'combined':'name-only'} search, stable old name/ID order`,async()=>{
 const fixture=fixtures.get('talkha-'+n),{document}=connectedDom(html),saved=globalThis.document;globalThis.document=document;
 const received=[],m={n,scenario:combined?'name-combined':'name-only',apiCalls:0,queryPages:0,documentResults:0,jsonBytes:0};const $=id=>document.querySelector('#'+id);metric=m;
 try{
  const ui=mountTransactionPages({getPage:async options=>{m.apiCalls++;const response=await call(actors.admin,'talkha',options);m.jsonBytes+=Buffer.byteLength(JSON.stringify(response));return response;},getBranch:()=> 'talkha',getSession:()=>actors.admin.uid,offline:()=>false,onRows:rows=>received.push(rows),money:String,dateTime:String,paymentMethod:String,paymentLabel:String});
  $('cashierTransactionDate').value=fixture.date;$('cashierTransactionSearch').value='Same';
  if(combined){$('cashierTransactionType').value='pos';$('cashierTransactionPayment').value='cash';$('cashierTransactionStaff').value='worker-a';}
  const begin=performance.now();await ui.load();m.elapsedMs=performance.now()-begin;
  const expected=fixture.rows.filter(row=>row.customerName.startsWith('Same')&&(!combined||row.source==='pos'&&row.paymentMethod==='cash'&&row.staffId==='worker-a')).sort((a,b)=>compareTransactionText(a.customerName,b.customerName)||compareTransactionText(a.id,b.id));
  const all=[...(received.at(-1)||[])],initialCalls=m.apiCalls;
  while(!$('cashierTransactionsNext').disabled){await ui.load('next');all.push(...received.at(-1));}
  assert.deepEqual(all.map(row=>row.id),expected.map(row=>row.id));assert.equal(new Set(all.map(row=>row.id)).size,expected.length);assert.equal(m.apiCalls,initialCalls,'local presentation reuses completed server pages');m.matches=all.length;m.pageNavigationAdditionalCalls=m.apiCalls-initialCalls;evidence.push(m);
 }finally{metric=null;globalThis.document=saved;}
});
for(const branch of ['talkha','mashaya'])for(const role of ['admin','manager','cashier'])test(`${role} ${branch}: exact code/phone matching and retained worker/type/payment filters`,async()=>{
 const actor=actors[role==='admin'?'admin':role+'-'+branch],fixture=fixtures.get(branch+'-100'),target=fixture.rows[13];
 const code=await call(actor,branch,{createdDate:fixture.date,search:target.code.toLowerCase()});assert.deepEqual(code.items.map(row=>row.id),[target.id]);
 const phone=await call(actor,branch,{createdDate:fixture.date,search:'+20'+target.phone.slice(1),staffId:target.staffId,paymentMethod:target.paymentMethod,source:target.source==='pos'?'pos':'booking'});
 const expected=fixture.rows.filter(row=>row.phone===target.phone&&row.staffId===target.staffId&&row.paymentMethod===target.paymentMethod&&(target.source==='pos'?row.source==='pos':row.source!=='pos'));
 assert.deepEqual(new Set(phone.items.map(row=>row.id)),new Set(expected.map(row=>row.id)));
});
test('new cursors reject other user, date, branch, filters and live authorization scope',async()=>{
 const date=fixtures.get('talkha-1000').date,first=await call(actors.admin,'talkha',{createdDate:date});assert.ok(first.nextCursor);
 for(const [actor,branch,change]of [[actors.admin,'talkha',{createdDate:today}],[actors.admin,'mashaya',{}],[actors['manager-talkha'],'talkha',{}],[actors.admin,'talkha',{staffId:'worker-a'}],[actors.admin,'talkha',{paymentMethod:'card'}]])await assert.rejects(call(actor,branch,{createdDate:date,cursor:first.nextCursor,skip:25,...change}),error=>error.code==='invalid-argument');
 const manager=actors['manager-talkha'];await auth.setCustomUserClaims(manager.uid,{role:'manager',branchIds:['talkha'],permissions:['bookings']});await assert.rejects(call(manager,'talkha',{createdDate:date}),error=>error.code==='permission-denied');await auth.setCustomUserClaims(manager.uid,{role:'manager',branchIds:['talkha']});
});
test('branch isolation and anonymous denial remain server enforced',async()=>{
 for(const role of ['manager','cashier'])for(const branch of ['talkha','mashaya'])await assert.rejects(call(actors[role+'-'+branch],branch==='talkha'?'mashaya':'talkha',{createdDate:today}),error=>error.code==='permission-denied');
 await assert.rejects(call(null,'talkha',{createdDate:today}),error=>['permission-denied','unauthenticated'].includes(error.code));
});
test('invalid dates, direct dated name query and oversized dated pages fail safely; old requests still work',async()=>{
 for(const value of ['',null,{},'2026-02-30','2026-13-01'])await assert.rejects(call(actors.admin,'talkha',{createdDate:value}),error=>error.code==='invalid-argument');
 await assert.rejects(call(actors.admin,'talkha',{createdDate:today,search:'Same'}),error=>error.code==='invalid-argument');
 await assert.rejects(call(actors.admin,'talkha',{createdDate:today,take:100}),error=>error.code==='invalid-argument');
 const old=await call(actors.admin,'talkha',{search:'Same'});assert.equal(old.items.length,25);assert.equal(old.createdDate,undefined);
 const empty=await call(actors.admin,'talkha',{createdDate:'2020-01-01'});assert.deepEqual(empty.items,[]);assert.equal(empty.nextCursor,null);
});
test('creation day stays independent from appointment, execution and payment day',async()=>{
 const createdDate='2026-01-17',at=transactionDayBounds(createdDate).start+3600000;
 await db.doc('bookings/creation-semantics').set({branchId:'talkha',createdAt:Timestamp.fromMillis(at),bookingDate:'2026-01-18',paidAt:Timestamp.fromMillis(at+86400000),serviceProgress:{'worker-a':{finishedAt:Timestamp.fromMillis(at+86400000)}},source:'website',staffId:'worker-a',customerName:'Synthetic',total:100});
 const original=(await db.doc('bookings/creation-semantics').get()).data();
 assert.ok((await call(actors.admin,'talkha',{createdDate,staffId:'worker-a'})).items.some(row=>row.id==='creation-semantics'));
 assert.ok(!(await call(actors.admin,'talkha',{createdDate:'2026-01-18',staffId:'worker-a'})).items.some(row=>row.id==='creation-semantics'));
 assert.deepEqual((await db.doc('bookings/creation-semantics').get()).data(),original);
});
test('winter, summer, DST gap and fallback use exact SDK timestamp boundaries',async()=>{
 for(const date of ['2026-01-15','2026-07-15','2026-04-24','2026-10-29']){
  const {start,end}=transactionDayBounds(date),prefix='dst-'+date;
  await write([['before',start-1],['first',start],['last',end-1],['after',end]].map(([id,time])=>['bookings/'+prefix+'-'+id,{branchId:'talkha',createdAt:Timestamp.fromMillis(time),customerName:'DST',source:'pos'}]));
  const page=await call(actors.admin,'talkha',{createdDate:date});assert.deepEqual(new Set(page.items.map(row=>row.id)),new Set([prefix+'-first',prefix+'-last']));
 }
});
test('all list operations preserve cash, shifts, ledger, payroll and reports byte-for-byte',async()=>{assert.equal(await readFinancial(),financialBefore);});
test('old native name order and new complete-date search match exactly even for equal names',async()=>{
 const legacy=[];let cursor,skip=0;
 do{const page=await call(actors.admin,'talkha',{search:'Same',cursor,skip});legacy.push(...page.items);cursor=page.nextCursor;skip+=25;}while(cursor);
 for(const n of boundaries){const fixture=fixtures.get('talkha-'+n),expected=fixture.rows.filter(row=>row.customerName.startsWith('Same')).sort((a,b)=>compareTransactionText(a.customerName,b.customerName)||compareTransactionText(a.id,b.id));assert.deepEqual(legacy.filter(row=>transactionCreatedDate(row.createdAt)===fixture.date).map(row=>row.id),expected.map(row=>row.id));}
});
