# Final Responsive Acceptance and Candidate Verification

Date: 2026-12-16. Candidate: `qa/release-candidate-working-20261213`. No production access, R3 creation, push, or deploy occurred.

## Responsive evidence

The run tested 14 public routes at 320, 360, 390, 768 and 1024 px (70 viewport observations), five staff role shells at the same widths (25), and two branch pages at the same widths (10). Completed layout observations reported RTL and no document-level horizontal overflow. No external requests or browser page errors were recorded in the completed runs.

Actual responsive interactions included staff navigation drawer/profile navigation, public navigation open/close, customer booking dialog guard and profile/booking navigation, POS required-field validation, Admin editor validation/cancel, transactions pagination using 26 temporary synthetic rows (25 → 1 → first page, then fixture cleanup verified), and catalog category scrolling/filter selection. The responsive interaction evidence is in the run-04 JSON files listed below.

**Coverage limit:** the 57-action matrix's `mobile-action-completeness` item explicitly requires every unique actionable control to be mapped and exercised at mobile/tablet widths. These runs verify representative required control categories, but do not prove that exhaustive action-by-action condition. That matrix item remains BLOCKED; no responsive application defect was confirmed and no responsive source patch was made. The aggregate matrix remains 51 PASS / 0 FAIL / 2 BLOCKED / 0 NOT_TESTED / 4 NOT_APPLICABLE. The second BLOCKED item is optional real campaign delivery, excluded by the no-external-notifications constraint.

## Source patch and encoding

No application source was changed in run-04. The existing candidate-only offer-duration correction remains the only source difference from the preceding source manifest: `qa/release-candidate-working-20261213/src/admin.js`, SHA256 `09D340D3B5AA9FD9CD807AA5646144C83C7D48DDF02B61EEB7643F8023DEE833`. UTF-8 strict decode/byte round-trip passed, with no replacement character. The targeted related test command reported 64/64 PASS in the existing run-03 evidence; successful wallet, financial, browser and emulator evidence remains carried forward, not rerun here.

## Build and regression

- Final manifest-enabled production build: `npm run build:manifest` — PASS (run-04 execution; 622 modules; 7.84 s). Existing Vite warning remains for `index.esm-BYFiinJN.js` at 566.96 kB.
- `node scripts/verify-build.mjs` — PASS.
- `node scripts/verify-client-secrets.mjs` — PASS.
- `node scripts/link-audit.mjs` — PASS, 19 pages / 697 references.
- Frontend regression: `npm test` with `QA_PYTHON` and `PYTHON` set to the installed Python 3.13 executable and `ADMIN_LAZY_BUILD=dist`: 1539 PASS / 5 FAIL / 1 SKIPPED (1545 total), exit 1. The five original historical fingerprint failures remain unchanged: two FAQ CSS contracts, `src/admin.css` baseline fingerprint, Storage Rules baseline fingerprint, and `createPosOrder` historical fingerprint. The skipped comparison remains `INVENTORY_ADMIN_BASELINE` because its original baseline is absent. No test expectations were changed.

## Manifests and frozen archive

Refreshed evidence-only manifests were generated after the final build: source 778 entries, dist 224 entries, combined source+dist candidate payload 1002 entries. Every recorded file hash and byte count revalidated successfully. No release ZIP was created. Frozen R2 SHA256 is still `FCFCD98535FC8C201BEB0FACB45B3545672D90D972FB86DEE174CB449D301275`.

## Decision

**Local candidate readiness: NOT READY for final local acceptance freeze.** Build, build verification, link audit, and manifest integrity passed, but the mandatory exhaustive responsive-control matrix item remains BLOCKED and the frontend suite retains five historical FAILs plus one SKIPPED result. Historical outcomes are preserved. R3 remains ungenerated.

**Production: NO-GO.** Existing production transition safety, exact deployment cohort, effective App Check, forward provenance, and compatible backend recovery gates remain unresolved.

## Evidence

- Responsive public routes: `qa/final-e2e-20261215/release-gate-closure-20261215/run-04/responsive-acceptance.json`
- Staff roles: `.../responsive-roles.json`
- Responsive interactions: `.../responsive-critical-controls.json`, `.../responsive-core-controls.json`, `.../customer-responsive.json`, `.../transactions-pagination-responsive.json`, `.../service-filter-final.json`
- Branch routes: `.../branch-pages-responsive.json`
- Regression log and summary: `.../frontend-regression-final.log`, `.../FINAL-FRONTEND-REGRESSION-SUMMARY.json`
- Build verification records: `.../FINAL-TARGETED-VERIFICATION.json` and `.../verify-build.final.log`, `.../link-audit.final.log`
- Manifest verification: `.../FINAL-MANIFEST-VERIFICATION.json`; manifests: `.../FINAL-SOURCE-MANIFEST-UPDATE.json`, `.../FINAL-DIST-MANIFEST-UPDATE.json`, `.../FINAL-CANDIDATE-PACKAGE-MANIFEST.json`
- Updated action matrix: `qa/final-e2e-20261215/release-gate-closure-20261215/run-02/FINAL-FUNCTIONAL-ACCEPTANCE-MATRIX.json`
