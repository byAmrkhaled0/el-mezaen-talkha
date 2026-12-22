import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { fixtureData } from './helpers/business-dashboard-fixture.mjs';

// Deliberately refuses real projects, remote hosts and another suite's project.
assert.equal(process.env.GCLOUD_PROJECT, 'demo-el-mezaen-inventory-scope');
assert.equal(process.env.FIRESTORE_EMULATOR_HOST, '127.0.0.1:18087');
assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST, '127.0.0.1:19097');
const require = createRequire(new URL('../functions/package.json', import.meta.url));
const { getBusinessDashboard } = await import('../functions/src/index.js');
const { getFirestore, Transaction, Query } = require('firebase-admin/firestore');
const auth = require('firebase-admin/auth').getAuth(), db = getFirestore();
const branches = ['talkha', 'mashaya'], actors = {}, createdDocs = new Set(), createdUsers = [];
const collections = ['users', 'staff', 'revenueLedger', 'inventoryItems', 'expenses', 'drinks', 'payrollPayments', 'reviews', 'bookings'];
const evidence = [];
let active, ready = false;
const get = Transaction.prototype.get, aggregate = Query.prototype.aggregate;
Transaction.prototype.get = async function (...args) {
  const snapshot = await get.apply(this, args);
  if (active && args[0]?._queryOptions?.collectionId === 'revenueLedger') active.ledgerPages.push(snapshot.size);
  return snapshot;
};
Query.prototype.aggregate = function (...args) {
  if (active && this._queryOptions?.collectionId === 'revenueLedger') active.ledgerAggregates++;
  return aggregate.apply(this, args);
};
async function seed(data) {
  const entries = Object.entries(data).flatMap(([collection, rows]) => rows.map(({ id, ...row }) => [`${collection}/${id}`, row]));
  for (let i = 0; i < entries.length; i += 400) {
    const batch = db.batch();
    for (const [path, row] of entries.slice(i, i + 400)) { createdDocs.add(path); batch.set(db.doc(path), row); }
    await batch.commit();
  }
}
async function actor(role, branch) {
  const uid = `scope-quality-${role}-${branch || 'all'}`;
  const claims = { role, branchIds: branch ? [branch] : branches };
  await auth.createUser({ uid }); createdUsers.push(uid);
  await auth.setCustomUserClaims(uid, claims);
  await seed({ users: [{ id: uid, ...claims, active: true }] });
  const token = await auth.createCustomToken(uid);
  const response = await fetch('http://127.0.0.1:19097/identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=demo-key', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token, returnSecureToken: true })
  });
  assert.equal(response.status, 200);
  return { uid, token: await auth.verifyIdToken((await response.json()).idToken) };
}
async function call(identity, branchId, scope) {
  assert.equal(ready, true, 'isolated setup must succeed before any handler call');
  const metrics = { ledgerPages: [], ledgerAggregates: 0 }; active = metrics;
  try {
    const value = await getBusinessDashboard.run({ auth: identity, data: { branchId, month: '2026-11', ...(scope === undefined ? {} : { scope }) }, rawRequest: { ip: '127.0.0.1', headers: {} } });
    return { value, metrics };
  } finally { active = undefined; }
}
after(async () => {
  Transaction.prototype.get = get; Query.prototype.aggregate = aggregate;
  for (const uid of createdUsers) await auth.deleteUser(uid);
  const paths = [...createdDocs];
  for (let i = 0; i < paths.length; i += 400) {
    const batch = db.batch();
    for (const path of paths.slice(i, i + 400)) batch.delete(db.doc(path));
    await batch.commit();
  }
  if (process.env.INVENTORY_SDK_EVIDENCE_PATH) writeFileSync(process.env.INVENTORY_SDK_EVIDENCE_PATH, JSON.stringify(evidence, null, 2));
});
test('requires a clean isolated emulator dataset and creates real Auth identities', async () => {
  for (const collection of collections) assert.equal((await db.collection(collection).limit(1).get()).empty, true, `${collection}: use a fresh emulator project; this test does not delete unrelated data`);
  actors.admin = await actor('admin');
  for (const branch of branches) {
    actors[`manager-${branch}`] = await actor('manager', branch);
    actors[`cashier-${branch}`] = await actor('cashier', branch);
  }
  ready = true;
});
for (const n of [0, 100, 500, 1000]) {
  test(`seed ${n} synthetic ledger entries per branch`, () => { assert.equal(ready, true, 'setup failed; do not write fixtures'); return seed(fixtureData(n)); });
  for (const branch of branches) for (const role of ['admin', 'manager']) {
    test(`${role}/${branch}/${n}: complete inventory, no ledger retrieval, unchanged full finances`, async () => {
      const identity = actors[role === 'admin' ? 'admin' : `manager-${branch}`];
      const full = await call(identity, branch);
      const inventory = await call(identity, branch, 'inventory');
      const fullAgain = await call(identity, branch, 'full');
      assert.deepEqual(fullAgain.value, full.value);
      assert.equal(full.value.stats.grossRevenue, n * 100);
      const worker = full.value.payroll.find(row => row.id === `worker-${branch}`);
      assert.equal(worker.revenue, n * 100);
      assert.equal(worker.netSalary, n >= 100 ? 1100 : 1000);
      assert.equal(inventory.value.scope, 'inventory');
      assert.equal(inventory.value.inventory.length, 2);
      assert.ok(inventory.value.inventory.every(row => row.branchId === branch));
      assert.deepEqual(inventory.value.inventory, full.value.inventory);
      for (const key of ['inventoryValue', 'productPurchaseCost', 'productStockValue', 'productLowStock', 'lowStockCount']) assert.equal(inventory.value.stats[key], full.value.stats[key]);
      assert.equal(inventory.value.stats.productStockValue, 70);
      assert.equal(inventory.value.stats.productPurchaseCost, 500);
      for (const key of ['payroll', 'expenses', 'drinks', 'reviews']) assert.ok(!(key in inventory.value));
      assert.ok(!('grossRevenue' in inventory.value.stats));
      assert.deepEqual(inventory.metrics, { ledgerPages: [], ledgerAggregates: 0 });
      assert.equal(full.metrics.ledgerPages.reduce((sum, count) => sum + count, 0), n);
      evidence.push({ role, branch, n, sdk: true, before: full.metrics, after: inventory.metrics, inventoryEqual: true, financialEqual: true });
    });
  }
}
for (const branch of branches) {
  test(`${branch}: manager cannot cross branches; cashier cannot elevate inventory access`, async () => {
    await assert.rejects(call(actors[`manager-${branch}`], branches.find(b => b !== branch), 'inventory'), error => error.code === 'permission-denied');
    await assert.rejects(call(actors[`cashier-${branch}`], branch, 'inventory'), error => error.code === 'permission-denied');
  });
}
test('invalid scope, stale claims and missing authentication are rejected', async () => {
  await assert.rejects(call(actors.admin, 'talkha', 'payroll'), error => error.code === 'invalid-argument');
  await assert.rejects(call(null, 'talkha', 'inventory'), error => ['unauthenticated', 'permission-denied'].includes(error.code));
  const cashier = actors['cashier-talkha'];
  await assert.rejects(call({ ...cashier, token: { ...cashier.token, role: 'manager' } }, 'talkha', 'inventory'), error => error.code === 'permission-denied');
});
