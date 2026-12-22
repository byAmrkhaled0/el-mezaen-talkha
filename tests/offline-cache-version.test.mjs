import test from 'node:test';
import assert from 'node:assert/strict';
import { offlineCacheVersion } from '../scripts/offline-cache-version.mjs';

test('offline cache version follows the established hash format and relevant asset list', () => {
  const core = ['/admin/', '/firebase-config.js', '/assets/admin-a1.js'];
  const first = offlineCacheVersion(core);
  assert.match(first, /^offline-[a-f0-9]{16}$/);
  assert.equal(offlineCacheVersion(core), first);
  assert.notEqual(offlineCacheVersion([...core, '/assets/admin-b2.css']), first);
});

test('offline cache version rejects invalid asset paths', () => {
  assert.throws(() => offlineCacheVersion(['admin/']), TypeError);
});
