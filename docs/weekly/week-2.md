# Progress report — week 2 (23–29 Nov 2026)

Reported per day because all execution happened in this week. Planned = `docs/04_test_plan.md` §6 / `PROJECT_PLAN.md` §14.

## Thu 26 Nov
| Planned for the day | Actual | Status |
|---|---|---|
| Setup, baseline, seed/reset | done (Python 3.12 via uv; isolated test DB; deterministic seed) | ✔ |
| Test basis, test plan, risk register, exit criteria | done | ✔ |
| SonarQube baseline | done (baseline + with-tests runs) | ✔ |
| *(planned for Fri)* unit tests, MCC/MC-DC, generator, API tests, mutation, CI skeleton | done ahead of plan | ✔ ahead |
| *(planned for Sat)* E2E/use cases, usability, a11y before/after, ZAP, pip-audit, k6, recovery | done ahead of plan (a11y fix prepared; PR pending) | ✔ ahead |
| Defects logged | 14 GitHub Issues (#1–#14) with severity/priority/status/triage/category | ✔ |

**Problems and control actions**

| Problem | Effect | Control action |
|---|---|---|
| Host Python 3.14 too new for Django 4.2 | app would not run | installed Python 3.12 with uv, documented in setup |
| Network ≈ 260 KB/s (SonarQube image, Chromium) | downloads blocked tests for ~1 h | worked on other tasks in parallel; installed Chromium manually from the verified zip; used pysonar instead of the 600 MB scanner image |
| Mutation run reported 0 survivors | false confidence | traced to the wrong interpreter; fixed; added `cosmic-ray baseline` to CI |
| First k6 run 98 % failures | invalid measurement | traced to k6 cookie reset; fixed (`noCookiesReset`), re-ran all 4 runs, kept the invalid attempt with explanation |
| CI E2E failed on ubuntu-latest (26.04) | e2e gate red | pinned runners to ubuntu-24.04 |
| Workload carried by one machine (risk PJ-1) | Member 2's areas at risk | work split: handover package for Member 2 (areas 2 + 3a under the two-member split in force until 29 Nov; since 29 Nov area 3 is owned by Member 3), private shared notes |

## Fri 27 Nov
| Planned for the day | Actual | Status |
|---|---|---|
| Member 2: setup on own machine, commit areas 2 + 3a | done on Windows 11; all numbers re-verified before commit; CI on `main` fully green for the first time | ✔ |
| Member 2: generated login cases, harness check | 164/164 generated cases executed; API harness fix (GETs followed redirects) → 181 + 38 | ✔ |
| Member 2: a11y fix + after-scan, findings doc (planned as a PR) | patch applied on `fix/a11y-hod-approval-screen`; after-reports regenerated on Member 2's machine (HOD approval: Lighthouse a11y 92 → 100, axe 3 → 0); full E2E 35 passed; `docs/16` written — PR **not opened** (waited for the fix PRs, see Sat) | ◐ local only |
| Member 2: regeneration demo | prediction written first; local run = prediction (170 cases, 6 failing tests); `docs/12` §4 with real results | ◐ PR pending |

**Problems and control actions (Member 2)**

| Problem | Effect | Control action |
|---|---|---|
| No Python 3.12, no WSL distro, no `gh` on Member 2's Windows machine | setup different from the handover's WSL path | native Windows with uv-managed Python 3.12; pushes and PRs through GitHub Desktop / web |
| `requests.Session.get()` silently followed redirects in the API harness | GET assertions and the coverage log saw the final page's status, not the endpoint's | fixed once in `ApiClient.get()`; whole suite re-run (pass/xfail split of existing tests unchanged) |
| Full E2E run overwrote Member 1's committed security screenshots | risk of committing changed evidence that is not Member 2's | restored with `git checkout` before every commit |

## Sat 28 Nov
| Planned for the day | Actual | Status |
|---|---|---|
| Branch protection | all 6 jobs required, admins included | ✔ |
| Fix PRs (fails before / passes after) | #15 F13, #16 F3+F4: red on the test commit, green after the fix, merged; issues #1–#3 closed and verified | ✔ |
| Blocked PR | #17 (BR-1 upper boundary) red in 5 jobs, `BLOCKED`, not merged | ✔ |
| Reports updated with post-fix numbers | completion report, docs 11/13/14, test plan v1.2 | ✔ |

**Problems and control actions**

| Problem | Effect | Control action |
|---|---|---|
| F13 fix commit still red in `e2e` | PR could not be merged | two latent UC-03 test problems that the expected-fail marker had hidden (ambiguous locator; oracle taken from defective behaviour) — corrected in a separate commit; new test-design rules R2/R3 in the test plan |
| Branch protection now applies to documentation too | no direct pushes to `main` | all remaining changes (docs, Member 2's a11y and regeneration PRs) go through PRs |

## Sun 29 Nov
| Planned for the day | Actual | Status |
|---|---|---|
| Member 2: rebase the a11y branch on the fixed `main`, re-run, PR "Fixes #13" | rebased on `009cc3c`; full E2E **35 passed, 0 expected failures** (F13/F3/F4 fixed by #15/#16, F20 by this PR); axe re-scan identical to the committed after-reports; PR opened with the post-fix numbers in docs 05, 10, 12 and this report | ✔ |
| Member 2: post-fix API numbers | API 186 passed + 30 xfailed, recovery 2 + 1, status codes 27/27 (+1 blocked, F6 family) — equal to Member 1's numbers | ✔ |
| Member 2: regeneration demo PR | rebased; pushed in two steps so CI shows both gates (stale data, then failing API tests); left open | ✔ |
| Member 2: effort actuals | reconstructed from session timeline and commits (docs 05) | ✔ |

**Problems and control actions (Member 2)**

| Problem | Effect | Control action |
|---|---|---|
| CI only runs on PRs/pushes to `main`, and only on the branch head | pushing the demo branch in one go would show only the second failure point | pushed the spec-only commit first, opened the PR, then pushed the regenerated data |
| Effort was not stop-watched | actuals are approximate | reconstructed from timestamps, marked ± 30 %, method stated in docs 05 |

## Sun 29 Nov — Member 3 (Asad Ahmed, joined the group on 29 Nov)
The group became three members on 29 Nov. Member 3 took over area 3 and the two new use cases (`PROJECT_PLAN.md` §2); the task plan (setup, UC-05/UC-06, a11y of their screens, shared documents, PR) and its time budget were written the same day before the work started.

| Planned for the day | Actual | Status |
|---|---|---|
| Access to both repositories, setup, baseline E2E run | project set up from `main` @ `b76904c`; existing use-case tests 20 passed, full E2E 35 passed | ✔ |
| Check the create and resubmit screens before specifying | every planned flow driven once in Chromium, result and persisted state recorded (`reports/screenshots/uc05_uc06_exploration/`) | ✔ |
| UC-05 / UC-06 specifications (≥ 2 alternative, ≥ 2 exception flows each) | UC-05: main + 3 alternative + 2 exception; UC-06: main + 2 alternative + 3 exception (`docs/15`) | ✔ |
| Playwright tests, one per flow, screen + postconditions | 12 tests (`uc05-initiator-create.spec.ts`, `uc06-initiator-resubmit.spec.ts`), all passing; each "nothing saved" flow checks row counts | ✔ |
| axe + Lighthouse on the two new key screens | before (baseline layout) and after (`main`): Lighthouse a11y 84 → 88, SEO 90 → 100; axe 7 → 5 rules; findings A13–A18 (`docs/16` §5) | ✔ |
| Defects found | F22 (#28, S4): update form offered for a non-editable requisition | ✔ |
| RTM, estimation actuals, AI-use rows | FR-14/FR-15 linked to the new browser tests; see `docs/05`, `docs/19` | ✔ |

**Problems and control actions (Member 3)**

| Problem | Effect | Control action |
|---|---|---|
| The group grew to three members on the deadline day | two use cases and area-3 ownership had to be added at short notice | task plan with a time budget first; specifications written from an exploratory run, so the flows match the real screens |
| A full E2E run rewrites committed evidence (axe "before" reports, security screenshots, `golden.sqlite3`) | risk of committing changed evidence that is not Member 3's | restored with `git checkout` before every commit; only the new screens' reports were added |
| UC-06 A2 failed although the flow worked by hand: "Add Another Item" was clicked before the page script had loaded the existing line, so the new item replaced the old one | flaky / wrong test, not an SUT defect | diagnosed from the request body the browser sent; the test now waits for the existing line before adding; UC-06 run 3× green |
| Exception tests could pass for the wrong reason | weak evidence | negative control: the purpose rule (10 → 9) and the status rule (authorized editable) were weakened in the code; UC-05 E1 and UC-06 E1 failed as expected; code restored |

## GQM
**Goal:** assess the release readiness of the Requisition workflows WF1/WF2 from the tester's point of view.

| Question | Metric | Value (26 Nov) | Reading in context |
|---|---|---|---|
| Q1 How defect-prone is the module? | **Defect density** = confirmed code defects / KLOC in scope | 13 / 1.406 KLOC = **9.2 defects/KLOC** (F21 is a documentation mismatch, excluded; KLOC = SonarQube ncloc of the 5 full-scope files 1 312 + 94 lines of in-scope endpoint functions) | High for such a small module, but expected: upstream had **no tests** at all, and the first full test pass always finds the backlog. 3 of the 13 are S1 and all three sit on the main path of the two workflows (F3, F4, F13) — density alone understates the risk. **29 Nov (Member 3): 14 / 1.406 KLOC = 10.0 defects/KLOC** — +F22 (#28, S4) found by the new UC-06 tests on the WF1 entry path; a rise caused by testing more of the module, not by a change in quality. |
| Q2 How completely are the requirements verified? | **Requirements coverage** = FR/BR with ≥ 1 linked test executed and passing / total (`scripts/team/rtm_check.py` on the JUnit results of all suites) | **19 / 19 = 100 %** | Coverage by *passing* tests is 100 %, but 7 requirements (26 Nov) — **6 after the fixes** (FR-09, FR-10, FR-12, FR-14, FR-15, BR-1; `reports/rtm_coverage.md`, 29 Nov) — also have *expected-fail* tests pointing at open defects — "covered" does not mean "satisfied". **29 Nov (Member 3): still 19 / 19**; FR-14 and FR-15 are now also verified end to end in the browser (UC-05/UC-06, 12 passing tests), not only at unit and API level. |
| Q3 How effective are the fixes? | **Reopen rate** = reopened / fixed | 26 Nov: 0 / 0 (no fix merged). **28 Nov: 0 / 3** (F13, F3, F4 fixed, none reopened). **29 Nov: 0 / 4** (+ F20, a11y PR) | Every fix was verified by the tests that had demonstrated the defect (red → green in CI), so a reopen would need a regression the gate does not catch. Small sample: 0 / 3 shows the fixes held, not that the process is reliable. |
