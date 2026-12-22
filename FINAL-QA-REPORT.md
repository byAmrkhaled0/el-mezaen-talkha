# Final QA Report — 2026-12-07

## Environment and baseline

- Workspace: `D:\ELMEZAEN-QA\release-hotfix`; no `.git` metadata exists.
- The requested frozen reference `ELMEZAEN-FINAL-QA-RELEASE.zip` with SHA256 `2270EAAA9B2662C91DF8ED21885926EC9FB8D625840AF921F045728470360CD0` was not found in the workspace or `D:\ELMEZAEN-QA` root; therefore direct archive comparison is NOT EXECUTED. Existing older candidate archives were preserved.
- Preview at `http://127.0.0.1:4205/admin/`: HTTP 200. Served config HTTP 200 and confirmed `projectId=demo-el-mezaen-local`, `__USE_EMULATORS__=true`, loopback Emulator routing is injected by the preview, `__SITE_URL__=http://127.0.0.1:4205`.
- Existing preview/Emulator processes were not stopped. No production endpoint or credential was used.

## Current verification

| Check | Result | Evidence |
|---|---|---|
| Functions unit suite | PASS 174/174 | `npm --prefix functions test`, current source after retry correction |
| Focused account form fixture tests | PASS 4/4 | `node --test tests/account-submit-outcome.test.mjs ...` |
| Focused worker acceptance / notification policy tests | PASS within same 8-test focused run | current unit output |
| Node syntax: Functions and attendance test | PASS | `node --check` |
| Production build | PASS | `npm run build`; existing Vite chunk warning remains (566.96 KB `index.esm` output) |
| Build verification and secret gate | PASS | `npm run verify:build` |
| Link audit | PASS; 19 HTML routes / 693 local links/assets | `npm run audit:links` |
| Full frontend suite | FAIL 1,419 PASS / 91 FAIL / 2 skipped (1,512 total) | `npm test`; representative failures include OS `spawnSync python3 EACCES` in Python-backed helpers and the account form harness, now corrected and focused PASS. Full list was not captured to a durable file; do not treat this as a clean full suite. |
| Latest isolated Emulator attempt | BLOCKED before tests | `qa/release-closure/emulator-results/20261207-035623-summary.json`; Firebase CLI failed in `configstore/index.js:52` with restricted-environment filesystem EPERM; no suite log was created. |
| Historical Emulator batch | 5 groups PASS / 2 groups FAIL | `qa/release-closure/emulator-results/20261207-024653-summary.json`; attendance fixture mismatch and notification failures are historical evidence, not current verification. |
| Browser acceptance | NOT EXECUTED | No browser automation was used. No new screenshots or workflow outcomes are claimed. |
| Financial/current auth regression after changes | BLOCKED | Emulator process could not be started by this environment; historical passes are not substituted. |

### Current full frontend failure classification

The test runner reported 91 failed and 2 skipped of 1,512. Many test helper failures explicitly show `spawnSync python3 EACCES`, an OS/tool execution restriction. Four `account-submit-outcome` tests had a fixture shape issue; the corrected focused subset passes. Other failures were not all individually triaged from the truncated console stream and remain **unclassified/FAILED**, not waived. Do not claim a green frontend regression.

## Financial and security status

- Historical V6 Financial/Authorization, Final Closure, Offline POS, Payroll aggregation, and Firestore/Storage rules passed in the prior run. They are historical only.
- The current notification correction rethrows transient delivery failures after durable state updates; behavioral trigger retry, partial recipient retry, lease races, cancellation, and exhaustion remain NOT VERIFIED due the Emulator startup block.
- `requireLiveStaff` remains strict. The attendance test now supplies matching profile and claims; current behavioral result is NOT VERIFIED.
- The historical `setUserRole` injected Auth failure was blocked by an invalid synthetic admin actor (Auth-only identity with no canonical user profile); that fixture is corrected, but current behavior remains NOT VERIFIED until Emulator execution.
- No production data, notifications, or financial operations were touched.

## Browser and visual acceptance

Full six-role, two-branch acceptance across public/customer/worker/admin workspaces, responsive breakpoints, themes, offline replay, POS, shifts, and notification UI is **NOT EXECUTED**. Historical screenshots and 48/48 focused tests do not establish this gate.

## Decision

**NO-GO.** Current full frontend suite is failing, latest Emulator execution is blocked, a P0 partial-role-change test remains unresolved, notification retry and attendance have not passed current behavioral tests, production compatibility is not verified, and browser acceptance is incomplete.

## Phase 2 current verification (2026-12-07; supersedes the earlier result table)

| Suite | Current result |
|---|---:|
| Frontend full | 1,505 PASS / 5 FAIL / 2 SKIPPED (1,512 total) |
| Functions unit | 176/176 PASS |
| V6 Financial and Authorization | 51/51 PASS |
| Final Closure | 23/23 PASS |
| Offline POS | 7/7 PASS |
| Payroll aggregation | 34/34 PASS |
| Staff self-attendance | 6/6 PASS |
| Worker notification/security | 24/24 PASS |
| Firestore/Storage rules | 23/23 PASS |
| Emulator total | 168/168 PASS |

Evidence is in `qa/release-closure/phase2-frontend-full.txt`, `qa/release-closure/phase2-functions-unit-final.txt` and `qa/release-closure/emulator-results/20261207-131737-summary.json`.

The five frontend failures are historical hash/byte assertions against unavailable originals: two FAQ/POS CSS contracts, `src/admin.css`, `storage.rules`, and `createPosOrder`. The two skips require `ADMIN_LAZY_BUILD` and `INVENTORY_ADMIN_BASELINE`. Browser acceptance remains NOT EXECUTED. The synthetic Emulator runner used isolated demo IDs, loopback endpoints, synthetic buckets, and clean process restoration. Port 4205 remains HTTP 200 on `demo-el-mezaen-local`, Emulator-only, with SITE_URL 4205.

**Phase 2: PARTIAL; recommendation NO-GO.** See `PHASE-2-REPORT.md` for remaining gates and owner decisions.

## Phase 2 closure update — current source (2026-12-07)

- Full frontend: **1,507 PASS / 5 FAIL / 1 SKIPPED of 1,513**, current log `qa/release-closure/phase2-closure-frontend-full.txt`.
- The `ADMIN_LAZY_BUILD` case executed against a separate current-source build and passed. The inventory comparison remains skipped because the authenticated pre-optimization source with SHA-256 `b059106e8b90b5591914b2a9e927e4c0b3420a21004a88e1ed6cf8b221ae731f` was not available.
- The five baseline failures remain: three CSS tests (expected `9bedcd52…a68363`, actual `98501b33…aa5faaa1`), Storage rules normalized baseline (expected `58a43d85…f63765`, actual `999efab3…bfbf0e`), and a `createPosOrder` extractor that requires an obsolete shift-call shape. No expected hash/assertion was changed.
- A focused shift warning defect was corrected: missing `businessDate` now displays “غير مسجل” and the global warning is shorter. Focused UI/shift tests: **13/13 PASS**. Cairo business-time was deterministically sampled across midnight and 2026 DST transitions.
- Current `npm run build`: **PASS**. Current `npm run verify:build`: **PASS**. Functions **176/176** and Emulator **168/168** are carried forward from unchanged backend/rules source, not rerun.
- Port 4205 responded HTTP 200; served config reads `demo-el-mezaen-local`, Emulator flag true. Browser workflow acceptance remains **NOT EXECUTED**.

See `PHASE-2-CLOSURE-REPORT.md` for exact fingerprints, protected ranges, the 30-test integrity matrix, evidence limitations, and remaining gates. Phase 2 status is **APPLICATION VERIFIED — BASELINE BLOCKED**; overall recommendation remains **NO-GO**.

## Phase 3 checkpoint (2026-12-07)

Current focused results: POS/inventory/lazy booking 78 PASS / 0 FAIL / 2 SKIPPED; booking/calendar/assignment/invoice DOM 64/64 PASS. The initial Python EACCES in the latter command was corrected only through process-scoped QA_PYTHON/PYTHON and the rerun passed. Full frontend, build, Functions, and Emulator suites were not repeated because application source did not change. Browser acceptance and current performance measurement remain NOT EXECUTED because the Computer Use helper failed to start (`os error 3`). See `PHASE-3-REPORT.md`.
- Additional read-only `getCatalog` call to the loopback Functions Emulator succeeded for `demo-el-mezaen-local` and returned 2 branches / 81 services. This does not validate authenticated role workflows.
