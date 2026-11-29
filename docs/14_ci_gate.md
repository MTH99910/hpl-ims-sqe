# CI quality gate (GitHub Actions)

Workflow: `.github/workflows/ci.yml` — runs on **every pull request to `main`** and every push to `main`, on `ubuntu-24.04` (pinned: Playwright 1.52 has no browser build for the newer `ubuntu-latest` = 26.04 image — found when the first E2E job failed).

## 1. Jobs (every job is a required status check on `main`)

| Job | What it runs | Fails when |
|---|---|---|
| `lint-ci (no escape hatches)` | `scripts/team/lint_ci.sh` | any workflow contains `continue-on-error`, `\|\| true` or `set +e` (comments ignored) |
| `unit + coverage gate` | white-box unit suite + operator self-tests, coverage.py (branch) | a test fails, or `scripts/team/coverage_gate.py` finds an in-scope line/branch that is neither covered nor justified (or a justification that is no longer needed) |
| `api + integration + data generation` | spec validation, `generator.py --check`, API + integration + generator tests, API coverage criteria | spec invalid, generated data stale, a test fails, a reachable API coverage criterion < 100 % |
| `e2e (Playwright + axe)` | use cases, usability, access matrix, axe scans (Chromium) | a test fails |
| `mutation (Cosmic Ray, business-rule module)` | `cosmic-ray baseline` (unmutated suite must pass), init → scope filter → exec, `score.py` | baseline broken, mutants pending, score of non-equivalent mutants < threshold |
| `sonarqube quality gate` | SonarQube Community service container, `sonar_gate.sh` creates the custom gate, `pysonar` with `qualitygate.wait=true` | any gate condition violated |
| `deploy` | publishes the release candidate (only on `main`) | — it **needs all six jobs**, so any failing gate also blocks deployment |

**No escape hatches:** no `continue-on-error`, no `|| true`, no `set +e` in any workflow (checked by `lint-ci`). Report-upload steps use `if: success() || failure()` — they only upload artefacts and are not gates. Known open defects are tested with `xfail(strict=True)` / Playwright `test.fail()`: the test asserts the correct behaviour and *fails the build as soon as the defect is fixed* unless the marker is removed in the same PR — every marker is linked to a GitHub issue.

## 2. Thresholds and why (justified from the measurements)

| Gate | Threshold | Evidence it is based on |
|---|---|---|
| Unit coverage | **100 % of feasible in-scope statements and branches**; every exclusion written in `tests/team/coverage_allowlist.json` | course requirement; measured 100 % feasible (doc 11). A lower number would let new untested business logic in silently. |
| Mutation score | **≥ 95 %** of non-equivalent mutants killed | run 1 (first suite) 95.3 %, run 2 100 % (doc 13). Below 95 % would accept a suite weaker than our first version; exactly 100 % would block every PR that creates a new equivalent mutant before it can be analysed — a survivor must be killed or justified in `equivalent.json` in the same PR. |
| API coverage criteria | **100 % of reachable** for all 9 criteria | measured 100 %; responses blocked by open defects are reported separately and become required when the defect is fixed. |
| SonarQube "SQE gate" (overall code) | coverage ≥ 95 %; bugs ≤ 1; vulnerabilities ≤ 19; duplicated lines ≤ 3 %; reliability and security rating not worse than C | measured baseline: coverage 95.9 %, 1 bug (upstream dead `return`), 19 vulnerabilities (9× S3752, 9× S2245 in the seed command, 1× DEBUG), duplication 1.2 %, ratings C/C (doc 03). Overall-code conditions because every CI run is a first analysis on a fresh Community container — the default "new code" conditions would always be empty and could never fail. Verified on a fresh container: gate created, analysis PASSED. |
| Performance | not a CI gate (by design) | comparable numbers need the same machine and data; k6 runs are done manually (doc 18). |

## 3. Required pull requests

Branch protection on `main` (enabled 28 Nov, before the PRs were opened): all six jobs above are **required status checks**, `enforce_admins` = true (the owner cannot bypass), no force-push, no deletion. Export: `reports/ci/branch-protection-main.json`. From then on every change — including documentation — reaches `main` only through a pull request.

Note on the red runs: one failing test makes more than one job red, because `mutation` first runs the unmutated suite (`cosmic-ray baseline`) and `sonarqube` runs the unit suite for its coverage report. The failing *tests* are the intended ones (listed below, from the job logs).

### 3.1 Documented fix through a pull request (fails before, passes after) — F13 (#1)
PR **[#15](https://github.com/MTH99910/hpl-ims-sqe/pull/15)**, merged as `afd3622`. Commits:
1. `a781d34 test(F13): …remove xfail markers` — run [https://github.com/MTH99910/hpl-ims-sqe/actions/runs/46162614162](https://github.com/MTH99910/hpl-ims-sqe/actions/runs/46162614162) **red**. Failing tests: `test_UT63_default_quantity_issue_deducts_stock` (assert 0 == 4), `test_API_X4_issue_with_prefilled_defaults_deducts_stock` (stock 10, expected 6), UC-03 main and A1.
2. `9a9c8d5 fix(F13): save every issue line…` — run 46162889847 still **red**, in `e2e` only: with the defect gone, two latent problems in the UC-03 spec appeared (A1: ambiguous link locator, hidden while the test was an expected failure; E2: the expected number of outward transactions had been taken from the defective behaviour — 1 instead of 2). This is the gate working as intended.
3. `f3c6ea6 test(UC-03): correct two E2E assertions hidden or shaped by F13` — run 46163957276 **green**; after merging `main` (F3/F4 fix) into the branch, run [https://github.com/MTH99910/hpl-ims-sqe/actions/runs/46164039455](https://github.com/MTH99910/hpl-ims-sqe/actions/runs/46164039455) **green** on all six jobs → merged.

Lesson (added to the test plan rules): an assertion must come from the specification, not from observing the system — UC-03 E2 passed on the defective baseline for the wrong reason.
Evidence: `reports/screenshots/github-run-f13-red.png`, `github-run-f13-green.png`, `github-pr15-commits.png`, `github-pr15-merged.png`.

### 3.2 Pull request blocked by the pipeline
PR **[#17](https://github.com/MTH99910/hpl-ims-sqe/pull/17)** — branch `demo/blocked-br1-boundary-regression`: changes `qty_issued > qty_requested` to `>=` in `clean_quantity_issued` (looks like a tidy-up, breaks BR-1 at the upper boundary).
* Locally exactly **one** unit test fails — the 3-point BVA case `test_UT31_upper_bound_requested[4-True]` (issue exactly the requested amount).
* CI run [https://github.com/MTH99910/hpl-ims-sqe/actions/runs/46162622358](https://github.com/MTH99910/hpl-ims-sqe/actions/runs/46162622358): `unit`, `api`, `e2e`, `mutation`, `sonarqube` **red** (the full-quantity issue is the normal path, so the API and E2E issue tests fail too); `deploy` skipped.
* GitHub reports the PR as `mergeStateStatus = BLOCKED` (`reports/ci/pr17-merge-state.json`); the PR stays open and is not merged.
Evidence: `reports/screenshots/github-run-blocked-red.png`, `github-pr17-checks.png`, `github-pr17-blocked.png`.

### 3.3 Second fix PR — F3 (#2) + F4 (#3)
PR **[#16](https://github.com/MTH99910/hpl-ims-sqe/pull/16)**, merged as `31a9c91`.
1. `44cb56c test(F3,F4): …remove xfail markers` — run [https://github.com/MTH99910/hpl-ims-sqe/actions/runs/46162619107](https://github.com/MTH99910/hpl-ims-sqe/actions/runs/46162619107) **red**: UT58, UT59, UT69; API DT-1 R7, DT-4 ×3 (hod_it, user_it, superadmin), M8, ST issued→authorized; access matrix SEC-03/05/06/08.
2. `6b70be4 fix(F3,F4): enforce role checks on the server` — `AdminRequiredMixin` on `IssueItemsView`, empty approval queryset for Admins — run [https://github.com/MTH99910/hpl-ims-sqe/actions/runs/46162894262](https://github.com/MTH99910/hpl-ims-sqe/actions/runs/46162894262) **green** on all six jobs → merged. Access matrix 8/8 as expected (`reports/security/after-fix/`); API status-code coverage 25/25 (+3 blocked) → 27/27 (+1 blocked: F6 family — foreign `api/update` → 500 instead of 404).
Evidence: `reports/screenshots/github-run-f3f4-red.png`, `github-run-f3f4-green.png`, `github-pr16-commits.png`, `github-pr16-merged.png`.

### 3.4 State of `main` after both merges
`afd3622`: unit 232 passed + 5 expected-fail; API 186 passed + 30 expected-fail; integration 2 + 1; feasible coverage 100 %; all jobs green. Issues #1, #2, #3 closed, labelled `status:verified`, with the verifying PR and run linked. Overview: `reports/screenshots/github-actions-runs.png`, `github-issues.png`.
