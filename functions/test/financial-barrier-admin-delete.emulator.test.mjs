import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

const projectId = process.env.GCLOUD_PROJECT || process.env.GOOGLE_CLOUD_PROJECT || '';
const firestoreHost = process.env.FIRESTORE_EMULATOR_HOST || '';
const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST || '';
const hash = value => createHash('sha256').update(String(value)).digest('hex').slice(0, 32);

const adminRequest = (adminUid, targetUid) => ({
  auth: { uid: adminUid, token: { role: 'admin', auth_time: Math.floor(Date.now() / 1000), email: `${adminUid}@qa.example.test` } },
  data: { kind: 'user', id: targetUid, reason: '' },
});

test('adminSecureDelete rejects while paused and resumes an uncertain Auth/Firestore delete idempotently', async () => {
  assert.match(projectId, /^demo-el-mezaen-admin-delete-[a-z0-9-]+$/);
  assert.match(firestoreHost, /^(127\.0\.0\.1|localhost):\d+$/);
  assert.match(authHost, /^(127\.0\.0\.1|localhost):\d+$/);
  assert.equal(process.env.FUNCTIONS_EMULATOR, 'true');

  const handlers = await import('../src/index.js');
  const { pauseFinancialWrites } = await import('../src/financial-write-barrier.js');
  const auth = getAuth();
  const db = getFirestore();
  assert.equal(db.projectId, projectId);

  const runId = randomUUID();
  const adminUid = `qa-admin-${runId}`;
  const targetUid = `qa-worker-${runId}`;
  const normalTargetUid = `qa-worker-open-${runId}`;
  const normalTargetRef = db.doc(`users/${normalTargetUid}`);
  const normalOperationId = hash(`${adminUid}|adminSecureDelete.user|${normalTargetUid}`);
  const normalAuditRef = db.doc(`activityLogs/secure_delete_${normalOperationId}`);
  const staffId = `qa-staff-${runId}`;
  const adminClaims = { role: 'admin' };
  const targetClaims = { role: 'worker', staffId, branchIds: ['talkha'] };
  const gateRef = db.doc('systemControls/financialWriteBarrier');
  const adminRef = db.doc(`users/${adminUid}`);
  const targetRef = db.doc(`users/${targetUid}`);
  const staffRef = db.doc(`staff/${staffId}`);
  const tokenRef = db.doc(`pushTokens/${runId}`);
  const operationId = hash(`${adminUid}|adminSecureDelete.user|${targetUid}`);
  const operationRef = db.doc(`financialBarrierOperations/${operationId}`);
  const auditRef = db.doc(`activityLogs/secure_delete_${operationId}`);
  const originalBatch = db.batch;
  const originalDeleteUser = auth.deleteUser;
  const originalRunTransaction = db.runTransaction;
  let owned = false;
  let batchFailureInjected = false;
  let pauseRejectedDuringAuth = false;
  let authDeleteSucceeded = false;

  try {
    for (const ref of [gateRef, adminRef, targetRef, normalTargetRef, normalAuditRef, staffRef, tokenRef, operationRef, auditRef]) {
      assert.equal((await ref.get()).exists, false, `fixture collision at ${ref.path}`);
    }
    owned = true;
    await auth.createUser({ uid: adminUid, email: `${adminUid}@qa.example.test`, password: 'LocalOnly-Bridge-2026!' });
    await auth.setCustomUserClaims(adminUid, adminClaims);
    await db.doc(`users/${adminUid}`).set({ role: 'admin', active: true });
    await auth.createUser({ uid: targetUid, email: `${targetUid}@qa.example.test`, password: 'LocalOnly-Bridge-2026!' });
    await auth.setCustomUserClaims(targetUid, targetClaims);
    await db.doc(`users/${targetUid}`).set({ role: 'worker', active: true, staffId, email: `${targetUid}@qa.example.test`, name: 'Synthetic worker' });
    await staffRef.set({ userUid: targetUid });
    await tokenRef.set({ uid: targetUid, token: 'synthetic-only' });

    await gateRef.set({ state: 'PAUSED', activeOperationCount: 0, testOnly: true, runId });
    await assert.rejects(handlers.adminSecureDelete.run(adminRequest(adminUid, targetUid)), { code: 'unavailable' });
    assert.equal((await auth.getUser(targetUid)).uid, targetUid, 'Auth identity remains after paused rejection');
    assert.equal((await targetRef.get()).exists, true, 'profile remains after paused rejection');
    assert.equal((await staffRef.get()).data().userUid, targetUid, 'staff link remains after paused rejection');
    assert.equal((await tokenRef.get()).exists, true, 'push token remains after paused rejection');
    assert.equal((await auditRef.get()).exists, false, 'no success audit on rejected request');
    assert.equal((await operationRef.get()).exists, false, 'no lease on paused rejection');

    await gateRef.set({ state: 'OPEN', activeOperationCount: 0, testOnly: true, runId });
    auth.deleteUser = async uid => {
      await assert.rejects(pauseFinancialWrites(db), { code: 'failed-precondition' });
      pauseRejectedDuringAuth = true;
      const result = await originalDeleteUser.call(auth, uid);
      authDeleteSucceeded = true;
      return result;
    };
    db.runTransaction = function (callback, options) {
      if (authDeleteSucceeded && !batchFailureInjected) { batchFailureInjected = true; return Promise.reject(Object.assign(new Error('synthetic post-Auth Firestore failure'), { code: 'unavailable' })); }
      return originalRunTransaction.call(this, callback, options);
    };
    await assert.rejects(handlers.adminSecureDelete.run(adminRequest(adminUid, targetUid)), { code: 'unavailable' });
    assert.equal(batchFailureInjected, true);
    assert.equal(pauseRejectedDuringAuth, true, 'barrier cannot pause while Auth side effect lease is active');
    await assert.rejects(auth.getUser(targetUid), { code: 'auth/user-not-found' });
    assert.equal((await targetRef.get()).exists, true, 'failed batch leaves profile for deterministic recovery');
    const uncertain = (await operationRef.get()).data();
    assert.equal(uncertain.state, 'IN_DOUBT');
    assert.equal((await gateRef.get()).data().activeOperationCount, 1);
    await assert.rejects(pauseFinancialWrites(db), { code: 'failed-precondition' });

    db.runTransaction = originalRunTransaction;
    auth.deleteUser = originalDeleteUser;
    const recovered = await handlers.adminSecureDelete.run(adminRequest(adminUid, targetUid));
    assert.equal(recovered.ok, true);
    await assert.rejects(auth.getUser(targetUid), { code: 'auth/user-not-found' });
    assert.equal((await targetRef.get()).exists, false);
    assert.equal((await staffRef.get()).data().userUid, undefined);
    assert.equal((await tokenRef.get()).exists, false);
    assert.equal((await auditRef.get()).data().action, 'secure-delete-user');
    assert.equal((await operationRef.get()).exists, false);
    assert.equal((await gateRef.get()).data().activeOperationCount, 0);

    const duplicate = await handlers.adminSecureDelete.run(adminRequest(adminUid, targetUid));
    assert.deepEqual(duplicate, { ok: true, idempotent: true });
    assert.equal((await db.collection('activityLogs').where('action', '==', 'secure-delete-user').where('entityId', '==', targetUid).get()).size, 1);
  } finally {
    db.batch = originalBatch;
    auth.deleteUser = originalDeleteUser;
    if (owned) {
      await gateRef.set({ state: 'OPEN', activeOperationCount: 0, testOnly: true, runId }).catch(() => {});
      await operationRef.delete().catch(() => {});
      await auditRef.delete().catch(() => {});
      await normalAuditRef.delete().catch(() => {});
      await normalTargetRef.delete().catch(() => {});
      await auth.deleteUser(normalTargetUid).catch(() => {});
      await tokenRef.delete().catch(() => {});
      await targetRef.delete().catch(() => {});
      await staffRef.delete().catch(() => {});
      await adminRef.delete().catch(() => {});
      await auth.deleteUser(targetUid).catch(() => {});
      await auth.deleteUser(adminUid).catch(() => {});
      await gateRef.delete().catch(() => {});
    }
  }
});

