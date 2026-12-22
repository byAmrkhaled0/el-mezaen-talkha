# Engineering Fix Report — 2026-12-07

## Current-source changes

### P0-002 — Worker notification retries

- **Severity/status:** P0, implemented; current Emulator behavior NOT VERIFIED.
- **Root cause:** `syncWorkerBookingNotifications` caught exceptions from `deliverWorkerNotification`, persisted the delivery state, then returned normally. That prevented the outer bounded `backgroundRetry` wrapper and Firebase trigger retry from seeing transient FCM/Firestore failures.
- **Correction:** The handler still processes each assigned worker independently, persists the per-worker status, and skips only an active `DELIVERY_BUSY` lease. It now retains the first non-busy exception and rethrows it after other notes have been processed. This preserves successful-device hashes and lets the next attempt target only unsuccessful recipients. No FCM acceptance is treated as receipt.
- **Changed file:** `functions/src/index.js`.
- **Tests:** `npm --prefix functions test` — 174/174 PASS. Current behavioral Emulator suite was blocked before startup by Firebase CLI `configstore` EPERM. Historical notification suite had failures and cannot validate this patch.
- **Risk:** Trigger retry and the bounded failure ledger interaction must be tested in isolated Emulator with injected transient/permanent responses. No production notification was sent.

### P0-001 — Attendance fixture consistency

- **Severity/status:** P0, fixture corrected; Emulator NOT VERIFIED.
- **Root cause:** The test changed manager Auth custom claims and request token permissions to `attendance`, but did not update the canonical Firestore `users/{uid}` profile. `requireLiveStaff` rejected the inconsistent state as designed.
- **Correction:** The fixture now updates profile permissions in the same setup step. Authorization code and expected security behavior are unchanged.
- **Changed file:** `tests/staff-self-attendance.emulator.mjs`.
- **Tests:** `node --check` PASS; the suite did not execute because Firebase CLI was blocked before Emulator startup.

### QA fixture correction

- **Status:** Implemented and focused verified.
- **Root cause:** The isolated VM form fixture did not expose the real DOM `HTMLFormElement.elements.password` property that production code clears in its `finally` block.
- **Correction:** Added the missing synthetic password control to the test fixture; no assertion or production code changed.
- **Changed file:** `tests/account-submit-outcome.test.mjs`.
- **Tests:** The four focused account submission tests pass.

## Known issue requiring focused reproduction

The historical security Emulator log showed the target account remained active. Source/fixture review established the request stopped before lock acquisition: the synthetic admin had an Auth `admin` claim but no required active canonical Firestore user profile. The test now creates that minimal legitimate profile. It still requires Emulator rerun; no assertion or authorization was weakened.

## Unchanged / not addressed

No changes to rates/discounts, financial calculations, Firestore or Storage rules, indexes, production configuration, App Check, authentication policy, UI, Transactions, POS, Vercel, or deployment scripts. Suspected issues without current evidence remain open in `MASTER-BACKLOG.md`.

## Phase 2 current critical fixes (2026-12-07)

### P0-002 Notifications — FIXED and Emulator verified
- Stable source revision metadata now distinguishes original booking assignment events from internal delivery-status writes, preventing internal status changes from suppressing a retry. Per-worker source revision remains through acknowledgment/acceptance.
- Corrected the A-B-A test to include an intermediate reassignment. The POS outage test now asserts transient rejection and persisted financial success.
- Files: `functions/src/index.js`, `functions/src/worker-assignment-acceptance.js`, `tests/production-security.emulator.mjs`.
- Result: notification/security 24/24 PASS.

### P0-006 Public catalog — FIXED and Emulator verified
- `getCatalog` previously mapped full documents for branches, categories, FAQs and translations. Added explicit response projections in full catalog and metadata modes; added synthetic sensitive-field tests.
- Files: `functions/src/public-catalog-fields.js`, `functions/src/index.js`, `functions/test/public-catalog-fields.test.mjs`, `tests/production-security.emulator.mjs`.
- Results: Functions 176/176; public response injection case PASS; rules 23/23.

### Frontend failure closeout
- Current full suite: 1,505 PASS / 5 FAIL / 2 SKIPPED (1,512 total).
- Fourteen prior harness/import failures and sixteen current behavior/contract cases now pass with test-only fixture fixes or alignment to already approved current contracts. No auth/financial assertion was removed. The full log identifies the remaining failure names.
- Five pinned historic byte/hash checks remain failed: two FAQ/POS CSS checks, Admin CSS, Storage rules, and POS create source. Reference snapshots were not available, so hashes/assertions were not changed.
- Two optional skips remain unchanged: booking lazy-build artifact check requires `ADMIN_LAZY_BUILD`; inventory comparison requires `INVENTORY_ADMIN_BASELINE`.

### Current verification
- Functions 176/176 PASS.
- Emulator: V6 51/51; Final Closure 23/23; Offline POS 7/7; Payroll 34/34; Attendance 6/6; Notifications 24/24; Firestore/Storage rules 23/23; total 168/168 PASS.
- Browser acceptance NOT EXECUTED. No build rerun because frontend application source and dist were unchanged.
- Deployment inventory mismatch (132 / 130 / expected 128), cashier discount policy, production App Check/accounts and mixed-version compatibility remain unresolved; see `PHASE-2-REPORT.md`.
