# EL MEZAEN Threat Map

## Architecture and trust boundaries

```mermaid
flowchart LR
  A[Anonymous public visitor] -->|HTTPS / Firebase callable + App Check token| F[Cloud Functions v2 handlers]
  C[Customer OTP session] -->|ID token + callable| F
  S[Admin / Manager / Cashier / Media / Worker] -->|ID token + claims + callable| F
  W[Meta webhook] -->|HTTPS + HMAC signature| F
  F -->|Admin SDK; bypasses client Rules| D[(Firestore)]
  F -->|Admin SDK| ST[(Cloud Storage)]
  S -->|Firebase SDK direct access| R[Firestore Rules]
  S -->|Firebase Storage SDK| SR[Storage Rules]
  C -->|Firebase SDK own profile get only| R
  A -->|public object get only| SR
  R --> D
  SR --> ST
  F -->|bounded task / scheduler / trigger identity| B[Background Functions]
  B --> D
  B --> ST
  F -->|approved external messaging integration| X[WhatsApp / FCM]
  P[Static frontend + Service Worker cache] -->|HTTPS| F
  P -->|offline queue; synthetic client storage| Q[(Browser storage)]
```

Trust boundaries: public browser to Firebase callable; authenticated token to Function authorization; Admin SDK to data store; client SDK to Firestore/Storage Rules; asynchronous event/task identity to background writers; third-party webhook to signature validation; cached frontend/offline queue to current backend contract.

## STRIDE / API risk map

| ID | Component / threat | Prerequisites and impact | Severity / release priority | Existing mitigation and evidence | Status / action |
|---|---|---|---|---|---|
| T-S1 | Callable identity spoofing or stale staff claims | Attacker has an old/altered session; may call staff endpoints if live checks fail | HIGH / P1 | `requireLiveStaff` compares current Auth user, profile, role, claims, active/pending state and token revocation; targeted security tests 21/21 | Source-tested on targeted guards; verify effective deployed source and runtime App Check before launch |
| T-S2 | BOLA across customer, worker, or branch records | Authenticated user alters document/branch IDs; cross-branch data or mutation | HIGH / P1 | Persisted branch checks, assignment checks, canonical Storage ownership; prior branch-negative browser/emulator evidence | Carried local PASS; complete remaining exported-handler review and production linkage |
| T-T1 | Client changes price, discount, stock, or totals | Caller submits forged amount/discount/worker/item | CRITICAL / P0 | POS server fetches catalog price, validates discount reason/role, checks stock/branch in transaction, shared idempotency; 37/37 financial suite carried | No new defect found; preserve compatibility and transition barrier before release |
| T-T2 | Replay or concurrent financial submission | Replayed key or simultaneous aliases/offline retry | CRITICAL / P0 | Shared POS handler and idempotency guard across aliases; Offline POS V1 fingerprint; transaction writes | Prior test evidence PASS; pending offline queue and mixed versions remain deployment blockers |
| T-R1 | Forged/replayed external webhook | Unauthenticated request to webhook | HIGH / P1 | Fixed endpoint/signature validation, method/size constraints before mutation; security tests cover unsigned/oversized requests | Targeted test PASS; deployed secret binding/runtime still NOT_VERIFIED |
| T-I1 | Public object enumeration | Anonymous lists public media objects | MEDIUM / P2 | Storage source grants `get`, not `list`; default deny; owner-approved get-only contract | Candidate Rules + fresh emulator: anonymous get succeeds and list is denied, 24/24 Rules suite PASS |
| T-I2 | Overbroad client access to records | User queries collections or another user profile | HIGH / P1 | Firestore default deny; own `users/{uid}` get only; prior emulator Rules suite 222/222 carried | Firestore default-deny source + fresh configured Rules suite 24/24 PASS; direct cross-role/data rules are denied |
| T-D1 | Public endpoint abuse / cost exhaustion | Internet caller can reach public Cloud Run URL or callable | HIGH / P1 | Source App Check defaults on outside emulator; selected booking/POS rate limits, maxInstances; prior production evidence found direct `allUsers` invoker on 17/18 investigated services | Production effective App Check and IAM remain NOT_VERIFIED; cost alert for this project was not identified in prior evidence |
| T-E1 | Privilege escalation via role/branch change or stale session | User exploits stale claims or payload-provided role/branch | HIGH / P1 | role ceilings, live Auth checks, claim revocation, stored branch validation; tests cover stale admin/worker conditions | Targeted source tests PASS; effective production state not verified |
| T-X1 | Stored/reflected XSS in dynamic content | Attacker controls public/editorial text or URL | HIGH / P1 | Public HTML-context escape/URL tests; media URL and iframe provider validation; no OS/dynamic-code primitives test | Targeted source tests PASS; no comprehensive DOM sink dataflow audit in this pass |
| T-A1 | Audit repudiation or client rewrite | Client alters logs or financial audit records | HIGH / P1 | Firestore default deny for direct audit writes; server handlers write actor and entity metadata | Fresh Rules 24/24 PASS; backend handler inventory remains incomplete |
| T-B1 | Offline cache leaks across accounts | Shared browser/device after logout | HIGH / P1 | Existing service-worker/offline acceptance covers queue persistence and session behavior | Cross-account cache isolation/logout cleanup not comprehensively verified in this pass; retain release check |

## Accepted/intentional exposure

- Public service/catalog and public object retrieval are required product behavior and limited by field projection / object-get rules in source.
- `health` is unauthenticated and returns readiness/API/revision metadata, not customer or financial data. This is an intentional low-risk observability surface; avoid adding configuration or secret values to its payload.
- The Meta webhook has no Firebase App Check because it is an external signed HTTP webhook; HMAC validation is the relevant source-level control.



## Security acceptance update — 2026-12-16

Fresh Rules execution passed 24/24 under the existing loopback demo configuration. Public Storage object retrieval is permitted while public prefix listing is denied. Prior test failures caused by default emulator config/ports were resolved by the project-specific config; they are retained as failed attempts, not counted as passes. Function inventory reconciles 133 source exports to 131 candidates plus two explicitly deferred AI exports. Individual source review now covers all 133 exports; runtime/effective production security remains NOT_VERIFIED for all 133. Effective production IAM/App Check and financial transition remain release blockers.



## Function review closure update — 2026-12-16

Static handler/dependency review now covers 133/133 exports, including the two deferred AI exports. This is not runtime verification: no production endpoints were called and effective deployed Auth/App Check/IAM remain unverified. No confirmed vulnerability was added by this review. Residual threats retained: public Cloud Run invocation and abuse controls; trigger service identity and retries; stale/disabled-account behavior in effective runtime; resource use from unbounded target-map iteration; external push/model dependencies; and financial transition/recovery across cached clients and pending offline operations. These are verification or residual-risk items, not proven exploits. Existing trust boundaries remain client → callable/App Check/Auth → live account/branch authorization → Admin SDK transaction, plus Firestore event/task/schedule → privileged background handler → notification/external provider.


## Targeted authentication/data closure update — 2026-12-16

Trust flow verified locally: synthetic staff token → callable → current Firebase Auth user and canonical `users/{uid}` profile → role/permission/branch guard → Firestore access. WhatsApp delivery remained disabled.

| Threat | Evidence | Current status |
|---|---|---|
| Stale role token changes WhatsApp consent | Prepatch mutation/history row; patched request 403 and unchanged state/history. | Confirmed prepatch; locally patched; production not verified. |
| Stale role reads POS offers/campaign options | Prepatch synthetic reads; patched requests 403. | Confirmed prepatch; patched; other shared-helper consumers source checked, not individually runtime-invoked. |
| Stale role invokes WhatsApp receipt | Prepatch reached disabled-delivery gate; patched request denied before data/settings/secret access. | Confirmed prepatch; patched; no external message sent. |
| Cross-branch receipt access | Talkha Cashier → Mashaya booking returned 403; unchanged booking, no operation/audit/external request. | Local PASS. |
| Wallet mutation by stale/unauthorized identity | Disabled, demoted, non-admin, anonymous and password-gated callers denied without mutation; authorized same-key replay was single-write. | Local PASS. |
| Monthly-target event recursion | Triggers watch `staff` or `revenueLedger`; helper creates deterministic `targetNotifications`. Focused retry/idempotency unit assertions pass. | Not reproduced; platform event retry remains NOT_VERIFIED. |
| OTP abuse and offline cached data after logout | Not exercised here. | NOT_VERIFIED. |

STRIDE: stale-role findings covered elevation of privilege and read/tamper boundaries; wallet and consent history covered tampering/repudiation; revoked-token and stale-branch checks addressed spoofing; rate/resource exhaustion was not load-tested. Four prepatch findings are locally patched, but deployment/effective production controls remain required.


## Final local closure update

- **T-AUTH-OTP:** Phone OTP entry point uses Firebase Auth, reCAPTCHA and a consent gate. The 60-second UI cooldown is client-only; provider quotas and production enumeration controls are unverified. No OTP SMS was sent. Residual risk remains NOT_VERIFIED.
- **T-SESSION-CACHE:** Staff offline sales are encrypted and UID-scoped in IndexedDB; sync checks current UID and preserves pending operations. Static source evidence only. A/B account switching and cache inspection are BLOCKED pending C: disk recovery.
- **T-BOOKING-ENUM:** Fresh local control compared foreign-existing and unknown booking IDs: both 404 NOT_FOUND, no payload; foreign cancel did not mutate. Prior FAILED_PRECONDITION raw result remains preserved, prior cause unknown; no current confirmed disclosure.
- **T-LOCAL-PREVIEW:** The no-Firebase preview path stores preview bookings in same-origin localStorage; this is a local/demo fallback condition, not evidence of production exposure. Confirm deployment configuration keeps Firebase enabled and preview fallback inactive.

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


## Offline runtime gate update ? 2026-12-16T19:25:26.550Z

Current worker offline draft/update/single-sync acceptance passed; see qa/final-offline-runtime-20261216/FINAL-OFFLINE-RUNTIME-ACCEPTANCE.md. Exact SW hash is 5B065B46CA66207ED81AF3E027BD2BB7577753E23C643EB8EA12B4AFD2098702 (version offline-7df4f096597925bc), not the old offline-b49d fingerprint. Account logout and Manager-to-Cashier isolation on the current worker passed after preserving raw runner assertion failures and reconciling cache-name assumptions. A fresh-profile pending restart test remained blocked because normal data-ready stayed false for 60 seconds; it created no operation and made no financial mutation. Thus offline security acceptance is PARTIAL, not PASS. Existing 14/14 ownership model tests and earlier browser restart evidence are carried with their scope/old worker limitations. No app patch or R2 change.
