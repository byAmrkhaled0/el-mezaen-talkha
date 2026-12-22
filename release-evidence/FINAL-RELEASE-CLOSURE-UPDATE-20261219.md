# EL MEZAEN — Final Release Execution Checkpoint (2026-12-19)

## Local completion

- adminSecureDelete now acquires a barrier lease before Firebase Auth deletion. Pause and deletion share the same control-document transaction boundary. Ambiguous Auth/Firestore outcomes remain IN_DOUBT, block pause, and retry with the same deterministic operation identity. Actual Auth/Firestore Emulator regression: 1/1 PASS, covering PAUSED rejection, OPEN deletion, pause racing the lease, partial failure and same-ID recovery, cleanup, single audit, and idempotent retry.
- Shared financial barrier regression: 11/11 unit PASS and 3/3 emulator PASS. Actual syncOfflinePosOrder handler: 1/1 PASS with its operation ID preserved over PAUSED rejection, OPEN retry, and duplicate delivery. Additional focused tests: branch requests 11/11, staff password policy 2/2, attendance policy 3/3. Aggregate targeted run: 32 PASS, 0 FAIL, 0 SKIP, plus 12 syntax checks PASS. This is not the full application suite.
- Barrier initialization fails closed for missing/invalid state and orphan operation leases. No production behavior was exercised.
- Candidate source manifest: qa/financial-bridge-recovery-20261219/FINAL-BRIDGE-CANDIDATE-SOURCE-MANIFEST-20261219.json; 783/783 entries byte-count and SHA256 verified. Manifest SHA256: 0a29eddf8177e89ff29fd2dcfc477c9dd536c941d98db87b77779eb259367622.
- Four G1–G4 source snapshots contain 71/71 entries each; ZIP and per-file hashes verified. They are hash-verified local source snapshots only, not built/deployed artifacts or verified cloud recovery targets. SHA256: G1 cd8ad753ea299878602e7019da8d18e3b485cb93dca35da93fe8d11f6575674e; G2 0d16e92a124a380a4f91f5c32c270843fac25fa62ab878a535aba788b9ae1ed5; G3 71357b2afab681bd67822740d65d36276d067c67963dcabc38cb5efd084b28d6; G4 2f2c349311e78f9dd62164923cb82341bd4e8841d754b3aae7daf658f39105c5. Package and lockfile hashes are consistent across groups; no dependency changes were made. Files have read-only attributes, but this is not immutable cloud storage.
- Candidate dist was not touched. The earlier 224/224 dist integrity result is carried forward, not freshly rerun.
- Frozen R2 remains unchanged: SHA256 FCFCD98535FC8C201BEB0FACB45B3545672D90D972FB86DEE174CB449D301275, matching the expected digest.
- Free disk at final check: C 8.39 GiB; D 194.32 GiB.

## Financial writer coverage

The source review covers the candidate's shared Admin Firestore singleton. Shared runTransaction and batch-commit routes are intercepted; identified direct protected writes (adminUpsert, adminDelete, saveFavoriteBarber) use the barrier. The financial barrier control is excluded from generic Admin collection access, and no callable barrier-toggle path was found. The Auth deletion side effect is separately leased. Addendum: qa/financial-bridge-recovery-20261219/FINANCIAL-WRITER-COVERAGE-ADDENDUM-20261219.json.

This is cooperative source instrumentation. Admin SDK bypasses Firestore client rules. A new Admin client, BulkWriter, REST writer, privileged console/operator write, or unreviewed external service can bypass the shared wrapper. Production revision, trigger, Scheduler and alternate-writer coverage remains unverified. This is not a platform-enforced barrier.

## 35 conservative functions

Targeted source/dependency review completed: 24 shared-index-only, 4 attendance semantic differences, 2 branch-request contract differences, 4 worker password-policy differences, and 1 deferred AI export. Candidate tests cover the meaningful source differences, but all 35 old/new runtime compatibility classifications remain UNVERIFIED. Equal export text is not runtime compatibility proof. Evidence: qa/financial-bridge-recovery-20261219/TARGETED-35-SEMANTIC-DEPENDENCY-REVIEW-20261219.json.

## Deployment scope and approvals

Proposed scope remains 128 existing functions preserved plus 3 required new functions, 131 total. Preserve confirmAiAction. Keep customerAiAgent and adminBusinessAssistant deferred. The existing 131-entry allowlist has stale candidate fingerprints after these source changes and must be refreshed and owner-reviewed before any deployment.

No production commands were executed. Required separate approvals and expected durations:

1. Read-only verification approval, estimate 10–20 minutes: update the existing collector's embedded hashes and manifest references first. Its saved configuration points to older source/allowlist hashes and is not safe to run unchanged. Verify effective production Auth/App Check/IAM, active revisions, traffic and identities. Abort on unknown active financial revision, identity, policy or route.
2. Barrier initialization approval, estimate 5–10 minutes: initialize/verify explicit OPEN using the reviewed transactional helper only, after confirming there are no orphan leases. Never use a console document edit. OPEN alone does not protect legacy revisions.
3. Bridge build/deployment approval, estimate 20–60 minutes after build/package validation: first establish a reproducible Firebase deployment package for each G1–G4 group and obtain immutable build/image digests. The local ZIPs are not deployment artifacts. Deploy the behavior-preserving bridge to the exact mapped existing functions while OPEN, preserve every function, then verify every active financial writer revision, Eventarc route and scheduled route is bridge-aware.
4. Drain and pause approval, estimate 10–30 minutes plus actual queue drain: stop admission using an approved operational control, preserve pending operation IDs, drain in-flight work, require active lease count zero and no IN_DOUBT records, reconcile queues, then pause using the helper transaction only. Abort on ambiguity, delayed delivery, count mismatch, or any uncovered revision.
5. Candidate deployment approval: only after the candidate is frozen, allowlist refreshed, runtime compatibility and immutable provenance accepted, and a separate release approval granted. Use the repository's guarded DEPLOY_RELEASE.ps1 only after its inventory file is changed to OWNER_APPROVED and reviewed. Deploy the exact reviewed 131-function selector; do not use blanket functions deployment or delete existing exports. Sequence Rules and Vercel only from approved artifacts after backend compatibility is established.
6. Reconcile and reopen approval, estimate 15–30 minutes: read-only reconcile invoices, revenue, cash, wallet, inventory, audit and Eventarc receipts using existing operation IDs; no synthetic production sales. Reopen only through the barrier helper after finance/security/release signoff. For mismatches, use compatible roll-forward; do not restore unverified R2/source ZIPs as backend rollback.

### Command readiness

Safe local integrity command:

    Set-Location -LiteralPath 'D:\ELMEZAEN-QA\release-hotfix'
    Get-FileHash '.\qa\financial-bridge-recovery-20261219\FINAL-BRIDGE-CANDIDATE-SOURCE-MANIFEST-20261219.json' -Algorithm SHA256
    Get-FileHash '.\ELMEZAEN-FINAL-VERIFIED-RELEASE-R2.zip' -Algorithm SHA256

There is no safe production deploy command to issue yet. DEPLOY_RELEASE.ps1 -Mode Backend would mutate production and the candidate allowlist remains PENDING_OWNER_REVIEW with stale content fingerprints. Do not run it. The production read-only collector also contains stale expected hashes; do not run it until its references are updated and independently checked. App Check and Auth require owner verification in Firebase Console; the previously collected Cloud Run/IAM evidence does not prove callable App Check enforcement. The prior live Eventarc test returned HTTP 400 and predates the local Protobuf handler fix; a targeted owner-approved live verification is still required.

### Stop conditions

Stop before pausing or deploying if any active writer revision is unknown or not bridge-aware; Eventarc delivery of the corrected Protobuf handler is unverified; a lease is IN_DOUBT; any pending operation is ambiguous; Auth/App Check/effective IAM evidence is incomplete; source/build/image/revision digests do not link; G1–G4 packaging is not reproducible; or C:/D: free space falls below 5 GiB. Never edit barrier state directly or delete pending records.

## Decision

LOCAL TARGETED BRIDGE ACCEPTANCE: PASS for the scenarios and counts listed above. LOCAL SOURCE PACKAGES: HASH-VERIFIED ONLY. PRODUCTION: NO-GO. Mandatory blockers: no deployable immutable G1–G4 bridge or compatible recovery build; no proof of 100% active writer coverage; 35 runtime compatibility states remain UNVERIFIED; live Eventarc Protobuf delivery unverified; production Auth/App Check/effective IAM linkage unresolved; privileged Admin SDK bypass paths are not platform-blocked; candidate allowlist fingerprints require refresh/approval; no production provenance capture. No production access/mutation, IAM change, deployment, R2 modification, R3 generation or Push occurred.
