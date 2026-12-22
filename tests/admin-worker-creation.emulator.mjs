import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
assert.equal(process.env.GCLOUD_PROJECT,'demo-el-mezaen-gate');
assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST,'127.0.0.1:19097');
assert.equal(process.env.FIRESTORE_EMULATOR_HOST,'127.0.0.1:18087');
const require=createRequire(new URL('../functions/package.json',import.meta.url));
const h=await import('../functions/src/index.js');
const auth=require('firebase-admin/auth').getAuth(),db=require('firebase-admin/firestore').getFirestore();
const password='EmulatorOnly123!';let admin,adminToken;
const rawRequest={ip:'127.0.0.1',headers:{}};
const call=(data,actor=admin)=>h.createAdminUser.run({auth:actor,data,rawRequest});
async function identity(uid,role,branchIds=['talkha']){
  await auth.createUser({uid,email:uid+'@example.test',password});
  await auth.setCustomUserClaims(uid,{role,branchIds,permissions:[]});
  await db.doc('users/'+uid).set({role,branchIds,permissions:[],active:true});
  const r=await fetch('http://127.0.0.1:19097/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo-key',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:uid+'@example.test',password,returnSecureToken:true})});
  assert.equal(r.status,200);const body=await r.json();
  return {actor:{uid,token:await auth.verifyIdToken(body.idToken)},idToken:body.idToken};
}
async function staff(id,branch='talkha'){await db.doc('staff/'+id).set({active:true,branchIds:[branch],nameAr:id});}
const payload=(id,branch='talkha')=>({name:'Local Worker',username:id,password,role:'worker',staffId:id,branchIds:[branch]});
async function noProfile(id){assert.equal((await db.collection('users').where('staffId','==',id).get()).size,0);assert.equal((await db.doc('staff/'+id).get()).data()?.userUid,undefined);}
test('fixtures use verified local Auth tokens',async()=>{const i=await identity('investigate-admin','admin',['talkha','mashaya']);admin=i.actor;adminToken=i.idToken;});
for(const branch of ['talkha','mashaya'])test(`admin creates canonical worker in ${branch} without changing admin session`,async()=>{
  const id='investigate-'+branch;await staff(id,branch);const result=await call({...payload(id,branch),permissions:['users','revenue']});
  const user=await auth.getUser(result.uid),profile=(await db.doc('users/'+result.uid).get()).data();
  assert.equal(user.disabled,false);assert.equal(user.customClaims.role,'worker');assert.deepEqual(user.customClaims.branchIds,[branch]);
  assert.deepEqual(user.customClaims.permissions,['attendance','tasks']);assert.equal(profile.active,true);assert.equal(profile.staffId,id);assert.equal(profile.password,undefined);
  assert.equal((await db.doc('staff/'+id).get()).data().userUid,result.uid);
  assert.equal((await auth.verifyIdToken(adminToken,true)).uid,admin.uid);assert.equal((await auth.getUser(admin.uid)).customClaims.role,'admin');
});
test('anonymous, manager, cashier and worker cannot use the admin creation endpoint',async()=>{
  await assert.rejects(call({},null),e=>e.code==='unauthenticated'||e.code==='permission-denied');
  for(const role of ['manager','cashier','worker']){const i=await identity('investigate-'+role,role);await assert.rejects(call({},i.actor),e=>e.code==='permission-denied');}
});
test('required fields, invalid username/password/branch and cross-branch staff assignment fail before persistence',async()=>{
  await staff('invalid-fields','mashaya');const base=payload('invalid-fields','mashaya');
  for(const delta of [{name:''},{password:'short'},{username:'invalid user'},{staffId:''},{branchIds:[]},{branchIds:['foreign']},{branchIds:['talkha']},{role:'admin'}]){
    await assert.rejects(call({...base,...delta}));await noProfile('invalid-fields');
  }
});
test('duplicate Auth username never links another staff record',async()=>{
  await staff('duplicate-staff');await assert.rejects(call({...payload('duplicate-staff'),username:'investigate-talkha'}),e=>e.code==='already-exists');await noProfile('duplicate-staff');
});
test('parallel requests link one worker only and retry does not create a second profile',async()=>{
  await staff('parallel-staff');const a=payload('parallel-staff');
  const results=await Promise.allSettled([call(a),call({...a,username:'parallel-alternate'})]);
  assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
  assert.equal((await db.collection('users').where('staffId','==',a.staffId).get()).size,1);
  await assert.rejects(call(a));
});
test('injected Firestore transaction failure cleans the real Auth account and permits retry',async()=>{
  await staff('firestore-outage');const original=db.runTransaction;
  try {db.runTransaction=async()=>{throw Error('INJECTED_FIRESTORE_FAILURE')};await assert.rejects(call(payload('firestore-outage')),e=>e.code==='internal');}
  finally {db.runTransaction=original;}
  await noProfile('firestore-outage');await assert.rejects(auth.getUserByEmail('firestore-outage@workers.el-mezaen.invalid'),e=>e.code==='auth/user-not-found');
  assert.ok((await call(payload('firestore-outage'))).uid);
});
test('injected claims failure cleans Auth and leaves staff unlinked',async()=>{
  await staff('claims-outage');const original=auth.setCustomUserClaims;
  try{auth.setCustomUserClaims=async()=>{throw Error('INJECTED_CLAIMS_FAILURE')};await assert.rejects(call(payload('claims-outage')),e=>e.code==='internal');}
  finally{auth.setCustomUserClaims=original;}
  await noProfile('claims-outage');await assert.rejects(auth.getUserByEmail('claims-outage@workers.el-mezaen.invalid'),e=>e.code==='auth/user-not-found');
});
test('post-persistence activation failure is recoverable without creating a duplicate',async()=>{
  await staff('activation-outage');const original=auth.updateUser;let error;
  try{auth.updateUser=async()=>{throw Error('INJECTED_ACTIVATION_FAILURE')};await assert.rejects(call(payload('activation-outage')),e=>{error=e;return e.code==='unavailable'&&e.details?.recoveryAction==='activate'});}
  finally{auth.updateUser=original;}
  assert.equal((await auth.getUser(error.details.uid)).disabled,true);
  await assert.rejects(call(payload('activation-outage')));
  await h.manageAccessAccount.run({auth:admin,data:{uid:error.details.uid,action:'activate'},rawRequest});
  assert.equal((await auth.getUser(error.details.uid)).disabled,false);
  assert.equal((await db.doc('users/'+error.details.uid).get()).data().active,true);
  assert.equal((await db.collection('users').where('staffId','==','activation-outage').get()).size,1);
});
for(const role of ['manager','cashier'])test(`${role} existing branch-specific endpoint only creates workers in the assigned branch`,async()=>{
  const i=await identity('branch-investigate-'+role,role);
  const invoke=data=>h.createBranchWorkerAccount.run({auth:i.actor,data,rawRequest});
  const own='branch-own-'+role,other='branch-other-'+role;
  await staff(own);await staff(other,'mashaya');
  await assert.rejects(invoke({staffId:other,username:other,password}),e=>e.code==='permission-denied');await noProfile(other);
  await assert.rejects(invoke({staffId:own,username:own,password,role:'admin'}),e=>e.code==='invalid-argument');await noProfile(own);
  const result=await invoke({staffId:own,username:own,password});
  const user=await auth.getUser(result.uid);assert.equal(user.customClaims.role,'worker');assert.deepEqual(user.customClaims.branchIds,['talkha']);
});
