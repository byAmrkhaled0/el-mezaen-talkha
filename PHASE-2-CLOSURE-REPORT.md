# Phase 2 Closure Report

**Date:** 2026-12-07  
**Phase status:** APPLICATION VERIFIED — BASELINE BLOCKED  
**Release recommendation:** NO-GO

This closure used the current workspace and preserved the Phase 2 application changes. The project has no Git metadata; historical test-source diffs are therefore unavailable. Existing failure-disposition records, the Phase 2 change manifest, current test sources, and current test output were used as evidence.

## Current results

| Check | Result | Evidence |
|---|---:|---|
| Full frontend regression | **1,507 PASS / 5 FAIL / 1 SKIPPED** (1,513 total) | `qa/release-closure/phase2-closure-frontend-full.txt` |
| Admin lazy-booking build contract | **18/18 PASS**; now executed in the full run | `qa/release-closure/phase2-admin-lazy-build.txt` and full frontend log |
| Inventory before/after baseline comparison | **1 SKIPPED** | Missing authentic prior `src/admin.js` bytes; see below |
| Shift warning / protected UI focused tests | **13/13 PASS** | `tests/final-screenshot-defect-closure.test.mjs`, `tests/professional-polish.test.mjs` |
| Cairo boundary source probe | **7/7 deterministic samples produced expected Cairo keys/times** | Pure extraction of current `businessDateParts` from `functions/src/index.js`; no emulator writes |
| Production build | **PASS** | `npm run build`, exit 0 |
| Build verification | **PASS** | `npm run verify:build`, exit 0 |
| Functions unit | **176/176 PASS, carried forward** | `qa/release-closure/phase2-functions-unit-final.txt`; Functions source unchanged |
| Emulator regression | **168/168 PASS, carried forward** | `qa/release-closure/emulator-results/20261207-131737-summary.json`; backend/rules unchanged |
| Preview | **HTTP 200 at :4205; demo-el-mezaen-local; Emulator flag true** | Read-only loopback checks after build; no service restart |
| Browser acceptance | **NOT EXECUTED** | No browser workflow run in this phase |

The previous 2 skips are now 1 pass and 1 skip. The five baseline tests still fail; their assertions and expected hashes were not changed.

### Commands and exit codes

- `node --check src/cashier-shift-copy.js` — exit 0.
- `node --check tests/final-screenshot-defect-closure.test.mjs` — exit 0.
- `node --test --test-reporter=spec tests/final-screenshot-defect-closure.test.mjs tests/professional-polish.test.mjs` — exit 0, 13/13 PASS.
- `node --test --test-reporter=spec tests/faq-css-contract.test.mjs tests/phase12-3d-scheduling.test.mjs` — exit 1, 32 PASS / 5 FAIL / 0 SKIPPED; exactly the five preserved baseline failures.
- Isolated lazy artifact: `node_modules/.bin/vite.cmd build --manifest --outDir qa/release-closure/admin-lazy-artifact` — exit 0. Its manifest path was supplied as `ADMIN_LAZY_BUILD` only while running `npm test`; the temporary build tree was removed afterward.
- Full frontend: `npm test` with process-scoped `QA_PYTHON` and `PYTHON` set to the Phase 1 verified Python 3.13 executable, plus `ADMIN_LAZY_BUILD` set to that isolated artifact — exit 1 solely for the five baseline failures; 1,507 pass / 5 fail / 1 skip.
- `npm run build` — exit 0. `npm run verify:build` — exit 0.
- Functions and Emulator commands were not rerun: no Functions, rule, auth, financial, notification or backend source changed in this closure. Current carried-forward commands/results are in `PHASE-2-REPORT.md` and the existing run logs.

## Five protected-baseline failures

| Test | Protected range / expectation | Actual evidence | Classification / disposition |
|---|---|---|---|
| `FAQ CSS contract: exact approved sequence` (`tests/faq-css-contract.test.mjs:38`) | In `src/admin.css`, the complete original CSS portion after separating the last 2,788 FAQ bytes and preceding 314 POS bytes, and reversing the approved install-button patch. Expected SHA-256 `9bedcd52f2b659d55af63c256608f7192186ec18a67a81c9cc2d181c64a68363`. | FAQ suffix hash `8789dc9a7ae98c24b93406dfa490a4dff47bb7eda043ef0eb5bfb70108a590f7` and POS suffix hash `bc998efc94ea56646d1fbd07f9d230c18c4f035e52ff50cd494febfc5a1f9fc1` both match. Reconstructed original CSS portion is `98501b335842573ed81d897da6b6e8b4520ccc39dc866ff222cec012aa5faaa1`; raw current `src/admin.css` SHA-256 is `708d44fc2765866541381453bbb5adaffc764722e414d2faeb0045920633792b`. | **UNKNOWN** — the pinned baseline is authentic, but the current file has additional CSS differences. The matching archive references include `ELMEZAEN-PHASE-1-PERFORMANCE.zip`, `ELMEZAEN-FINAL-RELEASE.zip`, and `ELMEZAEN-PHASE-2-REFERENCE-UI.zip`. Their relevant bytes pass the exact helper fingerprint. Current changes include password-gate, customer-card, dashboard/tablet and other admin rules; not every rule could be mapped to an approved change record. No rollback or hash update. |
| `FAQ CSS contract: real current file and original normalized POS contract` (`tests/faq-css-contract.test.mjs:39`) | Same protected original portion; helper also requires the normalized POS contract. | Fails at the same precondition with expected `9bed…8363`, actual `9850…aaa1`; FAQ/POS exact suffix checks pass. | **UNKNOWN** — same root cause as above; not an independent defect. |
| `locked baseline preservation: src/admin.css` (`tests/phase12-3d-scheduling.test.mjs:21`) | Same original CSS portion, expected `9bedcd52…a68363`. | Actual `98501b33…aa5faaa1`; matching historical archive sources validate the expected bytes. | **UNKNOWN** — same root cause as above. The baseline mismatch is real; whether every current difference was authorized is not established. |
| `storage baseline preserved except explicit media and shared-catalog grants` (`tests/phase12-3d-scheduling.test.mjs:30`) | Entire UTF-8 `storage.rules` after removing the explicitly marked canonical-media and shared-catalog additions; expected SHA-256 `58a43d852efc7f56ba182101e714ba15087fa07b0cacc8d5e8d6860bfbf63765`. This hash is also recorded in `qa/step2c/baseline-files-sha256.json`. | Current normalized hash `999efab342c19ed15cb22f1134865f94ba2fcc36bcdf86659955fa0d4fb3e0fa`; raw current file SHA-256 is `ba4addd796c5fe201a42a7b9a322ac8bbd778f94f8209803353d7efd7207a752`. Candidate archives checked did not reproduce the expected hash after the same normalization. | **MISSING AUTHORITATIVE REFERENCE** — the manifest supplies a fingerprint, but the corresponding historical rules file was not found. Current Firestore/Storage rules suite remains 23/23 PASS from the unchanged Phase 2 run; this does not prove byte-level history. No rules were changed. |
| `pricing baseline preserved; authorized actor and active-drawer tracking changes only: createPosOrder` (`tests/phase12-3d-scheduling.test.mjs:63`) | Extracted `createPosOrder` function block, with specific approved additions stripped, compared to expected function hash `a0dff8568d373c8164d7dcdfb3cd55d4ab7f5445313d3e1f7026013ea793d7ef`. | Test first fails at line 79: it expects the old `creationShift` call ending in `request, true`; current approved daily-Cairo-shift call passes `!enforceTodayShift` and `enforceTodayShift ? dateKey : null`. A disposable probe normalizing that call alone still produced `f72f197cb44a995e0e767941e2c5a99e779991d6f3eedd7f581d6cdaa5c9035b`; current `functions/src/index.js` SHA-256 remains `b947de86dfc8ae3c89edfe6118ee207cfc641d70965140afce28f2d4d3f1a73c`. The remaining current-day shift guards are not normalized by the baseline extractor. No POS source changed in this closure. | **INVALID BASELINE EXTRACTION** — the test assumes a pre-shift-enforcement function shape and does not normalize all approved preview/shift additions. The old function bytes are unavailable, so the financial baseline is not proven. Current V6 financial/authorization suite is carried forward at 51/51 PASS; that behavioral evidence is not a replacement for the historical hash. |

### CSS and rules interpretation

The exact FAQ/POS CSS suffix fingerprints match. The three CSS failures share the mismatch in the original/admin CSS range, not a FAQ or POS suffix corruption. An authentic fingerprint-matching historical CSS file was found in preserved candidate archives. The current CSS has additional content; this closure did not revert it because doing so could erase later approved UI work. Exact authorization for every changed CSS rule remains unproven, so the failure stays visible and release is blocked.

The `storage.rules` historical SHA is present, but no source snapshot matching it was found in the checked workspace archives. Current rule regression evidence is preserved; no assertion was weakened and no security rule was modified.

## Review of the 30 previously corrected frontend tests

The disposition and current full run identify 30 previously failing cases now passing. All 16 Phase 2 test files listed in `phase2-change-manifest.csv` still match their recorded SHA-256 values. No test file from that manifest changed during this closure. The pre-edit test versions are not available because the workspace has no Git history; assessment below uses the prior failure log/disposition and current assertions. The “coverage” column records the current contract and negative guards visible in the tests, not a reconstructed byte-for-byte original diff.

| # | Test / prior failure | Current correction basis | Coverage assessment / decision |
|---:|---|---|---|
| 197 | Account shortcuts / customer branch header | Selector fixture aligned to current section navigation | Branch behavior remains asserted; PASS, fixture/current-contract correction |
| 308 | Recent POS customer selection | Data-URL ESM fixture resolves relative imports | Immediate deduplication and stale-result rejection remain asserted; PASS |
| 309 | POS category accordion loading | Same relative-import fixture repair | Expand-only request and cached category accordion assertions remain; PASS |
| 310 | Price preview gating | Same relative-import fixture repair | Payment remains disabled before authoritative preview; PASS |
| 320 | Auth persistence and callable retry | Source matcher corrected for actual `await` form | Valid user is preserved and callable retried; PASS |
| 487 | Independent shift verification | VM fixture now supplies Cairo date and valid current shift | Independent start-before-dashboard assertion remains; PASS |
| 489 | Stale shift after branch change | Fixture includes matching branch/open-shift IDs and Cairo date | Stale response remains rejected; PASS |
| 660 | Cold inventory request | VM navigation/document methods supplied | One scoped request, no targets, preserved financial data asserted; PASS |
| 662 | Inventory/payroll cache sequence | Same fixture completion | Full financial data loads on payroll and valid inventory reuse asserted; PASS |
| 680 | Manager Talkha inventory | Same fixture completion | Branch and scoped request asserted; PASS |
| 681 | Manager Mashaya inventory | Same fixture completion | Branch and scoped request asserted; PASS |
| 687 | Inventory success loading state | Fixture no longer rejects before loader path | Success clears loading; PASS |
| 688 | Inventory failure loading/retry | Fixture no longer rejects before loader path | Error and retry behavior remain asserted; PASS |
| 694 | Cross-month cache | Fixture supplies unified-workspace navigation | Month invalidation and required payroll reload asserted; PASS |
| 802 | Financial entry authorization arguments | Contract matcher aligned to explicit Cairo-date guard | Pending handover/financial entry checks remain; current Emulator shift tests pass; PASS |
| 818 | First-use guide readiness | DOM fixture provides writable `style` | Authenticated visible workspace and per-account persistence remain; PASS |
| 819 | Guide first display | Same DOM fixture repair | First-display persistence before dismissal/reload remains; PASS |
| 820 | Guide blocked storage/Escape/focus | Same DOM fixture repair | Escape, focus return and no repeated popup remain; PASS |
| 821 | Guide must not interrupt activity | Same DOM fixture repair | Dialog, typing, hidden-tab and booking guards remain; PASS |
| 822 | Guide session teardown | Same DOM fixture repair | Account switch/listener cleanup/hidden target guards remain; PASS |
| 872 | Desktop booking stages | Expected contract aligned to approved four-stage flow | Four-stage frame remains tested; PASS, current approved behavior |
| 921 | Worker portal branch/attendance fixture | DOM mock supplies renderer methods | Branch selector and recorded attendance branch remain asserted; PASS |
| 922 | Worker photo preview/save | Same worker DOM fixture repair | Preview-before-save and canonical display update remain; PASS |
| 1040 | Marketing card renderer boundary | Extraction ends before staff renderer | No unrelated employment controls and normal path remain asserted; PASS |
| 1055 | Homepage DOM checks | Python stdlib HTML parser replaces missing `lxml` | IDs, video placement and section structure remain checked; PASS |
| 1349 | Unified login route | ESM mock adds imported recovery function | Email/username routing and customer OTP gate remain asserted; PASS |
| 1395 | POS offer lookup scope | Matcher aligned to current branch-scoped server loader | Separate management collection and branch scope remain asserted; PASS |
| 1403 | Cashier assignment permission | Matcher whitespace aligned to current predicate | Branch staff assignment and no attendance-admin grant remain; PASS |
| 1406 | Password audit payload | Test reads actual handler and actual audit payload | No password secret in audit and own-password boundary remain asserted; PASS |
| 1410 | Shift snapshot eligibility | Matcher aligned to current-day gate | Date-gated shift snapshot remains asserted; PASS |

No current evidence shows removed security or financial assertions in these cases. Because old test files are unavailable, exact before/after assertion diffs cannot be independently reconstructed; that is recorded rather than represented as a proven diff review.

## Previously skipped tests

- `admin-booking-lazy.test.mjs`: its only missing input was `ADMIN_LAZY_BUILD`. A fresh, isolated Vite build was created under `qa/release-closure/admin-lazy-artifact`, with `--manifest`, then the test ran as part of the full frontend suite. The lazy entry is absent from the initial graph, present in Service Worker offline assets, and the test passed. The generated duplicate artifact was removed after testing. Full-suite status: PASS.
- `inventory-business-client.test.mjs`: `INVENTORY_ADMIN_BASELINE` requires pre-optimization `src/admin.js` bytes. `qa/step2c/protected-files-sha256.json` records the historical expected hash `b059106e8b90b5591914b2a9e927e4c0b3420a21004a88e1ed6cf8b221ae731f`; current `src/admin.js` hashes to `f9e140447207067fa574415b4ea788ca6bac3a1508fa445f228c0da026521e40`. No matching source file was found in the workspace or the checked named candidate archives. Available inventories contain hashes/feature descriptions, not the needed source. Current implementation was not used as its own baseline. **Remains skipped.** Smallest safe next action: supply an approved historical `src/admin.js` whose SHA-256 is the recorded value, or an owner-approved measurement artifact that proves the same pre-change request sequence and inventory equality.

## Cairo workday and shift warning

The server's existing `businessDateParts` was evaluated deterministically at seven UTC instants. Winter midnight changed Cairo date at 22:00Z; the 2026 DST start changed 23:59 to 01:00 at 22:00Z while advancing the date; DST end changed 23:59 to 23:00 at 21:00Z without moving the date backward, then advanced at 22:00Z. The result follows the runtime `Africa/Cairo` timezone database. Existing date-key scheduling test and previous-day display test passed.

The empty-date warning was reproducible: a shift classified as previous-day with absent `businessDate` generated empty parentheses. The global warning and cash-status copy also repeated the full instructions. `src/cashier-shift-copy.js` now renders a clear “غير مسجل” date fallback and makes the global banner concise; it still states that reconciliation is required and the shift will not auto-close. Added focused coverage in `tests/final-screenshot-defect-closure.test.mjs`. No server policy, shift ownership, balances, offline replay, or auto-close behavior changed. Existing financial/emulator evidence is carried forward because backend source is unchanged.

## Phase 2 fixes preserved

The Phase 2 manifest hashes for `functions/src/index.js`, `functions/src/worker-assignment-acceptance.js`, `functions/src/public-catalog-fields.js`, and `functions/test/public-catalog-fields.test.mjs` still match. Notification revision, partial delivery/retry, cancellation, lease, successful-device and maximum-attempt logic were not changed. Public catalog allowlists and their sensitive-field tests were not changed. Their latest existing Emulator evidence remains 24/24 notification/security and 23/23 Firestore/Storage rules, respectively.

## Changed files in this closure

- `src/cashier-shift-copy.js` — missing-date fallback and shorter global previous-shift notice.
- `tests/final-screenshot-defect-closure.test.mjs` — regression test for missing date and concise copy.
- `PHASE-2-CLOSURE-REPORT.md`, `MASTER-BACKLOG.md`, `FINAL-QA-REPORT.md`, `RELEASE-STATUS.md` — evidence and status updates.
- `qa/release-closure/phase2-closure-frontend-full.txt`, `qa/release-closure/phase2-admin-lazy-build.txt` — current run evidence.
- `dist/` — regenerated from current source by `npm run build`.

No Functions, Firestore rules, Storage rules, financial logic, authorization code, dependencies, indexes, production data, push, or deployment changed in this closure.

## Remaining blockers and owner approvals

- The three CSS baseline assertions have authentic historic bytes, but the full current CSS delta cannot be mapped completely to approved changes from available records. Preserve the failing tests until each difference is dispositioned or the owner approves a replacement baseline contract.
- The Storage baseline source file and original `createPosOrder` function snapshot remain unavailable; keep the exact expected fingerprints/assertions intact.
- Inventory before/after test remains skipped pending the authenticated source baseline above.
- Full browser acceptance remains NOT EXECUTED.
- Separate release gates remain: production compatibility/App Check, current published Functions inventory, index reconciliation, approved cashier discount policy, browser acceptance, and deployment/rollback review.

**Phase 2 closure: APPLICATION VERIFIED — BASELINE BLOCKED. Overall release: NO-GO.** Do not proceed to Phase 3 or production release based on this report.
