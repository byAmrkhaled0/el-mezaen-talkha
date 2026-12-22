import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const admin = readFileSync(new URL('../src/admin.js', import.meta.url), 'utf8');
const css = readFileSync(new URL('../src/admin-interior-redesign.css', import.meta.url), 'utf8');

test('service and category tables keep all columns in a named keyboard-scrollable region', () => {
  assert.match(admin, /class="table-scroll catalog-table-scroll" tabindex="0" role="region" aria-label="\$\{collection==="categories"\?"جدول التصنيفات":"جدول الخدمات"\}"/);
  assert.match(css, /#adminApp #services \.catalog-table-scroll\s*\{[^}]*overflow:auto[^}]*overscroll-behavior:contain[^}]*scrollbar-width:thin/);
  assert.match(css, /#adminApp #services \.catalog-table-scroll:focus-visible\s*\{[^}]*outline:2px solid/);
  assert.match(admin, /class="catalog-management-table"/);
});
