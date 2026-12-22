# Phase 4 — Final Application Acceptance Report

Date: 2026-12-08 (Africa/Cairo)  
Status: **PARTIAL**  
Release recommendation: **NO-GO**

## Results at a glance

Acceptance matrix: **70 records** — **19 current PASS**, **22 PASS carried forward**, **0 FAIL**, **0 BLOCKED**, **29 NOT EXECUTED**. The row-by-row record is in `QA-ACCEPTANCE-MATRIX-PHASE4.md`. Carried-forward evidence does not establish a complete current browser acceptance. The remaining 29 cases include role/workspace workflows and offline identity transitions, so Phase 4 cannot close.

- Latest frontend suite: **1,514 PASS / 5 protected historical FAIL / 2 SKIPPED** (1,521 total; exit 1; 24.9s).
- Focused customer-account regressions: **7/7 PASS**.
- Build: **PASS**. `verify:build`: **PASS**. `audit:links`: **PASS** (19 HTML routes, 693 local references).
- Functions unit **176/176 PASS** and Emulator regression **168/168 PASS** are carried forward from unchanged backend source; they were not rerun in Phase 4.
- Preview remains HTTP 200 at port 4205. Runtime is `demo-el-mezaen-local`, Emulator mode enabled, site URL loopback. Browser scenarios blocked all external origins and recorded zero page errors.

## Confirmed defect fixed

The guest booking lookup and cancellation interface called protected customer callables from the public homepage without restoring the Firebase Auth component/session. The Functions backend correctly returned `UNAUTHENTICATED`; no authorization check was bypassed. `src/firebase-client.js` now lazily initializes Firebase Auth only for these customer operations, connects the local Auth Emulator when applicable, waits for auth-state restoration, and gives unsigned users an actionable sign-in message. The backend remains authoritative for customer identity, phone, and booking ownership.

A focused regression test was added in `tests/customer-account-regressions.test.mjs`. After rebuilding, both synthetic customer OTP sessions retrieved and canceled their own bookings in Talkha and Mashaya. An unsigned visitor was denied locally with the sign-in message and made **zero** `getCustomerBooking` callable requests. No backend, permissions, financial logic, or rules changed.

## Current browser workflows

| Case | Result | Evidence |
|---|---|---|
| Public homepage, service/catalog startup, branch availability | PASS; Talkha and Mashaya each returned 55 available slots | `qa/local-review/phase4-final-acceptance-20261208/browser-smoke-4205.json`, `booking-create-20261208.json` |
| Actual public booking creation | PASS; one synthetic booking created in each branch, selected service/staff and future slot, both received non-preview confirmation | `booking-create-20261208.json`; screenshots `booking-created-talkha-1440.png`, `booking-created-mashaya-1440.png` |
| Customer login, own-booking lookup, cancellation | PASS for both branches; OTP session restored, correct code found, cancellation reached server and UI showed cancelled | `customer-booking-cancel-20261208.json`; screenshots `customer-booking-cancel-talkha-390.png`, `customer-booking-cancel-mashaya-390.png` |
| Unauthenticated booking lookup | PASS; sign-in message shown, no protected callable sent | `preview-guest-deny-smoke.json` |
| Application errors/external requests | PASS for these workflows; zero page errors, failed requests, or external destinations | Same structured JSON files above |
| Admin, Manager, Cashier, Media, Worker and Customer login smoke | 9/9 PASS in the 12/08 browser smoke before the small customer-only patch; source-compatible but carried forward for final build | `browser-smoke-4205.json` |

The two booking confirmation round-trips were 6,860ms for the first Talkha creation and 617ms for the following Mashaya creation. This is **two observations only**, not a representative latency baseline; cold Functions start versus handler time was not isolated. No production latency claim is made.

## Acceptance matrix summary

| Case group | Count | Status | Evidence / scope |
|---|---:|---|---|
| P4-SAFE-01..03: preview project/config, external-origin block, browser page errors | 3 | PASS, current | `preview-guest-deny-smoke.json`, `booking-create-20261208.json` |
| P4-ROLE-01..09: synthetic login for Admin, Manager Talkha/Mashaya, Cashier Talkha/Mashaya, Media, Worker Talkha/Mashaya, Customer | 9 | PASS, carried forward/source-compatible | `browser-smoke-4205.json`; customer OTP additionally re-executed after build for both booking owners |
| P4-WS-01..13: full action-level acceptance of each unified workspace | 13 | NOT EXECUTED | Prior nav evidence is not full workflows; see existing workspace route counts in `qa/local-review/unified-workspaces-4205/` |
| P4-OFF-01..05 and P4-OFF-11: same-owner queue persistence/reload, retry/replay idempotency, reconciled offline sale, previous-day shift rejection, deterministic Cairo boundary checks | 6 | PASS, carried forward | `qa/local-review/phase3-offline-closure-20261207/`; date-specific evidence |
| P4-OFF-06: same-account authentication recovery after reconnection | 1 | PASS current | `qa/local-review/phase4-final-acceptance-20261208/p4-queue-owner-recovery.json` |
| P4-OFF-07: browser-process restart offline | 1 | PASS current | Offline restart failed closed; encrypted queue metadata persisted; online reauthentication required. `qa/local-review/phase4-final-acceptance-20261208/p4-offline-after-browser-restart.png` |
| P4-OFF-08..10: pending account/branch switch and signed-out/expired/disabled/reassigned recovery | 3 | NOT EXECUTED | Alternate account was tested after pending state had already resolved; expired/disabled/reassigned cases not run. See matrix row evidence. |
| P4-POS-01..03: current-day shift opening/closing, paid sales in both branches, usable invoice finalization | 3 | PASS current | Current branch sales reconciled through synthetic Emulator records; `p4-close-synthetic-shifts.json`, `p4-pos-code-reconciliation.json`, `p4-mashaya-pos-sale-attempt02.json`. |
| P4-POS-04..09: spinner role/branch/network/shift matrix; unpaid sale; product/package/inventory; refund/reversal; discount/payment variants; browser duplicate submission | 6 | NOT EXECUTED | One current-day Cashier/Mashaya usable invoice was 1.645s with 59 loader observations and max one indicator; the full matrix and remaining financial scenarios are still open. `p4-pos-mashaya-sale-attempt02.json` |
| P4-BOOK-01..11: Talkha/Mashaya availability, creation, OTP login, owned lookup and cancellation, plus unsigned lookup denial | 11 | PASS, current | `booking-create-20261208.json`, `customer-booking-cancel-20261208.json`, `preview-guest-deny-smoke.json` |
| P4-BOOK-12..14: duplicate/conflicting creation, reschedule, and worker notification/acceptance tied to new bookings | 3 | NOT EXECUTED | Backend notification/security Emulator checkpoint 24/24 is carried forward, not browser delivery acceptance |
| P4-UI-01..04: public home/catalog rendering; booking dialog stages at 390/1440; catalog keyboard scrolling; worker empty state/footer/booking-row targeted checks | 4 | PASS, carried forward | `browser-smoke-4205.json`, `phase3-performance-final-20261207/`, `phase3-offline-closure-20261207/` |
| P4-UI-05..08: full responsive/accessibility/theme acceptance at 360/768/1024, remaining role-specific controls and complete customer account features | 4 | NOT EXECUTED | No comprehensive current-source visual/functional run |
| P4-SEC-01..03: synthetic financial/role/branch/rules/notification backend regression groups | 3 | PASS, carried forward | V6, Final Closure, Offline POS, Payroll, staff attendance, notification/security and rules result summaries in prior release evidence |

The individual expected/actual/status/evidence rows are in `QA-ACCEPTANCE-MATRIX-PHASE4.md` (70 cases). No failed application acceptance case remains from the cases actually completed; **29 cases remain not executed**. This is not a full role/workspace sign-off.

## Test and build details

The first full frontend invocation lacked the documented process-local Python variable and failed with `spawnSync python3 EACCES`, producing 67 harness failures. Its raw output was not saved; the observed counts and classification are recorded in `qa/local-review/phase4-final-acceptance-20261208/attempt-summary.json`. It was not used as the final result. Re-running with the existing Python 3.13 path restored in-process produced the authoritative result:

`1514 PASS / 5 FAIL / 2 SKIPPED` — log `qa/local-review/phase4-final-acceptance-20261208/frontend-full-after-auth-session-fix.log`.

The five failures are the unchanged protected historical assertions: FAQ CSS sequence; FAQ CSS/POS contract; `src/admin.css` fingerprint; `storage.rules` fingerprint; and the `createPosOrder` historical extractor. The two optional baseline tests remain skipped. No assertion or fingerprint was altered.

Current commands:

- `node --test tests/customer-account-regressions.test.mjs` — 7/7 PASS.
- `npm test` (with process-local `QA_PYTHON`/`PYTHON` set per `QA-ENVIRONMENT-RECOVERY.md`) — 1,514/5/2, exit 1 due the five protected baseline failures.
- `npm run build` — PASS; existing 566.96 KB chunk warning remains.
- `npm run verify:build` — PASS.
- `npm run audit:links` — PASS.

## Remaining blockers and decision

Application acceptance remains **PARTIAL** because offline queue isolation across accounts/branches and browser restarts, current-date POS matrix, booking reschedule/worker delivery acceptance, and full role/workspace/device workflows were not executed. Historical protected baselines and the two skipped artifact/baseline tests remain unresolved. Production compatibility, deployed Functions inventory, index reconciliation, App Check compatibility, discount-policy decision, rollback verification, and owner browser acceptance are separate release gates.

**Phase 4: PARTIAL. Production release: NO-GO.** No production access, push, or deployment occurred. Browser network guards blocked external origins; no external notification delivery was verified.

## Changed files

- Application: `src/firebase-client.js`.
- Test: `tests/customer-account-regressions.test.mjs`.
- Generated output: `dist/` rebuilt from the final source; `verify:build` passed.
- QA records: `PHASE-4-REPORT.md`, `QA-ACCEPTANCE-CHECKLIST.md`, `QA-ACCEPTANCE-MATRIX-PHASE4.md`, `MASTER-BACKLOG.md`, `RELEASE-STATUS.md`, and the timestamped evidence directory `qa/local-review/phase4-final-acceptance-20261208/`.
- No Functions source, rules, indexes, financial logic, or production configuration changed.


## Latest incremental acceptance — 2026-12-08

The same 70-case matrix was continued; no replacement matrix was created. Current-case evidence was added for same-owner recovery after reconnect (OFF-06), browser-process restart while offline (OFF-07), current-day cashier shift open/close in both branches (POS-01), paid POS service sales in Talkha and Mashaya (POS-02), and usable invoice readiness/finalization (POS-03). The two Talkha offline sales were 100 EGP each; Mashaya online sale was 100 EGP. Each persisted one order, one payment ledger row, one cash sale and one idempotency guard. Reconciliations: Talkha 200/200 EGP, Mashaya 100/100 EGP, both variance 0.

The offline process restart failed closed to the login surface while the encrypted IndexedDB sale records remained under the Talkha cashier UID. Online reauthentication restored the same owner's confirmed receipt. The alternate Mashaya cashier showed no pending Talkha operation, but the queue was no longer pending by then; OFF-08 and OFF-09 remain NOT EXECUTED. Signed-out offline navigation showed an internet-required screen, but the queue was already confirmed; expired, disabled and reassigned-account cases remain NOT EXECUTED under OFF-10. No auth bypass was introduced.

One Mashaya invoice measured 1.645s from new-invoice action to enabled submit; 59 loader samples at 80ms intervals observed at most one matching loader. The full spinner matrix remains NOT EXECUTED. A failed attempt was caused by the QA context blocking Service Workers, which prevented the existing offline asset-readiness prerequisite; a retry with Service Workers allowed passed. No application source was changed.

QA-tool notes: the first offline transition probe had a `records` variable typo; its retry completed the intended flow. A logout click was initially intercepted by the first-run guide and was rerun after dismissing the guide. The first shift-close summary also reported a false negative because its verifier looked only for the now-cleared `cashShiftState.openShiftId`; the callable returned 200 and a separate read-only read of each `cashShifts/{id}` document verified CLOSED with expected=actual and variance 0. These are harness/reporting issues, not confirmed application failures.

Remaining NOT EXECUTED: P4-WS-01..13, P4-OFF-08..10, P4-POS-04..09, P4-BOOK-12..14, P4-UI-05..08. Current frontend 1,514 PASS / 5 protected historical FAIL / 2 SKIPPED; Functions 176/176 and Emulator 168/168 remain carried forward. Build/test suites were not rerun because application source did not change. Phase 4 remains PARTIAL; release remains NO-GO.


### Remaining 29-case execution update — 2026-12-08

- Starting acceptance was 41 PASS and 29 NOT EXECUTED. Current matrix is 22 current PASS, 22 carried-forward PASS, 26 NOT EXECUTED, zero FAIL/BLOCKED. Only UI-05..07 were closed in this execution from representative 360/768/1024 public/Admin/Worker viewport screenshots and measured no page-level horizontal overflow.
- P4-OFF-08/09: pending Talkha queue remained owner-scoped and invisible to alternate Mashaya cashier; owner sync timed out, so full cases remain NOT EXECUTED. P4-OFF-10 expired/disabled/reassigned pending cases were not executed.
- P4-BOOK-12: one synthetic pending Mashaya booking exists for the race fixture; the test harness did not capture both submissions or the conflict response, so no PASS. P4-BOOK-13/14 not executed.
- P4-WS-01..13: Admin default renderers loaded with visible controls; no full operation/persistence/denial matrix, so all remain NOT EXECUTED. POS-04..09 and UI-08 remain open.
- No application source or regression tests changed. Frontend remains 1,514 PASS / 5 protected historical FAIL / 2 SKIPPED; Functions 176/176 and Emulator 168/168 are carried forward. No build or full regression rerun was warranted. Release remains NO-GO. Evidence: qa/local-review/phase4-remaining-29-20261208/.


The Worker responsive capture was re-run after the initial viewport probe exposed that its helper had waited only for route entry. The corrected gate waited for #workspace to become visible or a password/reauthentication gate; the authenticated Worker workspace was ready at 360/768/1024px with no page-level horizontal overflow, zero page errors and no external requests. Evidence: qa/local-review/phase4-remaining-29-20261208/worker-responsive-verified.json.

The incomplete booking race left exactly one synthetic Mashaya website booking (70 EGP, unpaid); read-only verification found no POS guard, revenue-ledger row, or cash movement for it. It is not counted as a passing conflict/idempotency case. Evidence: qa/local-review/phase4-remaining-29-20261208/booking-race-financial-readonly.json.
