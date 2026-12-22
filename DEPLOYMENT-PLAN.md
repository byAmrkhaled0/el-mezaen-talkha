# Deployment Plan (Documentation Only) — 2026-12-07

**Not approved for execution.** No command in this document was run against production.

## Current deployment scope evidence

- `functions/src/index.js`: 132 `export const <name> = ...` exports by read-only source count.
- `DEPLOY_RELEASE.ps1` excludes `customerAiAgent` and `adminBusinessAssistant`, leaving 130 local non-AI exports, but currently hard-fails unless the count is 128. This mismatch is a release blocker; do not edit the guard or deploy until the explicit expected inventory is reviewed.
- Historical production inventory is not current evidence. Obtain owner-authorized read-only `firebase functions:list --project el-mezaen-talkha --json` and compare names, regions, generations, states, secrets, and revisions. Do not list secret values.
- No rules/index deployment is currently approved. No index changes are proposed. The current local `firestore.indexes.json` has 416 composite entries; reconcile before any index deployment.
- No exact changed-function deployment list can be approved while current deployed revisions/contracts are unknown. Current local change directly affects existing `syncWorkerBookingNotifications`; attendance fixture change is test-only. Earlier release manifest has other previously changed functions, which require reconciliation against the actual chosen release baseline.

## Pre-release commands (local only)

```powershell
Set-Location 'D:\ELMEZAEN-QA\release-hotfix'
npm run build
npm run verify:build
npm run audit:links
npm --prefix functions test
```

Run the isolated owner regression script only after its dedicated ports are free and from a normally authorized PowerShell session:

```powershell
& '.\qa\release-closure\run-current-emulator-regressions.ps1'
```

This command uses demo project IDs and synthetic buckets, but latest execution from the restricted agent environment failed at Firebase CLI `configstore` EPERM before test start. Owner execution is required.

## Conditional deployment sequence — only after NO-GO gates are closed and explicit owner approval

1. Capture current Firebase Functions, rules, Vercel deployment and rollback metadata read-only.
2. Reconcile all callable/event contracts and approve exact function/rules scope. Resolve 130-vs-128 mismatch first.
3. Review new/changed security behavior, App Check, legacy accounts, offline queues, and shift policy.
4. Deploy only the reviewed Firebase Functions/rules scope using explicit project `el-mezaen-talkha`; do not use broad `--only functions` until inventory is proven.
5. Run approved post-deploy read-only health checks and synthetic non-financial smoke tests; do not execute live financial mutations or notifications.
6. Build the reviewed Vite source and deploy through the verified Vercel project only after API compatibility is established.
7. Verify public pages and protected backend authorization; remember static admin assets are public artifacts and data authorization remains server-side.

No safe exact Functions deployment command is emitted because the function allowlist and current backend revision set do not reconcile. Once approved, use an explicit reviewed selector; no `--force`, deletion, migration, or index replacement is required by this plan.

## Rollback

Rollback targets are currently unknown. Before deployment, record the current Vercel deployment ID/alias and each affected Function revision/traffic state. If a smoke check fails, restore the recorded Vercel deployment and prior compatible Function revisions using the owner-approved Firebase/Vercel rollback procedure. Never delete data, functions, or indexes as rollback. Keep offline client replay compatibility and avoid rolling backend behind an incompatible client writer.

## Required post-deploy smoke checks

Login/session/account suspension; branch and role boundaries; App Check; notification retry/ack/accept; bookings assignment and cancellation; current-day shift checks; POS price preview and synthetic non-production save/collect only in approved test; offline idempotency; rules; dashboards; PWA update; Vercel error and cache headers. Any real financial operation requires separate explicit authorization.
