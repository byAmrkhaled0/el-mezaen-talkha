import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';

const projectId='demo-el-mezaen-local';
assert.equal(process.env.GCLOUD_PROJECT,projectId,'Refuse catalog test unless the isolated demo project is explicit');
assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST,'127.0.0.1:9099','Refuse non-loopback Auth');
assert.equal(process.env.FIRESTORE_EMULATOR_HOST,'127.0.0.1:8080','Refuse non-loopback Firestore');
const require=createRequire(new URL('../functions/package.json',import.meta.url));
const {initializeApp}=require('firebase-admin/app');
const {getFirestore}=require('firebase-admin/firestore');
const app=initializeApp({projectId},`pos-catalog-test-${randomUUID()}`);
const db=getFirestore(app);
const fnBase='http://127.0.0.1:5001/demo-el-mezaen-local/europe-west1/';
const authBase='http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/';
const password='LocalReview-2026!';
const latencies=[];
const {posCatalogPages}=await import('../functions/src/pos-catalog-pages.js');
const {offerAtBranch}=await import('../functions/src/marketing.js');
class TestHttpsError extends Error{constructor(code,message){super(message);this.code=code;}}
function instrumentDb(source,stats){
 const wrap=query=>({
  where:(...args)=>wrap(query.where(...args)),orderBy:(...args)=>wrap(query.orderBy(...args)),
  startAfter:(...args)=>wrap(query.startAfter(...args)),limit:(...args)=>wrap(query.limit(...args)),
  async get(){const started=performance.now();const snapshot=await query.get();stats.queries++;stats.documents+=snapshot.size;stats.queryMs+=performance.now()-started;return snapshot;}
 });
 return {collection:name=>wrap(source.collection(name))};
}

async function login(email){
 const response=await fetch(`${authBase}accounts:signInWithPassword?key=demo-local-key`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email,password,returnSecureToken:true})});
 assert.equal(response.status,200,'Synthetic Emulator staff login must succeed');
 return (await response.json()).idToken;
}
async function page(token,data){
 const started=performance.now();
 const response=await fetch(`${fnBase}getAdminCollection`,{method:'POST',headers:{'content-type':'application/json',authorization:`Bearer ${token}`},body:JSON.stringify({data:{collection:'posCatalog',...data}})});
 latencies.push(performance.now()-started);
 const body=await response.json();
 assert.equal(response.status,200,body.error?.status||'Catalog callable must succeed');
 assert.ok(!body.error,'Catalog callable must not return an error');
 return body.result||body.data;
}
async function readSection(token,branchId,section,extra={}){
 let cursor=null;const rows=[];
 for(let attempt=0;attempt<40;attempt++){
  const result=await page(token,{branchId,section,take:50,...extra,...(cursor?{cursor}:{})});
  rows.push(...result.items);
  assert.equal(Boolean(result.nextCursor),Boolean(result.hasMore),'Continuation flag must match the cursor');
  cursor=result.nextCursor;
  if(!cursor)return rows;
 }
 assert.fail('Catalog did not terminate within the bounded test traversal');
}

test('POS catalog pagination over the real Auth, Functions and Firestore Emulators',async t=>{
 const prefix=`!qa-pos-${randomUUID().replaceAll('-','')}`;
 const refs=[];const expected=new Map();
 try{
  for(const branchId of ['talkha','mashaya']){
   const categoryId=`${prefix}-${branchId}`;
   const batch=db.batch();
   for(let i=0;i<8;i++)batch.set(db.collection('services').doc(`${prefix}-${branchId}-s${String(i).padStart(2,'0')}`),{nameAr:`inactive ${i}`,active:false,branchIds:[branchId],categoryId,price:10,type:'service'}),refs.push(db.collection('services').doc(`${prefix}-${branchId}-s${String(i).padStart(2,'0')}`));
   const sparseIds=[];
   for(let i=8;i<11;i++){const id=`${prefix}-${branchId}-s${String(i).padStart(2,'0')}`;sparseIds.push(id);const ref=db.collection('services').doc(id);refs.push(ref);batch.set(ref,{nameAr:`eligible ${i}`,active:true,branchIds:[branchId],categoryId,price:25,type:'service'});}
   const serviceProductId=`${prefix}-${branchId}-product-service`,packageId=`${prefix}-${branchId}-package`,offerId=`${prefix}-${branchId}-offer`,inventoryId=`${prefix}-${branchId}-inventory`,drinkId=`${prefix}-${branchId}-drink`;
   const productService=db.collection('services').doc(serviceProductId),pack=db.collection('packages').doc(packageId),offer=db.collection('offers').doc(offerId),inventory=db.collection('inventoryItems').doc(inventoryId),drink=db.collection('drinks').doc(drinkId);
   refs.push(productService,pack,offer,inventory,drink);
   batch.set(productService,{nameAr:`${prefix} product service`,active:true,branchIds:[branchId],categoryId,price:41,type:'product'});
   batch.set(pack,{nameAr:`${prefix} package`,active:true,status:'active',branchIds:[branchId],price:72});
   batch.set(offer,{nameAr:`${prefix} offer`,active:true,status:'active',branchIds:[branchId],newPrice:19,startAt:new Date(Date.now()-60000),endAt:new Date(Date.now()+3600000)});
   batch.set(inventory,{nameAr:`${prefix} inventory`,active:true,branchId,category:'product',sellingPrice:16,stockQty:4});
   batch.set(drink,{nameAr:`${prefix} drink`,active:true,branchId,price:9});
   await batch.commit();
   expected.set(branchId,{categoryId,sparseIds,serviceProductId,packageId,offerId,inventoryId,drinkId});
  }

  for(const [branchId,email] of [['talkha','wagih.local@example.test'],['mashaya','mashaya.local@example.test']]){
   const token=await login(email),fixture=expected.get(branchId);
   let cursor=null;const sparse=[];let calls=0;
   do{const result=await page(token,{branchId,section:'service',category:fixture.categoryId,take:2,...(cursor?{cursor}:{})});calls++;sparse.push(...result.items.map(item=>item.id));assert.equal(Boolean(result.nextCursor),Boolean(result.hasMore));cursor=result.nextCursor;if(calls>3)assert.fail('Sparse eligible records were not returned within the expected bounded pages');}while(cursor);
   assert.deepEqual(sparse,fixture.sparseIds,'Sparse service results must not be skipped, duplicated, or cross-branch');
   if(branchId==='talkha'){
    const stats={queries:0,documents:0,queryMs:0},measuredRead=posCatalogPages({db:instrumentDb(db,stats),HttpsError:TestHttpsError,offerAtBranch});
    let measuredCursor=null,measuredItems=0,measuredCalls=0;const measuredStarted=performance.now();
    do{const before=stats.queries;const result=await measuredRead({section:'service',category:fixture.categoryId,take:2,...(measuredCursor?{cursor:measuredCursor}:{})},branchId);measuredCalls++;assert.ok(stats.queries-before<=4);measuredItems+=result.items.length;measuredCursor=result.nextCursor;}while(measuredCursor);
    assert.equal(measuredItems,3);assert.equal(measuredCalls,2);
    t.diagnostic(`Talkha sparse Firestore scan: ${stats.documents} returned documents, ${stats.queries} queries, ${stats.queryMs.toFixed(1)}ms query time, ${(performance.now()-measuredStarted).toFixed(1)}ms end-to-end; maximum four queries per callable.`);
   }

   const [services,packages,products,drinks]=await Promise.all([
    readSection(token,branchId,'service',{category:fixture.categoryId}),
    readSection(token,branchId,'package'),
    readSection(token,branchId,'product'),
    readSection(token,branchId,'drink')
   ]);
   const returned=new Set([...services,...packages,...products,...drinks].map(item=>item.id));
   for(const id of [fixture.serviceProductId,fixture.packageId,fixture.offerId,fixture.inventoryId,fixture.drinkId])assert.ok(returned.has(id),`Expected ${id.split('-').at(-1)} to be reachable in ${branchId}`);
   const other=expected.get(branchId==='talkha'?'mashaya':'talkha');
   assert.ok(![...services,...packages,...products,...drinks].some(item=>[...other.sparseIds,other.serviceProductId,other.packageId,other.offerId,other.inventoryId,other.drinkId].includes(item.id)),'Catalog must not leak the other branch synthetic records');
   assert.ok([...services,...packages,...products,...drinks].every(item=>item.branchId===branchId),'Every result must retain the authorized branch');
   t.diagnostic(`${branchId}: sparse services ${sparse.length}/3; types service/package/offer/service-product/inventory/drink reachable; empty result terminates.`);
  }
  const sorted=latencies.toSorted((a,b)=>a-b),median=sorted[Math.floor(sorted.length/2)]||0,p95=sorted[Math.min(sorted.length-1,Math.ceil(sorted.length*.95)-1)]||0;
  t.diagnostic(`Emulator callable round trips: ${latencies.length}; median ${median.toFixed(1)}ms; p95 ${p95.toFixed(1)}ms. Read counts are asserted by the bounded query unit fixture; Firestore Emulator callable transport does not expose per-request document-read accounting.`);
 }finally{
  await Promise.allSettled(refs.map(ref=>ref.delete()));
  await app.delete();
 }
});
