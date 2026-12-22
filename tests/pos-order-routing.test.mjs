import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { routePosOrder } from '../src/pos-order-routing.js';

test('positive discounts route only to the audited callable and preserve the operation key', async () => {
  const payload = { discountAmount: 10, discountReason: 'تصحيح سعر', idempotencyKey: 'same-operation-key-123456' };
  let standardCalls = 0;
  let auditedCalls = 0;
  const result = await routePosOrder(payload, {
    standard: async () => { standardCalls++; },
    audited: async value => { auditedCalls++; assert.equal(value, payload); return { ok: true }; },
  });
  assert.deepEqual(result, { ok: true });
  assert.equal(standardCalls, 0);
  assert.equal(auditedCalls, 1);
});

test('missing audited endpoint fails closed without submitting to the historical callable', async () => {
  let standardCalls = 0;
  const payload = { discountAmount: 1, discountReason: 'سبب', idempotencyKey: 'same-operation-key-123456' };
  await assert.rejects(routePosOrder(payload, {
    standard: async () => { standardCalls++; return { ok: true }; },
    audited: async () => { throw Object.assign(new Error('not found'), { code: 'functions/not-found' }); },
  }), /not found/);
  assert.equal(standardCalls, 0);
});

test('zero discount continues through the existing callable', async () => {
  const payload = { discountAmount: 0, idempotencyKey: 'same-operation-key-123456' };
  let auditedCalls = 0;
  const result = await routePosOrder(payload, {
    standard: async value => ({ value }),
    audited: async () => { auditedCalls++; },
  });
  assert.equal(result.value, payload);
  assert.equal(auditedCalls, 0);
});

test('application routes commits through the audited alias and retains the draft until confirmation', () => {
  const admin = readFileSync(new URL('../src/admin.js', import.meta.url), 'utf8');
  const api = readFileSync(new URL('../src/admin-api.js', import.meta.url), 'utf8');
  const functions = readFileSync(new URL('../functions/src/index.js', import.meta.url), 'utf8');
  assert.match(admin, /routePosOrder\([\s\S]*?standard:\s*createPosOrder,\s*audited:\s*createPosOrderAudited/);
  assert.match(api, /createPosOrderAudited\s*=\s*payload\s*=>\s*call\("createPosOrderAudited",\s*payload\)/);
  assert.match(api, /خدمة تدقيق الخصم غير متاحة حاليًا[\s\S]*احتفظ بالبيانات/);
  assert.match(functions, /export const createPosOrder = onCall\(adminOptions, createPosOrderHandler\);\s*export const createPosOrderAudited = onCall\(adminOptions, createPosOrderHandler\);/);
  assert.match(functions, /await enforceRateLimit\(request, "pos_finalize"/,'both callable aliases must share the same user rate-limit bucket');
  const submit = admin.indexOf('await routePosOrder(');
  const confirmation = admin.indexOf('operationConfirmed = true', submit);
  const reset = admin.indexOf('resetPosDraft()', submit);
  assert.ok(submit >= 0 && confirmation > submit && reset > confirmation, 'failed/ambiguous submissions must preserve the form and draft key');
  assert.match(functions, /export const syncOfflinePosOrder = onCall\(adminOptions, async request => \{[\s\S]*?createPosOrder\.run\(request\)/);
});
