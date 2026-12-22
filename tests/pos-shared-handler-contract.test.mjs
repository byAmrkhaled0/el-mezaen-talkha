import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { extractPosOrderHandler, assertProtectedPosContracts, protectedPosContractNames } from './helpers/pos-order-source.mjs';

const source = readFileSync(new URL('../functions/src/index.js', import.meta.url), 'utf8');

test('both POS callable names delegate to one protected shared financial handler', () => {
  const handler = extractPosOrderHandler(source);
  assertProtectedPosContracts(handler);
  assert.equal(protectedPosContractNames().length, 15);
});

test('protected POS contract checks reject representative prohibited mutations', () => {
  const handler = extractPosOrderHandler(source);
  const negativeControls = [
    ['server pricing', 'catalogItems = await fetchPricedItems(catalogLines, branch.id)', 'catalogItems = await fetchPricedItems(catalogLines, "client")'],
    ['discount reason', 'manualDiscountAmount > 0 && !discountReason', 'manualDiscountAmount > 0 && false'],
    ['audit record', 'transaction.create(discountAuditRef, {', 'transaction.set(discountAuditRef, {'],
    ['shift validation', 'ledgerShiftInTransaction(', 'skipLedgerShiftValidation('],
    ['branch isolation', 'requireBranchAccess(request, branch.id)', 'requireBranchAccess(request, "talkha")'],
    ['authorization', 'await requireLiveStaff(request)', 'await requireLiveStaff(null)'],
    ['transaction atomicity', 'db.runTransaction(', 'db.runBatch('],
    ['idempotency', 'posOrderGuards/', 'posOrderGuard/'],
    ['client total check', 'request.data?.expectedTotal!=null&&(!Number.isFinite(request.data.expectedTotal)', 'request.data?.ignoredExpectedTotal!=null&&(!Number.isFinite(request.data.expectedTotal)'],
  ];
  for (const [label, before, after] of negativeControls) {
    assert.ok(handler.includes(before), `negative control must target existing ${label} contract`);
    const mutated = handler.split(before).join(after);
    assert.throws(() => assertProtectedPosContracts(mutated), undefined, `must reject prohibited ${label} mutation`);
  }
});
