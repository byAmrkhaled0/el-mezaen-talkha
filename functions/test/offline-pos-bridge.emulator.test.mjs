import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

const projectId = process.env.GCLOUD_PROJECT || process.env.GOOGLE_CLOUD_PROJECT || '';
const firestoreHost = process.env.FIRESTORE_EMULATOR_HOST || '';
const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST || '';

test('actual syncOfflinePosOrder handler preserves one operation ID across PAUSED rejection and OPEN retry', async () => {
  assert.match(projectId, /^demo-el-mezaen-bridge-[a-z0-9-]+$/);
  assert.match(firestoreHost, /^(127\.0\.0\.1|localhost):\d+$/);
  assert.match(authHost, /^(127\.0\.0\.1|localhost):\d+$/);
  assert.equal(process.env.FUNCTIONS_EMULATOR, 'true');

  const handlers = await import('../src/index.js');
  const auth = getAuth();
  const db = getFirestore();
  assert.equal(db.projectId, projectId);

  const runId = randomUUID();
  const uid = `qa-cashier-${runId}`;
  const operationId = `offline-bridge-${runId}`;
  const phone = `010${String(Date.now()).slice(-8)}`;
  const branchId = 'talkha';
  const dateKey = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const serviceId = `qa-bridge-${runId}`;
  const settingsRef = db.doc('settings/public');
  const branchRef = db.doc(`branches/${branchId}`);
  const userRef = db.doc(`users/${uid}`);
  const serviceRef = db.doc(`services/${serviceId}`);
  const gateRef = db.doc('systemControls/financialWriteBarrier');
  const phoneHash = createHash('sha256').update(phone).digest('hex').slice(0, 32);
  const operationGuardId = createHash('sha256').update(`${uid}|${operationId}`).digest('hex').slice(0, 32);
  const limiterBucket = Math.floor(Date.now() / (15 * 60 * 1000));
  const requestFingerprint = createHash('sha256').update(`127.0.0.1|${uid}`).digest('hex').slice(0, 32);
  const rateLimitId = createHash('sha256').update(`pos_finalize|${requestFingerprint}|${limiterBucket}`).digest('hex').slice(0, 32);
  const claims = { role: 'cashier', permissions: ['dashboard', 'pos'], branchIds: [branchId] };
  let shiftId = null;
  let bookingCode = null;
  let fixtureOwned = false;

  try {
    for (const ref of [branchRef, userRef, serviceRef, gateRef, settingsRef, db.doc(`customers/${phoneHash}`), db.doc(`posOrderGuards/${operationGuardId}`), db.doc(`cashShiftState/${branchId}`), db.doc(`dailyClosings/${branchId}_${dateKey}`)]) {
      assert.equal((await ref.get()).exists, false, `fixture collision at ${ref.path}`);
    }
    assert.equal((await db.collection('cashShifts').where('cashierUid', '==', uid).limit(1).get()).empty, true);
    fixtureOwned = true;

    await auth.createUser({ uid, email: `${uid}@qa.example.test`, password: 'LocalOnly-Bridge-2026!' });
    await auth.setCustomUserClaims(uid, claims);
    await userRef.set({ ...claims, active: true, accountStatus: 'ACTIVE' });
    await branchRef.set({ active: true, code: 'QA', nameAr: 'فرع اختبار', nameEn: 'Synthetic test branch', phone: '01000000000', whatsapp: '01000000000' });
    await settingsRef.set({ cashDrawerEnabled: true, pointsEnabled: false, cashbackEnabled: false, walletRedemptionEnabled: false }, { merge: true });
    await serviceRef.set({ active: true, catalogVisible: true, branchIds: [branchId], nameAr: 'خدمة اختبار', nameEn: 'Synthetic service', price: 25, duration: 30 });
    await gateRef.set({ state: 'OPEN', activated: true, testOnly: true, attemptId: runId });

    const request = {
      auth: { uid, token: { ...claims, auth_time: Math.ceil(Date.now() / 1000), email: `${uid}@qa.example.test`, name: 'Synthetic cashier' } },
      data: {
        idempotencyKey: operationId,
        branchId,
        customer: { firstName: 'Synthetic', lastName: 'Bridge', phone },
        items: [{ id: serviceId, kind: 'service', qty: 1, workerId: 'none' }],
        paymentMethod: 'cash',
        paid: true,
        offline: { version: 1, shiftId: 'shift-placeholder', dateKey, total: 25, prices: [{ id: serviceId, kind: 'service', qty: 1, unitPrice: 25 }] },
        rawRequest: { ip: '127.0.0.1', headers: {} },
      },
      rawRequest: { ip: '127.0.0.1', headers: {} },
    };

    const opened = await handlers.openCashShift.run({ ...request, data: { branchId, openingCash: 0, idempotencyKey: `bridge-shift-${runId}` } });
    shiftId = opened.shiftId;
    request.data.offline.shiftId = shiftId;

    await gateRef.delete();
    await assert.rejects(handlers.syncOfflinePosOrder.run(request), { code: 'unavailable' });
    assert.equal((await db.collection('bookings').where('offlineOperationId', '==', operationId).get()).size, 0);
    assert.equal((await db.collection('revenueLedger').where('createdBy', '==', uid).get()).size, 0);
    assert.equal((await db.collection('cashMovements').where('actorUid', '==', uid).get()).size, 0);
    assert.equal((await db.doc(`cashShifts/${shiftId}`).get()).data().cashSales, 0);

    await gateRef.set({ state: 'OPEN', activated: true, testOnly: true, attemptId: runId });
    await gateRef.set({ state: 'PAUSED', activated: true, testOnly: true, attemptId: runId });
    await assert.rejects(handlers.syncOfflinePosOrder.run(request), { code: 'unavailable' });
    assert.equal((await db.collection('bookings').where('offlineOperationId', '==', operationId).get()).size, 0);
    assert.equal((await db.collection('revenueLedger').where('createdBy', '==', uid).get()).size, 0);
    assert.equal((await db.collection('cashMovements').where('actorUid', '==', uid).get()).size, 0);
    assert.equal((await db.doc(`posOrderGuards/${operationGuardId}`).get()).exists, false);
    assert.equal((await db.doc(`cashShifts/${shiftId}`).get()).data().cashSales, 0);

    await gateRef.set({ state: 'OPEN', activated: true, testOnly: true, attemptId: runId });
    const first = await handlers.syncOfflinePosOrder.run(request);
    bookingCode = first.bookingCode;
    assert.equal(first.offlineOperationId, operationId);
    const retry = await handlers.syncOfflinePosOrder.run(request);
    assert.equal(retry.bookingCode, bookingCode);
    assert.equal(retry.offlineOperationId, operationId);
    assert.equal(retry.idempotent, true);
    assert.equal((await db.collection('bookings').where('offlineOperationId', '==', operationId).get()).size, 1);
    assert.equal((await db.collection('revenueLedger').where('bookingId', '==', bookingCode).get()).size, 1);
    assert.equal((await db.collection('cashMovements').where('bookingId', '==', bookingCode).get()).size, 1);
    assert.equal((await db.doc(`cashShifts/${shiftId}`).get()).data().cashSales, 25);
  } finally {
    if (fixtureOwned) {
      await gateRef.delete().catch(() => {});
      if (bookingCode) {
        await db.doc(`bookings/${bookingCode}`).delete().catch(() => {});
        await db.doc(`revenueLedger/payment_${bookingCode}`).delete().catch(() => {});
        await db.doc(`cashMovements/sale_${bookingCode}`).delete().catch(() => {});
        await db.doc(`activityLogs/pos_discount_${createHash('sha256').update(`${uid}|${operationId}`).digest('hex').slice(0, 32)}`).delete().catch(() => {});
        await db.collection('activityLogs').where('actorUid', '==', uid).get().then(s => Promise.all(s.docs.map(d => d.ref.delete()))).catch(() => {});
      }
      await db.doc(`posOrderGuards/${operationGuardId}`).delete().catch(() => {});
      await db.doc(`rateLimits/${rateLimitId}`).delete().catch(() => {});
      await db.doc(`customers/${phoneHash}`).delete().catch(() => {});
      if (shiftId) await db.doc(`cashShifts/${shiftId}`).delete().catch(() => {});
      await db.doc(`cashShiftState/${branchId}`).delete().catch(() => {});
      await serviceRef.delete().catch(() => {});
      await settingsRef.delete().catch(() => {});
      await branchRef.delete().catch(() => {});
      await userRef.delete().catch(() => {});
      await auth.deleteUser(uid).catch(() => {});
    }
  }
});
