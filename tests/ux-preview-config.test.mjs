import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import uxPreview from '../vite.ux-preview.config.mjs';

test('UX preview transform matches the current POS shift implementation without changing production source',()=>{
 const config=uxPreview({command:'serve'});
 assert.equal(config.server.host,'127.0.0.1');
 assert.equal(config.server.port,5181);
 const plugin=config.plugins.find(item=>item.name==='local-auth-review');
 const current=readFileSync(new URL('../src/admin.js',import.meta.url),'utf8');
 const transformed=plugin.transform(current,'D:/qa/src/admin.js');
 assert.ok(transformed?.code);
 assert.match(transformed.code,/const shiftId = authorizedPosShift\(result, branchId\)/);
 assert.match(transformed.code,/if \(!globalThis\.__REVIEW_FIXTURES__\) return;/);
 assert.doesNotMatch(transformed.code,/const shiftId = authorizedPosShift\(result, branchId\);\s*try \{/);
 assert.throws(()=>uxPreview({command:'build'}),/cannot build or publish/i);
});
