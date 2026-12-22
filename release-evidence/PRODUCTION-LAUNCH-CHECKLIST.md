# Production Launch Checklist

Status meanings: PASS = sufficient local evidence; BLOCKED = required action/evidence remains; NOT_VERIFIED = no adequate evidence; NOT_APPLICABLE = intentionally outside the current pre-deploy stage.

| Gate | Status | Missing evidence / risk | Responsible action | Release blocking? | Objective acceptance criteria |
|---|---|---|---|---|---|
| Functional matrix | BLOCKED | 51 PASS, 0 FAIL, 2 BLOCKED; exhaustive responsive unique-control row remains incomplete | QA owner finishes mapped remaining controls; external delivery remains optional and unauthorized | Yes for exhaustive local acceptance; optional external delivery no | Mandatory rows all evidence-backed; optional external remains excluded |
| Responsive layouts | PASS (bounded) | 105 viewport observations at 320/360/390/768/1024 across 14 public, five staff role shells and two branch routes; sampled controls pass | QA retains evidence; complete remaining unique controls | Parent gate still blocked | RTL/no overflow and each mandatory responsive control has observable result |
| Firestore Rules | PASS (fresh local emulator) | 24/24 Rules tests pass under demo project and verified loopback config; production effective config is a separate gate | QA retains `firestore-storage-rules-emulator-final.log` | No local Rules evidence gap | Exact candidate Rules; demo project; exit 0 |
| Storage Rules | PASS (fresh local emulator) | 24/24 PASS; anonymous public object get succeeds and public listing fails; production-effective rules remain separate | QA retains `firestore-storage-rules-emulator-final.log` | No local Rules evidence gap | Exact candidate Rules; get succeeds, list/private/unauthorized/malformed writes fail |
| Authentication and authorization | PARTIAL | Targeted source tests 21/21; full handler and production effective claim/session verification incomplete | Backend/security owner maps all deployed endpoints and validates runtime enforcement | Yes | Every deployed callable has documented Auth/role/branch policy; negative tests pass; disabled/pending/stale claims denied |
| Financial integrity | PASS (carried local) | 37/37 financial and 222/222 emulator evidence carried; production transition barrier/recovery unproven | Release/security owner proves uninterrupted barrier and operation reconciliation | Yes, P0 | shared POS alias/offline idempotency and cross-branch denials verified; no duplicates; barrier covers every writer/revision |
| Threat mitigation | PARTIAL | Threat map covers principal assets and highest-risk paths; 133/133 exports source-reviewed, 131 candidates + 2 deferred AI; effective runtime NOT_VERIFIED for all 133 | Security owner verifies effective runtime controls and targeted negatives for the signed cohort | Yes | Each deployed handler gets reviewed auth, branch, input, side-effect and rate/resource controls |
| Dependency security | NOT_VERIFIED | No current advisory report executed; lockfile integrity only is not advisory status | Dependency owner runs approved advisory review without auto-fix | Yes pending policy decision | Report identifies package/version/advisory status; no unapproved upgrades |
| Rate limits/resource abuse | PARTIAL | Booking and POS guards observed; comprehensive endpoint abuse limits not established | Backend owner reviews public/expensive endpoints in final deployment cohort | Yes for public/high-cost endpoints | Each public/expensive endpoint has bounded rate, size, timeout, concurrency and max-instance policy |
| App Check | NOT_VERIFIED (production) | Source defaults enforce outside Emulator; actual deployed callable enforcement not proven | Firebase owner provides read-only effective runtime evidence for deployed revisions | Yes | Effective enforcement true for relevant callables, verified from authoritative runtime configuration; no financial endpoint invocation |
| Secrets management | NOT_VERIFIED (production bindings) | No secret values accessed; source declarations and prior metadata do not establish active binding/version/least privilege | Firebase owner confirms secret binding names/version references and runtime service identity metadata | Yes | Required bindings exist for intended functions only; no payloads exposed; no unexpected binding |
| Public Cloud Run invocation | BLOCKED / residual risk | Prior owner evidence: direct allUsers invoker on 17/18 investigated services; effective inherited/alternate path evidence incomplete | Firebase/security owner verifies IAM check, direct/inherited invokers, URLs/revision tags and internal identities | Yes | Unauthorized direct and revision URL invocation is stopped by enforceable policy or handler controls verified across every active route |
| Monitoring and EL MEZAEN budget alerts | NOT_VERIFIED | Prior list showed no EL MEZAEN-scoped budget; no alert coverage evidence | Owner reviews spend and approves project-scoped alerts without service interruption | Operational blocker | Alert ownership/thresholds and test notification evidence documented; existing academy budgets unchanged |
| Financial write barrier | BLOCKED (P0) | IAM-only barrier not proven continuous across deployments, historical revisions, triggers, direct writers or in-flight requests | Owner/security/finance approve and verify a narrowly scoped barrier and drain/reconciliation procedure | Yes | Every financial writer and alternate URL denied during transition; in-flight work drained; offline queue preserved; negative controls prove no writes |
| Exact Functions deployment scope | BLOCKED | 133 local exports enumerated but production source/version not proven for all; only critical artifacts previously retrieved | Backend/release owner signs a dependency-backed allowlist including shared handler cohorts | Yes | exact function names/dependencies/order, no unrelated redeploy/delete, AI preservation/defer rules documented |
| Forward release provenance | BLOCKED | Historical provenance is closed as unavailable; future immutable artifact chain not yet produced | Release owner captures source hash, source object generation, build ID, image digest, active revision and traffic | Yes | signed evidence links final source snapshot to build output/image/revision/traffic without relying on optional unavailable metadata |
| Backup and compatible recovery | BLOCKED | No verified compatible backend recovery artifact; historical backend not proven safe | Backend owner prepares verified forward recovery artifact and rehearses in local synthetic environment | Yes | recovery accepts existing record formats/offline V1 and preserves operation IDs/ledger/inventory without duplicate effects |
| Rollback / roll-forward | BLOCKED | Frontend rollback ref is not a complete backend rollback; old backend may reintroduce unsafe discount behavior | Release owner approves abort and compatible recovery sequence | Yes | rehearsal demonstrates UI/back-end compatibility, pending queue preservation, no replay, exact abort/verification criteria |
| Source/build integrity | PARTIAL (test-only delta) | Prior 778/778 source and 224/224 dist checks predate the Rules test assertion; app source unchanged; full candidate source manifest needs refresh | QA regenerates candidate manifests before freeze | Blocks freeze, not app security result | Fresh source/dist manifests match finalized candidate; R2 remains unchanged |
| Owner approval | PARTIAL | Historical exceptions and Storage decision approved; deployment/barrier/App Check/recovery not approved | Owner signs exact cohort, maintenance and recovery decisions | Yes | explicit approval recorded for the specific candidate and operations |
| Post-deployment verification | NOT_APPLICABLE before deploy | No production deployment authorized or executed | Release owner prepares read-only gates | Yes before eventual closeout | health, App Check, invocation policies, sample non-financial flows, metrics and rollback triggers verified without test financial writes |

## Current decision

Production launch is **NO-GO**. Do not interpret source-level PASS or carried historical tests as effective production configuration proof.





## Function handler coverage update — 2026-12-16

- **Source review:** PASS, 133/133 individual exports reviewed in `FUNCTION-SECURITY-MATRIX.json`; includes `customerAiAgent` and `adminBusinessAssistant` as source-reviewed but still deferred from deployment.
- **Runtime security:** NOT_VERIFIED, 0/133 runtime-verified in this bounded continuation. Source review is not evidence of effective production configuration.
- **Confirmed vulnerabilities:** 0 established by this continuation. Unreproduced resource/rate-limit observations remain residual risks.
- **Release:** NO-GO. Required closure evidence remains effective deployed Auth/App Check and IAM for the signed cohort; a continuous financial transition and compatible recovery; and forward source/build/image/revision/traffic linkage. No production access, writes, IAM changes or deployment occurred here.


## Targeted closure update — 2026-12-16

- **Local callable authorization:** seven named exports have targeted local Emulator invocation evidence. Four stale-claim findings were reproduced before patch and denied after patch. Effective production state remains NOT_VERIFIED.
- **Wallet:** disabled/demoted/non-admin/anonymous/password-gated requests denied without financial or success-audit mutation; authorized same-key replay remained single-write.
- **WhatsApp:** delivery remained disabled; stale-role and cross-branch requests were denied after patch; no external call or secret value access.
- **Monthly-target recursion:** not reproduced by source/focused unit evidence; platform event retry remains NOT_VERIFIED.
- **Rate limits:** POS finalize 120/15 minutes and receipt 60/15 minutes were source-observed. No dedicated wallet/consent limiter or load result; OTP provider quotas remain NOT_VERIFIED.
- **Blocking owner action:** include the local handler patch in the approved cohort and verify the deployed revision plus effective Auth/App Check/IAM. Other production gates remain open.


## Final local security closure update

| Gate | Status | Evidence / required action | Blocks release? |
|---|---|---|---|
| Synthetic profile ownership and forged-field rejection | PASS (bounded local) | `targeted-auth-data-closure/OTP-PROFILE-BOOKING-DISCLOSURE-RESULT.json`; production runtime not implied | No, but does not close production gates |
| Booking existing-vs-unknown existence response | PASS (bounded local) | Foreign existing and unknown both 404 NOT_FOUND, no data; old FAILED_PRECONDITION raw run retained; cause unknown | No new confirmed local blocker |
| OTP provider quotas/reCAPTCHA/account enumeration | NOT_VERIFIED | No OTP sent; owner-approved production verification required after release authorization, or authoritative provider configuration evidence | Yes for security readiness |
| Logout, cache and offline queue cross-account isolation | BLOCKED | Browser scenario not run: C: 4.67 GiB < 5 GiB floor. Recover disk safely, then verify A/B, worker/staff switch and pending operation identity without deleting queue | Yes for complete local security acceptance |
| Targeted regressions/build/manifests | BLOCKED / NOT RERUN | No source changes; C: below floor. Existing 54/54 and prior results remain carried only | No new invalidation; rerun after disk recovery if required by owner gate |


## Resumed local closure ? 2026-12-16T18:51:33.309Z

- Customer A logout/B login isolation: **PASS with runner anomaly reconciled**; focused storage reconciliation found no A identity after B login. Earlier boolean-only anomaly remains unexplained and raw evidence is preserved.
- Staff role/branch switch: **PASS** for Admin to Talkha Cashier; prior shell was hidden and role/branch state changed.
- Service Worker runtime cache isolation: **BLOCKED / NOT VERIFIED** because this HTTP preview registered no Service Worker and had no cache entries. Source contract tests are not runtime proof.
- Offline queue ownership: fresh model suite **14/14 PASS**; browser source-module test blocked by preview routing. Prior browser restart/reconnect/single financial mutation evidence is carried, not rerun.
- Booking existence disclosure: **PASS in clean fixture** (foreign-existing and unknown both 404; no mutation); prior raw FAILED_PRECONDITION remains, root cause unknown.
- OTP: synthetic login only; production SMS/provider quota, reCAPTCHA efficacy and enumeration remain **production-only NOT VERIFIED**. No message sent.
- Fresh regression: Functions **178/178 PASS**; targeted auth/POS/WhatsApp **35/35 PASS**; queue model **14/14 PASS**; SW source contracts **5/5 PASS**.
- Candidate source files were not changed. Source/dist/package manifests were checked from the persisted candidate; no new build was needed. R2 SHA256 remains the expected value.
- One diagnostic OAuth refresh attempt was denied by Sandbox before token issuance due to wrong package context; no production Firebase endpoint or mutation occurred. Corrected emulator-only diagnostic then ran.

Decision: local security acceptance remains **PARTIAL** until actual runtime SW/cache and browser queue identity tests can run on the supported isolated HTTPS preview. Production remains **NO-GO**. Full details: [FINAL-LOCAL-SECURITY-CLOSURE.json](FINAL-LOCAL-SECURITY-CLOSURE.json).


## Final release engineering update

| Gate | Status | Required owner evidence/action | Expected result / abort | Stage |
|---|---|---|---|---|
| Exact Functions scope | BLOCKED | Sign allowlist in final-release-engineering-20261216/FINAL-DEPLOYMENT-ALLOWLIST.json after dependency closure | Named exports only, no delete, preserve confirmAiAction, defer AI; abort on unresolved shared callers | Pre-deploy |
| Financial barrier | BLOCKED P0 | Rehearse every Cloud Run route/tag, trigger/task and Admin SDK writer; prove barrier persists over deploy and drain/reconcile in-flight ops | Deny every unapproved path, explicitly allow internal work or pause it, queues/IDs preserved; abort on bypass/unknown writer | Pre-deploy design, controlled window |
| Auth/App Check/Invoker | NOT_VERIFIED | Firebase owner follows PRODUCTION-AUTH-APP-CHECK-VERIFICATION.md and reviews each active revision and effective inherited policies | Callable App Check proven separately from Firestore/Storage, Auth and IAM; inaccessible evidence remains unknown | Pre-deploy and runtime check |
| Forward provenance | BLOCKED | Release owner captures frozen source/lockfile hashes to build/source/image/revision/traffic plus Vercel ID and dist hash | Every required link explicit; abort if active digest cannot map to approved source | Controlled release |
| Recovery | BLOCKED | Backend owner rehearses compatible immutable audited recovery with offline V1, prior/current frontend and existing record/discount audit contract | Same operation IDs, one financial mutation, old records readable; abort if only unverified historical backend available | Pre-deploy |
| Exact-candidate SW/cache | BLOCKED | QA owner reruns prior 4206 scenario only after recording current source/dist hashes on isolated HTTPS loopback demo stack | Active worker, A/B isolation, queue preserved/synced once; abort on cache leak, queue loss, duplicate mutation or non-loopback request | Pre-deploy |
| OTP production protections | NOT_VERIFIED | Firebase owner reviews Phone provider limits, reCAPTCHA and enumeration handling in Console; no SMS test without separate approval | Settings documented; abort release if required controls absent | Pre-deploy config review |
| R2 integrity | PASS | Expected SHA256 remains FCFCD98535FC8C201BEB0FACB45B3545672D90D972FB86DEE174CB449D301275 | Exact match | Complete |
| R3 / deployment authority | NOT AUTHORIZED | Obtain separate explicit owner authorization after blockers close | No R3/push/deploy absent approval | Future |

**Production decision remains NO-GO.** This checklist does not claim the barrier or recovery was exercised.


## Offline runtime gate update ? 2026-12-16T19:25:26.550Z

Current worker offline draft/update/single-sync acceptance passed; see qa/final-offline-runtime-20261216/FINAL-OFFLINE-RUNTIME-ACCEPTANCE.md. Exact SW hash is 5B065B46CA66207ED81AF3E027BD2BB7577753E23C643EB8EA12B4AFD2098702 (version offline-7df4f096597925bc), not the old offline-b49d fingerprint. Account logout and Manager-to-Cashier isolation on the current worker passed after preserving raw runner assertion failures and reconciling cache-name assumptions. A fresh-profile pending restart test remained blocked because normal data-ready stayed false for 60 seconds; it created no operation and made no financial mutation. Thus offline security acceptance is PARTIAL, not PASS. Existing 14/14 ownership model tests and earlier browser restart evidence are carried with their scope/old worker limitations. No app patch or R2 change.
