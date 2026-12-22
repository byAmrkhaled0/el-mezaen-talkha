# Phase 3 Report — 2026-12-07

## Status

**PARTIAL — browser acceptance and comparable runtime performance measurements are blocked. Overall release remains NO-GO.** No application source or business behavior was modified in this phase attempt.

## Safe local environment evidence

- Existing services were already listening on loopback: preview 4205, Auth 9099, Functions 5001, Firestore 8080, Storage 9199, Hub 4409, Logging 4509. `netstat -ano` confirmed the listeners; owning PIDs were node/java. No process was terminated.
- `http://127.0.0.1:4205/firebase-config.js` returned HTTP 200 and was verified to contain project `demo-el-mezaen-local`, `__USE_EMULATORS__=true`, and `SITE_URL=http://127.0.0.1:4205`.
- Hub `http://127.0.0.1:4409/emulators` registered Auth, Firestore, Functions, and Storage on the configured 127.0.0.1 ports.
- A second Emulator startup was attempted only through `RUN_LOCAL_REVIEW.ps1 -Mode Backend`. Firebase CLI stopped because the existing configured ports were occupied. The existing services remained listening afterward. No second instance, seed, reset, production endpoint, or data mutation was performed.
- Firestore root returned HTTP 200. Auth account-list probing was not supported (HTTP 405), so synthetic account availability/login was **not verified** by that probe.

## Browser blocker

The required Computer Use skill was read. Its `node_repl` helper initialization failed with `failed to start helper: The system cannot find the path specified. (os error 3)`. The approved measurement script was not rerun through an alternate UI automation path. No browser workflow, screenshot, console log, layout dimension, or actual click-to-ready latency was collected in this phase. Existing screenshots and earlier timing rows remain historical, not current evidence.

## Reproduction and targeted tests

1. `node --test --test-reporter=spec tests/pos-cash-read.test.mjs tests/inventory-business-client.test.mjs tests/admin-booking-lazy.test.mjs`
   - Exit 0; **78 PASS / 0 FAIL / 2 SKIPPED** (80 total).
   - The two skips were the deferred-booking build graph case (no `ADMIN_LAZY_BUILD` supplied for this targeted command) and inventory historical comparison (pre-change `src/admin.js` baseline remains unavailable).
   - Current mock call evidence: POS opening shares one current cash read in tested manager/cashier and branch scenarios; offline readiness rejects closed, wrong-owner, wrong-branch and handover-pending states. Inventory cold scope uses one inventory request and avoids unrelated targets/financial data; stale user/branch/permission/epoch responses are discarded.
   - These are unit/VM call counts, not browser callable counts or Firestore document-read counts.
2. First booking/UI focused invocation failed only because `python3` resolved to the Windows Store alias (`spawnSync python3 EACCES`); it was rerun with process-scoped `QA_PYTHON` and `PYTHON` set to the Phase 1 verified Python 3.13 executable. No test or system configuration changed.
3. `$env:QA_PYTHON='C:\Users\amrk7\AppData\Local\Programs\Python\Python313\python.exe'; $env:PYTHON=$env:QA_PYTHON; node --test --test-reporter=spec tests/booking-visual-defect-regression.test.mjs tests/booking-management-display.test.mjs tests/booking-workspace.test.mjs tests/calendar-search-performance.test.mjs tests/booking-assignment-dialog.test.mjs tests/invoice-payment-preview-dom.test.mjs`
   - Exit 0; **64/64 PASS**, 0 skipped.
   - Coverage includes booking actions/toolbar and payment alignment contracts, responsive calendar tracks, empty states, assignment pending cleanup/retry, branch/role row semantics, Cairo/DST display, calendar request cancellation, and invoice price preview DOM contract.
   - These tests do not establish rendered-browser acceptance.

## Performance findings

No before/after browser sample set is available. No median, p95, DOM timing, callable duration, or Firestore reads are claimed. The unit tests support one cash-state callable in covered POS opening cases and one scoped inventory request in covered cold inventory cases; this is not a measured latency or billing reduction. Existing 5–7 second callable observations and 291ms warm POS readiness in `PERFORMANCE-COMPARISON.md` remain historical only.

No current user-facing visual defect could be reproduced without a browser. Therefore no CSS/UI patch was made. POS loading assertions confirm a new draft waits for fresh cash readiness while catalog work remains in the background, and that background preparation does not block drawer readiness in the tested model; actual time-to-usable-invoice is unmeasured.

## Changes and verification

- Application files: none.
- Tests: none.
- Documentation: this report and status/evidence appendices in the existing Phase 3 tracking documents.
- Build, `verify:build`, link audit, full frontend regression, Functions, and Emulator suites were not rerun because application source/configuration was unchanged; their Phase 2 values remain historical/carried forward.

## Remaining blockers

- Restore/target the approved browser helper before opening the local preview; then verify synthetic account sign-in and the Phase 3 browser acceptance cases.
- Collect current cold/warm invoice readiness, Dashboard/calendar readiness, inventory/worker readiness, request timing/counts, and long-task data under equivalent conditions. Do not use Emulator data as production latency evidence.
- Capture before/after screenshots and verify representative 360/390/768/1024/1440 widths and both themes for any confirmed UI patch.
- The one remaining inventory historical-baseline skip and five protected historical fingerprint failures remain unchanged from Phase 2.
- Overall release remains NO-GO; Phase 4 and production verification were not started.

### Additional read-only smoke

A POST to the loopback Functions Emulator route for `demo-el-mezaen-local/europe-west1/getCatalog` succeeded and returned **2 branches / 81 services**. This proves a public read-only callable path is reachable, not that each authenticated role can sign in or that booking is browser-functional. No customer, booking, shift, invoice, inventory, or other financial mutation was executed.

## Phase 3 execution update — browser recovered

Status remains **PARTIAL**; release recommendation remains **NO-GO**. The earlier `os error 3` browser block is superseded: Playwright/Edge was available and local browser evidence was collected. No backend behavior, financial logic, authorization, protected Transactions layout, POS drawer, sidebar, header, or workspace mapping changed.

### Confirmed defect and correction

- At 360px, the Bookings toolbar widened `#adminApp` to 418px; its scan/export controls began at x=-58px and were clipped while the add-booking button occupied 286px. The cause was the primary toolbar flex row retaining its full-width action button alongside the icon controls.
- A scoped `max-width:380px` rule in `src/admin-interior-redesign.css` changes only that toolbar row to a constrained grid. Afterward, `#adminApp.scrollWidth` and `#bookings.scrollWidth` are 360px and 336px; add-booking, scan, and export bounds are all inside the viewport. At 390px and wider the extra narrow-screen rule does not apply. Before/after screenshots: `qa/local-review/phase3-4205/admin-bookings-360.png` and `qa/local-review/phase3-4205/bookings-after-360.png`. Dimension evidence: `bookings-360-dimensions.json`, `bookings-360-dimensions-after.json`, and `bookings-dimensions-after.json`.
- The Services/Categories table intentionally retains its all-column horizontal scroller on small screens. To make that preserved functionality keyboard-accessible and identifiable to assistive technology, the catalog renderer gives the existing scroller `tabindex=0`, `role=region`, and a localized table label; scoped CSS adds contained overscroll, a thin scrollbar, and a visible focus outline. No columns or actions were removed. Focused source-contract test was added as `tests/catalog-mobile-table-a11y.test.mjs`. A dedicated authenticated browser interaction did not complete: the script timed out at catalog navigation/onboarding (`catalog-mobile-390.json`); do not count that specific interaction as browser PASS.

### Browser evidence and scope

- Local services were confirmed listening on loopback: preview 4205, Auth 9099, Functions 5001, Firestore 8080, Storage 9199, Hub 4409. Previous QA evidence verifies the served project is `demo-el-mezaen-local`, Emulator mode enabled, and site URL 4205. No Emulator was restarted.
- Customer synthetic profile completion and account tabs were exercised; mobile width 390 measured document width 390 with zero page errors and zero failed requests. Evidence: `qa/local-review/browser-recovery-4205/phase3-customer-smoke-4205.json`, screenshot `qa/local-review/browser-recovery-4205/customer-bookings-390.png`.
- Layout probe covered 55 public/admin viewport records at 360, 390, 768, 1024, and 1440 widths, with no external requests, JavaScript page errors, failed requests, or document-level horizontal overflow. See `qa/local-review/phase3-4205/layout-probe.json` and screenshots in the same directory. This does not establish full role/workflow acceptance, both themes, or all Phase 3 cases.
- Invoice: previously captured local sample was 347ms to draft drawer readiness with no duplicate spinner in that single observation. Repeated cold/warm, role, branch, shift, slow-network, populated/empty, offline/reconnect scenarios were not completed. Historical intermittent invoice issue remains **NOT REPRODUCED**, not resolved.
- No comparable multi-sample backend or Firestore-read performance dataset was collected. The old 5–7 second callable observations remain historical; no performance or cost improvement is claimed.

### Current verification

- Targeted booking/calendar/catalog tests: **60/60 PASS** (`node --test tests/catalog-mobile-table-a11y.test.mjs tests/booking-visual-defect-regression.test.mjs tests/booking-management-display.test.mjs tests/booking-workspace.test.mjs tests/calendar-search-performance.test.mjs`).
- `npm run build`: PASS; current `dist` includes the latest JS/CSS. Existing large-chunk warning remains (`index.esm` 566.96KB minified); no speculative chunk refactor was made.
- `npm run verify:build`: PASS, including routes, local assets, PWA, SEO/noindex, responsive breakpoints, bundle budget, stylesheet and client-secret checks.
- `npm run audit:links`: PASS; 19 HTML routes and 693 local links/assets.
- Full frontend regression: **1507 PASS / 5 FAIL / 2 SKIPPED (1514 total)**, exit 1. The first attempt without process-local Python failed 67 harness-dependent cases with `spawnSync python3 EACCES`; rerun with the Phase 1 verified Python 3.13 executable removed those environment failures. The remaining five are the pre-existing protected baseline assertions: FAQ CSS sequence, FAQ CSS/POS contract, `src/admin.css` fingerprint, Storage rules fingerprint, and `createPosOrder` baseline extractor. The two skips remain the optional built booking graph input and unavailable authentic inventory pre-change baseline. Full output: `qa/local-review/phase3-4205/frontend-full-final.txt`.
- No Functions or Emulator tests were rerun: application changes are limited to booking CSS and catalog table accessibility markup/style, with no backend or data contract change. Existing backend checkpoint remains historical.

### Files changed in this Phase 3 continuation

- Application: `src/admin-interior-redesign.css`, `src/admin.js`.
- Test: `tests/catalog-mobile-table-a11y.test.mjs`.
- Local QA scripts/evidence: `qa/local-review/phase3-catalog-mobile-4205.mjs`, `qa/local-review/phase3-4205/*`, `qa/local-review/phase3-customer-smoke-4205.mjs`, `qa/local-review/phase3-layout-probe-4205.mjs`, and `qa/local-review/phase3-bookings-diagnose-4205.mjs`.

Remaining: invoice intermittent defect is not reproduced under a representative repeated matrix; catalog authenticated browser interaction is unverified due the local onboarding/navigation timeout and missing QA password in the current shell; public/worker/customer/role workflow and both-theme acceptance is incomplete; backend multi-sample timings are unavailable. Phase 3 remains **PARTIAL** and release **NO-GO**.

## Phase 3 final performance and functional closure — 2026-12-07

Status remains **PARTIAL** and release remains **NO-GO**. This continuation made no application or backend source changes and did not alter dist. It reuses the approved inventory branch-refresh patch and historical checkpoints.

### Branch-refresh regression

- Five rapid Talkha/Mashaya switches while Inventory was active produced branch-scoped `getBusinessDashboard(scope=inventory)` responses. The final selected Mashaya rendered only synthetic item `local-product-mashaya`; the final Talkha race rendered only `local-product-talkha`.
- With a QA-only delay (Mashaya response 900ms, Talkha 100ms), the late Mashaya response arrived after the final Talkha response and did not overwrite the Talkha inventory row. This exercises response ordering without changing app behavior.
- Inventory → Dashboard → Payroll → Team/Staff → Team/Targets succeeded with Mashaya selected. The dashboard error panel was hidden and actual KPIs rendered. The prior report that read its static text was a false positive: the node was hidden. `getWorkerLeaderboard` completed in 58ms in the current synthetic session. Monthly target calls correspond to the separate branch and worker target panels, not identical operations.
- Evidence: `branch-workspace-sequence-20261207.json`, `branch-race-inventory-delayed-20261207.json`, `inventory-branch-response-detail.json`, and associated screenshots in `qa/local-review/phase3-performance-final-20261207/`.

### Current warm local measurements

| Workflow | Samples | Median | P95 | Notes |
|---|---:|---:|---:|---|
| Admin Dashboard route | 20 | 93ms | 109ms | Warm navigation; zero callables in the measured interval because auth/session data was already loaded. |
| Calendar route | 20 | 146ms | 162ms | One `getAttendanceDashboard` call at 40ms; remaining samples used warm data. |
| Worker dashboard route | 20 | 167ms | 187ms | Warm route timing; no callable in captured samples. |
| Public catalog | 19 ready of 20 attempts | 238ms | 286ms | The excluded sample contained zero cards; 19 ready samples rendered 12. |
| Payroll route | 10 | 95ms | 111ms | Warm navigation only; not a new before/after comparison. |
| Worker leaderboard route | 10 | 139ms | 143ms | Latest callable was 58ms; historical 5–7s first call was not reproduced in this workspace. |
| Availability smoke | 4 | 88–120ms | n/a | 55 slots returned for both synthetic branches at 390px and 1440px; too few samples for percentiles. |

These are browser timings against the local Emulator. They do not expose backend handler duration or Firestore billing reads and are not production performance claims. The business dashboard is a callable consumed by Inventory/Payroll, not an independent route. Current Inventory callable samples were 35-81ms (n=7; median 48ms, P95 81ms), without an equivalent backend-handler or read-count instrument. Prior Inventory branch-switch improvement remains 20 matched samples: median/P95 175/199ms → 80/93ms, callables 171 → 59, payload bytes 317,380 → 16,219 (-94.9%). Payroll and Branch Requirements prior comparisons remain unchanged; no new optimization was applied.

### POS readiness boundary

Twenty repeated drawer attempts were run: five each for Manager/Talkha, Manager/Mashaya, Cashier/Talkha, and Cashier/Mashaya. Reported times are only to a **restricted POS draft/drawer state**, not a usable authorized invoice: respectively 380/727ms, 650/757ms, 632/644ms, and 335/427ms (median/P95). The existing synthetic shifts were open from 2026-12-06 while the Cairo work date was 2026-12-07. The app correctly presented the previous-day reconciliation instruction and blocked current-day sale readiness. No shift was closed/opened and no order was saved.

All sampled drawers had zero visible loader elements at final capture. The double-spinner defect was not reproduced under these restricted conditions, but the script did not record peak loader count/duration over the full loading timeline; treat the issue as **NOT REPRODUCED UNDER TESTED CONDITIONS**, not closed. A single injected 300ms-per-Functions-request run reached restricted state in 1092ms but did not reach catalog usability. Offline drawer access took 226ms; no queue was created; reconnect returned online. One `getAdminCollection` request failed in the offline run but the raw evidence does not identify its exact scenario association, so it remains unattributed. Offline POS synchronization was not tested because the shift gate prevented authorized sale creation.

Closed-shift and valid current-day-open-shift scenarios, empty-data fixture selection, sale finalization, and full offline replay remain unexecuted. Changing the existing synthetic financial fixture by opening/closing shifts or saving an order was avoided.

### UI functional evidence

- Catalog keyboard scrolling passed at 390px: the named, focusable scroller moved from RTL `scrollLeft=0` to `-40` with ArrowLeft and returned to 0 with ArrowRight. Evidence: `catalog-keyboard-390.json` and `catalog-keyboard-390.png`. The earlier catalog test timeout was a harness issue: it tried to click the mobile sidebar destination before opening `#adminMenu`; the corrected test opened the menu and navigated successfully.
- Public booking was exercised through Review without submission, for Talkha and Mashaya at 390px and 1440px. Four stages rendered, Stage 1 had no branch control, branch/time selection returned 55 available slots, customer details and Review opened, and document width matched viewport. No booking was submitted. Screenshots: `booking-{talkha,mashaya}-{390,1440}-step{1,2,4-review}.png`; structured results: `booking-full-flow-nonsubmit-20261207.json`.
- No confirmed application defect justified a patch. Other outstanding UI cases (worker empty states, footer links, booking-row actions, shift warning in all roles/themes, and broad role/device coverage) remain outside this completed smoke set.

### Verification and preserved evidence

- QA script syntax: 13/13 `node --check` passed. Browser cases ran against `demo-el-mezaen-local`; all scripts blocked non-loopback requests and recorded no page errors/external requests for the successful workflows.
- Full frontend, build, verify:build, and link audit were not rerun because this continuation changed no application source. Preserved latest checkpoint remains 1510 PASS / 5 protected historical FAIL / 2 SKIPPED; no backend suite was rerun because backend source was unchanged.
- Raw browser records were preserved separately. The original pre-patch raw inventory sample set had been overwritten before this task; only its existing aggregate summary is retained. No fabricated samples were reconstructed.
- No Firebase handler-time/Firestore read-count evidence is available. One `getAdminCollection` request failed during the collected offline activity with no precise segment tagging; do not treat the raw run's aggregate PASS marker as proof of zero failed requests.

Evidence directory: `qa/local-review/phase3-performance-final-20261207/`. The full browser acceptance matrix and safe POS valid-shift/offline synchronization checks remain incomplete; Phase 3 is therefore **PARTIAL**.
## Phase 3 final POS/offline closure — 2026-12-07

**Status: PARTIAL. Release: NO-GO.** The isolated P3 Emulator project was `demo-el-mezaen-p3-20261207`; Auth 9398, Firestore 8398, Functions 5399, Storage 9298, Hub 4418 were loopback-only. Browser tests used the existing preview on 4205; its served runtime config was verified as `demo-el-mezaen-local`, Emulator mode on, SITE_URL loopback. No production access, real notifications, external analytics, push, or deployment occurred. The P3 Emulator session remains running. Dedicated synthetic records were used; shared previous-day fixtures were left untouched.

### Shift and POS outcomes

- Manager and Cashier opened and closed current-day shifts in Talkha and Mashaya through the UI. Four branch/role combinations returned successful open/close operations; after opening, duplicate-open controls were unavailable. Empty test shifts were reconciled at 0.00. A Manager/Talkha sale attempt against a previous-day open shift was rejected with `FAILED_PRECONDITION` and a close/reconcile instruction; no order was created and no automatic financial closure occurred. Evidence: `shift-browser-matrix.json`, `previous-day-sale-attempt02.json`, `previous-day-shift-pos.png`.
- One complete paid synthetic Talkha POS sale succeeded under a current-day shift. Server preview and saved total were 100. Exactly one POS booking/order, one 100 payment ledger entry, one 100 `CASH_SALE` movement, and one idempotency guard were present; all carried Talkha and the same shift. Service-only inventory remained unchanged. Evidence: `financial-after-paid-sale.json`, `final-financial-audit-readonly-20261207-attempt03.json`, `pos-sale-finalization-attempt03.json`, `pos-after-finalize-attempt03.png`.
- The final isolated audit shows both branches closed, with no open shift: one POS order, one ledger entry, one cash movement, one guard, six closed synthetic shifts, two inventory items, and zero stock movements. Unpaid finalization, duplicate browser submission, worker-assigned sale, and nonzero cash close reconciliation were not executed.

### Offline finding and correction

- Offline reload exposed that cached core scripts with `Vary: Origin` missed the service worker cache and returned 503 despite `OFFLINE_READY`. The minimal correction scopes `ignoreVary` to explicitly listed offline-core assets, verifies usable response/MIME in readiness, and adds `/theme-init.js` to the core manifest. Private/runtime cache behavior is unchanged.
- Post-patch isolated-browser evidence confirms cached app scripts returned HTTP 200 offline. Authentication still did not restore: Auth Emulator `accounts:lookup` failed with `ERR_INTERNET_DISCONNECTED`; the app remained in auth loading after network returned. The attempted queued sale did not synchronize or create a financial record. This is a confirmed offline-auth restoration blocker; whether it is Auth SDK persistence or boot/retry behavior is not yet diagnosed. No auth/security bypass was made.
- Offline queue persistence across reload, successful replay/idempotency, failed-sync recovery, and account/branch ownership remain unverified. `getAdminCollection` failed during offline activity; network unavailability is plausible, but raw evidence does not associate it with an exact segment, so request scheduling/error treatment remains unresolved.

### Catalog and loading observations

- The 1/20 zero-card observation came from incorrect harness selectors (`#serviceGrid`/`#packageGrid`, wrong state node). Correct markup is `#catalogGrid[data-catalog-state]`. Corrected local measurement rendered 12 services and 9 packages in 20/20 samples across both branches (five samples per branch/content cell), with no browser errors, failed requests, or external requests; readiness median 378ms, P95 413ms. No catalog patch or fake data was added. Evidence: `catalog-readiness-confirmation-20261207.json`, `catalog-talkha-390.png`, `catalog-mashaya-390.png`.
- One usable paid invoice sample: drawer visible 308ms, authoritative price preview ready 519ms, finalization response 419ms. This is a single observation, not a median/P95. The continuous loader matrix was not completed; the historical double-spinner remains **NOT REPRODUCED UNDER TESTED CONDITIONS**, not resolved. Previous-day restricted drawers are not counted as usable invoices.

### Changes and verification

- Application files: `src/admin.js` (Manager shift-opening form now supplies the selected branch omitted from disabled select FormData), `public/sw.js`, `vite.config.js` (offline-core cache lookup/readiness fix; include theme-init). Tests: `tests/v9-1-cashier-operations.test.mjs`, `tests/asset-cache-recovery.test.mjs`, `tests/customer-precache.test.mjs`.
- Focused tests: **36/36 PASS** (`node --test tests/asset-cache-recovery.test.mjs tests/customer-precache.test.mjs tests/offline-connectivity.test.mjs tests/admin-regressions.test.mjs`). Current full frontend: **1511 PASS / 5 protected historical FAIL / 2 SKIPPED**, 1518 total, exit 1; log `qa/local-review/phase3-final-pos-20261207-1931/frontend-full-after-offline-fix-20261207.log`. Build, verify:build, and link audit passed; link audit checked 19 routes and 693 local references. The 566.96KB minified chunk warning remains. Functions 176/176 and Emulator 168/168 are carried forward; no backend source changed.
- Evidence directory: `qa/local-review/phase3-final-pos-20261207-1931/`. Failed offline reload and post-patch diagnosis: `offline-ready-reload-attempt04.json`, `offline-auth-shell-diagnostic-20261207-attempt02.json`, `offline-auth-shell-diagnostic-20261207-attempt03.json`; screenshots `offline-after-reload-attempt04.png`, `offline-auth-shell-20261207.png`. Persisted state: `final-financial-audit-readonly-20261207-attempt03.json`.

Remaining Phase 3 blockers: offline Auth restoration and replay; continuous repeated usable-invoice spinner matrix; unpaid/duplicate sale scenarios; outstanding targeted worker/footer/booking-row UI checks and broader browser acceptance. Historical five baseline failures and two skips remain separate. No production latency, billing, or release-readiness claim is made.

## Offline POS critical closure — 2026-12-07

**Phase 3 remains PARTIAL; release remains NO-GO.** This continuation used the existing loopback preview `4205` (`demo-el-mezaen-local`) and a dedicated synthetic P3 project `demo-el-mezaen-p3-20261207` (Auth 9398, Firestore 8398, Functions 5399, Storage 9298, Hub 4418). No production access, external notifications, analytics, Push, or Deploy occurred. The P3 Emulator was not reset or stopped.

### Authentication and offline contract

- Staff authentication remains fail-closed: an offline session is restored only after a successful online login and live staff authorization have produced UID/project-scoped cached access in IndexedDB. No user, role, permission, or employee identity is synthesized from localStorage.
- With this precondition met, the synthetic cashier reloaded while offline. `accounts:lookup` failed with `ERR_INTERNET_DISCONNECTED`, yet persisted Firebase session plus the fresh cached access record restored the admin POS shell; the auth loader was hidden both offline and after reconnection. Evidence: `auth-reload-recovery-baseline.json`.
- The earlier failure without a usable shell is **not reproduced with a prewarmed account/access cache**. Its precise historical cause (missing cache versus a different profile/startup timing) cannot be proven from the preserved evidence. Expired tokens, signed-out users, disabled/reassigned staff, browser-process restart, and switching to another account while a queue is pending were not tested. Offline authentication is not extended beyond the existing cached-access contract.

### Offline sale, retry, and reconciliation

- One 100 EGP paid cash service invoice was prepared online under the cashier's current Cairo-date Talkha shift, queued offline, and persisted across page reload. The same UID/project owned the queued record. Before sync, backend order, ledger, cash movement, guard, and stock counts were unchanged.
- A one-time Playwright route abort simulated an ambiguous transient `syncOfflinePosOrder` transport failure. The queue remained visible as “needs review”; it was not discarded or marked saved. The user-invoked “إعادة فحص نفس الشيك” retry then returned HTTP 200 for operation `9dc9cf1e-be2a-4211-ae9d-3ecb1d3d38f5`, order `MZ-TK-20261207-5BECA2`, total 100. A subsequent manual sync did not issue a second callable (`syncCountAfterRepeated` remained 1).
- The current replay log records 11 `getAdminCollection` requests during the full browser session, but none failed in this run; the only failed requests were the expected offline Auth lookup and the deliberately aborted sync callable. The previously reported `getAdminCollection` failure was not reproduced/segment-tagged here and remains unresolved as a historical observation.
- Read-only Emulator reconciliation found exactly one new order, one matching 100 EGP payment ledger entry, one 100 EGP `CASH_SALE` movement, and one idempotency guard; all belonged to Talkha and the same shift. No stock movement was expected for the service-only item. The cashier closed the shift through the UI; persisted close data shows Cairo date 2026-12-07, expected cash 100, actual cash 100, variance 0. No automatic closure occurred. Evidence: `offline-pos-replay-attempt03.json`, `offline-pos-retry-attempt01.json`, `offline-final-reconciliation.json`, and `close-synced-test-shift.json`.
- This verifies one actual offline replay and one induced ambiguous failure followed by explicit retry. It does not cover another account attempting to read/sync the queue, alternate branch replay, multi-item stock mutation, an actual browser double-click during finalization, or all shift states. The emulator authorization/idempotency suite remains prior carried-forward evidence, not a substitute for these unexecuted browser cases.

### Loading and targeted UI checks

- The invoice reached the usable state (`#posSubmit` enabled after server preview; cash, paid, Talkha, 100 EGP) in the cashier/Talkha current-day-shift scenario. The sampler took 387 observations at approximately 100ms intervals; no simultaneous duplicate indicator was observed (maximum one matching loading/busy element). The script did not capture a click-to-usable timestamp, and this is only one cashier/Talkha path. Manager, Mashaya, slow-network, closed/previous-day, and repeated rapid-open scenarios remain unverified; the intermittent double-spinner remains **NOT REPRODUCED UNDER TESTED CONDITIONS**, not resolved.
- Worker task empty state rendered the clear message “مفيش مهام مطلوبة منك حالياً” at 390px without horizontal overflow. Public footer rendered branch, telephone, WhatsApp, map, social, and page links at 1440px without overflow. A completed synthetic booking was shown after selecting all statuses; Refund, Details, Actions, print, and worker notification indicator controls were present in the row, with no clipped table overflow. Assignment/reassignment controls were not tested because the available row was completed.
- A real desktop overlap was reproduced: the offline-preparation error toast extended across the 184px sidebar and covered its bottom area. A scoped override in `src/admin-interior-redesign.css` now reserves the desktop sidebar width, bounds the toast, and retains safe viewport gutters on tablet/mobile. Post-build browser measurements show a 20px gap at 1440px; no intersection at stable 768px or 390px. The error message itself remains actionable and unchanged. The red message was not an auth failure. Evidence/screenshots: `booking-row-readonly.json`, `admin-toast-after-1440.png`, `admin-offline-toast-390.png`, `worker-tasks-390.png`, `public-footer-1440.png`, `bookings-all-filter-1440.png`.
- The booking row appeared only after changing status from active to all; the initial active filter correctly returned no rows. This was an empty-filter result, not a broken row renderer. No booking mutation was performed in the row test.

### Service Worker, test, and remaining status

- The previously verified offline-core Service Worker correction was preserved. Prior post-patch evidence still shows cached application scripts returning HTTP 200 offline and `OFFLINE_READY=true`; this continuation confirmed cached offline shell/auth/session and queue recovery in the isolated cashier profile. Full fresh-install/update/mixed-version/browser-restart coverage remains unexecuted.
- Focused toast CSS regression: **2/2 PASS** (`node --test tests/admin-toast-layout.test.mjs`). Full frontend after the CSS change: **1513 PASS / 5 protected historical FAIL / 2 SKIPPED**, 1520 total, exit 1; all five failures are the same protected FAQ CSS, admin.css, Storage rules, and `createPosOrder` baseline assertions; no new failure. Log: `qa/local-review/phase3-offline-closure-20261207/frontend-full-after-toast-layout.log`.
- `npm run build`: PASS (the existing 566.96KB chunk warning remains). `npm run verify:build`: PASS. `npm run audit:links`: PASS (19 routes, 693 local links/assets). The preview still returned HTTP 200 and served Emulator mode on `4205`. No backend source changed; Functions/Emulator results remain carried forward, not rerun.
- Changed application files in this closure: `src/admin-interior-redesign.css` only. Added test: `tests/admin-toast-layout.test.mjs`. Browser QA scripts and raw evidence are under `qa/local-review/phase3-offline-closure-20261207/`.

Remaining Phase 3 work: account-switch/branch queue-isolation browser scenarios, expired/signed-out/disabled offline auth behavior, browser-process restart, current/previous/closed shift offline replay cases, broader invoice spinner matrix and measured click-to-usable timing, assignment controls on an eligible booking, and complete remaining all-role acceptance. The five historical protected failures and two skips remain separate. Phase 3 is **PARTIAL**; overall release remains **NO-GO**.

## Targeted UI closure addendum — 2026-12-08

- Confirmed and fixed mobile branch hero ordering: both Talkha and Mashaya titles moved from y=875px to y=275px at 390px after waiting for catalog readiness; the branch-home chevron remains a functional `/` link. Desktop layout and document width were unchanged.
- Booking progress labels no longer clip: before measurements had scrollHeight/clientHeight differences up to 1px; post-build all measured labels fit at 360, 390, and 1440px. Stage 1 had zero branch controls. Focus remains programmatically on the active heading, with its non-interactive UA outline removed; interactive focus indicators are untouched.
- Public RTL category tabs now use roving `aria-selected`/tabindex and Arrow/Home/End navigation, with a bounded horizontal scroll rail. POS category rail received the same bounded mobile scroll treatment. No document-level horizontal overflow was measured in the public/booking/branch screens.
- Visible booking dates in Admin dashboard, worker cards, receipt details, and printed POS tickets now use the existing Cairo formatter. Timestamp display explicitly uses Africa/Cairo; stored date keys and query logic did not change.
- Local demo scope: Talkha and Mashaya branch pages each rendered 90 service/package cards and 3 synthetic workers after waiting for skeleton removal at 390/1440px. Existing demo fixture tests verify only explicitly package-linked Mashaya service IDs remain multi-branch; no workers were fabricated or copied. There is no authoritative Mashaya-only worker assignment in this local fixture.
- Before/after visual evidence and raw measurements: `qa/local-review/final-targeted-fixes-20261208/visual-baseline.json`, `visual-after.json`, `built-browser-acceptance.json`, and `built-browser-acceptance-readiness-2.json`; screenshot files in the same folder. The first readiness probe captured one premature Mashaya zero-card sample while skeletons were present; after waiting for all catalog skeletons to be replaced, both branch cases returned 90 cards and 3 workers. No service was added to address that transient sample.
- Discount UI browser case is BLOCKED, not passed: synthetic Cashier login succeeded and the POS route rendered, but the current-day Talkha shift belongs to synthetic Manager `local-wagih`; the application correctly denied sales to the alternate cashier. We preserved the shift and did not bypass or close it. Evidence: `discount-ui-check.json`, `discount-ui-blocker.png`. Browser discount-reason validation, successful discounted commit, audit actor attribution, and exactly-one audit record remain unverified in UI.
- Static authorization evidence remains: `getAuditEvents` is Admin-only; Firestore rules deny direct reads/writes to `activityLogs` for all clients. Discount backend implementation and V6 financial tests were carried forward unchanged (reported 51/51 PASS); current source-level focused discount tests passed 2/2. No current emulator V6 rerun was needed because backend/rules did not change.
- Current frontend regression: **1524 PASS / 5 protected historical FAIL / 2 SKIPPED** (1531 total). The five failures are the same FAQ CSS assertions (2), `admin.css` fingerprint, `storage.rules` fingerprint, and `createPosOrder` fingerprint; the test fixture missing date formatters was corrected with the actual runtime imports. Targeted suite: **35/35 PASS**. Build, `verify:build`, and `audit:links` PASS. Functions/Emulator results remain carried forward.
- Acceptance matrix now stands at **47 PASS / 3 BLOCKED / 20 NOT EXECUTED / 0 FAIL**. P4-POS-08 is BLOCKED by the synthetic current-shift owner mismatch; targeted visual evidence does not close additional full cases. Overall release remains **NO-GO**.
- Mixed-version discount compatibility remains as previously established: a newer frontend with an older backend cannot guarantee the new audit write; deploy the compatible backend before frontend/PWA rollout. An older frontend posting a positive manual discount to the newer backend may be rejected for missing reason. Legacy v1 queued operations remain supported under the existing no-offline-discounts contract. No deployment was performed.
