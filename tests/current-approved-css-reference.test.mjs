import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL(path, import.meta.url));
const reference = JSON.parse(read('../qa/release-closure/phase-c-20261212-1615/admin-css-current-reference.json'));
const css = read('../src/admin.css');
const html = read('../admin/index.html').toString('utf8');
const sha256 = value => createHash('sha256').update(value).digest('hex');

function verifyCurrentUiContract(input) {
  const source = Buffer.isBuffer(input) ? input.toString('utf8') : String(input);
  for (const selector of [
    '.temporary-password-gate', '.temporary-password-card', '.temporary-password-card input',
    '#dashboard .dashboard-shift-retry', '#dashboard .dashboard-shift-retry[hidden]',
    '.admin-brand img', '.customer-card h3', '.customer-details dt', '.customer-details dd',
    'html[data-admin-role="admin"] #adminApp #dashboard .desktop-monthly-target',
  ]) assert.ok(source.includes(selector), `Missing current accepted UI selector: ${selector}`);
  assert.match(html, /id="posSectionFilter" hidden aria-hidden="true" tabindex="-1"/);
  assert.match(html, /id="posCategoryFilter" hidden aria-hidden="true" tabindex="-1"/);
  const faq = input.subarray(input.length - 2788);
  const beforeFaq = input.subarray(0, input.length - 2788);
  const pos = beforeFaq.subarray(beforeFaq.length - 314);
  assert.equal(sha256(faq), reference.historical.historicalFaqSuffix);
  assert.equal(sha256(pos), reference.historical.historicalPosSuffix);
}

test('current owner-approved admin CSS reference preserves historical FAQ/POS suffixes and accepted UI selectors', () => {
  assert.equal(sha256(css), reference.current.sha256);
  assert.equal(reference.historical.protectedBaseExpected, '9bedcd52f2b659d55af63c256608f7192186ec18a67a81c9cc2d181c64a68363');
  verifyCurrentUiContract(css);
});

test('CSS negative controls detect removal of required password and shift-recovery styling', () => {
  for (const selector of ['.temporary-password-gate', '#dashboard .dashboard-shift-retry']) {
    const changed = Buffer.from(css.toString('utf8').replaceAll(selector, '.removed-by-negative-control'));
    assert.throws(() => verifyCurrentUiContract(changed), /Missing current accepted UI selector/);
  }
});
