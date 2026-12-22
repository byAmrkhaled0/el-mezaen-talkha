import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const source=await readFile(new URL('../src/admin.js',import.meta.url),'utf8');
const targets=await readFile(new URL('../src/monthly-target-panel.js',import.meta.url),'utf8');
const branchStart=source.indexOf('if (event.target.id === "headerBranchFilter") {');
const branchEnd=source.indexOf('if (event.target.id === "calendarBranchFilter") {',branchStart);
assert.ok(branchStart>=0&&branchEnd>branchStart,'header branch handler boundaries must exist');
const handler=source.slice(branchStart,branchEnd);

test('branch switching does not eagerly load dashboard, leaderboard and full business data for every workspace',()=>{
  assert.match(handler,/if\s*\(state\.section\s*===\s*"dashboard"\)\s*\{\s*await loadDashboard\(\);\s*if\(state\.role!=="admin"\)void loadWorkerRanking\(\);/);
  assert.doesNotMatch(handler,/await Promise\.allSettled\(\[loadDashboard\(\),\s*loadWorkerRanking\(\),\s*loadBusiness\(true\)\]\)/);
});

test('inventory still uses its existing bounded inventory-only business request on activation',()=>{
  assert.match(source,/if\s*\(id\s*===\s*"inventory"\)\s*tasks\.push\(loadBusiness\(false,\s*"inventory"\)\)/);
  assert.match(source,/scope === "inventory" \? scope : undefined/);
});

test('dashboard target reads stay idle while the dashboard is hidden and refresh when it becomes active',()=>{
  assert.match(targets,/!anchor\.closest\('\.admin-section'\)\?\.classList\.contains\('active'\)\)return/);
  assert.match(source,/if\(id==='dashboard'\)\{\s*document\.dispatchEvent\(new Event\('mz:targets-open'\)\);\s*const rankingKey=/);
  assert.match(source,/state\.workerRankingKey!==rankingKey\)void loadWorkerRanking\(\)/);
});
