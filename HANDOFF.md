# EL MEZAEN — Predeployment Development Checkpoint

Status: **NO-GO**. This is a portable development/QA checkpoint, not production approval.

## Source and architecture

- Source workspace: `D:\ELMEZAEN-QA\release-hotfix`.
- Vanilla JavaScript, Vite multi-page frontend, Firebase Authentication, Firestore, Storage, Cloud Functions, PWA/Service Worker, Vercel hosting.
- Branches: Talkha and Mashaya; Admin, Manager, Cashier, Media, Worker and Customer roles.
- The archive contains the current source and the existing `dist`; it was not rebuilt for this export.

## Latest implementation and verified evidence

Preserved work includes server-authoritative POS prices and discounts, Cairo-day shift enforcement, offline POS idempotency/queue ownership, branch-scoped authorization, worker notification/acceptance lifecycle, public catalog field allowlists, customer booking session recovery, inventory request reduction, and the approved responsive booking/interface fixes.

- Current acceptance matrix: 47 PASS, 2 BLOCKED, 21 NOT EXECUTED, 0 FAIL (70 cases).
- Current focused verification: V6 Financial Emulator 8/8 PASS; Booking/Worker unit tests 11/11 PASS.
- Latest recorded frontend full regression: 1,514 PASS / 5 protected historical FAIL / 2 SKIPPED. The full suite was not run for this checkpoint.
- Functions unit 176/176 and broad Emulator 168/168 are carried-forward results, not rerun in the latest checkpoint.
- Build, `verify:build` and link audit passed in prior recorded verification; not rerun for this export.
- The Phase 4B product sale/refund had one Talkha product sale reconciled and fully refunded; it does not complete all POS acceptance cases.

## Remaining acceptance cases

- BLOCKED: `P4-POS-04`, `P4-POS-05`.
- NOT EXECUTED: `P4-POS-06`, `P4-POS-07`, `P4-POS-08`, `P4-POS-09`.
- NOT EXECUTED: `P4-BOOK-12`, `P4-BOOK-13`, `P4-BOOK-14`.
- NOT EXECUTED: `P4-UI-08`.
- NOT EXECUTED: `P4-WS-01` through `P4-WS-13`.

Backend/unit evidence is not browser acceptance. Open areas include deferred collection UI, POS package/Mashaya flows, discount/payment variants, browser duplicate submission, refund denial, booking conflicts/rescheduling, worker delivery in the actual UI, and full workspace actions.

## Protected historical baseline failures

1. FAQ CSS contract sequence: expected normalized hash `9bedcd52f2b659d55af63c256608f7192186ec18a67a81c9cc2d181c64a68363`; observed `98501b335842573ed81d897da6b6e8b4520ccc39dc866ff222cec012aa5faaa1`.
2. FAQ CSS/current-file contract: same expected/observed hashes.
3. `src/admin.css` protected range: same expected/observed hashes.
4. `storage.rules`: expected `58a43d852efc7f56ba182101e714ba15087fa07b0cacc8d5e8d6860bfbf63765`; observed `999efab342c19ed15cb22f1134865f94ba2fcc36bcdf86659955fa0d4fb3e0fa`.
5. `createPosOrder`: historical extracted-function hash `a0dff8568d373c8164d7dcdfb3cd55d4ab7f5445313d3e1f7026013ea793d7ef`; the extractor fails on the historical shift-call shape. The original function snapshot is unavailable.

Do not change fingerprints or weaken these assertions. The CSS delta has not been fully mapped to approvals; historical Storage rules and `createPosOrder` source artifacts remain unavailable.

## Two skipped frontend tests

- Built booking JS/CSS deferred from initial graph and included in offline resources: latest run skipped because `ADMIN_LAZY_BUILD` was not provided. A previous isolated artifact run passed, but that is not the latest full-suite result.
- Inventory before/after read-scope comparison: skipped because the historical `src/admin.js` baseline (`b059106e8b90b5591914b2a9e927e4c0b3420a21004a88e1ed6cf8b221ae731f`) is unavailable.

## Deployment and indexes

- `functions/src/index.js`: 132 local exports; 130 after excluding `customerAiAgent` and `adminBusinessAssistant`.
- `DEPLOY_RELEASE.ps1` still requires 128 and will stop at its count guard. Do not bypass it or deploy until the exact function inventory is reconciled.
- `RELEASE_DEPLOYMENT_INVENTORY.json` is historical (2026-10-22), not current production evidence.
- `firestore.indexes.json`: 416 composite definitions; local duplicate-key check found 0 duplicates. Production billing/quota and query-to-index reconciliation remain unverified.
- Production App Check, deployed Functions/rules revisions, Secret Manager/IAM bindings, existing-account compatibility, Vercel project/rollback target, and budget alerts require authorized read-only verification.
- Required secret names visible in source: `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_WEBHOOK_VERIFY_TOKEN`, `WHATSAPP_APP_SECRET`. AI endpoints are excluded from the current deployment selector. No secret values are included in this handoff.
- Owner decisions: reconcile the 130-vs-128 allowlist; provide/approve authoritative historical baselines; confirm cashier discount policy; authorize the needed read-only production readiness checks.

## Local preview and Emulator instructions

The existing preview is `http://127.0.0.1:4205/`, using the synthetic `demo-el-mezaen-local` environment. `firebase.local-review.json` binds Auth 9099, Functions 5001, Firestore 8080, Storage 9199 and Hub 4409 to loopback.

From a normal PowerShell window at the source root:

```powershell
Set-Location 'D:\ELMEZAEN-QA\release-hotfix'
# If the verified local Emulators are already running, inspect them first; do not start a duplicate.
.\RUN_LOCAL_REVIEW.ps1 -Mode Verify
# When they are not running and the configured loopback ports are free:
.\RUN_LOCAL_REVIEW.ps1 -Mode Backend
# Seed only synthetic local fixtures after the Emulators are confirmed ready:
.\RUN_LOCAL_REVIEW.ps1 -Mode Seed
# Use the existing dist for the local preview; this does not rebuild it:
.\RUN_LOCAL_REVIEW.ps1 -Mode BuiltWeb
```

The regression runner is `qa/release-closure/run-current-emulator-regressions.ps1`; review its port and project guards before running. Its suites use dedicated `demo-*` projects/configurations. Never point QA at production or reuse accounts across Emulator project IDs.

## Recommended resume sequence

1. Reconcile this handoff with `QA-ACCEPTANCE-MATRIX-PHASE4.md`; preserve the NO-GO state.
2. Complete the 23 open browser acceptance cases using isolated synthetic fixtures, prioritizing financial permissions and deferred collection.
3. Obtain the missing historical references/owner decisions and resolve the two skipped test prerequisites without altering assertions.
4. With separate owner authorization, inspect the current production Functions/rules inventory, App Check, secret names/IAM, billing/index quota, Vercel deployment and rollback target (read-only only).
5. Reconcile an explicit Function name list against the local 130 and the script's 128 guard; do not infer the two differences from counts alone.
6. After fixes and approvals, run the appropriate targeted and final regressions, then build/verify the matching source and `dist`.
7. Review deployment order and rollback against the actual current revisions; stop for explicit owner release approval.

**Release recommendation: NO-GO. No production access, push or deployment is approved by this checkpoint.**
## Final Delivery Sprint checkpoint — 2026-12-08

- Current source is the latest working implementation; no Git metadata or authoritative sprint-start archive was available for a trusted full-source comparison. Do not replace it with an older ZIP.
- New current results: frontend 1520/5/2; Functions 176/176; focused V6 Financial Emulator 51/51; focused tests 37/37; premium asset gate 5/5; build, verify:build, and link audit pass.
- The only intentional financial enhancement in this sprint is reason/audit accountability for committed positive manual POS discounts. Offline discounts remain unsupported; old offline v1 queue entries without the new field remain valid.
- Existing acceptance totals: 47 PASS, 2 BLOCKED, 21 NOT EXECUTED. Five historical fingerprints and two skipped tests remain unresolved. The discount reason browser flow is not verified because the synthetic preview harness did not open the drawer.
- Functions local candidate: 130 non-AI exports / 132 total; owner review is pending. Deployment validation is fail-closed. The local index file contains 416 definitions; cloud quota is not known.
- Resume only after owner review of function inventory and discount rollout compatibility; then close the browser UI blocker and remaining acceptance cases, acquire authoritative historical baselines, perform authorized production-only compatibility checks, and prepare/approve deployment and rollback. Current release status is **NO-GO**.
