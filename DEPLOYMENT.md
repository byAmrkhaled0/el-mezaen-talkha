# EL MEZAEN Client Release R3 - Deployment Guide

This archive contains the latest local candidate build. It is **not production-approved**. Do not deploy until every blocking gate below is closed and the owner separately approves each production mutation.

## Frozen scope

- Firebase project: `el-mezaen-talkha`; Functions region: `europe-west1`.
- Functions selector: exactly 131 entries: 128 existing functions preserved plus `acceptWorkerAssignment`, `createPosOrderAudited`, and `retryStaffActivation`. `confirmAiAction` remains included. `customerAiAgent` and `adminBusinessAssistant` remain excluded.
- The 35 compatibility cases remain conservatively included; their production runtime compatibility is **UNVERIFIED**. The selector is not permission to replace/delete unselected functions.
- Vercel project/site: `el-mezaen-talkha.vercel.app`.

## Mandatory stop gates before production changes

1. Execute the approved production read-only verification for callable App Check, effective IAM and active revision identities. Visible grants alone are not proof of effective permissions. A later owner-approved probe in the existing Edge session completed exactly two read-only getCatalog calls with one synthetic account: App Check token present returned HTTP 200 with data; the token header omitted returned HTTP 401 UNAUTHENTICATED with no data. No financial writes occurred. This verifies getCatalog only, not every callable. The earlier blocker JSON remains timestamped historical evidence and is superseded by the later probe result.
2. Resolve the 35 production runtime compatibility cases, Eventarc production delivery, current active financial-writer coverage, and callable App Check. Do not treat local emulators or the isolated Eventarc rehearsal as production proof.
3. Build and verify immutable G1-G4 bridge and recovery images, record image digests/revisions, and prove all 128 currently deployed writers use the compatible bridge. The included G1-G4 packages are source inputs, **not** deployed/recovery images.
4. Re-read financial barrier state immediately before the window. A prior owner readback reported OPEN/0 operations on 2026-12-19; that is historical, not current. Verify zero in-flight and unresolved leases before pausing.
5. Obtain explicit owner approval for the exact backend, rules, frontend changes and maintenance window. No release is authorized by packaging this archive.

## Local integrity checks

```powershell
node .\scripts\validate-function-inventory.mjs --require-approved
node .\scripts\verify-firestore-indexes.mjs
npm run verify:build
```

## Deployment sequence (only after all stop gates pass)

1. Capture the pre-deployment source SHA256, source/dist manifests, lockfiles, reviewed selectors, active revisions, traffic, effective IAM/App Check evidence and barrier readback. Build immutable bridge/recovery images from the packaged source; verify source generation, build ID and image digests before changing traffic.
2. Verify barrier state using the release-pinned tool. For any state mutation, obtain a separate owner approval and use exact action approval phrases. The tool refuses stale source hashes, incomplete attestations, emulator endpoints and any project other than `el-mezaen-talkha`.
3. Deploy G1-G4 compatibility bridge in the reviewed sequence, preserving all 128 existing function names. Verify active revision/image identity and Eventarc/Scheduler Protobuf delivery before proceeding. Abort on any missing writer, unknown revision, failed trigger, or unexpected traffic.
4. Drain operations; require a fresh signed coverage attestation for all 128 existing writers, zero in-flight/IN_DOUBT operations, Eventarc and Scheduler PASS, and pending offline-operation preservation. Only then may the owner approve barrier pause.
5. Deploy the exact reviewed 131-function selector:

```powershell
.\DEPLOY_RELEASE.ps1 -Mode Backend
```

The script validates the approved inventory and indexes before its Firebase command. Run it only from this extracted project directory after approval. It deploys named functions only; it does not authorize function deletion.

## Financial barrier commands (separate owner approval required)

Read-only status:

```powershell
node .\release-tools\financial-barrier-control.mjs --project el-mezaen-talkha --action status
```

Initialization is only for a confirmed missing state and requires the exact approval phrase:

```powershell
node .\release-tools\financial-barrier-control.mjs --project el-mezaen-talkha --action initialize-open --approval "APPROVE INITIALIZE FINANCIAL BARRIER OPEN FOR el-mezaen-talkha"
```

Pause only after all 128 active functions are bridge-aware, Eventarc/Scheduler checks pass, pending operations are inventoried, and a current reviewed coverage attestation exists:

```powershell
node .\release-tools\financial-barrier-control.mjs --project el-mezaen-talkha --action pause --approval "APPROVE PAUSE FINANCIAL WRITES FOR el-mezaen-talkha" --coverage-attestation .\release-evidence\approved-coverage-attestation.json
```

Reopen only after a current passing reconciliation attestation proves invoice/revenue/cash, wallet/inventory, operation identity and pending queue consistency:

```powershell
node .\release-tools\financial-barrier-control.mjs --project el-mezaen-talkha --action reopen --approval "APPROVE REOPEN FINANCIAL WRITES FOR el-mezaen-talkha" --reconciliation .\release-evidence\approved-reconciliation-attestation.json
```

The two `approved-*.json` files above must be generated by the actual controlled release and independently reviewed; the included files are templates only and are not valid attestations.

6. After separate approval and rules diff review, deploy only approved rules (no index change):

```powershell
firebase deploy --config .\firebase.json --project el-mezaen-talkha --only "firestore:rules,storage"
```

7. After separate Vercel approval and confirming the authenticated Vercel project link points to the existing production project, publish the already-built `dist`:

```powershell
vercel deploy --prod --yes
```

Do not run `vercel link` or change project/environment settings unless the owner separately approves that change.

## Post-deployment checks

Use dedicated synthetic accounts and approved non-customer test fixtures. Avoid real SMS by using an approved Firebase test number; never send real WhatsApp or notifications. Verify registration/login, booking create/reschedule/cancel and branch visibility, worker assignment/attendance, Admin/Manager/Cashier permissions, POS pricing/discount reason/coupon/payment/receipt, inventory deduction, wallet limits, cash movement and reconciliation, offline operation identity and exactly-once sync. Do not create financial transactions in production without explicit owner approval and a documented reversal/reconciliation plan. Capture HTTP/callable responses, resulting record counts/identities, active revisions, App Check enforcement, traffic and source-to-build-to-image-to-revision links. Stop if any assertion fails; do not reopen the barrier until reconciliation is clean.

## Recovery and limitations

- Do **not** roll back to frozen R2 or a recovered production source ZIP as a backend artifact; neither has verified image/build provenance and the legacy POS minimum-redemption behavior is known to be defective.
- Prefer a compatible, already-built, immutable G1-G4 bridge roll-forward. No such final image set is included as verified: current bridge inputs are source-only. Until images and candidate-data compatibility are verified, backend recovery is a release blocker.
- If a deployment fails after barrier pause, keep writes paused, preserve pending offline operations and operation IDs, collect attempt evidence, restore/roll forward only to an approved compatible bridge, reconcile invoice/revenue/cash/wallet/inventory/audit records, then reopen only with a fresh passing reconciliation attestation.
- Never use blanket rollback, delete Functions, discard queues, or edit financial records to make checks pass.

## Provenance to capture

Before: frozen source SHA256 and per-file manifest, lockfiles, candidate allowlist hash, Node/npm/tool versions, build config and clean build identity.
During: Cloud Build identity and ID, immutable source object generation, build manifest, image digest, deployment request and target group.
After: deployed function/revision IDs, runtime service accounts, effective App Check/IAM state, effective traffic, Vercel deployment ID/build fingerprint, smoke-test evidence, reconciliation and barrier reopen readback.
