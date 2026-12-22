# EL MEZAEN QA Acceptance Checklist

## Latest current-source closure — 2026-12-07

- [ ] Current attendance behavior: NOT EXECUTED (fixture corrected; Emulator CLI blocked).
- [ ] Current notification retry/security behavior: NOT EXECUTED (retry propagation patch; Emulator CLI blocked).
- [ ] `setUserRole` partial Auth failure: FAILED historically / unresolved P0.
- [ ] Full frontend suite: FAILED 1,419 PASS / 91 FAIL / 2 SKIPPED; many helper failures show `python3 EACCES`; focused corrected account fixture: 4/4 PASS; full suite not rerun.
- [x] Build: PASS.
- [x] `verify:build`: PASS.
- [x] Link audit: PASS, 19 HTML routes / 693 local links and assets.
- [ ] Complete current browser acceptance for all roles/branches/breakpoints: NOT EXECUTED.
- [ ] Current-source full Emulator suite: BLOCKED before suite startup by Firebase CLI `configstore` EPERM.
- [ ] Production compatibility, App Check, current deployed inventory and rollback metadata: NOT EXECUTED / owner-authorized read-only inspection required.

Do not convert historical evidence in the sections below into current acceptance. Release remains NO-GO; see `FINAL-QA-REPORT.md`.

Use synthetic Emulator accounts only. Mark current cases PASS only with current executable/browser evidence. Historical PASS is labeled historical; do not use it to imply current acceptance.

## Environment
- [ ] Project `demo-el-mezaen-local`; Emulator mode true; Firebase endpoints loopback.
- [ ] Auth, Firestore, Functions and Storage health; preview 4205 serves current `dist`.
- [ ] No production credentials, customer data, database export or live endpoint in test run.
- [ ] Record role, branch, viewport/theme, synthetic fixture IDs, result and evidence.

## Roles
| Role | Checks | Current status |
|---|---|---|
| Admin | All authorized workspaces, accounts/permissions, branches, activity, financial and content operations | NOT EXECUTED as full workflow; historical navigation 13 workspaces |
| Manager | Branch scope, bookings/team/financial access, admin-only denials | NOT EXECUTED full workflow; historical navigation 11 workspaces |
| Cashier | POS/current-day shift/collection/permitted reports; unauthorized branch/admin denials | NOT EXECUTED full workflow; historical navigation 6 workspaces |
| Media | Authorized content/campaign functions; financial/admin denial | NOT EXECUTED full workflow; historical navigation 5 workspaces |
| Worker | Own appointments/tasks/attendance/earnings/notifications; cross-worker/branch denial | NOT EXECUTED in latest role browser sweep |
| Customer | Own account/wallet/bookings/history; cross-customer denial | NOT EXECUTED in latest role browser sweep |

## Workspaces (each authorized role)
For every workspace, check route/tab access, direct legacy URL, reload/back/forward, filters/search/pagination, dialog, save/cancel, loading/error/retry, permissions, branch context, and no inactive-tab loads.
| Workspace | Existing route scope | Status |
|---|---|---|
| Dashboard | `dashboard`, KPIs, shift and target readiness | NOT EXECUTED current complete acceptance |
| Transactions | `pos`, locked filters/pagination/actions and financial semantics | NOT EXECUTED current browser acceptance |
| Bookings | `bookings`, `calendar`, today action, scan/CSV, row actions, assignment, notifications | PARTIAL: 48 focused tests PASS; latest browser dialog NOT EXECUTED |
| Customers | `customers`, `rewards`, profile/visits/wallet/consent | NOT EXECUTED current acceptance |
| Team Management | staff, attendance, tasks, targets, requests, availability, branch ops, worker account | NOT EXECUTED complete role acceptance |
| Financial Management | cash, shift lifecycle, expenses, daily closing | NOT EXECUTED current integrated browser run |
| Payroll | payroll, advances, commissions, outstanding payments/requests | NOT EXECUTED browser; latest recorded aggregation Emulator suite PASS |
| Catalog | services/categories, packages, offers, coupons | NOT EXECUTED browser; catalog 19+1 is historical |
| Inventory | products, drinks, stock, shortages, movements | NOT EXECUTED current browser acceptance |
| Reports | revenue/performance/financial reports and date/branch scope | NOT EXECUTED |
| Marketing | campaigns, communications, assistant permissions | NOT EXECUTED |
| Website Management | media upload/validation/preview/publish/content | NOT EXECUTED current browser acceptance |
| Settings | system/personal settings, accounts/permissions, activity, schedule | NOT EXECUTED current complete acceptance |

## Critical workflows
| Workflow | Required evidence | Latest state |
|---|---|---|
| Customer registration/OTP/account | Auth Emulator OTP, ownership, account switching/logout | NOT EXECUTED current integrated run |
| Public booking | 4 stages, availability, branch/worker/date/time, validation, cancel/modify | NOT EXECUTED current integrated run |
| Assignment dialog | success/failure retry, scoped availability, responsive row/dialog, no duplicate loading | Focused mock tests PASS; browser and Emulator NOT EXECUTED |
| Notifications | booking and POS sources; multi-worker state; receipt vs FCM; accept auth; retry/reassignment/cancel | FAIL latest recorded notification Emulator suite (two missing expected rejections) |
| POS paid/unpaid | current Cairo shift, price/discount, ledger/stock/target, idempotency | V6 suite PASS latest recorded batch; current browser NOT EXECUTED |
| Preview/finalization | cash/unpaid preview has no writes; final revalidates shift/price | Historical V6 coverage PASS; current full run pending |
| Deferred collection/refund | idempotent collection, refund/reversal, correct shift/audit | Latest Final Closure/V6 PASS; current browser NOT EXECUTED |
| Shift open/close | ownership/handover, reconciliation, midnight, duplicates, failed retry | Historical emulator coverage; owner-reported reliability defect OPEN |
| Expenses/daily close | create/update/delete guards, closed period, ledger | Latest Final Closure PASS; current manual acceptance NOT EXECUTED |
| Inventory | sale/purchase/reversal, stock and ledger, branch isolation | NOT EXECUTED current integrated run |
| Attendance | policy, active staff, roles/branch, worker linkage | FAIL latest recorded staff-self-attendance suite (`requireLiveStaff` permission-denied paths) |
| Payroll/commissions | aggregation equivalence, formulas, advances, persistence | Latest recorded payroll equivalence suite PASS; browser NOT EXECUTED |
| Offline | authorized restore/expiry/logout/switch, shift guard, replay idempotency | Offline POS 7/7 PASS latest recorded batch; full browser transitions NOT EXECUTED |
| Firestore/Storage | rules isolation, upload limits/ownership | Rules suite PASS latest recorded batch; upload UI NOT EXECUTED |

## Responsive/accessibility/performance
- [ ] At 390/768/1440, light/dark: no clipped primary actions or unjustified horizontal overflow.
- [ ] RTL and long Arabic/phone values; keyboard order/focus; dialog Escape/restore focus.
- [ ] Assignment controls stay outside table row; failure is retryable; success reflects server response.
- [ ] Scan/CSV labels/tooltips/contrast and export branch/role scope.
- [ ] Transactions, POS drawer, sidebar, header, workspace mapping remain unchanged.
- [ ] Measure cold/warm click-visible and data-ready separately; callable counts are not Firestore read counts.
- [ ] Errors/retry complete loading states; no misleading zeros or stale financial/authorization data.

## Production gates
- [ ] Owner-approved read-only deployed Functions/rules metadata and contract comparison.
- [ ] Existing staff compatibility, App Check, secrets by name, mixed-version/offline transition.
- [ ] Financial reconciliation, rollback revisions, owner visual acceptance.
- [ ] Separate deployment authorization and post-deploy smoke plan.

Current production decision: **NO-GO**.

## Phase 3 environment and targeted regression checkpoint (2026-12-07)

- Local-only service routing: PASS — preview config is `demo-el-mezaen-local`, Emulator mode true, SITE_URL 4205; Hub 4409 reports Auth/Firestore/Functions/Storage on loopback.
- Synthetic account login: NOT EXECUTED — browser helper unavailable; Auth Emulator account listing probe returned HTTP 405 and did not establish account availability.
- POS/inventory/lazy booking focused tests: 78 PASS / 0 FAIL / 2 SKIPPED; see `PHASE-3-REPORT.md`.
- Booking/calendar/assignment/invoice DOM focused tests: 64/64 PASS using process-scoped verified Python 3.13.
- Rendered-browser workflows, screenshots, responsive/theme visual checks, invoice time-to-usable, and current backend latency: NOT EXECUTED.
- Public catalog callable smoke: PASS (loopback Functions, 2 branches / 81 services); role sign-in and user workflows remain NOT EXECUTED.

## Phase 4 acceptance update — 2026-12-08 (latest)

Current consolidated matrix: **70 records** — **19 PASS current**, **22 PASS carried-forward**, **0 FAIL**, **0 BLOCKED**, **29 NOT EXECUTED**. Each case has a role, branch, scenario, expectation, actual result, status and evidence in `QA-ACCEPTANCE-MATRIX-PHASE4.md`; older historical rows above remain preserved and are not silently rewritten.

### Current execution

- Emulator-only browser preview: `demo-el-mezaen-local`, `http://127.0.0.1:4205`, external origins blocked, zero page errors for completed workflows.
- Public booking created and confirmed through the real UI for Talkha and Mashaya; each returned a non-preview confirmation and 55 appointment slots were available per branch.
- Customer OTP, own-booking lookup and cancellation passed for both synthetic branch customers after the Auth-session restoration fix.
- Unsigned visitor lookup remains fail-closed and makes no protected callable request.
- Latest frontend: 1,514 PASS / 5 protected historical FAIL / 2 SKIPPED. Build, `verify:build`, link audit and focused customer-account test pass. Full frontend log: `qa/local-review/phase4-final-acceptance-20261208/frontend-full-after-auth-session-fix.log`.
- Functions 176/176 and Emulator regression 168/168 are carried forward from unchanged backend source.

### Still open

Full action-level role/workspace coverage; pending offline queue ownership after account/branch switch; signed-out/expired/disabled/reassigned user recovery; unpaid/product/refund/discount/double-submit POS workflows; full repeated spinner matrix; booking reschedule/conflict and browser worker notification/acceptance; 360/768/1024 complete visual acceptance; five protected historical assertions and two skipped tests. Browser-process restart fail-closed and queue persistence are now verified. Release stays **NO-GO**.


### Phase 4 incremental execution — 2026-12-08

- Current PASS: P4-OFF-06, P4-OFF-07, P4-POS-01, P4-POS-02, P4-POS-03. Evidence is recorded per case in the existing matrix.
- NOT EXECUTED remains for P4-OFF-08..10 (only partial subcases ran), P4-POS-04..09, P4-BOOK-12..14, P4-UI-05..08, and P4-WS-01..13.
- Current total: 70 cases; 19 current PASS, 22 carried-forward PASS, 29 NOT EXECUTED, 0 FAIL, 0 BLOCKED. No unexecuted action-level cases were counted as PASS.


## Remaining-case execution — 2026-12-08

Updated the existing 70-case matrix in place. UI-05 (360px), UI-06 (768px), and UI-07 (1024px) passed for representative public homepage, Admin dashboard, and Talkha Worker home surfaces with no document/body horizontal overflow. Offline pending queue was isolated from an alternate Mashaya cashier while the row remained pending; synchronization under the returning Talkha owner did not finish within 60s, so OFF-08/09 are still incomplete. OFF-10 still lacks pending signed-out, expired, disabled, and reassigned cases. All 13 Admin workspace default routes loaded and reported visible controls, but their full action/persistence/permission cases remain NOT EXECUTED. BOOK-12 race probe produced one synthetic Mashaya pending booking, but did not capture the second submission response; it is not counted as accepted.

Current total 70: 22 current PASS, 22 carried PASS, 26 NOT EXECUTED, 0 FAIL/BLOCKED.

Worker responsive evidence was re-executed with a real authenticated data-ready condition; the prior screenshot that showed the login loader is retained as an unsuccessful probe and is not used as PASS evidence. See qa/local-review/phase4-remaining-29-20261208/worker-responsive-verified.json.
## Final Delivery Sprint checkpoint — 2026-12-08

Acceptance remains **47 PASS / 2 BLOCKED / 21 NOT EXECUTED**. No browser acceptance row was promoted from unit or Emulator evidence. Positive POS discount reason and audit passed backend V6 verification; the browser UI control remains blocked by the local review harness. The exact per-case statuses remain in `QA-ACCEPTANCE-MATRIX-PHASE4.md`.

## Targeted closure evidence — 2026-12-08

Supplemental current browser checks (not a replacement for full matrix cases):

- Public booking dialog at 360/390/1440: progress text fit, zero Stage 1 branch controls, no document horizontal overflow, active heading retained programmatic focus without UA outline. Screenshots: `qa/local-review/final-targeted-fixes-20261208/built-booking-*-after*.png`.
- Talkha/Mashaya branch pages at 390/1440: branch identity visible above the fold, document width equals viewport, functional home chevron retained, 90 service/package cards and 3 synthetic workers after skeleton completion. Screenshots and raw measurements in the same evidence folder.
- Discount POS UI: BLOCKED after authenticated synthetic Cashier login because the only current Talkha shift was owned by another synthetic employee. No policy/security bypass or shift closure used. Evidence: `discount-ui-check.json` and `discount-ui-blocker.png`.
- P4-POS-08 is now explicitly BLOCKED because the current-day shift fixture belongs to another synthetic employee; no full case passes were added. Matrix: 47 PASS, 3 BLOCKED, 20 NOT EXECUTED, 0 FAIL. Frontend regression is current at 1524 PASS / 5 protected FAIL / 2 SKIPPED; build, verify:build, and link audit passed.
