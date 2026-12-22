import test from 'node:test';
import assert from 'node:assert/strict';
import { initializeApp, deleteApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import {
  installFinancialWriteBarrier,
  runFinancialWrite,
} from '../src/financial-write-barrier.js';

const CONTROL = 'systemControls/financialWriteBarrier';

class Ref {
  constructor(path) { this.path = path; }
}

class Tx {
  constructor(db) { this.db = db; this.writes = []; this.gateVersion = null; }
  async get(ref) {
    if (ref.path === CONTROL) {
      this.db.gateReads += 1;
      this.gateVersion = this.db.gateVersion;
      const state = this.db.gateState;
      return { exists: state !== null, data: () => ({ state }) };
    }
    const value = this.db.docs.get(ref.path);
    return { exists: value !== undefined, data: () => value };
  }
  set(ref, data, options) { this.writes.push({ method: 'set', ref, data, options }); return this; }
  create(ref, data) { this.writes.push({ method: 'create', ref, data }); return this; }
  update(ref, data) { this.writes.push({ method: 'update', ref, data }); return this; }
  delete(ref) { this.writes.push({ method: 'delete', ref }); return this; }
}

class Batch {
  constructor(db) { this.db = db; this.writes = []; this.committed = false; }
  set(ref, data, options) { this.writes.push({ method: 'set', args: [ref, data, options] }); return this; }
  create(ref, data) { this.writes.push({ method: 'create', args: [ref, data] }); return this; }
  update(ref, data) { this.writes.push({ method: 'update', args: [ref, data] }); return this; }
  delete(ref) { this.writes.push({ method: 'delete', args: [ref] }); return this; }
  async commit() {
    if (this.committed) throw new Error('already committed');
    this.committed = true;
    this.db.apply(this.writes.map(({ method, args }) => ({ method, ref: args[0], data: args[1], options: args[2] })));
    return [];
  }
}

class Db {
  constructor() { this.docs = new Map(); this.gateState = null; this.gateVersion = 0; this.gateReads = 0; this.beforeCommit = null; }
  doc(path) { return new Ref(path); }
  batch() { return new Batch(this); }
  async runTransaction(callback) {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const tx = new Tx(this);
      const result = await callback(tx);
      if (this.beforeCommit) { const hook = this.beforeCommit; this.beforeCommit = null; await hook(); }
      if (tx.gateVersion !== null && tx.gateVersion !== this.gateVersion) continue;
      this.apply(tx.writes);
      return result;
    }
    throw new Error('transaction retry limit');
  }
  apply(writes) {
    for (const { method, ref, data, options } of writes) {
      const prior = this.docs.get(ref.path);
      if (method === 'create' && prior !== undefined) throw Object.assign(new Error('already exists'), { code: 'already-exists' });
      if (method === 'update' && prior === undefined) throw Object.assign(new Error('missing'), { code: 'not-found' });
      if (method === 'delete') this.docs.delete(ref.path);
      else if (method === 'update' || (method === 'set' && options?.merge)) this.docs.set(ref.path, { ...(prior || {}), ...data });
      else this.docs.set(ref.path, data);
    }
  }
}

function setup(state = null) {
  const db = new Db();
  db.gateState = state;
  installFinancialWriteBarrier(db, {
    errorFactory: (code, message) => Object.assign(new Error(message), { code }),
  });
  return db;
}

test('missing gate fails closed and commits no financial records', async () => {
  const db = setup();
  await assert.rejects(db.runTransaction(tx => {
    tx.create(db.doc('bookings/op-missing'), { total: 120 });
    tx.create(db.doc('revenueLedger/op-missing'), { amount: 120 });
  }), { code: 'unavailable' });
  assert.equal(db.docs.size, 0);
  assert.equal(db.gateReads, 1);
});

test('explicit OPEN gate allows an atomic backward-compatible financial transaction', async () => {
  const db = setup('OPEN');
  await db.runTransaction(tx => {
    tx.create(db.doc('bookings/op-open'), { total: 120 });
    tx.create(db.doc('revenueLedger/op-open'), { amount: 120 });
    tx.create(db.doc('cashMovements/op-open'), { amount: 120 });
  });
  assert.equal(db.docs.size, 3);
  assert.equal(db.gateReads, 1);
});

test('PAUSED blocks POS, wallet, payroll, inventory and booking transaction writes without partial records', async () => {
  const db = setup('PAUSED');
  for (const path of ['bookings/x', 'walletTransactions/x', 'payrollPayments/x', 'inventoryItems/x', 'bookings/y']) {
    await assert.rejects(db.runTransaction(tx => tx.create(db.doc(path), { amount: 10 })), { code: 'unavailable' });
  }
  assert.equal(db.docs.size, 0);
});

test('unrelated Admin SDK transactions remain available while financial writes are paused', async () => {
  const db = setup('PAUSED');
  await db.runTransaction(tx => tx.set(db.doc('workerNotifications/n1'), { read: true }));
  assert.equal(db.docs.get('workerNotifications/n1').read, true);
  assert.equal(db.gateReads, 0);
});

test('invalid gate configuration fails closed before any financial mutation', async () => {
  const db = setup('BROKEN');
  await assert.rejects(db.runTransaction(tx => tx.set(db.doc('cashMovements/x'), { amount: 10 })), { code: 'unavailable' });
  assert.equal(db.docs.size, 0);
});

test('in-flight transaction retries against a concurrent barrier close and commits no financial writes', async () => {
  const db = setup('OPEN');
  let callbackCount = 0;
  db.beforeCommit = async () => { db.gateState = 'PAUSED'; db.gateVersion += 1; };
  await assert.rejects(db.runTransaction(tx => {
    callbackCount += 1;
    tx.create(db.doc('revenueLedger/inflight'), { amount: 42 });
  }), { code: 'unavailable' });
  assert.equal(callbackCount, 2);
  assert.equal(db.docs.size, 0);
});

test('Admin SDK direct-write bridge uses the gate in the same transaction', async () => {
  const db = setup('PAUSED');
  await assert.rejects(runFinancialWrite(db, db.doc('expenses/e1'), (tx, ref) => tx.set(ref, { amount: 25 })), { code: 'unavailable' });
  assert.equal(db.docs.size, 0);
});

test('Firestore batches containing protected writes are atomic with the gate; unrelated batches retain normal behavior', async () => {
  const db = setup('PAUSED');
  const financeBatch = db.batch();
  financeBatch.set(db.doc('settings/public'), { currency: 'EGP' });
  financeBatch.set(db.doc('activityLogs/a1'), { action: 'settings' });
  await assert.rejects(financeBatch.commit(), { code: 'unavailable' });
  assert.equal(db.docs.size, 0);

  const ordinaryBatch = db.batch();
  ordinaryBatch.set(db.doc('activityLogs/a2'), { action: 'unrelated' });
  await ordinaryBatch.commit();
  assert.equal(db.docs.get('activityLogs/a2').action, 'unrelated');
});

test('Eventarc and Scheduler writer callbacks share the same transaction barrier', async () => {
  const db = setup('PAUSED');
  const simulatedWriters = [
    tx => tx.set(db.doc('workerMonthlyTotals/2026-12_w1'), { revenue: 300 }),
    tx => tx.update(db.doc('attendanceDays/w1_2026-12-19'), { status: 'ENDED' }),
  ];
  for (const writer of simulatedWriters) {
    await assert.rejects(db.runTransaction(writer), { code: 'unavailable' });
  }
  assert.equal(db.docs.size, 0);
});

test('offline operation identity survives pause and authorized retry remains exactly-once', async () => {
  const operationId = 'offline-op-immutable-001';
  const db = setup('PAUSED');
  const sync = () => db.runTransaction(async tx => {
    const guard = db.doc(`posOrderGuards/${operationId}`);
    if ((await tx.get(guard)).exists) return tx.get(guard);
    tx.create(guard, { operationId, bookingId: operationId });
    tx.create(db.doc(`bookings/${operationId}`), { operationId, total: 75 });
    tx.create(db.doc(`revenueLedger/${operationId}`), { operationId, amount: 75 });
    tx.create(db.doc(`cashMovements/${operationId}`), { operationId, amount: 75 });
    return { operationId };
  });
  await assert.rejects(sync(), { code: 'unavailable' });
  assert.equal(operationId, 'offline-op-immutable-001');
  assert.equal(db.docs.size, 0);

  db.gateState = 'OPEN'; db.gateVersion += 1;
  await sync();
  await sync();
  assert.equal([...db.docs.keys()].filter(path => path.startsWith('bookings/')).length, 1);
  assert.equal([...db.docs.keys()].filter(path => path.startsWith('revenueLedger/')).length, 1);
  assert.equal([...db.docs.keys()].filter(path => path.startsWith('cashMovements/')).length, 1);
  assert.equal(db.docs.get(`posOrderGuards/${operationId}`).operationId, operationId);
});

test('installed wrapper is compatible with the actual Firebase Admin Firestore API surface without connecting', async () => {
  const app = initializeApp({ projectId: 'demo-el-mezaen-local' }, `financial-barrier-${Date.now()}`);
  try {
    const db = getFirestore(app);
    const originalRunTransaction = db.runTransaction;
    const originalBatch = db.batch;
    installFinancialWriteBarrier(db);
    assert.notEqual(db.runTransaction, originalRunTransaction);
    assert.notEqual(db.batch, originalBatch);
    const staged = db.batch();
    assert.equal(staged.set(db.doc('bookings/synthetic'), { total: 1 }), staged);
  } finally {
    await deleteApp(app);
  }
});

