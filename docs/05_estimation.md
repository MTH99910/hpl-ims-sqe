# Estimation — three-point (PERT) per area, compared with actual effort

**How the estimates were made.** The project plan (26 Nov, before execution — `PROJECT_PLAN.md` §14) budgeted a *most likely* number of hours **M** for each block of work. Optimistic and pessimistic values were set as **O = 0.5 M** (everything works first time) and **P = 2 M** (tool problems, rework), giving the PERT expectation **E = (O + 4M + P) / 6 = 1.08 M** and spread **σ = (P − O) / 6 = 0.25 M**. (The O/P rule was written down on 26 Nov evening; the M values are the plan's.)

**How actuals were measured.** Effort was not stop-watched. Actual hours for Member 1's areas are reconstructed from the session timeline and the commit timestamps of 26 Nov (planning 14:30–16:45, execution 16:50–20:30) and of 28 Nov (fix and blocked PRs 20:40–21:35, from the first push to the docs merge, GitHub Actions run times) and 29 Nov (final report and package); background jobs (SonarQube download, mutation runs, k6 runs) overlapped with other work and are counted once, in the area that waited for them. Member 2's actuals are reconstructed the same way from Member 2's session timeline and commit timestamps: 27 Nov 15:32–16:23 (setup and re-verification of the area 2 / 3a files 15:32–15:54, split evenly between Member 2's two areas; login cases + harness fix 15:54–16:06; a11y fix, after-scan and doc 16 16:06–16:12; regeneration demo 16:12–16:23) and 29 Nov 14:40–15:20 (rebase on the fixed `main`, full re-runs, document updates, PRs). The first versions of Member 2's files were drafted on 26 Nov on Member 1's machine before the handover; that time is not in either member's rows. Member 2's own reading, review and viva preparation outside the sessions is not included. **Treat actuals as ± 30 %.**

| Area | Actuals logged by | M (h) | O (h) | P (h) | **E (h)** | σ (h) | Actual (h) | Variance vs E |
|---|---|---|---|---|---|---|---|---|
| Planning, test basis, test plan, risk register | shared | 3.0 | 1.5 | 6.0 | **3.3** | 0.8 | 2.6 (plan + independent review + basis) | −21 % |
| Environment, repo, seed / reset | 1 | 1.5 | 0.8 | 3.0 | **1.6** | 0.4 | 0.7 | −56 % |
| Static analysis + hand CFG | 1 | 1.5 | 0.8 | 3.0 | **1.6** | 0.4 | 0.8 | −50 % |
| Unit tests (100 %), MCC / MC-DC | 1 | 4.0 | 2.0 | 8.0 | **4.3** | 1.0 | 1.0 | −77 % |
| Mutation + custom operators + survivor analysis | 1 | 4.0 | 2.0 | 8.0 | **4.3** | 1.0 | 1.0 | −77 % |
| CI pipeline + gates (+ PRs) | 1 | 2.5 | 1.3 | 5.0 | **2.7** | 0.6 | 1.7 (0.7 pipeline + 1.0 three PRs, incl. the extra F13 test-correction commit) | −37 % |
| Use cases UC-01/UC-03 + E2E harness | 1 | 2.0 | 1.0 | 4.0 | **2.2** | 0.5 | 1.0 | −55 % |
| Security (access matrix, ZAP, audit, controls) | 1 | 2.0 | 1.0 | 4.0 | **2.2** | 0.5 | 0.9 | −59 % |
| Performance + recovery | 1 | 1.5 | 0.8 | 3.0 | **1.6** | 0.4 | 0.7 (incl. 1 invalid attempt) | −56 % |
| Defects, RCA, Pareto, reports, PDF | shared | 8.5 | 4.3 | 17.0 | **9.2** | 2.1 | 2.5 Member 1 (1.6 on 26 Nov + 0.4 post-fix updates + 0.5 final PDF/package); Member 2's shared-document updates (AI-use rows, progress, completion report) are inside Member 2's 29 Nov session and counted in Member 2's rows | −73 % |
| OpenAPI + generator + API tests + regeneration demo | 2 | 5.0 | 2.5 | 10.0 | **5.4** | 1.3 | 0.9 (0.6 on 27 Nov + 0.3 on 29 Nov) | −83 % |
| Use cases UC-02/UC-04, usability, accessibility (+ fix) | 2 | 5.0 | 2.5 | 10.0 | **5.4** | 1.3 | 0.6 (0.3 on 27 Nov + 0.3 on 29 Nov) | −89 % |
| **Total** | | **40.5** | | | **43.8** | **σ_total ≈ 3.4** | **14.4** (shared 5.1 + A 7.8 + B 1.5) | −67 % |

**Ownership from 29 Nov (group of three).** Area 1 rows: Member 1 (M. Tahir Habib). Area 2 row: Member 2 (Abdul Rehman). Area 3 rows (use cases + E2E harness, security, performance + recovery, usability + accessibility) and use cases UC-05/UC-06: Member 3 (Asad Ahmed). The "Actuals logged by" column shows who did the hours recorded above; Member 3's own hours are added as a separate row when they are logged.

**Reading the comparison.**
* Member 1's completed areas took roughly **40–80 % less** than expected. The main reason is the tool-supported way of working (test code generated and executed in one session, reviewed afterwards) — the plan's M values assumed hand-written tests. The estimate is therefore not a good predictor for this way of working; the variance is systematic, not random.
* Where time *was* lost it was in the environment, not in test design: Python 3.14 too new for Django 4.2, a ~260 KB/s network (SonarQube image and Chromium downloads), a hanging Playwright browser install, a mutation run that counted crashes as kills (wrong interpreter), k6 cookie reset invalidating the first load run, Playwright not supporting the CI image. These match project risk PJ-2 (score 12) — the risk was real; the mitigation (local tools, retries, documented workarounds) kept it from affecting the schedule.
* **Final actuals, Member 1 (29 Nov):** Member 1's own areas took **7.8 h against E = 20.5 h (−62 %)**; the CI area was closest to its estimate (−37 %) because the PRs depended on waiting for CI runs (≈ 5–8 min each) and one unplanned rework commit. **Final actuals, Member 2 (29 Nov):** 1.5 h against E = 10.8 h (−86 %) for Member 2's two areas — far below the estimate because the test code already existed at handover and Member 2's sessions were verification, gap-closing (login cases, harness fix), the a11y fix PR and the regeneration demo; most of the elapsed time was waiting for the API suite (≈ 8 min per run, 4 runs) and the E2E suite (≈ 2–3 min).
