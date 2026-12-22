# QA Environment Recovery — Phase 1

**Date:** 2026-12-07  
**Release status:** NO-GO. Environment recovery is complete; current notification and frontend regressions remain.

## Recovery results

| Area | Verified cause | Resolution and current evidence |
|---|---|---|
| Python test utility | Node resolved `python3` to `C:\Users\amrk7\AppData\Local\Microsoft\WindowsApps\python3.exe`; this Store alias fails with `spawnSync python3 EACCES`. Installed Python 3.13.3 at `C:\Users\amrk7\AppData\Local\Programs\Python\Python313\python.exe` works. | Ran the complete frontend suite with process-only `QA_PYTHON` and `PYTHON` pointing to the real interpreter. No test assertion or system PATH changed. |
| Firebase CLI | Firebase CLI 15.31.0 could not read `%USERPROFILE%\.config\configstore\firebase-tools.json`; `configstore/index.js:52` threw `EPERM` before CLI work began. This was local profile access, not an Emulator or application error. | `XDG_CONFIG_HOME` pointed to `qa/release-closure/firebase-cli-config-phase1`. `firebase --version` then returned 15.31.0. No login, credential copy, or credential deletion occurred. Remote CLI MOTD/config fetch was unavailable and non-fatal. |
| User ADC discovery | The first Functions Emulator attempt warned: “Application Default Credentials detected. Non-emulated services will access production using these credentials.” Execution was stopped before running the smoke test. | Firebase CLI `hasDefaultCredentials()` returned false with process-scoped `APPDATA` set to empty `qa/release-closure/isolated-appdata-phase1`. The subsequent run emitted no ADC warning. The value was scoped to the command process and restored at exit. |
| Emulator safety and smoke | Emulator configs bind only to `127.0.0.1`; smoke project was `demo-el-mezaen-qa`, bucket `demo-el-mezaen-qa.appspot.com`. | Auth synthetic account/sign-in, Firestore write/read, Storage write/read, and local `getCatalog` callable all passed. The smoke verified temporary user/document/object cleanup. Auth, Firestore, Functions, Storage, Hub, Eventarc and Tasks logged shutdown; all assigned ports were free afterward. The CLI wrapper remained open after shutdown and was interrupted only after confirming the services had stopped; its outer exit code is therefore unavailable, while the inner smoke printed success. No production endpoint, account, data, or notification was used. |

The callable Emulator logged `auth: MISSING` and `app: MISSING` verification metadata while reporting callable verification passed, as expected for this Emulator request. This is not evidence of production App Check enforcement; production App Check remains unverified.

## Source and package integrity

- The initial checkpoint `qa/release-closure/source-integrity-phase1.csv` contains 653 file hashes. All 653 matched before the Phase 1 QA/package-tool edits; no pre-existing file discrepancy was found.
- The two requested archives, `ELMEZAEN-FINAL-QA-RELEASE.zip` and `ELMEZAEN-FINAL-VERIFIED-RELEASE.zip`, were absent from both the workspace root and `D:\ELMEZAEN-QA`. Older archives remain untouched; no older archive was extracted over current source.
- `index.html` exists and is required by the Vite multi-page application; the packager omitted it.
- `functions/.env.example` exists and is a sanitized configuration template (`ENFORCE_APP_CHECK=true`, catalog warmup disabled by default, and a cache duration). It is not a secret-bearing env file; a narrowly scoped packager allowlist now includes it.
- `review-fixtures.js` exists and is read by `vite.ux-preview.config.mjs`; both were present, but the fixture had been omitted from packaging. The fixture contains synthetic preview values and no credentials; the packager now includes it.
- Browser/runtime tools exist under `qa/*.mjs`; `qa/local-review/measure-performance-4205.ps1` exists. The packager now includes these tools. Representative browser tool modules passed `node --check`; browser acceptance itself was not run.
- `RELEASE_DEPLOYMENT_INVENTORY.json` exists but identifies itself as an October 2026 inventory. It is stale operational metadata, not application source or a current deployment contract; it remains excluded pending a current, authorized metadata review.
- Historical Emulator summary JSON is included by the packager. Raw emulator logs and screenshots are present in the workspace but remain excluded by the privacy filter; their contents were not blanket-approved for redistribution. Phase 1 raw regression logs are also explicitly excluded by the packager.
- The packager changes were syntax-checked. No archive was generated in this phase.

## Current regression results

| Suite | Result |
|---|---:|
| Frontend `npm test` | 1,475 PASS / 35 FAIL / 2 SKIPPED (1,512 total) |
| Functions unit tests | 174 PASS / 0 FAIL / 0 SKIPPED |
| V6 Financial and Authorization Emulator | 51 PASS / 0 FAIL |
| Final Closure Emulator | 23 PASS / 0 FAIL |
| Offline POS replay/idempotency Emulator | 7 PASS / 0 FAIL |
| Payroll aggregation equivalence Emulator | 34 PASS / 0 FAIL |
| Staff self-attendance Emulator | 6 PASS / 0 FAIL |
| Worker notification/security Emulator | 20 PASS / 3 FAIL / 0 SKIPPED (23 total) |
| Firestore and Storage Rules Emulator | 23 PASS / 0 FAIL |

Emulator total: **164 PASS / 3 FAIL / 0 SKIPPED across 167 tests**. Current logs and summary are under `qa/release-closure/emulator-results/20261207-043534-*`.

### Notification failures requiring Phase 2 investigation

1. `tests/production-security.emulator.mjs:63` — `Booking push failure retries the durable existing notification`; retry assertion expected 2 sends, observed 1.
2. `tests/production-security.emulator.mjs:85` — `Partial multicast retries only failed recipients`; failure while reading an expected notification-status value (`undefined.length` at line 92).
3. `tests/production-security.emulator.mjs:170` — `Worker push failure after persisted paid POS order marks notification failed without changing finance`; injected `INJECTED_OUTAGE` propagated from `sendWorkerPush` through `deliverWorkerNotification` and `backgroundRetry`.

The other 20 notification/security cases passed, including authenticated worker acceptance, branch isolation, cancellation/reassignment, in-store paid/unpaid notification persistence, product-only non-notification, and role-change failure recovery. These three current failures are not CLI failures. No application or assertion change was made in Phase 1.

### Frontend failure classification

The previous 1,419 PASS / 91 FAIL / 2 SKIPPED result had 56 failures caused by the invalid `python3` alias; those tests now execute and pass with the installed Python interpreter. The current 35 failures group as follows; classification does not mean an assertion is false:

- **14 harness/import issues:** 3 data-URL fixtures cannot resolve relative imports; 5 inventory VM cases omit `syncUnifiedWorkspaceNavigation`; 5 page-guide tests attempt to assign Node's getter-only `Node.style`; 1 login mock lacks `requestStaffPasswordRecovery`.
- **5 historical source-contract assertions:** 2 exact FAQ/POS CSS baselines and 3 locked baseline checks for `src/admin.css`, `storage.rules`, and `createPosOrder`. These require review against the current approved contract; they are not waived.
- **16 current behavior/contract failures requiring targeted reproduction:** booking/header selection, cashier session retry, dashboard shift readiness/stale response, inventory loading resolution, operation/handover availability, booking shell/worker portal DOM, marketing/homepage assertions, and cashier POS offer/assignment/password/shift snapshot contracts. No cause was established for these in this environment-only phase.

All 35 names and assertion locations are retained in `qa/release-closure/phase1-frontend-regression.txt`. Test assertions were not edited to get a pass.

## Preview and browser readiness

- Existing preview `http://127.0.0.1:4205/` returned HTTP 200 and was not restarted.
- Served `firebase-config.js` reports project `demo-el-mezaen-local`, `__USE_EMULATORS__=true`, local Emulator hosts, and `SITE_URL=http://127.0.0.1:4205`; no production project/remote service endpoint was found in that served config.
- Representative browser tool scripts are present and syntactically valid. No browser login, synthetic account availability check, or browser acceptance workflow was executed. Browser acceptance remains **NOT EXECUTED**.
- The regression Emulator ports (Auth 9097, Firestore 8087/9167, Storage 9197, Hub 4414, Logging 4514) were preflighted by the existing runner. The separate callable smoke used Auth 9098, Functions 5201, Firestore 8088, Storage 9198, Hub 4411, Logging 4511, Eventarc 9301, and Tasks 9502. All were loopback-only and free after shutdown.

## Files changed in Phase 1

- Added `qa/phase1-emulator-smoke.mjs` — guarded synthetic service/callable smoke test.
- Modified `scripts/package-final-verified-release.ps1` — includes required MPA entry, sanitized env template, required UX fixture, QA tools, and performance script; excludes runtime config folders and raw Phase 1 logs.
- Updated `MASTER-BACKLOG.md` with verified environment status and current failures.
- Added this report and current test logs/hash evidence under `qa/release-closure/`.
- No application feature, security rule, financial code, dependency, lockfile, or production configuration was changed.

## Reproduction commands

Frontend suite (PowerShell):

```powershell
$oldQA = $env:QA_PYTHON
$oldPY = $env:PYTHON
$env:QA_PYTHON = 'C:\Users\amrk7\AppData\Local\Programs\Python\Python313\python.exe'
$env:PYTHON = $env:QA_PYTHON
try { npm test } finally { $env:QA_PYTHON = $oldQA; $env:PYTHON = $oldPY }
```

Isolated Functions/Auth/Firestore/Storage smoke (PowerShell):

```powershell
$old = @{}
$values = @{
  APPDATA = (Join-Path (Get-Location) 'qa/release-closure/isolated-appdata-phase1')
  XDG_CONFIG_HOME = (Join-Path (Get-Location) 'qa/release-closure/firebase-cli-config-phase1')
  GCLOUD_PROJECT = 'demo-el-mezaen-qa'
  GOOGLE_CLOUD_PROJECT = 'demo-el-mezaen-qa'
  FIREBASE_CONFIG = '{"projectId":"demo-el-mezaen-qa","storageBucket":"demo-el-mezaen-qa.appspot.com"}'
  GOOGLE_APPLICATION_CREDENTIALS = $null
  FIREBASE_TOKEN = $null
  GOOGLE_CLOUD_KEYFILE_JSON = $null
}
foreach ($key in $values.Keys) { $old[$key] = [Environment]::GetEnvironmentVariable($key,'Process'); [Environment]::SetEnvironmentVariable($key,$values[$key],'Process') }
try {
  firebase emulators:exec --config firebase.target-lock.qa.json --project demo-el-mezaen-qa --only auth,firestore,functions,storage 'node qa/phase1-emulator-smoke.mjs'
} finally { foreach ($key in $values.Keys) { [Environment]::SetEnvironmentVariable($key,$old[$key],'Process') } }
```

The existing seven-suite runner is `qa/release-closure/run-current-emulator-regressions.ps1`; run it with the same process-scoped `APPDATA` and `XDG_CONFIG_HOME` overrides. It checks port conflicts, uses only explicit demo projects/configurations, restores its environment variables, and collects every suite result.

## Phase 1 gate

**COMPLETE — test environment recovered and source/package omissions accounted for.** Current regressions are now separated from environment failures. Release recommendation remains **NO-GO** because notification retry has 3 Emulator failures, frontend regression has 35 failures, and browser acceptance and production compatibility remain unverified. Proceed to Phase 2 only under its separately defined scope; do not treat this report as release approval.
