# Final Security Audit â€” EL MEZAEN

## Executive decision

**Local security acceptance: PARTIAL / BLOCKED. Production security readiness: NOT_VERIFIED. Release: NO-GO.** No confirmed application security vulnerability was established during this bounded review. This is not a claim that the application is vulnerability-free: the fresh Firestore/Storage emulator suite now passes 24/24 on the verified project-specific loopback configuration. The source review now covers 133/133 exports; effective runtime security remains unverified for all 133.

## Scope and integrity

Reviewed candidate application source at `qa/release-candidate-working-20261213`, run-04 checkpoint, existing security tests and prior verified evidence. The approved application change remains `src/admin.js`; Functions code, Firestore Rules, Storage Rules and lockfiles are unchanged. This continuation added only a Rules test assertion at `tests/firebase-rules.emulator.mjs` (baseline SHA256 `75ebc389...aaf44`, current `714F0E2901CA63BF15432804713D3BD08B82F108212FE610FC3B9DFF5526332B). The earlier 778/778 candidate manifest predates this test-only edit; no fresh full manifest was generated. R2 remains unchanged at SHA256 `FCFCD98535FC8C201BEB0FACB45B3545672D90D972FB86DEE174CB449D301275`.

Fresh tests: 21/21 targeted static/source security tests passed; the configured Firestore/Storage Rules suite passed 24/24. The first Rules invocation (default Firebase config) failed before tests with exit 126. Re-running with the existing `firebase.delivery-gates.qa.json` and `demo-el-mezaen-rules` completed 24/24 tests with exit 0. This verified that the earlier issue was configuration/port selection; no host intervention or production access occurred. Historical evidence remains historical: Functions 178/178, emulator 222/222, Storage 27/27, financial 37/37, role/branch and Media cases are carried forward, not rerun.

## Verified properties

- Firestore client Rules are default deny. Only signed-in self-profile `get` is allowed; user list and all other direct document access/writes are denied. Admin SDK bypasses Rules, so Function guards are a separate boundary.
- Storage source preserves public `get` without public `list`, default deny, private-path denial, scoped media permissions, canonical account/branch/worker checks, MIME and size validation. Overlapping grants are OR-combined; reviewed broad admin media grants are intentional and scoped exceptions for offers/content remain.
- Source App Check settings are fail-closed outside the Emulator: explicit non-true `ENFORCE_APP_CHECK` aborts initialization; shared callable options default to enforce outside Emulator. This is candidate-source evidence only and does not establish the active production runtime setting.
- Staff-sensitive operations use live Auth/profile/claim/disabled/revocation checks; branch/resource access is validated server-side. Customer callable identity verifies the phone token against the live Auth record. Booking has layered IP/phone rate limits; POS finalize has a per-UID rate limit.
- POS aliases share a handler and idempotency guard; offline sync requires Offline POS V1 and delegates to that handler. Pricing/stock are server-derived and transactions write invoice/ledger/cash/stock/audit effects. Existing financial evidence is consistent with this contract.
- Webhook source checks method, size and signature before mutation. Security tests cover unsigned/malformed webhook paths.
- Dynamic public content has targeted HTML escaping and URL/provider validation tests; tests also check for command/dynamic-code execution primitives.

## Confirmed vulnerabilities

None confirmed by the evidence executed in this pass. The vulnerability register records unresolved control questions as NOT_VERIFIED / residual risks, not as proven exploits.

## Blocking evidence gaps

1. **Function handler coverage:** 133 source exports are reconciled to 131 candidate functions plus two deferred AI exports. Individual source review is complete for all 133; runtime security verification is 0/133 and remains unverified for the approved deployment cohort.
2. **Current Rules runtime:** closed locally by the fresh 24/24 configured Emulator run; prior 222/222 and 27/27 remain historical carried evidence.
3. **Effective production App Check/Auth/IAM:** source configuration cannot prove deployed handler options, Cloud Run invoker policy, inherited policy, alternate URLs or callable enforcement.
4. **Public invocation and abuse controls:** previous owner-provided production evidence found `allUsers` invoker on 17/18 inspected Cloud Run services. Handler authentication/App Check and effective IAM must be verified together; source alone does not close the exposure/cost risk.
5. **Financial transition and recovery:** no continuous enforceable write barrier, final function deployment cohort or compatible recovery artifact has been proven. Pending offline operation identities must be preserved.
6. **Dependency advisories and project cost controls:** no current advisory scan or project-scoped EL MEZAEN budget alert verification was performed. Existing academy budgets must remain untouched.

## Required owner actions

- No additional local Rules action is needed; retain the 24/24 final run log.
- Obtain read-only evidence of effective production callable App Check enforcement, Cloud Run Invoker checking/policies, runtime identities, and active revision traffic for the approved deployment cohort. Do not test by invoking financial endpoints.
- Approve the exact function allowlist and a continuous financial maintenance/transition barrier with rollback/roll-forward checks before any deployment.
- Establish a compatible backend recovery artifact and verify record/offline queue compatibility.
- Review dependency advisory status and project-scoped cost alert coverage; no changes are implied by this report.

No application code or Rules patch was made in this continuation. One test-only Rules assertion was added. No build or broad regression was repeated because application source did not change; the candidate-wide source manifest needs refreshing before any freeze. The prior final build/verify/link results remain valid for the exact source snapshot. See `PRODUCTION-LAUNCH-CHECKLIST.md` for gate statuses and objective closure criteria.


## Update — 2026-12-16 security acceptance continuation

- Inventory reconciliation: source has 133 exports; `FUNCTIONS-DEPLOY-CANDIDATE.json` lists 131. The two excluded exports are exactly `customerAiAgent` and `adminBusinessAssistant`, both explicitly deferred. No missing, extra or duplicate function names were found. Trigger counts: 121 callable, 2 HTTP, 3 scheduled, 1 task-dispatched, 6 Firestore triggers.
- Rules runtime: fresh Firestore/Storage Emulator suite **24/24 PASS**, exit 0, project `demo-el-mezaen-rules`, using the existing `firebase.delivery-gates.qa.json` loopback config. The added assertion proves anonymous public object get is allowed and listing the public prefix is denied. See `firestore-storage-rules-emulator-final.log`.
- The earlier bind/probe failure came from using default emulator configuration/ports. Reusing the verified project-specific configuration resolved it; no process termination, firewall change, duplicate emulator or host intervention was needed.
- Prior checkpoint scope: six focused reviews and 127 pending reviews. Superseded by this update: all 133 have individual source review records; runtime verification remains **NOT_VERIFIED**.
- Local static/source suite remains 21/21 PASS (prior fresh result). No application or Rules source was changed in this continuation; only the candidate Rules test gained the public-list negative assertion. R2 was not modified. No production request was made.
- Current decision: local Rules gate PASS; overall Local Security Acceptance remains PARTIAL/BLOCKED; Production remains NO-GO because handler review, effective production App Check/IAM and financial transition/recovery gates remain unresolved.





## Function-review closure update — 2026-12-16

**Source review complete: 133/133 exports. Runtime verification: 0/133 in this continuation.** This update supersedes earlier progress text stating that 127 or 11 source reviews remained. Per-export records are in `FUNCTION-SECURITY-MATRIX.json`; the two deferred AI exports were reviewed statically but remain excluded from deployment. Static review does not prove the deployed source, effective App Check/IAM, caller identity at runtime, or production behavior.

No application vulnerability was confirmed by this source-review pass, and no application code was changed. Source observations needing separate verification are not classified as vulnerabilities: `checkWorkerTargetsOnAssignment` iterates the `monthlyTargets` object without an explicit entry cap; `submitBranchWorkRequest`, target-notice readers and some notifications have no per-handler rate limiter observed; external push/model delivery and effective trigger identity were not runtime exercised. The new review did not run emulator tests because it found no confirmed defect requiring runtime reproduction or patch verification. Existing 21/21 static security and 24/24 Rules emulator results remain evidence from their recorded runs, not fresh tests in this continuation.

Current source-review counts: **133 reviewed; 0 runtime-verified; 0 source-review partial; 0 confirmed vulnerable; 0 source-review NOT_VERIFIED; 0 N/A.** Runtime configuration remains unverified for all 133. Production launch remains **NO-GO** because financial transition/recovery, effective deployed App Check/IAM, and forward provenance gates remain open.

Timestamp note: the prior per-row review timestamps were not retained during matrix normalization; earlier group evidence remains the basis for those reviews. No prior review time is represented as newly executed. Group 13 carries the current review timestamp (2026-12-16T03:00:19Z).


## Targeted authentication/data closure — 2026-12-16

This update supersedes the earlier statement that no vulnerability was confirmed in the continuation. Four stale-claim authorization bypasses were reproduced against the prepatch local candidate and fixed with existing live-account guards:

- `updateWhatsappConsent`: stale demoted Admin changed synthetic consent and wrote one history row; patched `requireLiveAdmin` denied with 403 and no mutation.
- `sendWhatsappReceipt`: stale demoted Cashier reached the disabled-delivery gate; patched `requireLiveStaff` denied before booking/settings/secrets. Delivery remained disabled; no external request occurred.
- `getPosOffers`: stale demoted Admin read one synthetic offer; patched live guard denied before query. Wrong-branch access also returned 403.
- `getWhatsappCampaignOptions`: stale demoted Admin received options; patched shared `requireMarketingGrant` live guard denied before settings/offer reads.

`adjustCustomerWallet` already had equivalent live-account enforcement (live staff then Admin role). Disabled/demoted/non-admin/anonymous/password-gated requests made no financial or successful-audit changes. Authorized adjustment and same-key replay produced exactly one wallet transaction and audit.

Postpatch checks: 11/11 scenario assertions after separate raw-label reconciliation; WhatsApp branch denial 1/1; revoked-session/stale-branch checks 2/2; focused unit tests 54/54. Raw results remain preserved under `targeted-auth-data-closure/`.

All four findings are patched in the local candidate, not proven deployed. Effective production Auth/App Check/IAM and source-to-active-revision linkage remain unverified. Monthly-target recursion was not reproduced; actual event delivery remains unverified. OTP provider abuse and logout/offline-cache isolation were not tested. Production release remains **NO-GO**.


## Final local security closure update

The bounded 2026-12-16 continuation verified synthetic profile ownership and booking existence nondisclosure from the saved loopback Emulator result. The earlier raw FAILED_PRECONDITION runner output remains preserved; a fresh consistent fixture returned matching 404 NOT_FOUND for foreign-existing and unknown booking codes, with no data or mutation. Root cause of the earlier mismatch is unknown. OTP source uses Firebase phone OTP, reCAPTCHA, consent and an in-memory 60-second client cooldown; provider quotas and deployed enumeration behavior were not tested. Logout/offline account switching was not runtime-tested because available C: space measured 4.67 GiB, below the 5 GiB floor. Local security acceptance remains PARTIAL; production remains NOT_VERIFIED / NO-GO. See targeted-auth-data-closure/FINAL-LOCAL-SECURITY-CLOSURE.md.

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
