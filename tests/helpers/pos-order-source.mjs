import assert from 'node:assert/strict';

const exportNames = ['createPosOrder', 'createPosOrderAudited'];

export function extractPosOrderHandler(source) {
  const declaration = 'const createPosOrderHandler = async request => {';
  const start = source.indexOf(declaration);
  assert.notEqual(start, -1, 'shared POS financial handler must exist');
  const end = source.indexOf('\n};', start);
  assert.notEqual(end, -1, 'shared POS financial handler must have a complete declaration');
  const handler = source.slice(start, end + 3);
  assert.ok(handler.length > declaration.length, 'shared POS financial handler must not be empty');
  for (const name of exportNames) {
    assert.match(source, new RegExp(`export const ${name} = onCall\\(adminOptions, createPosOrderHandler\\);`), `${name} must delegate to the protected shared handler`);
  }
  return handler;
}

const protectedContracts = [
  ['authenticated staff authorization', /await requireLiveStaff\(request\)/],
  ['POS permission', /requirePermission\(request, "pos"\)/],
  ['rate limiting', /enforceRateLimit\(request, "pos_finalize"/],
  ['branch isolation', /requireBranchAccess\(request, branch\.id\)/],
  ['server-authoritative catalog pricing', /catalogItems = await fetchPricedItems\(catalogLines, branch\.id\)/],
  ['bounded quantity normalization', /Math\.floor\(Number\(inventoryLines\[index\]\.qty \|\| 1\)\)/],
  ['client total validation', /request\.data\?\.expectedTotal!=null&&\(!Number\.isFinite\(request\.data\.expectedTotal\)/],
  ['payment method validation', /\["cash", "card", "vodafone_cash", "instapay", "other"\]\.includes\(method\)/],
  ['shift validation', /ledgerShiftInTransaction\(/],
  ['transaction atomicity', /db\.runTransaction\(/],
  ['idempotency guard', /posOrderGuards\//],
  ['stock validation', /stockQty/],
  ['discount reason enforcement', /manualDiscountAmount > 0 && !discountReason/],
  ['financial discount audit', /transaction\.create\(discountAuditRef/],
  ['financial invoice write', /transaction\.create\(bookingRef, bookingRecord\)/],
];

export function assertProtectedPosContracts(handler) {
  for (const [label, pattern] of protectedContracts) assert.match(handler, pattern, `missing protected POS contract: ${label}`);
  return true;
}

export function protectedPosContractNames() {
  return protectedContracts.map(([label]) => label);
}
