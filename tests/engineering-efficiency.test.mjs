import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';

const source = file => readFileSync(new URL(file, import.meta.url), 'utf8');

test('quick foreground switches do not refresh the public catalog; stale and uninitialized catalogs do', async () => {
  const app = source('../src/app.js');
  let now = 100_000;
  let hidden = false;
  let callback;
  let requests = 0;
  const context = vm.createContext({
    document: {get hidden() { return hidden; }, addEventListener: (_, handler) => {callback = handler;}},
    performance: {now: () => now},
    refreshCatalog: () => { requests++; }
  });
  const start = app.indexOf('document.addEventListener("visibilitychange"');
  vm.runInContext(app.match(/^let lastCatalogRefreshAt = .*?;$/m)[0] + app.slice(start, app.indexOf('\n  }', start)), context);
  callback();
  assert.equal(requests, 1);
  vm.runInContext('lastCatalogRefreshAt = performance.now()', context);
  for (let i = 0; i < 10; i++) { now += 1000; callback(); }
  assert.equal(requests, 1);
  now += 20_000;
  hidden = true;
  callback();
  assert.equal(requests, 1);
  hidden = false;
  callback();
  assert.equal(requests, 2);
});

test('worker workspace reads daily attendance only if settlement has no authorized result', async () => {
  const backend = source('../functions/src/index.js');
  const handler = backend.split('export const getWorkerWorkspace = ')[1].split('export const updateWorkerProfilePhoto')[0];
  const today = {branchId:'talkha', status:'PRESENT'};
  for (const [settled, reads, expected] of [[today, 0, today], [null, 1, today], [{branchId:'mashaya'}, 1, today]]) {
    let dailyReads = 0;
    const doc = {exists:true, data: () => today};
    const context = {
      onCall: (_, fn) => fn, adminOptions:{}, requireRole(){}, linkedStaffId: () => 'worker',
      businessDateParts: () => ({dateKey:'2026-12-03',month:'2026-12'}),
      db:{doc: path => ({get: async () => {
        if(path.startsWith('attendanceDays/')) { dailyReads++; return doc; }
        if(path.startsWith('staff/')) return {exists:true, data: () => ({userUid:'uid', branchIds:['talkha']})};
        return {exists:false};
      }})},
      cleanDoc: row => row.data(), workerContext: () => ({activeBranchId:'talkha',authorizedBranchIds:['talkha']}),
      branchesFor: () => ['talkha'], attendanceEngine:{settle:async () => settled, project: row => row},
      itemInAllowedBranch: (row, branches) => branches.includes(row.branchId),
      scopedQueries: () => [], scopedRows: async () => [], monthlyAttributedLedger: async () => [],
      attributedWorkerRevenue: () => 0, API_VERSION:1, MIN_FRONTEND_VERSION:1
    };
    const fn = vm.runInNewContext(handler, context);
    const result = await fn({auth:{uid:'uid'},data:{}});
    assert.equal(dailyReads, reads);
    assert.equal(result.attendance, expected);
  }
});

test('leaderboard skips finance and count reads with no workers and overlaps them for populated rosters', async () => {
  const backend = source('../functions/src/index.js');
  const handler = backend.split('export const getWorkerLeaderboard = ')[1].split('export const getServiceTargetsDashboard')[0];
  const calls = [];
  const worker = {id:'w1',branchIds:['talkha']};
  let staff = [];
  let finishLedger;
  const context = {
    onCall: (_, fn) => fn, adminOptions:{}, requireLiveStaff: async () => {},
    permissionsFor: () => new Set(['payroll']), selectedReadBranches: () => ['talkha'],
    sanitizeText: value => value, nextMonthKey: () => '2026-02',
    scopedRows: async () => staff, scopedArrayQueries: () => [],
    monthlyAttributedLedger: () => { calls.push('ledger'); return new Promise(resolve => {finishLedger=resolve;}); },
    scopedQueries: name => [name], monthLedgerPages: async (_, name) => {calls.push(name);return [];},
    db:{runTransaction: fn => fn({})}, attributedWorkerRevenue: () => 120
  };
  const fn = vm.runInNewContext(handler, context);
  const request = {auth:{token:{role:'manager'}},data:{month:'2026-01',branchId:'talkha'}};
  const empty = await fn(request);
  assert.equal(empty.rows.length,0);
  assert.deepEqual(calls,[]);
  staff = [worker];
  const pending = fn(request);
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(calls,['ledger','bookings','workerTasks']);
  finishLedger([]);
  assert.equal((await pending).rows[0].achieved,120);
});

test('worker clock creates one Cairo formatter and only schedules the next minute', () => {
  const worker = source('../src/worker.js');
  const start = worker.indexOf('const workerClockFormatter');
  const fragment = worker.slice(start,worker.indexOf("window.addEventListener('beforeunload'",start));
  let now = 59_500;
  let constructions = 0;
  let delay;
  let tick;
  const formatted = [];
  vm.runInNewContext(fragment,{
    Intl:{DateTimeFormat:function (_, options){constructions++;assert.equal(options.timeZone,'Africa/Cairo');return {format:value=>value};}},
    Date:{now:()=>now},
    set: (_, value) => formatted.push(value),
    setTimeout:(fn, ms)=>{tick=fn;delay=ms;}
  });
  assert.equal(delay,500);
  now = 60_000;
  tick();
  assert.equal(delay,60_000);
  assert.equal(constructions,1);
  assert.deepEqual(formatted,[59_500,60_000]);
});

test('attributed ledger reconciles split services, refunds and branch-scoped legacy rows', () => {
  const backend = source('../functions/src/index.js');
  const start = backend.indexOf('function attributedWorkerRevenue(');
  const fragment = backend.slice(start,backend.indexOf('export const getWorkerLeaderboard',start));
  const revenue = vm.runInNewContext(fragment + '\nattributedWorkerRevenue');
  const ledger = [
    {branchId:'talkha',amount:170,staffId:'w1',workerBreakdown:{w1:100,w2:50},revenueBreakdown:{services:150}},
    {branchId:'talkha',amount:-40,staffId:'w1',workerBreakdown:{w1:-25,w2:-10},revenueBreakdown:{services:-35}},
    {branchId:'talkha',amount:35,staffId:'w2',revenueBreakdown:{services:25}},
    {branchId:'mashaya',amount:90,staffId:'w1',workerBreakdown:{w1:80},revenueBreakdown:{services:80}},
    {branchId:'talkha',amount:60,revenueBreakdown:{services:60}}
  ];
  assert.equal(revenue(ledger,'w1',['talkha']),75);
  assert.equal(revenue(ledger,'w2',['talkha']),65);
  assert.equal(revenue(ledger,'w1',['mashaya']),80);
  assert.equal(revenue(ledger,'w1',['talkha','mashaya']),155);
  assert.equal(revenue(ledger,'unknown',['talkha','mashaya']),0);
});
