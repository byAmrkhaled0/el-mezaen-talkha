import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const css = await readFile(new URL('../src/admin-interior-redesign.css', import.meta.url), 'utf8');

test('desktop admin toast reserves the approved sidebar width and remains bounded', () => {
  assert.match(css, /@media\s*\(min-width:\s*1101px\)\s*\{[^}]*body\s+#adminToast\s*\{[^}]*inset-inline-start:\s*204px/);
  assert.match(css, /body\s+#adminToast\s*\{[^}]*max-inline-size:\s*min\(700px,\s*calc\(100vw\s*-\s*224px\)\)/);
  assert.match(css, /#adminApp\.sidebar-collapsed\s*~\s*#adminToast[^}]*inset-inline-start:\s*20px/);
});

test('tablet and mobile admin toast uses viewport-safe inline gutters', () => {
  assert.match(css, /@media\s*\(max-width:\s*1100px\)\s*\{\s*body\s+#adminToast\s*\{\s*inset-inline:\s*20px;\s*max-inline-size:\s*calc\(100vw\s*-\s*40px\)/);
  assert.match(css, /#adminApp:has\(\.sidebar\.open\)\s*~\s*#adminToast\s*\{[^}]*inset-inline-start:\s*calc\(min\(300px,\s*85vw\)\s*\+\s*20px\)/);
});
