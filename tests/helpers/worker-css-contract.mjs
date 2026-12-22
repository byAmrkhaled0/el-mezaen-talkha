import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';

// Exact reviewed bytes: the existing Worker CSS followed by its ERP-only suffix.
// The historical normalized baseline assertion remains in the scheduling suite.
export function assertApprovedWorkerCssSequence(raw) {
  raw = Buffer.from(raw);
  assert.equal(raw.length, 8142 + 2395, 'Only the exact reviewed Worker CSS sequence is permitted');
  const original = raw.subarray(0, 8142);
  const suffix = raw.subarray(8142);
  assert.equal(createHash('sha256').update(original).digest('hex'),
    'bf7533ee042f676291d24bfe4cc89630178ac242da7f47be43e1f6a30d7800b2',
    'Original Worker CSS bytes must remain unchanged');
  assert.equal(createHash('sha256').update(suffix).digest('hex'),
    '02ec8fe97b752288e7cfeffded0ff1484d379c544c86e43ea250a34477bcd87f',
    'Exact reviewed ERP_WORKER_LAYOUT suffix required at EOF');
  return original;
}
