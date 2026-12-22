import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';

// Never run this synthetic-data suite against a real Firebase project.
assert.equal(process.env.GCLOUD_PROJECT, 'demo-el-mezaen-gate');
assert.equal(process.env.FIRESTORE_EMULATOR_HOST, '127.0.0.1:18087');
assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST, '127.0.0.1:19097');
const require = createRequire(new URL('../functions/package.json', import.meta.url));
const handlers = await import('../functions/src/index.js');
const { getFirestore, Transaction } = require('firebase-admin/firestore');
const auth = require('firebase-admin/auth').getAuth(), db = getFirestore();
const branches = ['talkha', 'mashaya'], sizes = [0, 1, 499, 500, 501, 1000, 1001];
const evidence = [], actors = {}, fixtures = new Map();
const worker = (branch, suffix) => `pagination-${branch}-${suffix}`;
let activePages;
const originalGet = Transaction.prototype.get;
Transaction.prototype.get = async function (...args) {
  const snapshot = await originalGet.apply(this, args);
  if (activePages && args[0]?._queryOptions?.collectionId === 'revenueLedger') {
    activePages.push(snapshot.docs.map(doc => ({ id: doc.id, dateKey: doc.data().dateKey })));
  }
  return snapshot;
};
after(() => {
  Transaction.prototype.get = originalGet;
  if (process.env.LEDGER_EVIDENCE_PATH) writeFileSync(process.env.LEDGER_EVIDENCE_PATH, JSON.stringify(evidence, null, 2));
});

async function identity(role, branch) {
  const uid = `pagination-${role}-${branch || 'all'}`;
  const claims = { role, branchIds: branch ? [branch] : branches };
  await auth.createUser({ uid });
  await auth.setCustomUserClaims(uid, claims);
  await db.doc(`users/${uid}`).set({ ...claims, active: true });
  // Obtain and verify a real emulator-issued ID token, including custom claims.
  const token = await auth.createCustomToken(uid);
  const response = await fetch('http://127.0.0.1:19097/identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=demo-key', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token, returnSecureToken: true })
  });
  assert.equal(response.status, 200);
  return { uid, token: await auth.verifyIdToken((await response.json()).idToken) };
}
const call = (actor, branchId, month) => handlers.getBusinessDashboard.run({
  auth: actor, data: { branchId, month }, rawRequest: { ip: '127.0.0.1', headers: {} }
});
async function seed(entries) {
  for (let i = 0; i < entries.length; i += 400) {
    const batch = db.batch();
    for (const [path, data] of entries.slice(i, i + 400)) batch.set(db.doc(path), data);
    await batch.commit();
  }
}
function ledgerFixture(branch, month, count, mixed = false) {
  const a = worker(branch, 'a'), b = worker(branch, 'b');
  const entries = [], expected = { a: 0, b: 0, gross: 0, drinks: 0 };
  const special = [
    // Legacy booking proportional attribution: 150 services + 50 product, discounted to 100.
    [{ amount: 100, staffId: a, bookingId: `pagination-${branch}-legacy` }, 75, 0, 100, 0],
    // Signed refund, adjustment, shared attribution, explicit zero, missing amount.
    [{ amount: -40, workerBreakdown: { [a]: -30, [b]: -10 }, revenueBreakdown: { services: -40 } }, -30, -10, -40, 0],
    [{ amount: 25, workerBreakdown: { [b]: 25 }, revenueBreakdown: { services: 25 } }, 0, 25, 25, 0],
    [{ amount: 100, workerBreakdown: { [a]: 60, [b]: 20 }, revenueBreakdown: { services: 80, drinks: 20 } }, 60, 20, 100, 20],
    [{ amount: 100, staffId: a, workerBreakdown: { [a]: 0 }, revenueBreakdown: { services: 100 } }, 0, 0, 100, 0],
    [{ staffId: b }, 0, 0, 0, 0],
    [{ amount: 80, staffId: b }, 0, 80, 80, 0],
    [{ amount: 50 }, 0, 0, 50, 0]
  ];
  for (let i = 0; i < count; i++) {
    const regular = { amount: 100, workerBreakdown: { [i % 2 ? b : a]: 100 }, revenueBreakdown: { services: 100 } };
    const [data, earnedA, earnedB, gross, drinks] = mixed && i < special.length ? special[i] : [regular, i % 2 ? 0 : 100, i % 2 ? 100 : 0, 100, 0];
    // Equal dateKey deliberately spans every page; document IDs are the tie-breaker.
    entries.push([`revenueLedger/pagination-${branch}-${month}-${String(i).padStart(5, '0')}`, { branchId: branch, dateKey: `${month}-15`, ...data }]);
    expected.a += earnedA; expected.b += earnedB; expected.gross += gross; expected.drinks += drinks;
  }
  return { entries, expected, month, count };
}
function checkFinancial(result, branch, expected) {
  assert.equal(result.stats.grossRevenue, expected.gross);
  assert.equal(result.stats.totalExpenses, 0);
  assert.equal(result.stats.netProfit, expected.gross);
  assert.equal(result.stats.drinkRevenue, expected.drinks);
  assert.equal(result.payroll.length, 2);
  for (const [suffix, base, target, bonusAmount, adjustment] of [['a', 1000, 20000, 100, 25], ['b', 800, 10000, 200, -10]]) {
    const row = result.payroll.find(item => item.id === worker(branch, suffix));
    assert.ok(row); assert.deepEqual(row.branchIds, [branch]);
    const revenue = expected[suffix], achieved = revenue >= target;
    assert.equal(row.revenue, revenue);
    assert.equal(row.targetAchieved, achieved);
    assert.equal(row.bonus, achieved ? bonusAmount : 0);
    assert.equal(row.netSalary, base + adjustment + (achieved ? bonusAmount : 0));
    assert.equal(row.progressPercent, Math.max(0, Math.min(100, Math.round(revenue / target * 100))));
  }
}
async function checkedCall(actor, branch, fixture) {
  const pages = []; activePages = pages;
  let record;
  try {
    const result = await call(actor, branch, fixture.month);
    record = { role: actor.token.role, branch, month: fixture.month, rows: fixture.count, status: 'success', pages: pages.map(page => page.length), returnedLedgerDocuments: pages.flat().length, stats: result.stats, payroll: result.payroll };
    evidence.push(record);
    checkFinancial(result, branch, fixture.expected);
    const ids = pages.flat().map(row => row.id);
    const expectedIds = fixture.entries.map(([path]) => path.split('/')[1]).sort();
    assert.deepEqual(ids, expectedIds, 'all ledger IDs, once, in deterministic order');
    assert.equal(new Set(ids).size, fixture.count);
    assert.ok(pages.flat().every(row => row.dateKey === `${fixture.month}-15`), 'ordered field survives projection');
    assert.equal(pages.length, Math.floor(fixture.count / 500) + 1);
    return result;
  } catch (error) {
    if (record) record.regressionGuardError = error.message;
    else evidence.push({ role: actor.token.role, branch, month: fixture.month, rows: fixture.count, status: 'failure', pages: pages.map(page => page.length), error: error.message });
    throw error;
  } finally { activePages = undefined; }
}

test('seed isolated synthetic Auth and Firestore fixtures', async () => {
  actors.admin = await identity('admin');
  for (const branch of branches) {
    actors[`manager-${branch}`] = await identity('manager', branch);
    actors[`cashier-${branch}`] = await identity('cashier', branch);
    await seed([
      [`staff/${worker(branch, 'a')}`, { active: true, branchIds: [branch], baseSalary: 1000, monthlyTarget: 20000, targetBonusPercent: 10, adjustment: 25 }],
      [`staff/${worker(branch, 'b')}`, { active: true, branchIds: [branch], baseSalary: 800, monthlyTarget: 10000, targetBonusPercent: 25, adjustment: -10 }],
      [`bookings/pagination-${branch}-legacy`, { branchId: branch, items: [{ kind: 'service', lineTotal: 150 }, { kind: 'product', lineTotal: 50 }] }]
    ]);
    for (const [index, count] of sizes.entries()) {
      const fixture = ledgerFixture(branch, `2030-${String(index + 1).padStart(2, '0')}`, count);
      fixtures.set(`${branch}-${count}`, fixture); await seed(fixture.entries);
    }
    const mixed = ledgerFixture(branch, '2030-08', 1001, true);
    fixtures.set(`${branch}-mixed`, mixed); await seed(mixed.entries);
    await seed([
      [`revenueLedger/pagination-${branch}-missing-date`, { branchId: branch, amount: 999999, staffId: worker(branch, 'a') }],
      [`revenueLedger/pagination-${branch}-invalid-date`, { branchId: branch, dateKey: 'invalid', amount: 999999 }],
      [`revenueLedger/pagination-${branch}-other-month`, { branchId: branch, dateKey: '2029-12-31', amount: 999999 }]
    ]);
  }
});
for (const branch of branches) for (const role of ['admin', 'manager']) for (const size of sizes) {
  test(`${role} ${branch}: complete and reconciled ${size}-entry ledger`, () => checkedCall(actors[role === 'admin' ? role : `${role}-${branch}`], branch, fixtures.get(`${branch}-${size}`)));
}
for (const branch of branches) {
  test(`${branch}: legacy/current, refunds, adjustments, multiple workers and excluded records reconcile`, async () => {
    const fixture = fixtures.get(`${branch}-mixed`);
    const admin = await checkedCall(actors.admin, branch, fixture);
    const manager = await checkedCall(actors[`manager-${branch}`], branch, fixture);
    assert.deepEqual(manager, admin);
  });
  test(`${branch}: manager cannot read the other branch`, async () => {
    await assert.rejects(call(actors[`manager-${branch}`], branches.find(value => value !== branch), '2030-08'), error => error.code === 'permission-denied');
  });
  test(`${branch}: cashier receives no payroll or sensitive totals and cannot cross branches`, async () => {
    activePages = []; const pages = activePages;
    try {
      const result = await call(actors[`cashier-${branch}`], branch, '2030-08');
      assert.deepEqual(result.payroll, []); assert.deepEqual(result.expenses, []);
      for (const key of ['grossRevenue', 'totalExpenses', 'netProfit', 'drinkRevenue']) assert.equal(result.stats[key], 0);
      assert.equal(pages.length, 0);
      await assert.rejects(call(actors[`cashier-${branch}`], branches.find(value => value !== branch), '2030-08'), error => error.code === 'permission-denied');
    } finally { activePages = undefined; }
  });
}
test('Admin all-branch results are complete across interleaved page boundaries', async () => {
  activePages = []; const pages = activePages;
  try {
    const result = await call(actors.admin, 'all', '2030-08');
    const expected = branches.map(branch => fixtures.get(`${branch}-mixed`));
    assert.equal(result.stats.grossRevenue, expected.reduce((sum, fixture) => sum + fixture.expected.gross, 0));
    assert.equal(result.payroll.length, 4);
    for (const branch of branches) checkFinancial({ ...result, payroll: result.payroll.filter(row => row.branchIds.includes(branch)), stats: { ...result.stats, grossRevenue: fixtures.get(`${branch}-mixed`).expected.gross, netProfit: fixtures.get(`${branch}-mixed`).expected.gross, drinkRevenue: fixtures.get(`${branch}-mixed`).expected.drinks } }, branch, fixtures.get(`${branch}-mixed`).expected);
    const actual = pages.flat().map(row => row.id), ids = expected.flatMap(fixture => fixture.entries.map(([path]) => path.split('/')[1])).sort();
    assert.deepEqual(actual, ids); assert.equal(new Set(actual).size, 2002);
    assert.deepEqual(pages.map(page => page.length), [500, 500, 500, 500, 2]);
  } finally { activePages = undefined; }
});
test('unauthenticated, stale claims and invalid month never return financial data', async () => {
  await assert.rejects(call(null, 'talkha', '2030-08'), error => ['unauthenticated', 'permission-denied'].includes(error.code));
  await assert.rejects(call({ ...actors['cashier-talkha'], token: { ...actors['cashier-talkha'].token, role: 'manager' } }, 'talkha', '2030-08'), error => error.code === 'permission-denied');
  await assert.rejects(call(actors.admin, 'talkha', 'invalid'), error => error.code === 'invalid-argument');
});
