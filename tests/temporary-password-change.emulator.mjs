import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const project='demo-el-mezaen-passchange';
assert.equal(process.env.GCLOUD_PROJECT,project);
assert.equal(process.env.FUNCTIONS_EMULATOR,'true');
assert.equal(JSON.parse(process.env.FIREBASE_CONFIG||'{}').projectId,project);
assert.equal(process.env.FIRESTORE_EMULATOR_HOST,'127.0.0.1:8080');
assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST,'127.0.0.1:9099');
const require=createRequire(new URL('../functions/package.json',import.meta.url));
const functions=await import('../functions/src/index.js');
const {getAuth}=require('firebase-admin/auth');
const {getFirestore,FieldValue,Timestamp}=require('firebase-admin/firestore');
const auth=getAuth(),db=getFirestore();
const originalPassword='InitialPass123!';
const strongPassword='PermanentPass123!';
const roleConfig={
 admin:{branches:['talkha','mashaya'],permissions:[]},
 manager:{branches:['talkha'],permissions:['pos','bookings']},
 cashier:{branches:['talkha'],permissions:['pos']},
 media:{branches:['mashaya'],permissions:['gallery']},
 worker:{branches:['talkha'],permissions:['attendance','tasks']},
};
let serial=0;
const unique=prefix=>`${prefix}-${Date.now().toString(36)}-${++serial}`;
async function signIn(email,password){
 const response=await fetch(`http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password,returnSecureToken:true})});
 return {status:response.status,body:await response.json()};
}
async function createStaff(role,{temporary=true,active=true,branches=roleConfig[role].branches,permissions=roleConfig[role].permissions}={}){
 const uid=unique(`tp-${role}`),email=`${uid}@example.test`;
 await auth.createUser({uid,email,password:originalPassword});
 const claims={role,branchIds:branches,permissions,mustChangePassword:temporary};
 await auth.setCustomUserClaims(uid,claims);
 await db.doc(`users/${uid}`).set({role,branchIds:branches,permissions,active,mustChangePassword:temporary,...(temporary?{temporaryPasswordEnforcementVersion:1}:{})});
 return {uid,email,claims};
}
async function actorFor(account,password=originalPassword){
 const result=await signIn(account.email,password);assert.equal(result.status,200,JSON.stringify(result.body));
 return {uid:account.uid,token:await auth.verifyIdToken(result.body.idToken)};
}
const call=(name,actor,data={})=>functions[name].run({auth:actor,data,rawRequest:{ip:'127.0.0.1',headers:{'user-agent':'local-emulator-test'}}});
async function existsSignIn(email,password){return (await signIn(email,password)).status===200;}
async function setFreshOperationDate(uid){await db.doc(`users/${uid}`).update({'passwordChangeOperation.startedAtMs':Date.now()-60000});}

before(async()=>{
 for(const role of Object.keys(roleConfig).filter(role=>role!=='worker')) await createStaff(role);
});
after(async()=>{await db.terminate();});

test('temporary replacement succeeds for Admin, Manager, Cashier and Media; claims and profile are finalized',async()=>{
 for(const role of ['admin','manager','cashier','media']){
  const account=await createStaff(role),actor=await actorFor(account),submitted='NewPass-'+role+'-123!';
  const result=await call('recordPasswordChange',actor,{newPassword:submitted,uid:unique('forged-target')});
  assert.equal(result.mustChangePasswordCleared,true);
  await assert.rejects(call('recordPasswordChange',actor,{newPassword:'ReplayAttempt123!'}));
  assert.equal(await existsSignIn(account.email,submitted),true);
  assert.equal(await existsSignIn(account.email,originalPassword),false);
  const [user,profile]=await Promise.all([auth.getUser(account.uid),db.doc(`users/${account.uid}`).get()]);
  assert.equal(user.customClaims.mustChangePassword,false);assert.equal(user.customClaims.passwordChangePending,undefined);
  assert.deepEqual(user.customClaims.branchIds,account.claims.branchIds);assert.deepEqual(user.customClaims.permissions,account.claims.permissions);
  assert.equal(profile.data().mustChangePassword,false);assert.equal(profile.data().temporaryPasswordEnforcementVersion,undefined);
  assert.equal(profile.data().passwordChangeOperation,undefined);assert.equal(profile.data().passwordChangePending,undefined);
  assert.equal(profile.data().password,undefined);assert.equal(profile.data().passwordHash,undefined);
  assert.equal(JSON.stringify(profile.data()).includes(submitted),false);
  const logs=await db.collection('activityLogs').where('actorUid','==',account.uid).get();
  const completion=logs.docs.map(row=>row.data()).find(row=>row.action==='password-change-completed');
  assert.ok(completion);
  if(role==='admin'){
   assert.equal(Object.hasOwn(completion,'branchId'),false);
   assert.equal(Object.hasOwn(completion,'branchIds'),false);
  }else{
   assert.equal(completion.branchId,account.claims.branchIds[0]);
   assert.equal(Object.hasOwn(completion,'branchIds'),false);
  }
  assert.equal(JSON.stringify(logs.docs.map(row=>row.data())).includes(submitted),false);
 }
});

test('password audit uses trusted branch metadata for multi-branch staff and no invented Admin branch',async()=>{
 const multi=await createStaff('manager',{temporary:false,branches:['talkha','mashaya']}),multiActor=await actorFor(multi);
 await call('recordPasswordChange',multiActor,{});
 const multiLogs=await db.collection('activityLogs').where('actorUid','==',multi.uid).get();
 const multiEvent=multiLogs.docs.map(row=>row.data()).find(row=>row.action==='password-change-client-confirmed');
 assert.deepEqual(multiEvent.branchIds,['mashaya','talkha']);
 assert.equal(Object.hasOwn(multiEvent,'branchId'),false);

 const admin=await createStaff('admin',{temporary:false}),adminActor=await actorFor(admin);
 await call('recordPasswordChange',adminActor,{});
 const adminLogs=await db.collection('activityLogs').where('actorUid','==',admin.uid).get();
 const adminEvent=adminLogs.docs.map(row=>row.data()).find(row=>row.action==='password-change-client-confirmed');
 assert.equal(Object.hasOwn(adminEvent,'branchId'),false);
 assert.equal(Object.hasOwn(adminEvent,'branchIds'),false);
 const visible=await call('getAuditEvents',adminActor,{branchId:'all',action:'password-change-client-confirmed'});
 assert.ok(visible.items.some(row=>row.actorUid===multi.uid));
 assert.ok(visible.items.some(row=>row.actorUid===admin.uid));
});

test('weak passwords are rejected before mutation; caller cannot target another UID',async()=>{
 const source=await createStaff('cashier'),target=await createStaff('manager'),actor=await actorFor(source);
 await assert.rejects(call('recordPasswordChange',actor,{newPassword:'weakpass123',uid:target.uid}),error=>error.code==='invalid-argument');
 const [targetUser,targetProfile,sourceProfile]=await Promise.all([auth.getUser(target.uid),db.doc(`users/${target.uid}`).get(),db.doc(`users/${source.uid}`).get()]);
 assert.equal(await existsSignIn(target.email,originalPassword),true);assert.equal(targetUser.customClaims.mustChangePassword,true);
 assert.equal(targetProfile.data().passwordChangeOperation,undefined);assert.equal(sourceProfile.data().mustChangePassword,true);
 await call('recordPasswordChange',actor,{newPassword:'OwnAccountPass123!',uid:target.uid,targetUid:target.uid});
 assert.equal(await existsSignIn(source.email,'OwnAccountPass123!'),true);
 assert.equal(await existsSignIn(target.email,originalPassword),true);
 assert.equal((await db.doc(`users/${target.uid}`).get()).data().mustChangePassword,true);
});

test('suspended, missing-profile, claim-role mismatch and cross-branch inconsistent accounts fail closed',async()=>{
 const suspended=await createStaff('manager',{active:false}),suspendedActor=await actorFor(suspended);
 await assert.rejects(call('recordPasswordChange',suspendedActor,{newPassword:strongPassword}),e=>e.code==='permission-denied');
 const missing=await createStaff('cashier'),missingActor=await actorFor(missing);await db.doc(`users/${missing.uid}`).delete();
 await assert.rejects(call('recordPasswordChange',missingActor,{newPassword:strongPassword}),e=>e.code==='permission-denied');
 const mismatched=await createStaff('manager'),mismatchActor=await actorFor(mismatched);await auth.setCustomUserClaims(mismatched.uid,{...mismatched.claims,role:'cashier'});
 await assert.rejects(call('recordPasswordChange',mismatchActor,{newPassword:strongPassword}),e=>e.code==='permission-denied');
 const branch=await createStaff('media'),branchActor=await actorFor(branch);await db.doc(`users/${branch.uid}`).update({branchIds:['talkha']});
 await assert.rejects(call('recordPasswordChange',branchActor,{newPassword:strongPassword}),e=>e.code==='permission-denied');
});

test('revoked session is rejected even when its auth_time is still recent',async()=>{
 const account=await createStaff('cashier'),actor=await actorFor(account);
 await new Promise(resolve=>setTimeout(resolve,1100));await auth.revokeRefreshTokens(account.uid);
 await assert.rejects(call('recordPasswordChange',actor,{newPassword:strongPassword}),e=>e.code==='permission-denied');
 assert.equal(await existsSignIn(account.email,originalPassword),true);
});

test('Auth provider failure leaves the temporary gate intact and retry succeeds without stored credentials',async()=>{
 const account=await createStaff('cashier'),actor=await actorFor(account),original=auth.updateUser.bind(auth);let injected=false;
 auth.updateUser=async(uid,patch)=>{if(uid===account.uid&&Object.hasOwn(patch,'password')&&!injected){injected=true;const error=new Error('injected Auth provider failure');error.code='auth/internal-error';throw error;}return original(uid,patch);};
 try{await assert.rejects(call('recordPasswordChange',actor,{newPassword:'RetryPass123!'}),e=>e.code==='unavailable');}
 finally{auth.updateUser=original;}
 assert.equal(injected,true);assert.equal(await existsSignIn(account.email,originalPassword),true);assert.equal(await existsSignIn(account.email,'RetryPass123!'),false);
 const failed=(await db.doc(`users/${account.uid}`).get()).data();assert.equal(failed.mustChangePassword,true);assert.equal(failed.passwordChangeCompletedAt,undefined);
 assert.ok(failed.passwordChangeOperation);assert.equal(failed.passwordChangeOperation.stage,'auth-updating');assert.equal(failed.password,undefined);assert.equal(failed.passwordHash,undefined);
 await setFreshOperationDate(account.uid);const retryActor=await actorFor(account);
 assert.equal((await call('recordPasswordChange',retryActor,{newPassword:'RetryPass123!'})).mustChangePasswordCleared,true);
 assert.equal(await existsSignIn(account.email,'RetryPass123!'),true);
});

test('simultaneous change attempts serialize to one winner',async()=>{
 const account=await createStaff('media'),actor=await actorFor(account);
  const updateUser=auth.updateUser.bind(auth);let passwordMutationCount=0;
  auth.updateUser=async(uid,patch)=>{
   const result=await updateUser(uid,patch);
   if(uid===account.uid&&Object.hasOwn(patch,'password'))passwordMutationCount++;
   return result;
  };
  let outcomes;
  try{outcomes=await Promise.allSettled([
   call('recordPasswordChange',actor,{newPassword:'WinnerOne123!'}),
   call('recordPasswordChange',actor,{newPassword:'WinnerTwo123!'})
  ]);}
  finally{auth.updateUser=updateUser;}
 assert.equal(outcomes.filter(row=>row.status==='fulfilled').length,1);
 assert.equal(outcomes.filter(row=>row.status==='rejected').length,1);
  assert.equal(passwordMutationCount,1,'only the winning request may mutate the Auth password');
 const one=await existsSignIn(account.email,'WinnerOne123!'),two=await existsSignIn(account.email,'WinnerTwo123!');
 assert.equal(Number(one)+Number(two),1);
  const [profileSnapshot,live]=await Promise.all([db.doc(`users/${account.uid}`).get(),auth.getUser(account.uid)]);
  const profile=profileSnapshot.data();assert.equal(profile.passwordChangeOperation,undefined);assert.equal(profile.mustChangePassword,false);
  assert.equal(live.customClaims.mustChangePassword,false);assert.equal(live.customClaims.passwordChangePending,undefined);
  assert.equal(live.customClaims.role,'media');assert.deepEqual(live.customClaims.branchIds,account.claims.branchIds);
  assert.deepEqual(live.customClaims.permissions,account.claims.permissions);
});

test('Auth success with Firestore finalization failure stays blocked and recovers from server proof',async()=>{
 const account=await createStaff('manager'),actor=await actorFor(account),newPass='RecoveredPass123!';
 const run=db.runTransaction.bind(db);let injected=false;
 db.runTransaction=(callback,...options)=>{
  if(!injected&&String(callback).includes('password-change-completed')){injected=true;return Promise.reject(new Error('injected finalization failure'));}
  return run(callback,...options);
 };
 try{await assert.rejects(call('recordPasswordChange',actor,{newPassword:newPass}),e=>e.code==='unavailable');}
 finally{db.runTransaction=run;}
 assert.equal(injected,true);assert.equal(await existsSignIn(account.email,newPass),true);
 const [locked,live]=await Promise.all([db.doc(`users/${account.uid}`).get(),auth.getUser(account.uid)]);
 assert.equal(locked.data().mustChangePassword,true);assert.ok(locked.data().passwordChangeOperation);assert.ok(locked.data().passwordChangeCompletedAt);
 assert.equal(live.customClaims.passwordChangePending,true);
 await assert.rejects(call('recordExpense',actor,{amount:1}),e=>['failed-precondition','permission-denied'].includes(e.code));
 await setFreshOperationDate(account.uid);
 const recoveryActor=await actorFor(account,newPass);const recovered=await call('recordPasswordChange',recoveryActor,{});
 assert.equal(recovered.recovered,true);assert.equal(recovered.mustChangePasswordCleared,true);
 const profile=(await db.doc(`users/${account.uid}`).get()).data();assert.equal(profile.mustChangePassword,false);assert.equal(profile.passwordChangeOperation,undefined);
 const claims=(await auth.getUser(account.uid)).customClaims;assert.equal(claims.passwordChangePending,undefined);assert.equal(claims.role,'manager');
});

test('final custom-claim sync failure remains blocked and retries from durable Auth proof',async()=>{
 const account=await createStaff('media'),actor=await actorFor(account),newPass='ClaimRecovery123!';
  const handlerAuth=require('firebase-admin/auth').getAuth();
  assert.strictEqual(auth,handlerAuth,'test and callable must use the same Firebase Admin Auth instance');
  const setClaims=handlerAuth.setCustomUserClaims.bind(handlerAuth),updateUser=handlerAuth.updateUser.bind(handlerAuth);
  let injected=false,passwordUpdateResult='not-attempted';const claimSyncAttempts=[];
  handlerAuth.updateUser=async(uid,patch)=>{
   if(uid===account.uid&&Object.hasOwn(patch,'password')){
    passwordUpdateResult='attempted';
    try{const result=await updateUser(uid,patch);passwordUpdateResult='succeeded';return result;}
    catch(error){passwordUpdateResult=`failed:${error.code||'unknown'}`;throw error;}
   }
   return updateUser(uid,patch);
  };
  handlerAuth.setCustomUserClaims=async(uid,claims)=>{
   const attempt={targetMatched:uid===account.uid,mustChangePassword:claims.mustChangePassword===false?false:claims.mustChangePassword===true?true:null,
    pendingClaimPresent:Object.hasOwn(claims,'passwordChangePending'),pendingClaim:claims.passwordChangePending===true,outcome:'pending'};
   claimSyncAttempts.push(attempt);
   if(uid===account.uid&&claims.mustChangePassword===false&&!Object.hasOwn(claims,'passwordChangePending')&&!injected){
    injected=true;attempt.outcome='injected-failure';const error=new Error('injected final claim sync failure');error.code='auth/internal-error';throw error;
   }
   try{const result=await setClaims(uid,claims);attempt.outcome='succeeded';return result;}
   catch(error){attempt.outcome=`failed:${error.code||'unknown'}`;throw error;}
  };
  let callOutcome;
  try{await call('recordPasswordChange',actor,{newPassword:newPass});callOutcome={status:'resolved'};}
  catch(error){callOutcome={status:'rejected',code:error.code||'unknown'};}
  finally{handlerAuth.setCustomUserClaims=setClaims;handlerAuth.updateUser=updateUser;}
  const [profileAfterFailure,claimsAfterFailure]=await Promise.all([db.doc(`users/${account.uid}`).get(),auth.getUser(account.uid)]);
  const passwordAccepted=await existsSignIn(account.email,newPass);
  const diagnostics=JSON.stringify({callOutcome,injected,passwordUpdateResult,passwordAccepted,claimSyncAttempts,
   profile:{mustChangePassword:profileAfterFailure.data()?.mustChangePassword===true,hasCompletionProof:Boolean(profileAfterFailure.data()?.passwordChangeCompletedAt),
    operationStage:profileAfterFailure.data()?.passwordChangeOperation?.stage||null},
   customClaims:{role:claimsAfterFailure.customClaims?.role||null,mustChangePassword:claimsAfterFailure.customClaims?.mustChangePassword===true,
    passwordChangePending:claimsAfterFailure.customClaims?.passwordChangePending===true}});
  assert.equal(callOutcome.status,'rejected',`expected the injected claim-sync failure to reject; ${diagnostics}`);
  assert.equal(callOutcome.code,'unavailable',`expected unavailable after claim-sync failure; ${diagnostics}`);
  assert.equal(injected,true,`final claim-sync fault injection was not reached; ${diagnostics}`);
  assert.equal(passwordUpdateResult,'succeeded',`Auth password update did not complete; ${diagnostics}`);
  assert.equal(passwordAccepted,true,`new password was not accepted by Auth Emulator; ${diagnostics}`);
 const [profile,live]=await Promise.all([db.doc(`users/${account.uid}`).get(),auth.getUser(account.uid)]);
 assert.equal(profile.data().mustChangePassword,false);assert.ok(profile.data().passwordChangeCompletedAt);
 assert.equal(live.customClaims.passwordChangePending,true);
 const retryActor=await actorFor(account,newPass);await assert.rejects(call('recordExpense',retryActor,{amount:1}),e=>e.code==='failed-precondition');
 const recovered=await call('recordPasswordChange',retryActor,{});assert.equal(recovered.recovered,true);
 assert.equal((await auth.getUser(account.uid)).customClaims.passwordChangePending,undefined);
});

test('worker temporary-password change keeps account closed until Auth succeeds then preserves worker linkage',async()=>{
 const account=await createStaff('worker',{temporary:false,branches:['talkha'],permissions:['attendance','tasks']});
 await auth.setCustomUserClaims(account.uid,{role:'worker',staffId:`staff-${account.uid}`,branchIds:['talkha'],permissions:['attendance','tasks'],mustChangePassword:true});
 await db.doc(`users/${account.uid}`).set({role:'worker',staffId:`staff-${account.uid}`,branchIds:['talkha'],permissions:['attendance','tasks'],active:true,mustChangePassword:true,accountStatus:'ACTIVE'},{merge:true});
 await db.doc(`staff/staff-${account.uid}`).set({userUid:account.uid,branchIds:['talkha'],active:true});
 const worker=await actorFor(account);
 await assert.rejects(call('getWorkerWorkspace',worker,{}),e=>e.code==='permission-denied');
 const result=await call('changeWorkerPassword',worker,{newPassword:'WorkerNewPass123!',uid:'other-user'});
 assert.equal(result.ok,true);assert.equal(await existsSignIn(account.email,'WorkerNewPass123!'),true);
 const [user,profile]=await Promise.all([auth.getUser(account.uid),db.doc(`users/${account.uid}`).get()]);
 assert.equal(user.customClaims.mustChangePassword,false);assert.equal(user.customClaims.staffId,`staff-${account.uid}`);
 assert.equal(profile.data().mustChangePassword,false);assert.equal(profile.data().accessOperation,undefined);assert.equal(profile.data().password,undefined);
});

