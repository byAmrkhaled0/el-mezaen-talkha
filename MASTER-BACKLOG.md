# EL MEZAEN Master Backlog — 2026-12-07

Current recommendation: **NO-GO**. This register distinguishes historical evidence from this source snapshot. Workspace has no `.git` metadata, so the previous owner-supplied reference archive could not be compared: `ELMEZAEN-FINAL-QA-RELEASE.zip` was not found under `D:\ELMEZAEN-QA` during this run. Existing source and older archives were preserved.

| ID | Severity | Status | Evidence / root cause | Patch / verification | Remaining risk |
|---|---|---|---|---|---|
| P0-001 Staff self-attendance | P0 | FIXED — EMULATOR-VERIFIED | Current failure at `getAttendanceDashboard` came from a fixture changing Auth claims/token permissions but leaving `users/{uid}.permissions` stale. `requireLiveStaff` correctly rejects the inconsistent identity. | Updated only the synthetic manager fixture to keep Auth claims, request token, and profile permissions consistent. Current `staff-self-attendance.emulator.mjs`: 6/6 PASS. | Full browser self-attendance acceptance remains unverified. |
| P0-002 Notification retry lifecycle | P0 | FAILED — CURRENT EMULATOR REGRESSION | Current retry tests expose failure to repeat a retryable booking send, partial-multicast status missing a field, and injected POS notification failure escaping the expected saved-order handling path. | 20/23 current `production-security.emulator.mjs` cases pass; 3 fail with exact stack/assertions in Phase 1 report. No fix applied. | Focused Phase 2 root-cause review required; release blocker. |
| P0-002a Notification role-change test fixture | P0 | FIXTURE CORRECTED — EMULATOR-VERIFIED | Synthetic `sec-admin` previously lacked the active canonical profile required by `requireLiveStaff`. | Current production-security suite passed `Role edit Auth failure leaves the canonical worker closed and safely resumable`; no permissions were broadened. | Notification retry cases remain a separate P0 failure. |
| P0-004 Financial integrity | P0 | TARGETED EMULATOR PASS; FULL RELEASE VERIFICATION OPEN | Current source passes V6 51/51, Final Closure 23/23, Offline POS 7/7, Payroll equivalence 34/34, and rules 23/23. | Current isolated runs recorded 2026-12-07; financial assertions unchanged. | Complete end-to-end/browser workflow acceptance remains unverified. |
| P0-005 Authorization / branch isolation | P0 | TARGETED EMULATOR PASS; BROWSER OPEN | Current V6, Final Closure, staff attendance and Firestore/Storage rules runs passed their tested role/branch cases. Notification suite has 20/23 passes and full frontend has 35 failures. | Current synthetic demo Emulators; no production accounts accessed. | Broader role/browser acceptance and notification retry remain open. |
| P0-006 Public catalog allowlisting | P0 | UNVERIFIED | No current-source allowlist proof was collected in this closure. | No changes. | Inspect response fields/callers before release. |
| P0-007 Function inventory / deploy script | P0 | CONFIRMED MISMATCH — APPROVAL/REVIEW REQUIRED | Current `functions/src/index.js` has 132 exported `const` Functions; `DEPLOY_RELEASE.ps1` excludes two AI exports and then hard-requires 128, leaving 130 local deployable exports. Current deployed inventory/revisions were not inspected. | No deploy script or production inventory changed. | Resolve intended 130-vs-128 allowlist and obtain authorized current read-only production metadata before deployment. |
| P0-008 Composite indexes | P0 | CONFIRMED COUNT; RECONCILIATION NOT DONE | Current `firestore.indexes.json` has 416 composite entries (read-only count). | No index modified. | Map to current queries/deployed clients; no arbitrary quota assumption. |
| P0-009 App Check / compatibility | P0 | BLOCKED / UNVERIFIED | Local build verifies Emulator configuration. Production enforcement/current deployed contracts were not inspected. | No production access. | Requires owner-authorized read-only inspection and deployed-client sequencing. |
| P0-010 Mixed-version release | P0 | UNVERIFIED | No current deployed revisions available. | No changes. | Offline/PWA and callable contracts need compatibility review. |
| P1 public/branch/catalog/UI items | P1 | REGRESSION-ONLY / NOT EXECUTED | Historical focused UI checkpoint 48/48; no full current browser acceptance. | No unrelated UI changes. | Mashaya data, public exposure, responsive layouts and role flows remain open. |
| P1 performance | P1 | HISTORICAL MEASUREMENTS ONLY | Prior owner browser data showed responsive shell and intermittent 5–7s callables; no new comparable sample set collected. | No speculative optimization. | Current cold/warm handler and production latency not proven. |
| P1 offline POS | P1 | BROWSER REPLAY VERIFIED — LIMITED | One actual synthetic Talkha cashier sale survived offline reload and explicit retry; exactly one order, ledger payment, cash movement, and idempotency guard were reconciled; the shift closed at expected=actual=100 EGP. | Dedicated synthetic P3 project, read-only reconciliation; see `PHASE-3-REPORT.md` and `qa/local-review/phase3-offline-closure-20261207/`. | Cross-account/branch queue access, browser restart, alternate shift states, and full offline acceptance remain unverified. |
| QA harness `account-submit-outcome` | P2 | FIXED — CURRENT FRONTEND PASS | Test harness omitted the browser form contract `form.elements.password`; `submitUserAccount` correctly clears that field in `finally`. | Its cases pass in the current full frontend run (1,475 total passes); the full suite still has 35 separate failures. | Keep full frontend failures tracked separately. |
| Firebase CLI in restricted environment | BLOCKED → RESOLVED FOR ISOLATED QA | VERIFIED | The default CLI configstore path under the user profile failed with `EPERM` at `configstore/index.js:52`. Setting `XDG_CONFIG_HOME` to a workspace-local empty folder restored CLI startup. Functions smoke initially detected user ADC; setting process-scoped `APPDATA` to an empty workspace-local directory removed that credential discovery without accessing/copying credentials. | All seven isolated suite sessions completed (six suite PASS, notification suite 20/23 FAIL); service smoke passed. Only local files and process-scoped environment were used. | No production access. CLI remote MOTD fetch remained unavailable, non-fatal. |

## Phase 1 environment recovery — 2026-12-07

| ID | Severity | Status | Evidence / root cause | Patch / verification | Remaining risk |
|---|---|---|---|---|---|
| QA-ENV-001 Python runner | Blocker | VERIFIED | `python3` resolved to the Microsoft Store `WindowsApps` execution alias and Node returned `spawnSync python3 EACCES`; installed Python 3.13.3 at `C:\Users\amrk7\AppData\Local\Programs\Python\Python313\python.exe` executes successfully. | Full frontend suite rerun with process-scoped `QA_PYTHON` and `PYTHON`; 1,475 pass, 35 fail, 2 skipped. No test assertion changed. | 35 unrelated/harness/source-contract cases remain for later triage. |
| QA-ENV-002 Firebase CLI configstore | Blocker | VERIFIED | CLI 15.31.0 failed opening `%USERPROFILE%\.config\configstore\firebase-tools.json` with `EPERM` at `configstore/index.js:52`; failure was local profile access, before Firebase operations. | Process-scoped workspace `XDG_CONFIG_HOME` allows CLI 15.31.0. No login, credentials copied, or user configuration deleted. | CLI MOTD/remote config check is unavailable in this network; Emulator operation is unaffected. |
| QA-ENV-003 ADC isolation | Blocker | VERIFIED | Functions Emulator initially warned that user ADC was present, so integration was stopped before test/callable execution. Firebase CLI `hasDefaultCredentials()` then returned false with process-scoped `APPDATA` set to an empty workspace-local folder. | Subsequent functions/Auth/Firestore/Storage smoke passed under `demo-el-mezaen-qa`; no ADC warning, all endpoints loopback, temporary data cleaned. | Functions smoke proves selected local path only; it is not production compatibility evidence. |
| QA-ENV-004 notification delivery | P0 | FAILED | Current `production-security.emulator.mjs` has 3 failures in retry/partial-recipient scenarios; exact assertions and stacks are in `qa/release-closure/emulator-results/20261207-043534-tests_production-security.emulator.mjs.log`. | No application/test changes during Phase 1. Other 20/23 notification suite scenarios pass, including acceptance, branch isolation, POS booking notifications, reassignment, cancellation, role-change failure recovery. | Requires focused Phase 2 root-cause review; do not release. |
| QA-ENV-005 full frontend regression | P1 | FAILED — TRIAGE | Full current run: 1,475/1,512 pass, 35 fail, 2 skipped. 56 of 91 historical failures disappeared with correct Python executable. | Current failures grouped in `QA-ENVIRONMENT-RECOVERY.md`; tests were not edited to pass. | 14 harness/import issues, 5 historical contract assertions, 16 current behavior/contract cases need targeted verification. |
| QA-ENV-006 package completeness | P2 | FIXED IN PACKAGER; NOT PACKAGED | Root `index.html`, safe `functions/.env.example`, and `review-fixtures.js` exist but had been excluded; the Vite UX preview config directly reads the fixture. Browser/runtime `.mjs` tools and `measure-performance-4205.ps1` were present but omitted by the package whitelist. | `scripts/package-final-verified-release.ps1` now explicitly includes these necessary sources/tools and the safe environment template. No archive generated in Phase 1. | Historical production inventory and raw logs/screenshots remain excluded pending freshness/privacy review. |

## Historical false positives / distinctions

- The self-attendance denial was an inconsistent synthetic fixture, not evidence that production staff are incorrectly authorized; this is supported by the profile/claim equality checks and exact failing request sequence, but still awaits rerun.
- The account-submit test failures were a fixture-shape mismatch, not a browser form bug. The corrected focused suite passes.
- A historical 5/7 Emulator summary is distinct from the latest attempted run: the latest attempt was **BLOCKED before tests**, not a new 0/7 behavioral failure.

## Checkpoint

Latest source edits in this run: `functions/src/index.js`, `tests/staff-self-attendance.emulator.mjs`, `tests/account-submit-outcome.test.mjs`; latest frontend build is in `dist/`. No Git metadata exists, so this is the explicit change list, not a Git diff. Release stays NO-GO pending the open P0 gates and browser acceptance.
## Phase 2 authoritative update (2026-12-07)

Phase 1 failure statuses above are historical; current-source results in `PHASE-2-REPORT.md` supersede them.

| ID | Current status | Evidence / remaining risk |
|---|---|---|
| P0-001 Staff attendance | VERIFIED | Current Emulator 6/6 PASS; browser acceptance open. |
| P0-002 Notifications | FIXED + VERIFIED | Notification/security Emulator 24/24 PASS, including retries, partial delivery, cancellation, acceptance, POS, and finance preservation. |
| P0-004 Financial/shift/offline | TARGETED VERIFIED | V6 51/51, Final Closure 23/23, Offline 7/7, Payroll 34/34, rules 23/23. Browser/DST acceptance open. |
| P0-005 Auth/branch isolation | TARGETED VERIFIED | Current synthetic Emulator suites pass tested role and branch cases; production compatibility unverified. |
| P0-006 Public catalog | FIXED + VERIFIED | Explicit projectors for branches, categories, FAQs and translations; synthetic secret-injection Emulator test passes. |
| P0-007 Deployment inventory | APPROVAL/VERIFICATION REQUIRED | 132 local exports / 130 after AI exclusions; script requires 128. October inventory is stale; no live inventory read. |
| P0-008 Index reconciliation | OPEN | No index changes; production/client mapping not completed. |
| P0-009/010 App Check and mixed-version | UNVERIFIED | Requires production metadata and deployed-client compatibility evidence. |
| Frontend regression | PARTIAL | 1,505 PASS / 5 historical baseline FAIL / 2 optional SKIPPED. Browser acceptance NOT EXECUTED. |
| Cashier discount threshold | OWNER DECISION REQUIRED | No approved cap or escalation threshold found; none invented. |

Current Phase 2 Emulator summary: `qa/release-closure/emulator-results/20261207-131737-summary.json`. Overall release recommendation remains **NO-GO**.

## Phase 2 closure update (2026-12-07)

Latest current-source frontend run: **1,507 PASS / 5 FAIL / 1 SKIPPED of 1,513** (`qa/release-closure/phase2-closure-frontend-full.txt`). The lazy-build case now runs and passes using a separate current-source artifact; the remaining inventory comparison lacks its authenticated pre-change `src/admin.js` (`b059106e8b90b5591914b2a9e927e4c0b3420a21004a88e1ed6cf8b221ae731f`).

The five failures remain intact: three CSS assertions share the real current-vs-historical base CSS mismatch (expected `9bedcd52…a68363`, actual `98501b33…aa5faaa1`); Storage normalization differs from its pinned historical SHA (expected `58a43d85…f63765`, actual `999efab3…bfbf0e`); and the `createPosOrder` baseline extractor expects an obsolete shift-call signature. A fingerprint-matching CSS reference exists in preserved archives; the full current CSS delta is not completely attributable. No hashes/assertions were changed. See `PHASE-2-CLOSURE-REPORT.md` for full protected ranges, exact hashes, 30-case matrix and dispositions.

The missing work-date display on previous-day shift warnings is fixed only in `src/cashier-shift-copy.js`; targeted tests pass. Deterministic `Africa/Cairo` midnight/DST boundary probes pass. Backend source, financial code and rules were unchanged; prior 176/176 Functions and 168/168 Emulator results are carried forward, not rerun. Build and `verify:build` pass. Browser acceptance remains NOT EXECUTED.

**Phase 2 status: APPLICATION VERIFIED — BASELINE BLOCKED. Overall release remains NO-GO.**

## Phase 3 checkpoint (2026-12-07)

- Status: PARTIAL; browser helper failed to start (`os error 3`), so no current browser screenshots or comparable latency samples were collected. No source changes were made.
- Local preview verified Emulator-only (`demo-el-mezaen-local`) and Hub 4409 registered all four services on loopback. Existing Emulator/preview processes were preserved. A second startup was refused by port conflicts.
- Focused POS/inventory/lazy-booking VM tests: 78 PASS, 0 FAIL, 2 expected optional skips. Focused booking/calendar/assignment/invoice DOM tests: 64/64 PASS with the Phase 1 process-scoped Python path.
- These results verify test contracts, not actual browser performance or Firestore read billing. Historical 5–7s callable observations remain unresolved as current measurements.
- Phase 3 continuation requires browser helper availability, synthetic sign-in verification, current browser measurements/screenshots, then minimal fixes only for reproduced defects. Overall NO-GO.
- Additional read-only Functions smoke: `getCatalog` on the loopback demo project succeeded with 2 branches / 81 services; authenticated role login/workflows were not inferred from this public call.

## Phase 3 browser-backed continuation — 2026-12-07

- **UI confirmed/fixed:** 360px Bookings toolbar overflow clipped Scan/CSV. Scoped <=380px grid correction in `src/admin-interior-redesign.css`; before/after dimensions and screenshots are in `qa/local-review/phase3-4205/`.
- **Catalog accessibility improved:** service/category horizontal scrollers now have a localized accessible region name, keyboard focus, contained overscroll and visible focus styling (`src/admin.js`, `src/admin-interior-redesign.css`). Existing columns/actions retained. Authenticated browser interaction remains unverified because the local catalog navigation run timed out at the onboarding/navigation stage.
- **Customer:** synthetic profile completion and account navigation verified at 390px, no browser errors/failed requests; see `qa/local-review/browser-recovery-4205/phase3-customer-smoke-4205.json` and `customer-bookings-390.png`.
- **Regression:** focused UI tests 60/60 pass. Full frontend current run 1507 pass / 5 protected-baseline failures / 2 skipped. Build, verify:build and link audit pass. Five baseline failures and authentic inventory comparison skip remain unresolved.
- **Performance:** no repeated invoice scenario matrix or comparable multi-sample backend/browser performance evidence; historical 5–7s callable reports remain unconfirmed for this run. Invoice intermittent issue NOT REPRODUCED, not closed. Phase 3 PARTIAL; overall release NO-GO.

## Phase 3 performance closure update — 2026-12-07

- **VERIFIED improvement:** Inventory branch switching no longer awaits dashboard, Admin leaderboard, or full business-dashboard refreshes. A hidden monthly-target panel also no longer fetches on dashboard events. Files: `src/admin.js`, `src/monthly-target-panel.js`; tests: `tests/branch-change-read-scope.test.mjs`.
- **Measured:** 20 paired local Emulator samples: Inventory branch switch median/p95 175/199ms → 80/93ms; callables 171 → 59 (-65.5%); response bytes 317,380 → 16,219 (-94.9%). Payroll and Branch Requirements remained effectively unchanged (20 samples each); no patch applied to those paths. Evidence: `qa/local-review/phase3-performance-4205/`.
- **LIMITATION:** Browser callable round-trip does not expose Functions handler duration, Firestore reads, or billing counts. First 6.2s call was `getWorkerLeaderboard`; cold Emulator versus handler cost is not isolated. Inventory raw pre-patch samples were overwritten; an aggregate summary remains. Invoice scenario matrix and other 20-sample critical paths are incomplete.
- **CURRENT TESTS:** focused 58 pass / 0 fail / 1 existing skip; full frontend 1,510 pass / 5 protected-baseline failures / 2 existing skips; build, verify:build, and link audit pass. Historical failures and skips remain unchanged.
- **STATUS:** Phase 3 PARTIAL, release NO-GO. No backend, financial logic, security rules, or indexes changed.

## Phase 3 final closure evidence (2026-12-07)

- **VERIFIED, no new patch:** Inventory branch changes return records scoped to selected branch; a delayed Mashaya response arriving after Talkha did not overwrite the final Talkha inventory row. Rapid switches plus Inventory → Dashboard → Payroll → Team/Staff → Team/Targets completed in synthetic browser; Dashboard error was actually hidden. Evidence: `qa/local-review/phase3-performance-final-20261207/branch-*.json`.
- **MEASURED, local warm navigation:** Dashboard n20 93/109ms median/P95; Calendar n20 146/162ms; Worker dashboard n20 167/187ms; public catalog 19 ready samples from 20 attempts 238/286ms; leaderboard n10 139/143ms. No old 5–7s leaderboard first-call delay reproduced in its workspace. No backend handler or Firestore billing metrics were available.
- **POS remains BLOCKED for usable-sale acceptance:** n5 per Manager/Cashier × both branches reached only restricted drawer/draft because all synthetic shift fixtures were open from the previous Cairo business day. Policy warning appeared; no order or shift mutation occurred. Double spinner was not seen in final snapshots, but peak/duration instrumentation was absent. Current-day shift, closed-shift, sale finalization, and offline replay were not tested.
- **FUNCTIONAL PASS:** catalog keyboard scroller at 390px and non-submitting public booking journey through Review at 390/1440 for both branches; 55 slots; four stages; no branch control in stage 1; no page overflow. Evidence and screenshots are in `qa/local-review/phase3-performance-final-20261207/`.
- **LIMITATIONS:** one offline-segment `getAdminCollection` failure is unattributed; do not interpret raw attempt03's status marker as zero failed requests. Full worker/customer/role/device acceptance remains incomplete. Full frontend checkpoint remains 1510 PASS / 5 historical protected FAIL / 2 SKIPPED; no source change justified rerunning build or regressions.
- Phase 3 **PARTIAL**, overall release **NO-GO**. No application source changed; accepted Inventory performance correction preserved.
## Phase 3 final closure update — 2026-12-07

- **RESOLVED — Manager shift opening:** disabled branch select was omitted from `FormData`; `src/admin.js` now supplies the selected cash branch. Current-day Manager/Cashier open and close succeeded across Talkha/Mashaya; duplicate-open control was unavailable while open. Previous-day sale remained correctly rejected. Evidence: `qa/local-review/phase3-final-pos-20261207-1931/shift-browser-matrix.json`, `previous-day-sale-attempt02.json`.
- **RESOLVED — Catalog zero-card false positive:** test selectors were stale; actual `#catalogGrid[data-catalog-state]` rendered the expected 12 services/9 packages in 20/20 corrected samples across branches. No app defect or data change. Evidence: `catalog-readiness-confirmation-20261207.json`.
- **FIXED, PARTIAL — Offline shell cache:** SW cache mismatch on `Vary: Origin` yielded 503 despite readiness. `public/sw.js` now uses `ignoreVary` only for explicit offline-core assets and validates response compatibility; `vite.config.js` includes `/theme-init.js`. Offline cached scripts returned 200 after patch.
- **HISTORICAL OFFLINE AUTH FAILURE — SUPERSEDED BY LIMITED RECOVERY EVIDENCE:** In the earlier run Auth Emulator `accounts:lookup` failed with `ERR_INTERNET_DISCONNECTED` and the UI did not restore. In the later isolated run, after online sign-in and UID/project-scoped cached live access were established, offline reload restored the admin shell and POS queue despite that same expected lookup network failure. The earlier run's missing precondition/timing is not conclusively established; no auth bypass was added.
- **VERIFIED — Paid synthetic sale:** exactly one 100 POS order, one matching 100 ledger payment, one 100 `CASH_SALE`, and one idempotency guard for Talkha/same shift; no stock movement for service-only sale. Final P3 fixture audit: both branches have no open shifts. See `qa/local-review/phase3-final-pos-20261207-1931/final-financial-audit-readonly-20261207-attempt03.json`.
- **OPEN — POS spinner/offline:** usable paid sale has only one sample (drawer 308ms, preview 519ms, finalize 419ms). Continuous loader matrix and offline replay remain incomplete; spinner stays NOT REPRODUCED UNDER TESTED CONDITIONS.
- Current frontend **1511 PASS / 5 protected historical FAIL / 2 SKIPPED**. Focused tests **36/36 PASS**; build, verify:build, and link audit pass. Backend/Emulator counts are carried forward (176/176 and 168/168), not rerun because no backend code changed.
- Phase 3 remains **PARTIAL**; release **NO-GO**. Full evidence and test commands are in `PHASE-3-REPORT.md`.

## Phase 3 offline POS closure — 2026-12-07 (latest)

- **Offline authentication: PRECONDITIONED RESTORE VERIFIED.** Fresh online Firebase sign-in plus cached UID/project-scoped staff access allowed same-account reload offline and reconnection without leaving the auth loader visible. `accounts:lookup` failed only while disconnected. Expired/signed-out/disabled-account behavior and alternate-account switching are not verified; authorization remains fail-closed.
- **Offline queue and replay: LIMITED BROWSER PASS.** One Talkha cash sale was queued and persisted across offline reload, then a synthetic transport abort was visibly retained for review. Explicit same-order retry succeeded once; subsequent manual sync caused no second callable or financial write. The queue owner was `demo-el-mezaen-p3-20261207:local-cashier-talkha` (synthetic identifier only); alternate-account isolation was not exercised.
- The current raw offline replay records 11 `getAdminCollection` requests but no failed call from that function. Only the disconnected Auth lookup and deliberately aborted `syncOfflinePosOrder` request failed in that run. The previous unattributed `getAdminCollection` failure was not reproduced and remains an open historical observation.
- **Financial reconciliation: PASS FOR THIS OPERATION.** Exactly one new 100 EGP Talkha order, payment ledger row, `CASH_SALE` movement and idempotency guard; no service stock movement. Current-day shift closed through UI with expected 100, actual 100, variance 0. No auto-close or shared previous-day fixture mutation.
- **Spinner: NOT REPRODUCED UNDER TESTED CONDITIONS.** 387 observations at ~100ms in the single usable Cashier/Talkha offline flow; no simultaneous duplicate matching loader/busy element. Click-to-usable duration was not recorded and other role/branch/network/shift scenarios remain open.
- **Targeted UI: PASS/NO DEFECT.** Worker tasks empty state, public footer/navigation, and a completed booking row's actions rendered; no page errors/external requests or document overflow. Assignment dialog was unavailable on the completed-only row. A desktop admin toast overlap was confirmed and corrected in `src/admin-interior-redesign.css`; post-build 1440/768/390 measurements show no stable sidebar intersection.
- Current frontend after the toast fix: **1513 PASS / 5 protected historical FAIL / 2 SKIPPED** (1520 total; exit 1). Toast CSS focused test 2/2 PASS. Build, verify:build, and link audit PASS. Backend suites were not rerun because backend source was unchanged; prior backend results are carried forward.
- Phase 3 remains **PARTIAL** and release remains **NO-GO**. See `PHASE-3-REPORT.md` for raw evidence and remaining browser scenarios.

## Phase 4 update — 2026-12-08

- **FIXED, VERIFIED:** public booking lookup/cancellation returned `UNAUTHENTICATED` for customers who had completed OTP login because the public homepage callable client had not restored Firebase Auth state in that page. Minimal lazy Auth-session initialization was added only to the protected customer booking lookup/cancel paths; backend identity/ownership checks remain unchanged. Targeted test 7/7 PASS; actual OTP-owned lookup/cancel passed in both synthetic branches. Evidence: `PHASE-4-REPORT.md`, `qa/local-review/phase4-final-acceptance-20261208/`.
- **CURRENT FULL FRONTEND:** 1,514 PASS / 5 protected historical FAIL / 2 SKIPPED (Python configured through process-local Python 3.13). Build, verify:build and link audit pass. No backend changed; 176 Functions and 168 Emulator tests remain carried-forward.
- **PARTIAL:** current browser acceptance has 19 PASS, 22 carried-forward PASS, 29 NOT EXECUTED, zero current failed/blocked acceptance cases. Offline pending account/branch-switch and expired/disabled/reassigned isolation, unpaid/product/refund POS matrix, worker browser notification acceptance and all workspace actions remain open. Browser-process restart is now verified fail-closed with encrypted queue persistence. Production recommendation NO-GO.


### Phase 4 incremental acceptance (2026-12-08)

- **VERIFIED in synthetic P3 Emulator:** same-owner online recovery after process restart, fail-closed offline restart with encrypted queue persistence, current-day cashier shifts opened/closed in both branches, and paid service POS sales/reconciliation in both branches. Exact per-case status and evidence are in QA-ACCEPTANCE-MATRIX-PHASE4.md.
- **NOT EXECUTED:** pending queue account/branch switch was not established because the queue had already been confirmed before the alternate account test; expired/disabled/reassigned account scenarios; unpaid/deferred, product/package stock, refund, discount/payment variants, browser double-submit; booking conflict/reschedule/worker acceptance; full responsive matrix; 13 action-level workspaces.
- No application files changed. Frontend 1,514/5/2 current; Functions 176/176 and Emulator 168/168 carried forward. Phase 4 PARTIAL, release NO-GO.


### Remaining 29-case execution update — 2026-12-08

- Starting acceptance was 41 PASS and 29 NOT EXECUTED. Current matrix is 22 current PASS, 22 carried-forward PASS, 26 NOT EXECUTED, zero FAIL/BLOCKED. Only UI-05..07 were closed in this execution from representative 360/768/1024 public/Admin/Worker viewport screenshots and measured no page-level horizontal overflow.
- P4-OFF-08/09: pending Talkha queue remained owner-scoped and invisible to alternate Mashaya cashier; owner sync timed out, so full cases remain NOT EXECUTED. P4-OFF-10 expired/disabled/reassigned pending cases were not executed.
- P4-BOOK-12: one synthetic pending Mashaya booking exists for the race fixture; the test harness did not capture both submissions or the conflict response, so no PASS. P4-BOOK-13/14 not executed.
- P4-WS-01..13: Admin default renderers loaded with visible controls; no full operation/persistence/denial matrix, so all remain NOT EXECUTED. POS-04..09 and UI-08 remain open.
- No application source or regression tests changed. Frontend remains 1,514 PASS / 5 protected historical FAIL / 2 SKIPPED; Functions 176/176 and Emulator 168/168 are carried forward. No build or full regression rerun was warranted. Release remains NO-GO. Evidence: qa/local-review/phase4-remaining-29-20261208/.

The incomplete booking race left exactly one synthetic Mashaya website booking (70 EGP, unpaid); read-only verification found no POS guard, revenue-ledger row, or cash movement for it. It is not counted as a passing conflict/idempotency case. Evidence: qa/local-review/phase4-remaining-29-20261208/booking-race-financial-readonly.json.
### Final Delivery Sprint checkpoint — 2026-12-08

- **FIXED/VERIFIED:** committed positive manual POS discounts require a non-empty string reason; the server sanitizes it and atomically stores a deterministic actor/branch/subtotal/total/reason/timestamp audit with the order guard. Focused V6 Financial Emulator 51/51 and Functions unit 176/176 PASS. Zero discounts/previews remain unaffected.
- **FIXED/VERIFIED:** local demo catalog only retains multi-branch scope for explicitly verified fixture IDs; unknown two-branch records fail closed. Mashaya-only package scopes are preserved; no services/staff were fabricated.
- **FIXED/VERIFIED:** UX review transform tracks current POS source. Synthetic Admin/Cashier 390/1440 screenshots have no document overflow, page errors, or external requests. Discount reason UI browser acceptance remains BLOCKED by drawer visibility in the review harness.
- **VERIFIED locally / OWNER APPROVAL REQUIRED:** exact 130 non-AI Functions candidate matches source; deployment manifest remains pending owner review. Fail-closed deployment gate rejects `--require-approved` before cloud access. Local index config has 416 definitions; production quota remains unverified.
- **CURRENT REGRESSION:** frontend 1520 PASS / 5 protected historical FAIL / 2 SKIPPED (1527 total); five failures are FAQ CSS x2, admin.css, storage.rules, and createPosOrder fingerprints. No expected fingerprints changed. Build, verify:build, link audit, focused 37/37, asset gate 5/5, Functions 176/176, V6 51/51 pass.
- **COMPATIBILITY:** offline protocol remains full-paid cash only; discounts/coupons/wallet are rejected. Older queued v1 operations without discountReason remain compatible. New frontend with old backend is unsafe for audited discounts; staged backend-first deployment and cached-client handling require owner review.
- **OPEN / NO-GO:** 70-case matrix remains 47 PASS, 2 BLOCKED, 21 NOT EXECUTED. Protected references and two skips unresolved; production inventory, App Check/IAM/secrets/rules/index quota, mixed-version, Vercel target and rollback still need authorized verification.

## Final targeted fixes — 2026-12-08

| Defect | Status | Evidence / remaining risk |
|---|---|---|
| D2 local demo Mashaya package component services lost under legacy multi-branch narrowing | FIXED / VERIFIED | `src/local-demo-catalog.js` now derives the allowlist from active single-branch Mashaya packages plus explicit verified IDs; 21 catalog/footer/demo tests pass. Unknown records still fail closed. No authoritative Mashaya-only staff assignments exist in this fixture; team was not fabricated. |
| UI mobile branch hero title below fold | FIXED / VERIFIED | 390px title y=875px before → y=275px after, both branches; desktop unchanged; chevron retained as a home link. |
| UI booking step labels clipped by line box | FIXED / VERIFIED | Before labels exceeded client height by up to 1px; all fit after at 360/390/1440. Stage 1 branch control count remains zero. |
| UI public catalog tab keyboard behavior | FIXED / VERIFIED by focused source tests; browser tab strip had no entries in the current public homepage fixture | Roving tab state and RTL Arrow/Home/End behavior added; bounded horizontal scrolling prevents page overflow. POS category rail is scoped and horizontally scrollable on mobile. |
| UI visible booking date keys/raw times | FIXED / VERIFIED by source/test evidence | Admin, Worker, receipts, POS tickets use shared Cairo display utilities; stored dates and query semantics unchanged. |
| POS discount UI and end-to-end audit record | BLOCKED | Browser login succeeds, but a live synthetic Manager-owned Talkha shift blocks the Cashier account. Preserve fail-closed shift policy; obtain a dedicated free current-day shift/account fixture via owner-approved synthetic setup before marking UI acceptance. Backend discount audit remains covered by carried-forward V6 51/51 and current focused source tests 2/2. |
| Historical front-end baselines | OPEN / APPROVAL OR AUTHORITATIVE REFERENCE REQUIRED | 5 failures preserved: FAQ CSS x2, admin.css, storage.rules, createPosOrder. Two skips remain. |

Latest current frontend result: 1524 PASS / 5 protected FAIL / 2 SKIPPED. Build, verify:build, audit:links PASS. Acceptance matrix now 47 PASS / 3 BLOCKED / 20 NOT EXECUTED / 0 FAIL because P4-POS-08 is blocked by the synthetic current-shift owner mismatch. No release readiness change: NO-GO.

## Independent Review V2 closure — 2026-12-09

- The reported independent ZIP (SHA `89198261…`) and previous delivery candidate were not present in the bounded workspace/archive search; exact archive-to-source comparison is unavailable. Current package safeguards validate required root files, all manifest source/dist asset paths, pending Functions candidate status, NO-GO status, internal SHA256 entries, normalized ZIP paths, Windows extraction, and extracted hashes. QA profile-shaped directories are excluded. `INDEPENDENT-REVIEW-V2-CLOSURE.md` records the evidence boundary.
- Phase11 synthetic fixture-only fixes: Phase11 42/42 and Phase11-1 12/12 current PASS. `requireLiveStaff` and rules are unchanged. The comprehensive final Emulator gate has no returned exit code/result and remains incomplete.
- Latest recorded frontend source result remains 1524 PASS / 5 protected historical FAIL / 2 SKIPPED; the independent archive's 1514/15/2 cannot be reconciled without its missing archive/log. Do not repin protected hashes. The lazy-build skip and missing authentic inventory baseline remain unresolved.
- Latest acceptance matrix remains 47 PASS / 3 BLOCKED / 20 NOT EXECUTED / 0 FAIL. Discount browser case P4-POS-08 remains blocked by the valid Cashier-vs-Manager shift ownership check. No synthetic authorization bypass was used.
- Local Functions inventory candidate remains 130 non-AI vs historical expectation 128, `PENDING_OWNER_REVIEW`. Local indexes remain 416; production quota verification is required. No deployment, production access, rules/index changes, or production mutations occurred.
- Release remains **NO-GO**.
