import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read=path=>readFileSync(new URL(`../${path}`,import.meta.url),'utf8');
const admin=read('src/admin.js');
const html=read('admin/index.html');
const backend=read('functions/src/index.js');
const pos=backend.slice(backend.indexOf('const createPosOrderHandler ='),backend.indexOf('\n};',backend.indexOf('const createPosOrderHandler =')));

test('manual discount reason is conditional, accessible, and included in final POS submission',()=>{
 assert.match(html,/<label id="posDiscountReasonWrap" hidden>سبب الخصم اليدوي<input id="posDiscountReason"[^>]*maxlength="300"/);
 assert.doesNotMatch(html,/<input id="posDiscountReason"[^>]*required/);
 assert.match(admin,/if\(manualDiscountAmount>0&&!discountReason\)/);
 assert.match(admin,/event\.target\.id === "posDiscountReason" && event\.target\.value\.trim\(\)\) event\.target\.setCustomValidity\(""\)/,'a corrected non-empty reason clears the browser validation state');
 assert.match(admin,/event\.target\.id === "posDiscount" && Number\(event\.target\.value \|\| 0\) <= 0\) \$\("#posDiscountReason"\)\?\.setCustomValidity\(""\)/,'a zero discount clears stale reason validation');
 assert.match(pos,/rawDiscountReason\s*=\s*request\.data\?\.discountReason/);
 assert.match(pos,/typeof rawDiscountReason === "string" \? sanitizeText\(rawDiscountReason, 300\) : ""/);
 assert.match(pos,/manualDiscountAmount > 0 && !discountReason/);
 assert.ok(pos.indexOf('if(request.data?.previewOnly===true)')<pos.indexOf('manualDiscountAmount > 0 && !discountReason'),'pricing previews remain read-only and do not require a commit reason');
});

test('discount audit is deterministic, server-attributed, and atomically committed with the order guard',()=>{
 assert.match(pos,/activityLogs\/pos_discount_\$\{hash\(`\$\{request\.auth\.uid\}\|\$\{idempotencyKey\}`\)\}/);
 assert.match(pos,/action: "pos-manual-discount"[\s\S]*?amount: manualDiscountAmount,[\s\S]*?originalSubtotal: subtotal, finalTotal: total, reason: discountReason,[\s\S]*?actorUid: request\.auth\.uid, actorRole: request\.auth\.token\.role,[\s\S]*?createdAt: now/);
 assert.match(pos,/transaction\.create\(idempotencyRef/);
 assert.match(pos,/transaction\.create\(discountAuditRef/);
 assert.match(pos,/const existingGuard = await transaction\.get\(idempotencyRef\)/);
 assert.match(read('src/offline-pos.js'),/Number\(payload\.discountAmount\|\|0\)/,'existing offline contract continues to reject discounted offline invoices');
});
