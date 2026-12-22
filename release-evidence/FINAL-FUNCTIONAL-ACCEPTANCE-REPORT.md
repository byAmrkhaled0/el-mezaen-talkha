# Final Functional Acceptance Report — 2026-12-16

## Decision

**LOCAL FUNCTIONAL ACCEPTANCE: BLOCKED.** The deduplicated 57-action matrix has 51 PASS, 0 FAIL, 2 BLOCKED, 0 NOT_TESTED, and 4 NOT_APPLICABLE. The mandatory mobile/tablet comprehensive-action group remains blocked; representative layout and drawer interactions passed. This is a local acceptance decision only and does not change production release gates.

## Nine mandatory groups

| Group | Result | Evidence and outcome |
|---|---|---|
| New customer OTP registration/profile completion | PASS | `run-03/customer-first-time-registration.attempt03.evidence.json`; synthetic OTP and profile flow completed. |
| Booking with saved preferred worker | PASS (reconciled) | `run-03/favorite-worker-confirmed-booking-attempt05.evidence.json` and read-only `run-03/favorite-worker-booking-postcheck-attempt03.json`: one pending Mashaya booking `MZ-MS-20261216-D8EC51`, 2026-12-17 09:00, service `beard-001`, saved worker `local-mashaya-staff-1`, matching synthetic customer, four appointment locks, one activity audit. No revenue/cash movement is correct for an unpaid pending booking. Raw runner timeout and separate UI-history timeout remain preserved; emulator reconciliation confirms the actual UI submission persisted. |
| Transactions pagination (>25 records) | PASS | `run-03/transactions-pagination.attempt02.evidence.json`. |
| Remaining supported report exports | PASS | `run-03/nonpayroll-report-exports.evidence.json` and `run-03/payroll-report-export.evidence.json`; CSV parsed as 8 columns and 3 rows; synthetic payroll record count unchanged. |
| Inventory adjustment, stock and audit | PASS | `run-03/inventory-adjustment.attempt03.evidence.json`; quantity 10→15 with audit evidence. |
| Employee create/role/branch/password/deactivation | PASS | `run-03/admin-account-lifecycle.evidence.json`, continuation and permissions/status evidence; synthetic account was then securely deleted. Raw runner waits remain preserved. |
| Authorized administrative deletion and audit | PASS | `run-03/admin-secure-delete.evidence.json`; synthetic user and Auth identity absent after deletion with one secure-delete audit. |
| Remaining unique mobile/tablet interactions | BLOCKED | `run-03/mobile-tablet-actions.evidence.json` plus attempts 03/05. Drawer open/close at 390×844 and 768×1024 passed without overflow/page errors; comprehensive remaining unique action coverage was not established. |
| CRUD for services/products/packages/offers/coupons | PASS | `run-03/catalog-crud-completion.evidence.json`; 20 create/edit/deactivate/delete actions passed with one deletion audit per synthetic record. |

## Additional optional scenarios

- Administrative customer record CRUD: **NOT_APPLICABLE**. Actual Admin interface is read-only for customers and exposes no edit/delete/upsert controls; generic Admin backend does not provide customer CRUD. Evidence: `run-03/admin-customer-public-contact-scope-attempt02.evidence.json`.
- Public review/contact submission with external delivery disabled: **NOT_APPLICABLE**. Public reviews are rendered as published content; no submission form exists. Contact controls are external `tel`/WhatsApp links, and external delivery was not invoked. Same scope evidence.

## Defect and changes

One confirmed candidate defect was fixed in `qa/release-candidate-working-20261213/src/admin.js`: optional offer duration had an inappropriate minimum, preventing valid editing of existing offers with duration 0. The minimum is now zero for optional duration while required duration validation remains. Targeted regression: `node --check src/admin.js` and `node --test tests/admin-interior-redesign.test.mjs tests/collection-page-navigation.test.mjs` — 64 PASS, 0 FAIL, 0 SKIPPED. Patch evidence: `run-03/offer-duration-fix-regression.evidence.json`. No other application files were changed in this acceptance run.

## Matrix totals and limitations

- 57 deduplicated actions: 51 PASS, 0 FAIL, 2 BLOCKED, 0 NOT_TESTED, 4 NOT_APPLICABLE.
- The second BLOCKED row is external campaign delivery, intentionally not exercised because real external notifications/messages are prohibited; it is optional and does not block local functional acceptance by itself.
- Mobile/tablet breadth is the mandatory blocker. Do not infer every action works at those breakpoints from representative drawer checks.
- Existing historical regression failures/skips and owner-approved exceptions remain unchanged.
- This run did not rebuild or regenerate manifests. Candidate `src/admin.js` changed, so dist/source manifests are stale and a final candidate build/regression cycle is required before freeze.
- Frozen R2 remains untouched; expected SHA256 is `fcfcd98535fc8c201beb0facb45b3545672d90d972fb86dee174cb449d301275` (verify before future packaging).

## Evidence

Primary matrix: `run-02/FINAL-FUNCTIONAL-ACCEPTANCE-MATRIX.json`.
Checkpoint: `run-02/FINAL-FUNCTIONAL-ACCEPTANCE-CHECKPOINT.json`.
New preferred-worker booking reconciliation: `run-03/favorite-worker-booking-postcheck-attempt03.json`.
