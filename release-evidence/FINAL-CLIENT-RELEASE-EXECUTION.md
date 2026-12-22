# EL MEZAEN — Initial Client Release Execution

## Prepared local artifacts

- `PREPARE-FINAL-131-RELEASE.ps1` validates disk space, the exact candidate source and dist manifests, the 131-function allowlist, deferred exports, and four bridge/recovery source package hashes. It writes the immutable selector/result documents and performs no cloud calls.
- `FINAL-131-FUNCTION-SELECTORS.json` contains the exact 131 selectors and backend command.
- `REPRODUCIBLE-BRIDGE-RECOVERY-INPUTS.json` records the G1 wallet-fix source package and G2–G4 source inputs with hashes. These are **source inputs**, not container images or verified recovery targets.
- `TARGETED-35-COMPATIBILITY-RESULTS.json` preserves individual statuses and does not turn source review/local tests into production runtime PASS.
- `PRODUCTION-SECURITY-VERIFICATION.md` and `POST-DEPLOYMENT-SYNTHETIC-ACCEPTANCE.json` define bounded owner verification and the isolated synthetic workflow checks.
- `RUN-APP-CHECK-PROBE-IN-EDGE-CONSOLE.js` is the one-shot, no-SMS synthetic account creation plus exactly two `getCatalog` probes. It is ready for the owner-controlled Edge host because sandbox network/browser access is unavailable here.

## Exact local preparation command

```powershell
Set-Location -LiteralPath 'D:\ELMEZAEN-QA\release-hotfix'
powershell.exe -NoProfile -ExecutionPolicy Bypass -File '.\qa\initial-client-release-20261219\PREPARE-FINAL-131-RELEASE.ps1'
```

Expected result: `PASS_LOCAL_PREPARATION`, source 783/783, dist 224/224, selector 131. The script checks C: and D: free space is at least 5 GiB and fails closed otherwise.

## Reproduce the already-passing targeted compatibility comparison (only if its source inputs change)

```powershell
$q = 'D:\ELMEZAEN-QA\release-hotfix\qa\financial-bridge-recovery-20261219'
$env:LEGACY_BRANCH_MODULE = Join-Path $q 'group-candidates\G1\src\branch-requests.js'
$env:CANDIDATE_BRANCH_MODULE = 'D:\ELMEZAEN-QA\release-hotfix\qa\release-candidate-working-20261213\functions\src\branch-requests.js'
$env:LEGACY_ATTENDANCE_MODULE = Join-Path $q 'group-candidates\G1\src\attendance-shift-engine.js'
$env:CANDIDATE_ATTENDANCE_MODULE = 'D:\ELMEZAEN-QA\release-hotfix\qa\release-candidate-working-20261213\functions\src\attendance-shift-engine.js'
node --test (Join-Path $q 'tmp\client-release-runtime\compatibility-35-deltas.test.mjs')
Remove-Item Env:LEGACY_BRANCH_MODULE,Env:CANDIDATE_BRANCH_MODULE,Env:LEGACY_ATTENDANCE_MODULE,Env:CANDIDATE_ATTENDANCE_MODULE
```

## Exact backend selector command (DO NOT RUN until gates below pass and owner approves)

```powershell
$r = Get-Content -Raw 'D:\ELMEZAEN-QA\release-hotfix\qa\initial-client-release-20261219\FINAL-131-FUNCTION-SELECTORS.json' | ConvertFrom-Json
firebase deploy --config $r.firebaseConfig --project el-mezaen-talkha --only $r.firebaseSelector
```

This selector names 131 functions only: existing 128 plus `acceptWorkerAssignment`, `createPosOrderAudited`, and `retryStaffActivation`. It preserves `confirmAiAction` and excludes `adminBusinessAssistant` and `customerAiAgent`. It does not include Firestore indexes, rules, Storage, Hosting, or Vercel.

## Required order after approvals

1. Run local preparation command; require `PASS_LOCAL_PREPARATION` and unchanged hashes.
2. Close callable App Check/effective IAM verification using the bounded procedure. Stop on UNKNOWN.
3. Obtain owner approval for bridge build/deploy, financial maintenance window, test data, and expected cost. Build an immutable bridge and compatible recovery image from the exact input hashes; record build IDs/image digests. Source ZIPs alone are not rollback artifacts.
4. Verify every active financial writer route/revision is bridge-aware; barrier coverage includes callables, Admin writers, triggers, schedules, internal routes, and in-flight leases. Drain and reconcile before closing the barrier. Stop if any writer/revision or delivery route is unaccounted for.
5. With barrier state/readback verified and active operation count zero, deploy bridge groups and verify active revisions/traffic/provenance. Only then perform the guarded 131-function deployment command above, after owner approval of the exact frozen candidate and selector.
6. Deploy only the approved Firestore/Storage rules after independent diff approval; do not deploy indexes. Publish Vercel only after backend compatibility and immutable frontend build identity are recorded.
7. Run `POST-DEPLOYMENT-SYNTHETIC-ACCEPTANCE.json` with owner-approved dedicated synthetic identities. Financial write scenarios require separate approval. Reconcile counts and operation identities, then reopen the financial barrier through the approved control helper only.

## Stop and recovery

Stop on any unknown writer/revision, IAM/App Check UNKNOWN, build or revision fingerprint mismatch, barrier lease/IN_DOUBT state, delivery failure, duplicate/partial financial effect, or synthetic fixture boundary failure. Keep the barrier closed, preserve pending offline operations, and use the verified immutable bridge/recovery image to forward-deploy. Do not roll back to R2 or an unverified source archive. No barrier document edits or manual queue mutation.

## Current execution boundary

Local preparation passed. Cloud build, endpoint verification, production mutation, rules deployment, Vercel publish, and synthetic production transactions were not performed. No dedicated synthetic production account was found in the saved QA artifacts; production Auth users were not enumerated. Follow `SYNTHETIC-APPCHECK-ACCOUNT-SETUP.md`. The exact next owner decision is to confirm an existing dedicated synthetic identity or separately approve creation of one through the already-enabled Email/Password provider (no SMS, no role claims), followed by separate approval for the two read-only callable invocations. After App Check/effective IAM close, immutable bridge build/deployment and the maintenance window require their own approval.
