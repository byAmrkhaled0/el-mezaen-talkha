import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const node=process.execPath;

test('candidate deployment inventory exactly matches named local non-AI exports',()=>{
 const result=execFileSync(node,['scripts/validate-function-inventory.mjs'],{cwd:root,encoding:'utf8'});
 assert.match(result,/exact local candidate set \(131\)/);
 const manifest=JSON.parse(readFileSync(resolve(root,'FUNCTIONS-DEPLOY-CANDIDATE.json'),'utf8'));
 assert.equal(manifest.approvalStatus,'PENDING_OWNER_REVIEW');
 assert.equal(manifest.functions.length,131);
 assert.equal(new Set(manifest.functions.map(item=>item.name)).size,131);
 assert.ok(manifest.functions.some(item=>item.name==='createPosOrderAudited'));
 assert.deepEqual(manifest.explicitlyDeferred.map(item=>item.name).sort(),['adminBusinessAssistant','customerAiAgent']);
});

test('production inventory read and deployment remain fail-closed without explicit owner approval',()=>{
 const result=spawnSync(node,['scripts/validate-function-inventory.mjs','--require-approved'],{cwd:root,encoding:'utf8'});
 assert.notEqual(result.status,0);
 assert.match(result.stderr,/pending owner review/i);
 const deploy=readFileSync(resolve(root,'DEPLOY_RELEASE.ps1'),'utf8');
 assert.match(deploy,/--require-approved/);
 assert.match(deploy,/Unreviewed deployed functions/);
});
