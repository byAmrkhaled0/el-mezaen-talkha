# EL MEZAEN — Phase 2 Critical Defect Resolution

**Date:** 2026-12-07  
**Status:** PARTIAL  
**Release:** NO-GO

## Outcome

The three prior notification/security test failures are resolved and current-source Emulator verified. Two confirmed application defects were corrected: retry source-event freshness and public catalog full-document exposure. The current financial, offline, attendance and rules suites all pass. Phase 2 cannot be marked complete because five locked historical source-baseline tests remain failed and browser/production compatibility acceptance is not executed.

## Notification failures: confirmed causes and correction

1. **Retry sent once instead of twice:** Internal notification-status writes changed booking `updateTime`; the retry of the same booking event was then rejected as stale. Stable source revision evidence is now persisted separately from notification status and compared per assigned worker.
2. **Partial multicast retry/status fixture:** It depended on the same unstable event revision to recover the durable per-worker notification after a partial send. The physical revision mechanism now permits the original retry while preserving successful-device deduplication and independently retrying failures.
3. **POS injected outage expectation:** The test awaited a transient delivery failure without asserting its intended rejection. It now asserts transient rejection and verifies the committed paid order remains persisted. Notification failure does not undo finance.

The A-B-A test fixture now models an actual intermediate reassignment. Lease busy, cancellation, duplicate events, maximum attempt behavior, partial recipient recovery, acceptance, POS paid/unpaid, product-only, reassignment, branch and finance cases are retained.

## Frontend 35-failure classification

Latest full run: **1,505 PASS / 5 FAIL / 2 SKIPPED of 1,512** (`qa/release-closure/phase2-frontend-full.txt`).

- **14 harness/import failures:** fixed in test infrastructure (data-URL relative imports, inventory workspace VM methods/DOM fixture, writable DOM style, and missing login recovery export). No behavioral assertion removed.
- **16 behavior/current-contract cases:** now pass after targeted fixture or approved contract alignment: current customer navigation selector, awaited session persistence syntax, dashboard shift helpers/date and stale response fixture, inventory loading/initialization, current-day handover arguments, four-stage booking flow, Worker portal DOM methods, marketing renderer boundaries, stdlib homepage DOM parser, current POS offer/assignment implementation, password audit module/fields, and current shift-gated POS snapshot. See changed tests and full log for exact test names.
- **5 historical source-baseline assertions still fail:** FAQ CSS exact sequence; FAQ/POS normalized CSS; locked `src/admin.css`; `storage.rules`; `createPosOrder`. They compare against old pinned hashes/bytes. The authoritative old source snapshot was not located, so neither application code nor assertions were changed to force a match.
- **2 optional skips:** `admin-booking-lazy.test.mjs` requires `ADMIN_LAZY_BUILD`; inventory before/after comparison requires `INVENTORY_ADMIN_BASELINE`. Skip count did not increase.

## Changes

Application/backend:

- `functions/src/index.js` — stable event revision handling for worker notification retry; explicit public projector wired to full catalog and metadata outputs.
- `functions/src/worker-assignment-acceptance.js` — preserves source revision through acknowledgement/acceptance updates.
- `functions/src/public-catalog-fields.js` — new explicit field allowlist for branches, categories, FAQs and translations.
- `functions/test/public-catalog-fields.test.mjs` — synthetic sensitive-field projection test.
- `tests/production-security.emulator.mjs` — transient retry expectation, real A-B-A fixture, and Emulator response test injecting sensitive fields into all four public document types.

Test fixtures/current contract checks:

`tests/booking-live.test.mjs`, `tests/cashier-mount.test.mjs`, `tests/cashier-v43.test.mjs`, `tests/dashboard-critical-path.test.mjs`, `tests/inventory-business-client.test.mjs`, `tests/operations-handover-availability.test.mjs`, `tests/page-guide.test.mjs`, `tests/phase11-2-visual.test.mjs`, `tests/phase12-3-worker.test.mjs`, `tests/phase12-4c1-ux.test.mjs`, `tests/phase12-4d1-homepage-dom.py`, `tests/unified-login-dom.test.mjs`, `tests/v9-1-cashier-operations.test.mjs`, `tests/v9-2-cashier-addendum.test.mjs`, and `tests/v9-2-cashier-final.test.mjs`.

## Related issue dispositions

- **POS-created booking notification classification:** inspected `notifyAdminsOnBooking` and `syncWorkerBookingNotifications`. The existing triggers send branch-operator notifications and assigned-worker notifications; no customer-facing booking push trigger was found on this path. The Emulator suite verifies paid/unpaid POS worker notification, product-only non-notification, website booking, reassignment and failure-after-financial-commit behavior. No separate customer notification defect was reproduced; no behavior change made.
- **Mashaya catalog/staff:** synthetic cross-branch booking and authorization cases pass in V6. Production branch assignments were not inspected or mutated; real production catalog completeness remains unknown.
- **Cairo shift:** current-day and previous-day enforcement paths pass current V6/Offline/Payroll cases. Display test fixtures now carry the actual shift/branch/date contract. DST transitions and browser cash drawer open/close remain unexecuted.
- **Discount policy:** code bounds manual discount at subtotal, but no cashier cap or manager-approval rule was established. Owner decision required; no new policy added.
- **Deployment count:** actual local count is 132; the two AI exclusions leave 130, while the script still requires 128. The checked-in inventory is from October 22, 2026 and cannot establish the current deployed contract. No deployment script edit or production request was made.

## Current verification

- Functions unit: **176/176 PASS**, `qa/release-closure/phase2-functions-unit-final.txt`.
- V6 financial/authorization: **51/51 PASS**.
- Final Closure: **23/23 PASS**.
- Offline POS: **7/7 PASS**.
- Payroll aggregation: **34/34 PASS**.
- Staff attendance: **6/6 PASS**.
- Notification/security: **24/24 PASS**.
- Firestore/Storage rules: **23/23 PASS**.
- Emulator total: **168/168 PASS**, no skips; summary `qa/release-closure/emulator-results/20261207-131737-summary.json`.
- Preview: HTTP 200 at port 4205; `demo-el-mezaen-local`, Emulator mode true, site URL 4205. Test-runner ports were free after shutdown.
- Build/verify: not rerun because only backend code and tests changed; frontend app source and `dist` were unchanged.
- Browser acceptance: **NOT EXECUTED**.

Exact current rerun commands were:

```powershell
$env:QA_PYTHON='C:\Users\amrk7\AppData\Local\Programs\Python\Python313\python.exe'
$env:PYTHON=$env:QA_PYTHON
node --test --test-reporter=spec tests/*.test.mjs
npm --prefix functions test
```

The isolated Emulator cycle used the existing runner with process-scoped configuration:

```powershell
$oldApp=$env:APPDATA; $oldXdg=$env:XDG_CONFIG_HOME; $oldPy=$env:QA_PYTHON; $oldPython=$env:PYTHON
$env:APPDATA=(Join-Path (Get-Location) 'qa/release-closure/isolated-appdata-phase1')
$env:XDG_CONFIG_HOME=(Join-Path (Get-Location) 'qa/release-closure/firebase-cli-config-phase1')
$env:QA_PYTHON='C:\Users\amrk7\AppData\Local\Programs\Python\Python313\python.exe'; $env:PYTHON=$env:QA_PYTHON
try { & '.\qa\release-closure\run-current-emulator-regressions.ps1'; $code=$LASTEXITCODE }
finally { $env:APPDATA=$oldApp; $env:XDG_CONFIG_HOME=$oldXdg; $env:QA_PYTHON=$oldPy; $env:PYTHON=$oldPython }
exit $code
```

Emulator projects were only `demo-el-mezaen-gate`, `demo-el-mezaen-verify`, and `demo-el-mezaen-rules`; endpoints were loopback and Storage buckets synthetic. No production access, notification, data mutation, push, or deploy occurred.

`qa/release-closure/phase2-change-manifest.csv` records SHA256 and byte size for the Phase 2 implementation, test, report and final result files. `qa/release-closure/phase2-frontend-failure-disposition.md` enumerates all 35 prior frontend failures, current outcomes and causes.

## Remaining Phase 2 blockers / owner decisions

- Five failed old-baseline tests need the authentic approved historical files/hash inputs to determine regression versus stale contract. Do not re-pin to current source automatically.
- Function inventory: 132 current local exports; 130 after the two AI exclusions, while `DEPLOY_RELEASE.ps1` requires 128. `RELEASE_DEPLOYMENT_INVENTORY.json` is dated 2026-10-22 and stale. No current deployed inventory or code revision was inspected. **Approval/read-only current metadata required**; no deploy-script count change made.
- Manual cashier discount currently clamps at subtotal but no authorized limit/approval threshold was established. **Owner policy decision required** before imposing one.
- Production account compatibility, App Check enforcement, mixed-version/PWA behavior, live indexes/IAM, and rollback target remain unverified.
- Current-day Cairo shift requirements pass Emulator scenarios; DST-transition and full interactive/browser shift reconciliation remain unexecuted.
- Mashaya branch isolation and booking eligibility pass tested synthetic cases; production catalog/staff assignments were not inspected.

## Phase 2 decision

**PARTIAL; overall NO-GO.** Do not start Phase 3 based on this report. Browser acceptance, production compatibility, five historical front-end checks, and owner decisions remain open.
