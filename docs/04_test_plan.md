# Test plan — Requisition module (WF1 HOD approval, WF2 Admin issue)

| Version | Date | Change |
|---|---|---|
| 1.0 | 2026-11-26 | Initial plan (scope, approach, criteria) |
| 1.1 | 2026-11-26 | After first execution: F13 added as highest-severity defect; mutation threshold set to 95 % from measured run 1 (95.3 %); ownership for the group of two at that time (replaced in v1.3) |
| 1.2 | 2026-11-28 | Test-design rules R1–R3 added (from RCA-1 and the F13 fix PR); CI runner corrected to ubuntu-24.04; schedule actuals |
| 1.3 | 2026-11-29 | Group of three: Asad Ahmed (24I-3057) joins as Member 3; one area per member, 6 use cases, shared test management divided in three (§3) |

## 1. Scope
**Test items:** HPL IMS at upstream commit `549113c` — requisition app, inventory Item/Transaction/Location models, core User role logic and Notification, and the HTTP endpoints of WF1/WF2 (test basis §7).
**Features to be tested:** FR-01…FR-15, BR-1…BR-4, the HOD/Admin permission boundary, usability/accessibility of the two key screens, security controls of the two workflows, performance of the approval screen, recovery of the issue operation.
**Not tested (and why):** Super Admin user/department management, Excel upload, item/location CRUD, stock-adjustment screen (not part of either workflow); production deployment settings (only reviewed); browsers other than Chromium (tool mandate).

## 2. Approach by risk level
| Level | Risks | Techniques | Depth |
|---|---|---|---|
| High | PR-1…PR-5 | MCC + MC/DC, decision tables, state-transition (all valid + ≥ 1 invalid per state), 3-point BVA, access matrix, failure injection, mutation with business-rule operators | every condition combination; every role; read-back after every success and rejection |
| Medium | PR-6…PR-8 | generator-driven EP/BVA, API coverage criteria, axe + Lighthouse + keyboard test, ZAP passive, configuration review, pip-audit | every input class once; key screens; both workflows proxied |
| Low | PR-9, PR-10 | k6 1 VU / 5 VUs ×2; notification assertions inside other tests | one operation; no dedicated suite |

**Test-design rules** (added after execution — preventive actions):
* **R1 — assert the outcome.** Every test of a write operation reads the result back (status, stock, transactions, notifications); a success message alone is never the oracle (RCA-1, F13).
* **R2 — oracle from the specification.** Expected values come from the test basis (FR/BR, use-case postconditions), never from observing the current system. UC-03 E2 had taken "1 outward transaction" from the defective behaviour and only failed once F13 was fixed (doc 14 §3.1).
* **R3 — expected failures are temporary.** A known defect is tested with `xfail(strict=True)` / `test.fail()` linked to its issue; the marker is removed in the fix PR, and the test is re-checked then, because an expected failure also hides problems in the test itself.

Test levels: **unit** (pytest-django, white-box) → **API/integration** (pytest + Requests against a live server) → **browser E2E** (Playwright, use cases) → non-functional (usability/a11y, security, performance, recovery). Upstream has no tests; all team tests live in `tests/team/`.

## 3. Roles
| Role | Member |
|---|---|
| Area 1 — static analysis, white-box, mutation, CI quality gate | **Member 1** — M. Tahir Habib (24I-3087) |
| Area 2 — API testing and automated test-data generation | **Member 2** — Abdul Rehman (24I-3001) |
| Area 3 — use cases (specification format, E2E harness), usability, accessibility, security, performance and recovery | **Member 3** — Asad Ahmed (24I-3057) |
| Use cases UC-01, UC-03 | Member 1 |
| Use cases UC-02, UC-04 | Member 2 |
| Use cases UC-05, UC-06 | Member 3 |
| Test management — test plan, estimation, completion report, PDF and zip | Member 1 |
| Test management — traceability matrix, defects, RCA and Pareto | Member 2 |
| Test management — risk register and exit criteria, progress reports and GQM, AI-use record | Member 3 |

Each member writes their own AI-use rows and logs their own actual hours, and reviews the other members' shared documents before submission.

## 4. Environment
Linux (CachyOS, kernel 7.3), 12 CPU threads, 30 GB RAM; Python 3.12.16, Django 4.2.30, SQLite; Node 26.13.1, Playwright 1.52.0 with Chromium 136; SonarQube Community 26.11 (Docker); Grafana k6 1.0.0; OWASP ZAP (Docker); CI on GitHub Actions `ubuntu-24.04` (pinned; see doc 14). Exact versions: `docs/tool_versions.md`, `requirements-lock.txt`, `tests/team/e2e/package-lock.json`.

## 5. Test data
Synthetic only. `scripts/team/seed_team.py` (fixed values, no randomness) → `golden.sqlite3`; unit tests build their own rows with factories in `tests/team/conftest.py`; API field values come from the generator (`tests/team/datagen/generated/cases.json`).

## 6. Schedule
| Day | Planned | Actual |
|---|---|---|
| Thu 26 Nov | setup, test basis, plan, risks, SonarQube baseline | setup, test basis, unit suite (100 %), generator + API suite, mutation (2 runs), Sonar (2 runs), E2E suite, k6 — far ahead of plan because work was automated end-to-end |
| Fri 27 Nov | unit, API, generator, mutation, CI | Member 2: Windows setup, re-verified and committed the area 2 + 3a files (3a = usability/a11y under the two-member split in force until 29 Nov), executed the generated login cases, fixed the API harness (GET followed redirects), a11y fix + regeneration demo branches prepared. CI on `main` fully green for the first time (`4d30401`). |
| Sat 28 Nov | E2E, a11y, security, perf, CI gate | branch protection enabled; fix PRs #15 (F13) and #16 (F3+F4) red → green → merged; blocked PR #17; issues #1–#3 verified; GitHub evidence captured; reports updated. E2E/a11y/security/perf had already been executed on Thu. |
| Sun 29 Nov | reports, package, submit | Member 2: a11y fix PR #20 merged (F20 verified), regeneration demo PRs #21 (closed) / #22 (open, red as predicted), docs audit PR #23. Member 1: cover, final actuals, packaging script (PR #19), final audit against the course document (PR #24), PDF + zip built from a fresh clone. Group became three members: ownership re-divided (PR #27). Member 3: UC-05/UC-06 specified and automated (12 tests), accessibility of the create/resubmit screens, F22 #28 (PR #29). Member 1: completion report updated, package rebuilt with three roll numbers. |

## 7. Entry criteria
* Baseline reproducible from the documented commands (`docs/02_setup.md`) — **met** (26 Nov).
* Seed and reset scripts produce identical data — **met** (`golden.sqlite3`).
* Scope and test basis agreed — **met**.

## 8. Exit criteria
See risk register §"Exit criteria": EC-1 (0 open S1/S2 access-control & stock-integrity defects), EC-2 (100 % feasible coverage, mutation ≥ 95 %), EC-3 (p95 ≤ 800 ms and < 1 % failures at 5 VUs), EC-4 (100 % requirements coverage), EC-5 (0 serious/critical axe violations on the fixed screen).

## 9. Suspension criteria
* The SUT cannot be started or seeded.
* A blocker stops ≥ 30 % of the planned cases of a level.
* Environment drift (tool or library version differs from the lock files).
* A test command is found to be invalid (e.g. every mutant "killed" by a crashing test command — happened once, see doc 13).

## 10. Resumption criteria
Blocker fixed or worked around and the smoke run (`reset_db.sh` + unit suite) green; environment restored to the locked versions; the suspended level is re-run from the start.

## 11. Risks
`docs/06_risk_register.md` (10 product risks, 4 project risks).

## 12. Deliverables
Test basis, this plan, estimation, risk register, RTM, defect reports (GitHub Issues), RCA, weekly/daily progress report, test completion report, all automated suites and their reports, CI workflow, AI-use record.
