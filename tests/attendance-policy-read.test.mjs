import test from 'node:test';
import assert from 'node:assert/strict';
import {attendanceShiftEngine} from '../functions/src/attendance-shift-engine.js';

function fixture(count=3){
 const users=Array.from({length:count},(_,i)=>({id:`worker-${String(i).padStart(3,'0')}`,data:()=>({active:true,role:'worker',branchIds:['talkha']})}));
 const policyRows=new Map([[`policy-worker-000`,{durationMinutes:540,version:4}],['policy-worker-002',{durationMinutes:360,version:2}]]);
 let getAllCalls=0,documentReads=0,requestedRefs=[];
 const db={
  collection(name){assert.equal(name,'users');return {where(field,operator,value){assert.deepEqual([field,operator,value],['role','==','worker']);return this;},orderBy(field){assert.equal(field,'__name__');return this;},limit(value){assert.equal(value,101);return this;},async get(){return {docs:users.slice(0,101)};}};},
  doc(path){return {path};},
  async getAll(...refs){getAllCalls++;requestedRefs=refs.map(ref=>ref.path);documentReads+=refs.length;return refs.map(ref=>{const id=ref.path.split('/')[1],data=policyRows.get(id);return {id,exists:Boolean(data),data:()=>data};}).reverse();}
 };
 const engine=attendanceShiftEngine({db,HttpsError:class extends Error{},hash:value=>`policy-${value}`,requireLiveAdmin:async()=>{}});
 return {engine,get metrics(){return {getAllCalls,documentReads,requestedRefs}}};
}

test('attendance policies retrieve the bounded policy page in one batch and retain defaults by UID',async()=>{
 const f=fixture(),result=await f.engine.policies({data:{role:'worker'}});
 assert.equal(f.metrics.getAllCalls,1);
 assert.equal(f.metrics.documentReads,3);
 assert.deepEqual(result.items.map(({uid,durationMinutes,version})=>({uid,durationMinutes,version})),[
  {uid:'worker-000',durationMinutes:540,version:4},
  {uid:'worker-001',durationMinutes:480,version:0},
  {uid:'worker-002',durationMinutes:360,version:2}
 ]);
 assert.equal(result.nextCursor,null);
});

test('attendance policy batch remains capped at 100 and preserves pagination cursor',async()=>{
 const f=fixture(101),result=await f.engine.policies({data:{role:'worker'}});
 assert.equal(result.items.length,100);
 assert.equal(f.metrics.getAllCalls,1);
 assert.equal(f.metrics.documentReads,100);
 assert.equal(f.metrics.requestedRefs.length,100);
 assert.equal(result.nextCursor,'worker-099');
});

test('empty attendance policy page performs no policy read',async()=>{
 const f=fixture(0),result=await f.engine.policies({data:{role:'worker'}});
 assert.deepEqual(result.items,[]);
 assert.equal(f.metrics.getAllCalls,0);
 assert.equal(result.nextCursor,null);
});
