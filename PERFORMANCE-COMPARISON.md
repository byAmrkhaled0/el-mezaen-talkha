# Performance Comparison — 2026-12-07

No new before/after browser sample set was collected for this release closure. Do not present historical measurements as current performance.

| Workflow | Historical observation | Current measurement | Status |
|---|---:|---:|---|
| Warm POS data-ready | 291 ms median, 454.6 ms p95 (5 samples) | Not collected | Historical only |
| First Bookings data-ready | 7,895 ms; attendance callable 7,865 ms | Not collected | Prior optional `includeTasks:false` optimization exists; current behavior not re-measured |
| POS shell visible | Approx. 73 ms median (5 samples) | Not collected | Historical only |
| Cold callables | Intermittent 5–7 seconds, often 1 sample | Not collected | Emulator cold start vs handler cost unresolved |
| Bundle | Prior build warned on 566.96 KB `index.esm`; current build emits 566.96 KB output | Current build confirms size | No production latency claim |

These are local browser/Emulator observations, not production benchmarks. No speculative optimization was made in this closure. Current production P95, Firestore billed document reads, and function handler timings remain unknown.

## Phase 3 current checkpoint — 2026-12-07

No browser timing samples could be collected: the Computer Use helper failed to start (`os error 3`). Do not treat the following test results as runtime performance measurements:

| Workflow | Current evidence | Classification |
|---|---|---|
| POS cash-state read on open | Focused VM tests assert one current cash read for tested manager/cashier branches; offline/shift gating remains covered | Mock callable count only; no browser latency or Firestore read count |
| Inventory cold open | Focused client tests assert one scoped inventory request and no unrelated targets/financial fetch | Mock request count only; no latency/read billing measurement |
| Booking/calendar rendering and search | Focused regression tests passed, including 500-row render/search contracts | In-process tests only; not browser click-to-ready |
| Historical warm POS | 291ms median / 454.6ms p95, 5 samples | Historical; not repeated |
| Historical slow callable observations | Approx. 5–7 seconds, mostly single samples | Historical; current cold/warm cause unresolved |

No production speed or cost savings are claimed.

## Phase 3 measured performance closure — 2026-12-07

A recoverable source checkpoint was created before the performance patch at `qa/local-review/phase3-performance-4205/baseline-source-checkpoint.json`. The original pre-patch raw sample file was overwritten by the after run; `browser-performance-before-summary.json` preserves the captured aggregate values and first slow request, but not per-sample baseline records. Treat the paired comparison as aggregate evidence with that limitation.

### Confirmed correction

Branch changes while Inventory remained active awaited three unrelated refreshes (`loadDashboard`, `loadWorkerRanking`, and `loadBusiness(true)`) from the header change handler. The first of 20 baseline samples waited 6,237ms; its `getWorkerLeaderboard` callable took 6,190ms while the dashboard and business callables completed in 157ms and 99ms. The current Inventory route already performs its scoped business refresh. The handler now refreshes dashboard data only when Dashboard is active, avoids Admin's worker ranking there, leaves active-tab loading to the existing section path, and resumes non-Admin ranking refresh on Dashboard activation. Hidden monthly-target panels now ignore target-open events unless their own section is active.

### Equivalent repeated local browser observations

| Workflow | Samples | Before median / p95 | After median / p95 | Callable count before / after | Response bytes before / after |
|---|---:|---:|---:|---:|---:|
| Inventory branch switch | 20 | 175 / 199 ms | 80 / 93 ms | 171 / 59 | 317,380 / 16,219 |
| Payroll refresh | 20 | 132 / 157 ms | 136 / 145 ms | 40 / 40 | 124,180 / 124,180 |
| Branch requirements refresh | 20 | 118 / 135 ms | 116 / 142 ms | 20 / 20 | 1,540 / 1,540 |

Inventory branch-switch callable requests fell by 112 (65.5%) and response payload bytes by 301,161 (94.9%); repeated inventory measurements showed zero identical-call duplicates. Payroll and Branch Requirements showed no material change and already issued one request per refresh operation (their two payroll callables retrieve distinct data). `browser-performance-before-summary.json` and `browser-performance-after.json` contain the measurements.

These are loopback Emulator/browser observations. The first pre-patch 6.2s callable is not proven to be handler execution time: browser instrumentation measures callable round-trip, not Functions initialization, Firestore query time, billed document reads, or serialization separately. Document reads and billing impact are unmeasured. The first sample after the patch ran in an already active Emulator session, so it is not a matched cold-process comparison.

### Not reproduced / not completed

The prior 347ms invoice drawer result remains a single historical observation. A repeated usable-invoice scenario matrix (role, branch, shift states, slow network, offline/reconnect) was not completed; the intermittent double-spinner defect remains NOT REPRODUCED and open. Dashboard, Business, Calendar, Worker, public catalog/availability were not measured with 20 paired samples. No patches were justified for Payroll or Branch Requirements.

### Bundle and verification

The build still emits `dist/assets/index.esm-BYFiinJN.js` at 566.96 KB minified (168.27 KB gzip). The chunk's exact workspace demand graph was not traced in this task; no speculative split was made. Final build passed; `verify:build` and `audit:links` passed. Focused tests: 58 pass, 0 fail, 1 existing skip. Full frontend: 1,510 pass, 5 protected historical baseline failures, 2 existing skips; no baseline fingerprints were altered. Preview on port 4205 served `demo-el-mezaen-local`, `__USE_EMULATORS__=true`, and SITE_URL 4205. Release remains NO-GO; Phase 3 remains PARTIAL pending the broader required browser/performance evidence.

## Final Phase 3 measurements — 2026-12-07

See `qa/local-review/phase3-performance-final-20261207/closure-assessment.json` and the raw records in the same directory. Local Emulator-only, warm-browser values:

- Admin Dashboard navigation n=20: median 93ms, P95 109ms; zero callables during the already-warm navigation interval.
- Booking Calendar n=20: median 146ms, P95 162ms; one initial `getAttendanceDashboard` round trip of 40ms in the interval, then warm navigation.
- Worker dashboard n=20: median 167ms, P95 187ms; no callable in captured route intervals.
- Public catalog: 20 attempts, 19 actually rendered 12 cards; ready-sample median 238ms, P95 286ms. One 107ms attempt showed zero cards and is excluded from readiness statistics.
- Worker leaderboard: 10 warm route samples median 139ms/P95 143ms. Current callable observed at 58ms; old multi-second first-call latency was not reproduced in this workspace.
- Public appointment availability smoke: four cases, both branches and 390/1440 viewports, 88–120ms to enabled slot selection and 55 slots; this is not enough for percentiles.
- Business dashboard has no independent route. A current inventory-scope callable returned in 35-81ms (n=7; median 48ms, P95 81ms) during the branch switch sample. These browser observations do not expose function handler time or Firestore document reads.

POS: 20 drawer attempts across Manager/Cashier × Talkha/Mashaya, n=5 per combination. Median/P95 to a restricted draft state: Manager/Talkha 380/727ms; Manager/Mashaya 650/757ms; Cashier/Talkha 632/644ms; Cashier/Mashaya 335/427ms. Every fixture had an open 2026-12-06 shift while the Cairo date was 2026-12-07; sale readiness was correctly denied. Therefore these are not “usable invoice” timings, and current-day open, closed-shift, finalization, and offline replay paths remain unmeasured. Zero loaders were visible at final capture but loader peak/duration was not sampled. One 300ms-per-callable-delay case reached restricted state in 1092ms; one offline drawer case took 226ms, created no queue, and reconnected. A single `getAdminCollection` failure is preserved but not precisely attributed.

The matched Inventory branch switching comparison remains 20 samples, median/P95 175/199ms → 80/93ms, calls 171 → 59, payload bytes 317,380 → 16,219 (-94.9%). The original raw “before” samples were overwritten before this closure; only the prior aggregate remains. No production latency or billing savings are inferred.