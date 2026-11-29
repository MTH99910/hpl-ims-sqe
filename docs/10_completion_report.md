# Test completion report

**Scope:** Requisition module of HPL IMS @ `549113c` — WF1 (HOD approval) and WF2 (Admin issue), as defined in `docs/01_test_basis.md`.
**Status of this report:** 28 Nov 2026 — after the fix PRs #15 (F13) and #16 (F3+F4) were merged (`main` @ `afd3622`). Updated 29 Nov with Member 2's a11y PR (branch `fix/a11y-hod-approval-screen`, fixes F20 #13), which closes the last ⟳ rows. Updated 29 Nov (evening) with Member 3's PR #29 (use cases UC-05/UC-06, accessibility of their two key screens, defect F22 #28).

## 1. What was tested — and what was not
| Level / activity | Tested | Result |
|---|---|---|
| Unit (white-box) | 237 cases; models, forms, all requisition views, in-scope endpoint functions | 232 pass, 5 expected-fail (open defects) — 227 / 10 before the fix PRs; 100 % feasible statement + branch coverage |
| MCC / MC-DC | BR-2 `is_pending_action` (8 rows + 1 infeasible), BR-1 stock check, reason rule (8 rows), HOD queryset | all rows executed; MC/DC pairs identified for every condition |
| Mutation | 267 business-rule mutants (268 after the F13 fix), 3 custom operators | 100 % of non-equivalent killed — 254/254, after the fixes 255/255 in CI (13 equivalent, justified) |
| API / integration | 216 API cases (EP + 3-point BVA from 164 generated cases, DT-1/DT-4, 18 state transitions, repeated requests, cross-workflow) + 3 recovery | API 186 pass, 30 expected-fail (179 / 37 before the fix PRs); recovery 2 pass, 1 expected-fail (F6); 9 API coverage criteria at 100 % of reachable (status codes 27/27, 1 blocked by F6 — foreign `api/update` returns 500 instead of 404) |
| Use cases (E2E) | UC-01…UC-06, every main/alternative/exception flow (32 flows; UC-05/UC-06 added by Member 3 on 29 Nov) | all executed; expected failures 3 (F13 ×2, F20) → 1 (F20) after #15 → **0** after the a11y PR (35 passed); with #29 the full E2E suite is **49 passed** (12 new use-case tests, axe on 2 more screens), 0 expected failures |
| Usability / accessibility | 2 task tests (one keyboard-only), axe on 7 screens, Lighthouse on 4 key screens, fix + re-scan | HOD screen: Lighthouse a11y 92 → 100, SEO 90 → 100, axe 3 → 0 rules; issue screen 92 → 98, axe 3 → 1 (`heading-order`); create / resubmit screens (UC-05/UC-06) 84 → 88, SEO 90 → 100, axe 7 → 5 rules (A13–A18 residual); UX-01/UX-02 pass (`docs/16_a11y_findings.md`) |
| Security | 8 access decisions, ZAP passive (361 messages), 6 controls, pip-audit (84 packages) | 4 access violations (F3, F4) → 8/8 as expected after #16; configuration weaknesses (DEBUG, cookies, CSP, SRI) remain |
| Performance / recovery | 4 k6 runs (1 VU ×2, 5 VU ×2), failure injection on the issue | all within targets; full rollback and clean retry |

**Not tested (and why):** Super Admin user/department management, Excel upload, item/location CRUD, stock-adjustment screen (outside both workflows); browsers other than Chromium; production deployment (only configuration reviewed); load on write operations (one operation required; SQLite write locking is a residual risk); the `draft` state end-to-end (no code path creates it — tested at unit level only).

## 2. Deviations from the plan
* Schedule compressed to 3 days; most of the planned Fri/Sat work was done on Thu (tool-supported execution).
* Group size changed from two to three members on 29 Nov (Asad Ahmed, 24I-3057, Member 3). Ownership re-divided: one area per member, area 3 no longer split, 6 use cases (UC-05/UC-06 owned by Member 3), shared test management divided in three (test plan §3).
* Lighthouse run through its Node API with a Playwright login (persistent profile) instead of DevTools — allowed option ("Lighthouse CI with a login script").
* SonarQube scanner: `pysonar` instead of the scanner Docker image (network too slow); CI runner pinned to ubuntu-24.04.
* Two measurement attempts were invalid and repeated (mutation run with the wrong interpreter; k6 cookie reset) — both kept/documented.
* Fix PRs were opened on Saturday after Member 2's commits, so that CI failed only for the intended tests. The F13 fix needed a third commit: removing the expected-fail markers exposed two latent E2E test problems (doc 14 §3.1) → new test-design rule R2/R3 in the test plan.

## 3. Defects
15 logged (#1–#14, #28): **S1 × 3** (F13 stock not deducted, F3 any user can issue, F4 Admin approves / re-authorizes), **S2 × 4** (F7, F6, F14, F19), **S3 × 6**, **S4 × 2** (F21; F22 found by UC-06 on 29 Nov). Pareto (from the issue labels): error-handling 33 %, then access-control / data-integrity / usability / validation 13 % each → the top 4 categories = 73 %; 80 % is passed only with 5 of 7 categories (87 %) — the defects are spread more evenly than a classic 80/20 (26 Nov, 14 defects: 4 categories = 79 %). Root-cause analyses: F13, F3 (`docs/09_rca.md`).
**Fixed and verified (28 Nov):** F13 (#15), F3 + F4 (#16) — issues closed, `status:verified`, red→green runs linked. F20 (#13) by Member 2's a11y PR (29 Nov) — UC-02 E2 passes as a normal test. Open (triaged *defer*): F7, F6, F14, F15, F16, F17, F18, F5, F19, F22; *won't fix*: F21.

## 4. Exit / release criteria — actual vs target
The three **release criteria** are **EC-1, EC-2 and EC-3**; EC-4 and EC-5 are additional exit criteria.
| Criterion | Target | Actual 26 Nov (before fixes) | Actual 28 Nov (after #15, #16) | Met? |
|---|---|---|---|---|
| **EC-1** open S1/S2 defects in access control and stock integrity (PR-1, PR-2, PR-3) | 0 | 4 (F3, F4, F13 S1; F7 S2) | **1** (F7 S2 — two lines of the same item can drive stock negative) | **No** |
| **EC-2** feasible coverage / mutation score | 100 % / ≥ 95 % | 100 % / 100 % | 100 % / ≥ 95 % (CI gate green on both PRs and on `main`) | **Yes** |
| **EC-3** p95 and failures at 5 VUs | ≤ 800 ms, < 1 % | 6.18 / 6.00 ms, 0 % | unchanged (read path not touched) | **Yes** |
| EC-4 requirements coverage | 100 % | 19 / 19 | 19 / 19 (re-measured 29 Nov with UC-05/UC-06: still 19 / 19) | Yes |
| EC-5 serious/critical axe violations on the fixed screen | 0 | 1 serious (before) | **0** (axe after the a11y PR: 0 violations of any impact on the HOD approval screen) | **Yes** |

## 5. Residual risk per risk
| Risk | Before testing | Evidence | Residual (after fix PRs) |
|---|---|---|---|
| PR-1 non-Admin issues | 25 High | F3 confirmed; fixed (role check) + access matrix 8/8 in CI | **Low (4)** — regression covered by SEC tests and DT-4 in every PR |
| PR-2 wrong stock | 20 High | F13 fixed; **F7 open** (negative stock with duplicate lines); no concurrency control (no `select_for_update`) | **Medium-High (12)** — requires a duplicate item in one requisition, or two simultaneous issues |
| PR-3 HOD/Admin authority | 20 High | F4 fixed; MCC/MC-DC + mutation (dept-less HOD case added) | **Low (4)** |
| PR-4 invalid transition | 16 High | F4 (issued → authorized) fixed; all 7 valid + 11 invalid transitions tested; **F19** cancel via GET | **Low–Medium (6)** |
| PR-5 partial failure | 15 High | issue is atomic (REC01/REC02); **create API not atomic (F6)** | **Medium (9)** |
| PR-6 API input crashes | 12 Medium | F5, F6, F16, F17, F18 open | **Medium (12)** — unchanged, deferred |
| PR-7 usability / a11y | 9 Medium | F20 fixed; key screen 100; dashboards still have contrast/link-name issues; create / resubmit screens 88 with unlabeled quantity/unit fields (A13–A18); F22 editable form for a non-editable requisition | **Low–Medium (6)** — no blocker on the workflows, but the initiator's form needs labels |
| PR-8 configuration / session | 9 Medium | DEBUG on, secret in code, cookie not Secure, no CSP, CDN without SRI, Django 4.2 EOL | **Medium (9)** — must be closed before any production use |
| PR-9 performance | 6 Low | p95 ~6 ms at 5 users | **Low (2)** for reads; writes not measured |
| PR-10 notifications | 4 Low | asserted in API/E2E read-backs | **Low (2)** |

## 6. Recommendation: **HOLD**
Release criterion EC-1 is not met even after the three S1 fixes: **F7** can still make stock negative (stock integrity is the purpose of WF2), and the deployment configuration (PR-8) is not production-safe. EC-2 and EC-3 are met.
**Conditions for release:** (1) ~~merge the F13 and F3+F4 fixes~~ — **done 28 Nov** (#15, #16; green CI, issues verified); (2) fix F7 (aggregate the issued quantity per item and lock the item rows during the issue); (3) production settings (DEBUG off, secret from environment, secure cookies, CSP) and upgrade to Django 5.2 LTS; (4) F6/F19 strongly recommended. After (1)–(3) all three release criteria (EC-1, EC-2, EC-3) would be met.

## 7. Effort — estimate vs actual
See `docs/05_estimation.md` (PERT per area; final actuals of all three members: total 15.6 h against E = 54.6 h, −71 %).
