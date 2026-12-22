import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { initializeApp, deleteApp } from 'firebase-admin/app';
import { getFirestore, FieldValue, Timestamp } from 'firebase-admin/firestore';
import { acquireFinancialBarrierOperation, initializeFinancialWriteBarrier, installFinancialWriteBarrier, pauseFinancialWrites, runFinancialWrite } from '../src/financial-write-barrier.js';

const host = process.env.FIRESTORE_EMULATOR_HOST || '';
const projectId = process.env.GCLOUD_PROJECT || process.env.GOOGLE_CLOUD_PROJECT || '';

test('current barrier bridge against the already-running loopback Firestore Emulator', { skip: !host }, async () => {
  assert.match(host, /^(127\.0\.0\.1|localhost):\d+$/);
  assert.equal(projectId, 'demo-el-mezaen-local');

  const runId = randomUUID();
  const app = initializeApp({ projectId }, `barrier-emulator-${runId}`);
  const db = getFirestore(app);
  const controlPath = `qaFinancialBarrierControls/${runId}`;
  const control = db.doc(controlPath);
  const paths = [
    `bookings/${runId}`,
    `revenueLedger/${runId}`,
    `cashMovements/${runId}`,
    `posOrderGuards/${runId}`,
    `workerMonthlyTotals/2026-12_${runId}`,
    `attendanceDays/${runId}`,
    `expenses/${runId}`,
    `payrollPayments/${runId}`,
  ];

  try {
    assert.equal((await control.get()).exists, false);
    for (const path of paths) assert.equal((await db.doc(path).get()).exists, false, `unexpected fixture collision: ${path}`);
    await control.set({ state: 'OPEN', testOnly: true });
    installFinancialWriteBarrier(db, { controlPath });

    await db.runTransaction(tx => {
      tx.create(db.doc(paths[0]), { operationId: `${runId}-atomic`, total: 75 });
      tx.create(db.doc(paths[1]), { operationId: `${runId}-atomic`, amount: 75 });
      tx.create(db.doc(paths[2]), { operationId: `${runId}-atomic`, amount: 75 });
    });
    assert.equal((await db.doc(paths[0]).get()).data().operationId, `${runId}-atomic`);
    assert.equal((await db.doc(paths[1]).get()).data().amount, 75);
    assert.equal((await db.doc(paths[2]).get()).data().amount, 75);

    await control.set({ state: 'PAUSED', testOnly: true });
    for (const path of [paths[4], paths[5], paths[6], paths[7]]) {
      await assert.rejects(db.runTransaction(tx => tx.set(db.doc(path), { operationId: runId })), { code: 'unavailable' });
    }
    await assert.rejects(runFinancialWrite(db, db.doc(`expenses/${runId}-direct`), (tx, ref) => tx.set(ref, { operationId: runId })), { code: 'unavailable' });
    const deniedBatch = db.batch().set(db.doc(`settings/${runId}`), { marker: runId });
    await assert.rejects(deniedBatch.commit(), { code: 'unavailable' });
    for (const path of [paths[4], paths[5], paths[6], paths[7], `expenses/${runId}-direct`, `settings/${runId}`]) {
      assert.equal((await db.doc(path).get()).exists, false, `blocked write partially persisted: ${path}`);
    }

    let releaseInFlight;
    let announceStarted;
    const started = new Promise(resolve => { announceStarted = resolve; });
    const waitToFinish = new Promise(resolve => { releaseInFlight = resolve; });
    const inFlight = db.runTransaction(async tx => {
      tx.create(db.doc(`revenueLedger/${runId}-in-flight`), { operationId: `${runId}-in-flight` });
      announceStarted();
      await waitToFinish;
    });
    await started;
    await control.set({ state: 'PAUSED', testOnly: true });
    releaseInFlight();
    await assert.rejects(inFlight, { code: 'unavailable' });
    assert.equal((await db.doc(`revenueLedger/${runId}-in-flight`).get()).exists, false);

    const operationId = runId;
    const synchronize = () => db.runTransaction(async tx => {
      const guardRef = db.doc(paths[3]);
      const existing = await tx.get(guardRef);
      if (existing.exists) return existing.data();
      tx.create(guardRef, { operationId, bookingId: operationId });
      tx.create(db.doc(`bookings/${operationId}-offline`), { operationId, total: 31 });
      tx.create(db.doc(`revenueLedger/${operationId}-offline`), { operationId, amount: 31 });
      tx.create(db.doc(`cashMovements/${operationId}-offline`), { operationId, amount: 31 });
      return { operationId };
    });
    await assert.rejects(synchronize(), { code: 'unavailable' });
    assert.equal((await db.doc(paths[3]).get()).exists, false);

    await control.set({ state: 'OPEN', testOnly: true });
    await synchronize();
    await synchronize();
    assert.equal((await db.doc(paths[3]).get()).data().operationId, operationId);
    for (const suffix of ['bookings', 'revenueLedger', 'cashMovements']) {
      assert.equal((await db.collection(suffix).where('operationId', '==', operationId).get()).size, 1, `${suffix} count`);
    }
  } finally {
    await control.set({ state: 'OPEN', testOnly: true }).catch(() => {});
    for (const path of paths) await db.doc(path).delete().catch(() => {});
    for (const path of [`revenueLedger/${runId}-in-flight`, `expenses/${runId}-direct`, `settings/${runId}`, `bookings/${runId}-offline`, `revenueLedger/${runId}-offline`, `cashMovements/${runId}-offline`]) {
      await db.doc(path).delete().catch(() => {});
    }
    await control.delete().catch(() => {});
    await deleteApp(app);
  }
});

test('missing lease counter fails closed when operation records already exist', { skip: !host }, async () => {
  assert.match(host, /^(127\.0\.0\.1|localhost):\d+$/);
  assert.equal(projectId, 'demo-el-mezaen-local');
  const runId = randomUUID();
  const app = initializeApp({ projectId }, `barrier-lease-integrity-${runId}`);
  const db = getFirestore(app);
  const control = db.doc(`qaFinancialBarrierControls/lease-${runId}`);
  const operationId = createHash('sha256').update(runId).digest('hex').slice(0, 32);
  const operationRef = db.doc(`financialBarrierOperations/${operationId}`);
  try {
    assert.equal((await control.get()).exists, false);
    assert.equal((await operationRef.get()).exists, false);
    installFinancialWriteBarrier(db, { controlPath: control.path });
    await operationRef.set({ state: 'IN_DOUBT', testOnly: true, runId });
    await assert.rejects(initializeFinancialWriteBarrier(db), { code: 'unavailable' });
    assert.equal((await control.get()).exists, false, 'bootstrap must not open a missing gate over an orphaned lease');
    await operationRef.delete();
    await control.set({ state: 'OPEN', activeOperationCount: 0, testOnly: true, runId });
    await acquireFinancialBarrierOperation(db, { operationId, operation: 'test.lease', actorHash: 'a'.repeat(32), subjectHash: 'b'.repeat(32) });
    await control.update({ activeOperationCount: FieldValue.delete() });
    await assert.rejects(pauseFinancialWrites(db), { code: 'failed-precondition' });
    await assert.rejects(initializeFinancialWriteBarrier(db), { code: 'unavailable' });
    await assert.rejects(acquireFinancialBarrierOperation(db, { operationId: 'c'.repeat(32), operation: 'test.second', actorHash: 'a'.repeat(32), subjectHash: 'd'.repeat(32) }), { code: 'unavailable' });
    assert.equal((await control.get()).data().state, 'OPEN');
    assert.equal((await control.get()).data().activeOperationCount, undefined);
    assert.equal((await operationRef.get()).data().state, 'ACTIVE');
  } finally {
    await operationRef.delete().catch(() => {});
    await control.delete().catch(() => {});
    await deleteApp(app);
  }
});

test('actual local Eventarc booking trigger and Scheduler attendance writer are held by the same barrier', { skip: !host }, async () => {
  assert.match(host, /^(127\.0\.0\.1|localhost):\d+$/);
  assert.equal(projectId, 'demo-el-mezaen-local');
  const functions = await import('../src/index.js');
  const db = getFirestore();
  assert.equal(db.projectId, 'demo-el-mezaen-local');

  const runId = randomUUID();
  const control = db.doc('systemControls/financialWriteBarrier');
  assert.equal((await control.get()).exists, false, 'unexpected pre-existing synthetic barrier control');
  const dueRows = await db.collection('attendanceShiftQueue').where('state', '==', 'ACTIVE').where('dueAt', '<=', Timestamp.now()).limit(1).get();
  const dueNotices = await db.collection('attendanceShiftNotifications').where('deliveryState', 'in', ['PENDING', 'SENDING']).where('nextAttemptAt', '<=', Timestamp.now()).limit(1).get();
  assert.equal(dueRows.size, 0, 'refusing to run sweep with pre-existing due attendance work');
  assert.equal(dueNotices.size, 0, 'refusing to run sweep with pre-existing push work');

  const uid = `qa_worker_${runId}`;
  const workerKey = createHash('sha256').update(uid).digest('hex').slice(0, 32);
  const attendancePath = `attendanceDays/${runId}`;
  const queuePath = `attendanceShiftQueue/${workerKey}`;
  const bookingId = `qa_event_${runId}`;
  const bookingRef = db.doc(`bookings/${bookingId}`);
  const eventFailureId = createHash('sha256').update(`syncWorkerBookingNotifications|${runId}`).digest('hex');

  try {
    await db.doc(attendancePath).set({ userId: uid, staffId: uid, branchId: 'talkha', accountRole: 'worker', status: 'PRESENT', startedAt: Timestamp.fromMillis(Date.now() - 120000), scheduledEndAt: Timestamp.fromMillis(Date.now() - 60000), plannedMinutes: 1 });
    await db.doc(queuePath).set({ state: 'ACTIVE', uid, staffId: uid, branchId: 'talkha', recordPath: attendancePath, dueAt: Timestamp.fromMillis(Date.now() - 60000), startedAt: Timestamp.fromMillis(Date.now() - 120000), plannedMinutes: 1 });
    const before = { source: 'pos', status: 'pending', branchId: 'talkha', bookingDate: new Date(Date.now() + 86400000).toISOString().slice(0, 10), bookingTime: '12:00', staffId: uid, workerIds: [uid], orderRevision: 1 };
    await bookingRef.set(before);
    const beforeSnapshot = await bookingRef.get();
    await bookingRef.update({ status: 'confirmed', updatedAt: Timestamp.now() });
    const afterSnapshot = await bookingRef.get();
    const event = { id: runId, source: '//firestore.googleapis.com/projects/demo-el-mezaen-local/databases/(default)', type: 'google.cloud.firestore.document.v1.written', time: new Date().toISOString(), params: { bookingId }, data: { before: beforeSnapshot, after: afterSnapshot } };

    await control.set({ state: 'PAUSED', testOnly: true, attemptId: runId });
    await assert.rejects(functions.syncWorkerBookingNotifications.run(event), { code: 'unavailable' });
    const unchangedBooking = await bookingRef.get();
    assert.equal(unchangedBooking.data().status, 'confirmed');
    assert.equal(unchangedBooking.data().workerNotificationStatus, undefined);
    assert.equal((await db.doc(`workerBookingReminders/${bookingId}`).get()).exists, false);
    assert.equal((await db.collection('workerNotifications').where('bookingId', '==', bookingId).limit(1).get()).size, 0);
    assert.equal((await db.collection('revenueLedger').where('bookingId', '==', bookingId).limit(1).get()).size, 0);

    await assert.rejects(functions.finishAttendanceShifts.run(), { code: 'unavailable' });
    assert.equal((await db.doc(attendancePath).get()).data().status, 'PRESENT');
    assert.equal((await db.doc(queuePath).get()).data().state, 'ACTIVE');
    assert.equal((await db.collection('attendanceShiftNotifications').where('uid', '==', uid).limit(1).get()).size, 0);
  } finally {
    await control.set({ state: 'OPEN', testOnly: true, attemptId: runId }).catch(() => {});
    await db.doc(attendancePath).delete().catch(() => {});
    await db.doc(queuePath).delete().catch(() => {});
    await bookingRef.delete().catch(() => {});
    await db.doc(`workerBookingReminders/${bookingId}`).delete().catch(() => {});
    await db.collection('workerNotifications').where('bookingId', '==', bookingId).get().then(snapshot => Promise.all(snapshot.docs.map(doc => doc.ref.delete()))).catch(() => {});
    await db.doc(`backgroundEventFailures/${eventFailureId}`).delete().catch(() => {});
    await db.collection('attendanceShiftNotifications').where('uid', '==', uid).get().then(snapshot => Promise.all(snapshot.docs.map(doc => doc.ref.delete()))).catch(() => {});
    await control.delete().catch(() => {});
  }
});

