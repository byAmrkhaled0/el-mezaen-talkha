import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../functions/src/index.js', import.meta.url), 'utf8');
function extractPos(text) {
  const start = text.indexOf('const createPosOrderHandler =');
  const end = text.indexOf('\n};', start);
  assert.ok(start >= 0 && end > start, 'createPosOrder extraction boundaries must exist');
  return text.slice(start, end);
}
function verifyContract(text) {
  const pos = extractPos(text);
  assert.match(pos, /await requireLiveStaff\(request\)/, 'live staff required');
  assert.match(pos, /requirePermission\(request, "pos"\)/, 'POS permission required');
  assert.match(pos, /requireBranchAccess\(request, branch\.id\)/, 'branch access enforced');
  assert.match(pos, /const method = sanitizeText\(request\.data\?\.paymentMethod \|\| "cash", 30\)/);
  assert.match(pos, /!\["cash", "card", "vodafone_cash", "instapay", "other"\]\.includes\(method\)/);
  assert.match(pos, /const qty = Math\.max\(1, Math\.min\(100, Math\.floor\(Number\(inventoryLines\[index\]\.qty \|\| 1\)\)\)\)/);
  assert.match(pos, /source\.stockQty \|\| 0\) < qty/);
  assert.match(pos, /const unitPrice = Number\(source\.sellingPrice \|\| 0\)/, 'catalog price is authoritative');
  assert.match(pos, /lineTotal: unitPrice \* qty/);
  assert.match(pos, /const subtotal = items\.reduce/);
  assert.match(pos, /calculateCoupon\(coupon, items/);
  assert.match(pos, /couponSnapshot\.data\(\)\.branchIds\.includes\(branch\.id\)/);
  assert.match(pos, /const couponDiscountAmount = Math\.min\(subtotal - manualDiscountAmount/);
  assert.match(pos, /const manualDiscountAmount = Math\.max\(0, Math\.min\(subtotal, Number\(request\.data\?\.discountAmount \|\| 0\)\)\)/);
  assert.match(pos, /typeof rawDiscountReason === "string" \? sanitizeText\(rawDiscountReason, 300\) : ""/);
  assert.match(pos, /manualDiscountAmount > 0 && !discountReason/);
  assert.match(pos, /const requestedPoints=/);
  assert.match(pos, /walletRedemptionEnabled!==true/);
  assert.match(pos, /const total=Math\.max\(0,beforeWalletTotal-redemptionValue\)/);
  assert.match(pos, /Math\.abs\(request\.data\.expectedTotal-total\)>0\.005/, 'manipulated client total rejected');
  assert.match(pos, /ledgerShiftInTransaction\(transaction, branch\.id, method === "cash"/);
  assert.match(pos, /db\.runTransaction\(async transaction/);
  assert.match(pos, /transaction\.get\(idempotencyRef\)/);
  assert.match(pos, /transaction\.create\(idempotencyRef/);
  assert.match(pos, /transaction\.create\(ledgerRef/);
  assert.match(pos, /transaction\.create\(db\.doc\(`cashMovements\/sale_/);
  assert.match(pos, /transaction\.update\(item\.ref, \{ stockQty: FieldValue\.increment\(-item\.qty\)/);
  const audit = pos.slice(pos.indexOf('if (manualDiscountAmount > 0)'), pos.indexOf('return { ok: true, bookingCode: code'));
  assert.match(audit, /transaction\.create\(discountAuditRef/);
  assert.match(audit, /reason: discountReason/);
  assert.match(audit, /amount: manualDiscountAmount/);
  assert.match(audit, /originalSubtotal: subtotal, finalTotal: total/);
  assert.match(audit, /actorUid: request\.auth\.uid, actorRole: request\.auth\.token\.role/);
  assert.match(audit, /createdAt: now/);
}

test('current POS financial contract is server-priced, authorized, atomic and idempotent', () => {
  verifyContract(source);
});

test('negative controls reject prohibited pricing, discount, actor, payment, branch and idempotency mutations', () => {
  const mutations = [
    ['client supplied unit price', 'const unitPrice = Number(source.sellingPrice || 0)', 'const unitPrice = Number(request.data.price || 0)'],
    ['unbounded quantity', 'Math.max(1, Math.min(100, Math.floor(Number(inventoryLines[index].qty || 1))))', 'Number(inventoryLines[index].qty)'],
    ['unauthorized payment value', '["cash", "card", "vodafone_cash", "instapay", "other"]', '["cash"]'],
    ['unclamped manual discount', 'Math.max(0, Math.min(subtotal, Number(request.data?.discountAmount || 0)))', 'Number(request.data?.discountAmount || 0)'],
    ['discount without reason', 'manualDiscountAmount > 0 && !discountReason', 'false && !discountReason'],
    ['cross-branch coupon', 'couponSnapshot.data().branchIds.includes(branch.id)', 'true'],
    ['wallet amount omitted from total', 'const total=Math.max(0,beforeWalletTotal-redemptionValue)', 'const total=beforeWalletTotal'],
    ['manipulated client total not rejected', 'Math.abs(request.data.expectedTotal-total)>0.005', 'Math.abs(request.data.expectedTotal-total)>=0'],
    ['branch authorization removed', 'requireBranchAccess(request, branch.id);', '/* removed */'],
    ['atomic transaction removed', 'db.runTransaction(async transaction => {', 'db.runBatch(async transaction => {'],
    ['idempotency guard changed to overwrite', 'transaction.create(idempotencyRef,', 'transaction.set(idempotencyRef,'],
    ['stock deduction removed', 'transaction.update(item.ref, { stockQty: FieldValue.increment(-item.qty)', 'transaction.update(item.ref, { stockQty: FieldValue.increment(item.qty)'],
    ['client actor spoofing', 'actorUid: request.auth.uid, actorRole: request.auth.token.role', 'actorUid: request.data.actorUid, actorRole: request.data.actorRole'],
  ];
  for (const [label, before, after] of mutations) {
    const start = source.indexOf('const createPosOrderHandler =');
    const end = source.indexOf('\n};', start);
    const block = source.slice(start, end);
    assert.ok(block.includes(before), `Negative control setup missing inside createPosOrder for ${label}`);
    let changedBlock;
    if (label === 'client actor spoofing') {
      const auditStart = block.indexOf('const discountAuditRef');
      const at = block.indexOf(before, auditStart);
      assert.ok(auditStart >= 0 && at >= auditStart, 'Discount audit actor expression must exist inside the audit block');
      changedBlock = block.slice(0, at) + after + block.slice(at + before.length);
    } else changedBlock = block.replace(before, after);
    const changed = source.slice(0, start) + changedBlock + source.slice(end);
    assert.throws(() => verifyContract(changed), undefined, `Verifier must reject ${label}`);
  }
});
