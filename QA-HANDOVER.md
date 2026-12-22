# EL MEZAEN QA Handover

## Current release closure checkpoint — 2026-12-07

Current recommendation remains **NO-GO**. This update supersedes earlier claims about the latest tests: Functions unit tests pass 174/174; focused account/worker tests pass 8/8; build, `verify:build`, and link audit pass. Full frontend suite reports 1,419/1,512 pass, 91 fail, 2 skipped (many failures are OS `python3` execution EACCES; one test fixture correction is now focused-pass, full suite not rerun). The attempted isolated Emulator batch was blocked before test startup by Firebase CLI `configstore` EPERM. No production operations or process termination occurred.

Changes in this closure: notification trigger now rethrows non-busy delivery failures after persisting per-worker state; attendance fixture updates Firestore permissions alongside Auth claims; notification security fixture creates the canonical active admin profile; account submission test form now models `HTMLFormElement.elements.password`. The `setUserRole` fixture cause is identified and corrected, but its Emulator outcome remains unverified. The required frozen archive was not present, and the workspace has no Git metadata.

For current status and exact limitations, see `MASTER-BACKLOG.md`, `ENGINEERING-FIX-REPORT.md`, `FINAL-QA-REPORT.md`, `PERFORMANCE-COMPARISON.md`, `PRODUCTION-READINESS.md`, and `DEPLOYMENT-PLAN.md`. Current Emulator rerun script is `qa/release-closure/run-current-emulator-regressions.ps1`; it must be run by the owner in normal PowerShell after its isolated ports are clear.

Snapshot: 2026-12-07. Source root: `D:\ELMEZAEN-QA\release-hotfix`. Recommendation: **NO-GO for production**. This is a complete local QA export, not deployment approval.

## Architecture

- Vanilla JavaScript ES modules and DOM renderers; Vite multi-page frontend. Public entry points include root, `about/`, `services/`, `packages/`, `branches/`, `booking/`, `account/`, `login/`, `worker/`, `admin/`, `gallery/`, `results/`, `team/`, `news/`, `celebrities/`, `hair-systems/`, `reviews/`.
- Firebase Web SDK: Authentication, Firestore, callable Cloud Functions, Storage and PWA/offline. Backend: `functions/src/`, Node.js 22, Firebase Functions v2 dependencies.
- Rules: `firestore.rules`, `storage.rules`; indexes: `firestore.indexes.json`. Vite build: `dist/`; Vercel config: `vercel.json`; Firebase config: `firebase.json` and named QA configs.
- The recorded local preview uses `demo-el-mezaen-local` and Emulator-only mode at `http://127.0.0.1:4205/`.

## Branch and authorization model

Stable branch IDs are `talkha` and `mashaya`. Branch selection in the UI is context, never proof of authorization. Callables and Firestore/Storage rules must independently enforce identity, role, active account, branch access, ownership and operation permissions. Preserve branch scope in query keys, cache invalidation, fixtures, bookings, inventory, cash and reports.

Admin, Manager, Cashier and Media use the admin shell with role/permission-gated routes. Worker and Customer use dedicated workspaces. Public pages are unauthenticated where intended. Hiding a tab/button is not a security boundary.

## Approved 13 workspaces and existing routes

Source of truth: `qa/local-review/unified-workspaces-4205/route-map.json` (46 routes + today-bookings action + legacy alias = 48 entry points).

| Workspace | Existing sections |
|---|---|
| Dashboard | `dashboard` |
| Transactions | `pos` |
| Bookings | `bookings`, `calendar`; `todayBookings` opens bookings filtered to today |
| Customers | `customers`, `rewards`; visit history in customer details |
| Team Management | `staff`, `attendance`, `attendanceManagement`, `myAttendance`, `tasks`, `targets`, `cashierGoals`, `customerRequests`, `teamAvailability`, `branchOperations`, `worker`; legacy `workerTargets` maps to `targets` |
| Financial Management | `cash`, `expenses`, `dailyClosing`; shifts in cash operations |
| Payroll | `payroll`, `workerRequests` |
| Catalog | `services`, `packages`, `offers`, `coupons` |
| Inventory | `inventory`, `drinks`, `branchNeeds` |
| Reports | `revenue` |
| Marketing | `campaigns`, `adminAssistant` |
| Website Management | `websiteContent`, `mobileContent`, `gallery`, `results`, `hairMedia`, `celebrities`, `posts`, `reviews`, `faqs` |
| Settings | `settings`, `personalSettings`, `users`, `activity`, `schedule` |

Load only the active workspace tab. Preserve old deep links, browser history and access checks.

## Local installation and Emulators

Requirements: Windows PowerShell, Node.js 22, Java for Firestore Emulator, Firebase CLI. Do not copy CLI profiles or production credentials into this package.

```powershell
Set-Location 'D:\ELMEZAEN-QA\release-hotfix'
node --version # expected v22.x
npm ci
npm --prefix functions ci
npm run build
npm run verify:build
```

Local startup helper `RUN_LOCAL_REVIEW.ps1`:

```powershell
# Dedicated window; demo-el-mezaen-local, Auth/Firestore/Functions/Storage loopback.
.\RUN_LOCAL_REVIEW.ps1 -Mode Backend
# Synthetic records only after confirming project/endpoint configuration.
.\RUN_LOCAL_REVIEW.ps1 -Mode Seed
# Build first; serves dist on loopback 4205.
.\RUN_LOCAL_REVIEW.ps1 -Mode BuiltWeb
```

Config `firebase.local-review.json`: Auth 9099, Functions 5001, Firestore 8080, Storage 9199, Hub 4409, Logging 4509; Emulator UI disabled. Check ports first; never terminate another QA-owned process. Verify `firebase-config.js` has project `demo-el-mezaen-local`, `__USE_EMULATORS__=true`, loopback hosts and intended site URL. Seeds: `scripts/local-review/seed.mjs`, `seed-operations.mjs`. No passwords/OTPs are included here; create synthetic accounts via local Auth/seed flows only. Customer OTP must use Auth Emulator, not real SMS.

## Test commands

```powershell
npm test
npm run test:functions
.\qa\release-closure\run-current-emulator-regressions.ps1
```

The final Emulator script checks loopback port conflicts, configures synthetic demo IDs and storage bucket, runs independent sessions, restores environment, and collects results. It refuses occupied ports. Do not reset shared state or use production endpoints to get a pass.

## Browser acceptance instructions

Only use built local preview + synthetic accounts. Test 390, 768, 1440px; light/dark; keyboard focus; dialogs/escape/focus restoration; no clipped controls or horizontal overflow. Test each role independently, both branches, direct legacy routes, reload/back/forward, branch/account switching, logout, search/filter/pagination and errors/retries. Exercise real persisted outcomes and backend confirmation; build/source tests alone are not browser acceptance.

`qa/local-review/unified-workspaces-4205/` contains synthetic local screenshots and role/route reports. They predate the latest assignment-dialog fix and do not prove that fix visually. Original WhatsApp reference images were inspected and contain names/transaction details, so they were intentionally excluded under the no-personal-data rule. Included QA screenshots use synthetic demo data.

## Financial, shift and offline invariants

- New POS sales require an authorized open shift for the current Africa/Cairo business day, enforced server-side. A prior-day shift cannot authorize a new sale. Never auto-close an unreconciled shift, transfer balances, or fabricate reconciliation.
- Server revalidates prices, discounts, branch/worker permissions and shift state at finalization. Preview is non-mutating; finalization is independent. Ledger, cash, stock, payroll, reversal and audit history are authoritative.
- Offline replay is distinct from a new sale and must preserve original authorization context, current account/branch/shift checks, idempotency and replay protections. No cross-account/branch pending writes or stale authorization.

## Worker notification lifecycle

Per assigned worker: red = unsent/failed; neutral = sent but receipt unknown; orange = explicit receipt acknowledgement; green = authenticated acceptance persisted by backend; gray = not applicable. FCM acceptance is not device delivery. Acceptance is worker/branch authorized, idempotent, and cannot complete service/booking or financial payment. Reassignment/cancellation must invalidate or safely update earlier requests. Latest recorded notification Emulator suite **FAIL**; keep this release blocker open.

## Latest status and test evidence

- Current booking assignment UI focused test set: **48/48 PASS**; `npm run build` and `npm run verify:build` **PASS**. Preview 4205/config returned 200; served Admin JS/CSS hashes match current `dist`.
- Latest recorded Emulator matrix `qa/release-closure/emulator-results/20261207-024653-summary.json`: **5 PASS / 2 FAIL**. PASS: V6 Financial/Authorization, Final Closure, Offline POS Replay/Idempotency, Payroll Aggregation Equivalence, Firestore/Storage Rules. FAIL: Staff Self-Attendance (permission-denied at `requireLiveStaff` test paths; root not established) and Worker Notification Delivery/Acknowledgement/Acceptance (two expected rejections missing at `tests/production-security.emulator.mjs:89,115`; root not established). Preserve raw logs included with this snapshot.
- Historical non-additive checkpoints: backend 108/108; unified workspaces 33/33; interior 38/38; catalog 19/19 plus 1 integration; performance 57/57; booking critical path 13/13; attendance optimization 22/22; offline UI 80/80. Later failures/unexecuted acceptance take precedence.
- Current latest assignment tests are mocked Node behavior, not browser or Emulator execution. Current complete Worker/Customer browser acceptance, assignment-dialog screenshot, current-source full Emulator matrix, genuine production App Check, and production compatibility were NOT EXECUTED.

## Performance evidence and limitations

Recorded local Edge measurements generally showed shell/navigation visibility around 30–100ms and warm POS data readiness around 291ms median (5 samples). Some callables/data-ready paths had 5–7 second single observations; cold Emulator versus handler cost was not sufficiently separated. These are local observations, not production latency or billing estimates. See the included measurement script, blocked CDP evidence and release manifest.

## Known defects and production gates

Open: owner-reported shift opening/closing reliability; intermittent data-ready delay; two latest failing Emulator suites; owner visual acceptance of current dialog; Worker/Customer integrated acceptance; production function revisions/contracts and rules parity; production staff compatibility with `requireLiveStaff`; genuine App Check; mixed-version booking/offline replay safety; full financial reconciliation; rollback target capture; production performance verification.

No production connection, mutation, push, Firebase/Vercel deployment was done. Before release, obtain separately approved read-only deployed Function/rules metadata; compare contracts, required Functions/secrets and mixed-version behavior. Never probe `previewOnly` against an unverified production endpoint. Capture approved rollback revisions. Deployment needs separate explicit authorization.
