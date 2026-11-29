# SE3002 SQE Final Project: Full Project Plan

**System under test (SUT):** HPL Inventory Management System (https://github.com/arijit258/Inventory-Management-System)
**Stack:** Python 3.12 · Django 4.2 · SQLite · Bootstrap 5 · JSON + form-encoded HTTP endpoints
**Module:** Requisition
**Workflow 1 (WF1):** an HOD approves a pending requisition from their own department (`pending_hod` → `authorized`).
**Workflow 2 (WF2):** an Admin issues that authorized requisition, which deducts stock and records an outward transaction (`authorized` → `issued`).
**Roles under test:** HOD and Admin. Initiator is a supporting actor used to create preconditions; Super Admin and anonymous users appear only as negative cases.
**Baseline upstream commit:** `549113c379bd93b0090267c372f91a6dcc57e4f0` ("Update README.md")
**Total marks:** 120 (see §15 for the rubric map)
**Group:** 3 members, Section B. **Member 1:** M. Tahir Habib (24I-3087). **Member 2:** Abdul Rehman (24I-3001). **Member 3:** Asad Ahmed (24I-3057). Group-of-three rules apply: one course area per member, area 3 is not split, and there are 6 use cases (2 per member). **Deadline: Sunday 29 Nov 2026, no late submissions.** Demos the following week.
**Execution schedule:** §14 (3-day plan). **Integrity and evidence rules:** §18. Read §18 before doing anything else.

> Conventions: **M1 / M2 / M3** are short for the three members: **M1 = Member 1, M. Tahir Habib** (area 1), **M2 = Member 2, Abdul Rehman** (area 2), **M3 = Member 3, Asad Ahmed** (area 3). See §2. "§x.y" = section of this plan. "Doc §n" = section of the course document. Each deliverable lists the **owner**, the **files** it produces and the **evidence** it leaves.

---

## 0. Facts established from the repository (pre-analysis)

The plan is based on reading the code at the baseline commit. These facts matter for the plan:

| # | Fact | Where | Consequence for the plan |
|---|------|-------|--------------------------|
| F1 | There is **no LICENSE file**. The README says only "provided for educational and organizational use". | repo root, `README.md` §License | Record it as "no OSI licence declared" in the scope document. Log it as project risk PJ-3 (§4.3). Ask the instructor to confirm the repository is acceptable. |
| F2 | WF1 and WF2 are **form-encoded HTML POST endpoints** (`POST /requisition/{pk}/hod-approval/`, `POST /requisition/{pk}/issue/`). The JSON endpoints are `POST /requisition/api/create/`, `POST /requisition/{pk}/api/update/`, `GET /requisition/api/items/`, `GET /inventory/api/item-details/` and `GET /api/notifications/`. | `requisition/urls.py`, `inventory/urls.py`, `core/urls.py` | The OpenAPI spec documents the form endpoints (`application/x-www-form-urlencoded`) as the workflow API. It also documents the JSON endpoints used for preconditions and read-back. This counts as an HTTP API for the selected workflows (Doc §1). |
| F3 | `IssueItemsView` has **no role check**. Any logged-in user (HOD, initiator) can issue an authorized requisition. | `requisition/views.py:523` | Suspected critical access-control defect. Verify it with the access matrix (§10.1) before logging it. |
| F4 | `HODApprovalView.get_queryset` gives the **admin role every requisition in any status**. An Admin can therefore "approve" an issued or rejected requisition, which may allow a second issue and a double stock deduction. This also contradicts the README's separation of duties. | `requisition/views.py:468-480` | Suspected invalid-transition and data-integrity defect. State-transition tests (§7.4) and the API tests target it. |
| F5 | `get_item_details` calls `.filter()` after slicing, which should cause a 500 error when `type` is given. The README says it takes an item ID, but it actually takes `q`. | `inventory/views.py:277-300` | Suspected endpoint weakness. Document-vs-code discrepancy. |
| F6 | `create_requisition_api` is **not atomic**. A missing item ID raises `DoesNotExist`, which returns a 500 and leaves an orphan requisition. A non-integer `qty` raises `TypeError`, which also returns a 500. | `requisition/views.py:687-779` | Suspected API weakness. Also a second candidate for the recovery test. |
| F7 | Issue-quantity validation runs per line item against the stock value that was current when the form loaded. Two lines for the same item can together exceed stock, and two issues running at once can race (there is no `select_for_update`). | `requisition/forms.py:clean_quantity_issued`, `views.py:form_valid` | Suspected stock-integrity risk (PR-2). |
| F8 | Security configuration: hard-coded `SECRET_KEY`, `DEBUG=True`, `ALLOWED_HOSTS=['*']`. There are no `SESSION_COOKIE_SECURE`/`CSRF_COOKIE_SECURE` settings and no Content Security Policy. Request bodies are `print`ed. | `hpl_ims/settings.py`, `views.py:697` | Inputs for the ZAP and control review (§10.2). |
| F9 | The README disagrees with the code in several places: cancellation reason "recorded" (it is not); initiator "cannot edit once pending" (the code allows it); HOD "leave it pending" option. | `README.md` vs `models.py`/`views.py` | Recorded in the test basis as justified assumptions (§1.5). |
| F10 | `hod_approval.html` line 57 has a malformed attribute (`<label classcol-md-6=...>`). The action is chosen with radios (`action_radio`) that set a hidden `action` field through JavaScript, and the submit button is disabled until one is chosen. | `templates/requisition/hod_approval.html` | Relevant to keyboard navigation (§9.2) and accessibility (§9.3). |
| F11 | The upstream repo commits `db.sqlite3` and `__pycache__`. The seed command is `python manage.py seed_data` (`core/management/commands/seed_data.py`), and its default password is `admin123`. | repo root | The reset procedure must not depend on the committed DB (§1.6). |

| F13 | **CONFIRMED by an exploratory probe, 26 Nov.** Issuing with the **pre-filled default quantities**, which is the normal WF2 happy path, sets status `issued` but **deducts no stock, writes no Transaction and leaves `quantity_issued = 0`**. Stock only moves if the Admin *changes* the value. Cause: `RequisitionLineItemUpdateForm.__init__` puts the requested quantity into `self.initial`, so `form.has_changed()` is False and `BaseModelFormSet.save_existing_objects` skips the form. | `requisition/forms.py:__init__`, `views.py: IssueItemsView.form_valid` | The highest-severity defect (breaks FR-08/FR-10/BR-4). **Primary RCA #1.** Candidate for the documented fix PR. |
| F12 | The **`draft` status can never be reached**. No code path sets it: the model default is `pending_hod`, and both the create view and the create API write `pending_hod`. `cancel` allows `draft`/`pending_hod` only. A `sent_back` requisition cannot be cancelled. | `models.py`, `views.py:639` | In state-transition testing, `draft` is tested at unit level only, with a fixture-created row. This is documented as a dead state. |

Exploratory probes on 26 Nov **confirmed F3** (HOD issued a requisition: 302, status issued, issuer = hod_it), **F4** (Admin re-authorized an *issued* requisition: issued → authorized, so it could be issued again), **F5** (TypeError 500) and **F13**. These still have to be reproduced by the automated tests before they are logged as issues.

Every "suspected" item stays a hypothesis until a test shows it. A defect is logged only with real test evidence (Doc §7: no fabricated evidence).

---

## 1. Doc §1: System selection and test scope (System and scope: 5 marks)

### 1.1 Registration and repository setup (Owner: M1, with M2 and M3; done first)
1. Confirm the registration in the section's Google Sheet tab. It was due within 5 days of the announcement. **Record the evidence** (date and row screenshot) in `docs/UPSTREAM.md`. If it was late or is missing, tell the instructor now.
1a. **The repo is fixed.** It was registered weeks ago and cannot change. Two points are recorded and justified in the test basis instead:
   - (i) **Licence:** there is no LICENSE file; the README states "educational and organizational use". This is tracked as risk PJ-3.
   - (ii) **HTTP API:** the WF1/WF2 HTTP interface is form-encoded POST endpoints plus the JSON create/update/read-back APIs. All of them are documented in OpenAPI. Justification: they are HTTP endpoints with defined request and response contracts that an HTTP client can call directly.
2. Create the team repo on GitHub, for example `<team>/hpl-ims-sqe`. **Visibility:** the repo must be public for the final submission and for free branch protection. To limit copying by other groups (the whole group is penalised for "sharing work"), either keep it private with branch protection through GitHub Education/Pro until near submission, or go public early with dated commits as proof of originality. Decide as a team and record the decision.
   - `git clone` upstream, then `git remote rename origin upstream`, then `git remote add origin <team repo>`.
   - Keep the baseline commit `549113c…` unchanged as the first history. Add tag `baseline-upstream` and push it.
   - First team commit: `docs/UPSTREAM.md` with the upstream URL, licence status (F1), baseline hash and clone date. Add `.gitignore` for `__pycache__/`, `*.pyc`, `node_modules/`, `test-results/` and `reports/tmp/`.
3. **Branch protection** on `main`: pull requests required, required status checks (§8.3), no direct pushes, no admin bypass.
4. All team tests live in **`tests/team/`**. Upstream has no tests, but if any are added later they earn no marks and stay separate.

### 1.2 Repository layout (target)
```
tests/team/
  unit/            # pytest-django white-box tests (M1)
  api/             # pytest + requests against the live server (M2)
  integration/     # cross-workflow tests (M2) and the recovery test (M3)
  e2e/             # Playwright (TypeScript): E2E harness, usability, a11y and access tests (M3); uc/ holds 2 use cases per member (M1, M2, M3)
  datagen/         # openapi.yaml, generator.py, generated/ (M2)
  mutation/        # Cosmic Ray config and custom operators package (M1)
  perf/            # k6 scripts, raw results, environment details (M3)
  security/        # ZAP config/reports, pip-audit output, access matrix (M3)
  a11y/            # Lighthouse CI config, login script, reports before and after (M3)
  conftest.py, settings_test.py
scripts/team/      # install.sh, run_server.sh, seed_team.py, reset_db.sh, export_issues.py, pareto.py
docs/              # test basis, test plan, estimates, risk register, RTM, use cases, weekly reports,
                   # RCA, completion report, AI-use record, tool versions, viva notes
.github/workflows/ci.yml
.github/ISSUE_TEMPLATE/defect.yml
```

### 1.3 Workflows: starting condition, user action, expected outcome

| | WF1: HOD approves | WF2: Admin issues |
|---|---|---|
| **Starting condition** | Requisition R1 (initiator `user_it_1`, IT dept) is in `pending_hod`, with line item ST001 × 4. `hod_it` is logged in. ST001 stock = 10. | R1 is in `authorized` (from WF1). `admin` is logged in. ST001 stock = 10. There are no outward transactions for R1. |
| **User action** | Open HOD dashboard → R1 → choose **Authorize** → Submit. | Open Admin dashboard → R1 → *Issue Items*. Quantity issued defaults to 4 → Submit. |
| **Expected outcome** | Message "Requisition REQ-… has been approved." R1.status = `authorized`, `hod_approver` = hod_it, `hod_action_date` set. Notifications go to the initiator and to every admin. Stock is unchanged (10). | Message "Items issued for requisition REQ-…". R1.status = `issued`, `issuer` = admin, `issued_date` set. ST001 stock = **6**. One outward Transaction (−4, balance_after 6, reference = REQ number). The initiator is notified. A second issue attempt returns 404 and stock stays 6. |
| **Negative example** | `hod_hr` tries R1, which belongs to another department → 404. R1 stays `pending_hod`. | Issue 11 when stock is 10 → error "Insufficient stock. Available: 10…". Status stays `authorized`, stock 10, no transaction. |

### 1.4 Shared records (cross-workflow)
- **Key shared value:** `Requisition.status`. WF1 writes `authorized`. WF2 reads it (`IssueItemsView.get_queryset` filters `status='authorized'`) and writes `issued`.
- **Also shared:** `Item.quantity_total`. WF1 shows it on the approval screen; WF2 validates against it and decrements it.
- Read/write table (goes in the test basis):

| Record / field | WF1 reads | WF1 writes | WF2 reads | WF2 writes |
|---|---|---|---|---|
| Requisition.status | ✔ (`pending_hod` filter) | ✔ → authorized / sent_back / rejected | ✔ (`authorized` filter) | ✔ → issued |
| Requisition.hod_approver, hod_action_date | | ✔ | ✔ (displayed) | |
| Requisition.issuer, issued_date | | | | ✔ |
| RequisitionLineItem.quantity_requested | ✔ | | ✔ (upper limit) | |
| RequisitionLineItem.quantity_issued | | | ✔ | ✔ |
| Item.quantity_total | ✔ (displayed) | | ✔ (limit) | ✔ (decrement) |
| inventory.Transaction | | | | ✔ (outward row) |
| core.Notification | | ✔ (initiator + admins) | | ✔ (initiator) |
| User.role, User.department | ✔ (authority) | | ✔ (authority; see F3) | |

### 1.5 Requirements, business rules, roles and test basis → `docs/01_test_basis.md`

**Functional requirements (13 in total: 6 for WF1, 7 for WF2; the minimum is 8, with at least 3 per workflow):**

| ID | WF | Requirement | Source |
|---|---|---|---|
| FR-01 | 1 | The HOD dashboard lists only `pending_hod` requisitions whose initiator is in the HOD's department. | README "Approval scope…"; `HODDashboardView` |
| FR-02 | 1 | The HOD can open the approval screen, which shows header and line items (with current stock), only for requisitions in scope. | `HODApprovalView` |
| FR-03 | 1 | **Authorize** sets status `authorized`, `hod_approver`, `hod_action_date`, and shows a success message. | README Workflow |
| FR-04 | 1 | **Reject** requires a rejection reason, then sets `rejected` and stores the reason. | `HODActionForm.clean` |
| FR-05 | 1 | **Send back** requires comments, then sets `sent_back` and `sent_back_at`. | `HODActionForm.clean`, migration 0002 |
| FR-06 | 1 | On authorization the initiator and all Admins are notified; on rejection or send-back the initiator is notified. | README; `create_requisition_notification` |
| FR-07 | 2 | The Admin dashboard lists `authorized` requisitions awaiting issue. | `AdminDashboardView` |
| FR-08 | 2 | The issue form defaults each line's quantity issued to the quantity requested. | `RequisitionLineItemUpdateForm.__init__` |
| FR-09 | 2 | The Admin may issue a partial quantity (0 ≤ issued ≤ requested). | README "partial fulfillment" |
| FR-10 | 2 | Issuing decrements `Item.quantity_total` by the issued quantity and creates one outward Transaction per line issued (>0), with `balance_after` and reference = requisition number. | README Stock Movement |
| FR-11 | 2 | After issue: status `issued`, `issuer`, `issued_date` are set; the initiator is notified; success message. | README |
| FR-12 | 2 | An issue that exceeds stock or the requested quantity is rejected with a message telling the user what to correct, and **nothing** is persisted. | `clean_quantity_issued`, `transaction.atomic` |
| FR-13 | 2 | A requisition that is not `authorized` (including one already issued) cannot be issued. Repeating the request creates no duplicate transaction. | `IssueItemsView.get_queryset` |
| FR-14 | support (WF1 entry) | An initiator can create a requisition (UI, or `POST /requisition/api/create/`) with purpose ≥ 10 characters, ≥ 1 item and qty ≥ 1. It starts in `pending_hod` and the department's HODs are notified. Invalid input is rejected with a message and nothing is persisted. | README Workflow; `create_requisition_api` |
| FR-15 | support (WF1 re-entry) | An initiator can revise a `sent_back` requisition (UI, or `POST /requisition/{pk}/api/update/`). It returns to `pending_hod`, the send-back data is cleared, and the HODs are notified again. Requisitions in other statuses cannot be modified. | README; `update_requisition_api` |

(FR-14 and FR-15 are the precondition and re-entry paths of WF1. UC-05 and UC-06 trace to them.)

**Business rules (4; Doc §1 requires a boundary, a two-condition decision and a state change):**

| ID | Type | Rule | Code |
|---|---|---|---|
| **BR-1** | **Boundary / limit** | For each line: `0 ≤ quantity_issued ≤ min(quantity_requested, item.quantity_total)`. A value outside this range is rejected with a message naming the limit. (Supporting boundary on the create API: `len(purpose.strip()) ≥ 10`, `qty ≥ 1`.) | `forms.py: clean_quantity_issued`; `views.py: create_requisition_api` |
| **BR-2** | **Decision (≥ 2 Boolean conditions)** | A user may approve requisition R **iff** `C1: user.role == 'hod'` ∧ `C2: user.department is set` ∧ `C3: R.initiator.department == user.department` ∧ `C4: R.status == 'pending_hod'`. A companion decision in the same rule set: the reason is required **iff** `(action == rejected ∧ rejection_reason empty)` ∨ `(action == sent_back ∧ sent_back_reason empty)`. | `models.py: is_pending_action`; `views.py: HODApprovalView.get_queryset`; `forms.py: HODActionForm.clean` |
| **BR-3** | **State change** | Requisition lifecycle: `pending_hod → {authorized, sent_back, rejected}` (HOD only); `sent_back → pending_hod` (initiator resubmits); `{draft, pending_hod} → cancelled` (initiator); `authorized → issued` (Admin only). `issued`, `rejected` and `cancelled` are terminal. | `models.py: can_be_*`; views |
| **BR-4** | Stock integrity (cross-workflow) | An issue is all-or-nothing. Stock decreases by exactly Σ issued for that item, each issued line has exactly one outward Transaction with `balance_after = old − issued`, and stock never goes negative. | `views.py: IssueItemsView.form_valid` |

**User roles with different permissions:** **HOD** (approves, rejects or sends back within their own department; must not issue) and **Admin** (issues authorized requisitions and manages stock; per the README's separation of duties, must not approve). The full permission matrix is in §10.1.

**Justified assumptions** (recorded in the test basis, each with a reason):
- A1: The README says Admins issue and HODs approve. The code lets Admins approve (F4) and lets anyone issue (F3). **Expected behaviour follows the README** (separation of duties), so the code behaviour is a defect.
- A2: An HOD approving a requisition they initiated themselves is *allowed*, because the README says nothing about it. This is logged as an observation and not as a defect.
- A3: "Leave it pending" means taking no action; it is not a transition.
- A4: Cancellation "with reason recorded" is not implemented. Out of scope; noted as a documentation defect.
- A5: The JSON endpoints should return JSON 401/403 to unauthenticated callers. The code returns a 302 redirect to login, which is recorded as an endpoint weakness.

**In scope:** requisition app (models, forms, views for WF1/WF2 and supporting create/update/cancel), `inventory.Item`/`Transaction` models, the `core.User` role properties and `Notification`.
**Out of scope (with justification):** Super Admin user and department management, Excel upload, location CRUD, print view, Django admin. None of these is part of either workflow. They are covered only by the smoke check in the access matrix.

### 1.6 Reproducible baseline: `docs/02_setup.md` and `scripts/team/`
Every command is documented and scripted:
- **Install:** `python3.12 -m venv .venv && . .venv/bin/activate && pip install -r requirements.txt -r requirements-test.txt`. `requirements-test.txt` pins pytest, pytest-django, coverage, requests, cosmic-ray, pip-audit, pyyaml, openapi-spec-validator, matplotlib and gunicorn. `npm ci` in `tests/team/e2e` installs Playwright and @axe-core/playwright, followed by `npx playwright install chromium`.
- **Pin versions:** `pip freeze > requirements-lock.txt`, recorded in `docs/tool_versions.md` together with node, Playwright, k6, ZAP, SonarQube and Lighthouse versions.
- **Start:** `scripts/team/run_server.sh`. For functional tests it runs `python manage.py runserver 127.0.0.1:8000`; for performance it runs `gunicorn hpl_ims.wsgi -w 2 -b 127.0.0.1:8000` (the same build for every run).
- **Seed synthetic data:** `scripts/team/seed_team.py`. It is deterministic, has a fixed RNG seed, and creates known users (`hod_it`, `hod_hr`, `admin`, `user_it_1`, `user_hr_1`, `superadmin`; synthetic passwords), known items (ST001 stock 10, reorder 5; ST002 stock 1; HK001 stock 0; …) and one requisition in **every state**. Upstream `seed_data` stays available but is random and is not used for tests.
- **Reset between runs:** `scripts/team/reset_db.sh` deletes the working DB, runs `migrate` and `seed_team.py`, and copies a golden snapshot `tests/team/data/golden.sqlite3`, which is used for performance runs so the starting data is identical. Tests use `DATABASES` from `tests/team/settings_test.py` (`DJANGO_SETTINGS_MODULE=tests.team.settings_test`), so the committed `db.sqlite3` is never touched.
- Smoke check: `python manage.py check` and a login as each seeded role.

---

## 2. Area ownership and member responsibilities (Doc §6)

The group has three members, so each member owns one of the three course areas (area 3 is **not** split), each member writes and automates two use cases, and the shared test-management work is divided into three equal parts.

| Member | Name (roll no.) | Owned area | Use cases | Share of test management |
|---|---|---|---|---|
| **Member 1 (M1)** | M. Tahir Habib (24I-3087) | **(1) Static analysis, white-box, mutation, CI:** SonarQube, hand-calculated cyclomatic complexity, unit tests (100% stmt/branch), MCC + MC/DC, Cosmic Ray + custom operators, GitHub Actions gate, documented fix PR and blocked PR | UC-01, UC-03 | Test plan (§4.1), estimation (§4.2), test completion report (§4.8), final PDF and zip (§13) |
| **Member 2 (M2)** | Abdul Rehman (24I-3001) | **(2) API testing and data generation:** OpenAPI spec, generator, API/integration tests (EP, BVA, decision tables, state transitions), read-back and cross-workflow checks, endpoint weaknesses, regeneration demo | UC-02, UC-04 | Traceability matrix and requirements coverage (§4.5), defect management, RCA and Pareto (§4.6) |
| **Member 3 (M3)** | Asad Ahmed (24I-3057) | **(3) Use cases, usability, accessibility, security, performance:** use-case specification format and the Playwright E2E harness, usability task and keyboard tests, Lighthouse/axe and the fixed screen, access matrix, ZAP, control review, pip-audit, k6 runs, recovery test | UC-05, UC-06 | Risk register and exit criteria (§4.3, §4.4), weekly progress reports and GQM (§4.7), AI-use record (§12) |

- Each member also writes their own rows in the AI-use record and logs their own actual hours for the estimation comparison.
- Each member reviews the other members' shared documents before submission, so all three can explain every component in the viva (§16).

**The PDF states, and the viva checks:** "Each member owns at least one area and is examined on it" and "Every member commits their own work; commit history is checked in the viva."
- Each member commits the work of their own area from their own GitHub account and identity.
- Never commit under another member's name or identity. That counts as fabricated evidence.
- The area table in the PDF must match this division and the commit history.
- Each member must be able to re-run and defend every test in their owned area.

**Commit rule:** each member commits their own work from their own GitHub account and identity. Shared documents are edited through PRs with the author in the commit. No shared accounts.

---

## 3. Doc §2: Static analysis (Static analysis and metrics: 5 marks) [Owner: M1]

1. Run **SonarQube Community Build** locally (`docker run -d -p 9000:9000 sonarqube:community`) with `sonar-scanner` (`sonar-project.properties` at the repo root: `sonar.sources=core,inventory,requisition,hpl_ims`, `sonar.tests=tests/team`, `sonar.python.coverage.reportPaths=coverage.xml`, `sonar.exclusions=**/migrations/**,**/static/**`).
2. Run it **twice**: once at the baseline (no tests, coverage 0%) and once after the unit tests (coverage imported). Optionally run it a third time after the fixes.
3. Report in `docs/03_static_analysis.md`, with screenshots and an export from `api/measures/component`:

| Metric | What it shows | How we read it for this SUT |
|---|---|---|
| Cyclomatic complexity (per file and per function) | Number of independent paths; minimum number of tests for branch coverage | Hotspots such as `requisition/views.py` (`RequisitionCreateView.form_valid`, `create_requisition_api`) |
| Cognitive complexity | How hard the code is to understand (nesting is penalised) | Rule S3776 violations |
| Duplications (% lines, blocks) | Copy-paste risk | `create_requisition_api` and `update_requisition_api` validation blocks are duplicated, as is the requisition-number generation (model vs API) |
| Code smells / Maintainability rating | Maintainability problems | bare `except:`, `print` debugging, unused imports |
| Bugs / Reliability rating | Likely runtime errors | e.g. slice-then-filter (F5) if detected |
| Vulnerabilities and Security Hotspots / Security rating | Insecure code or configuration | hard-coded SECRET_KEY, DEBUG=True, ALLOWED_HOSTS (F8) |
| Coverage (line / condition) | Share of code exercised by tests | Baseline vs after unit tests |
| Technical debt (minutes) and debt ratio | Estimated remediation effort | Feeds risk PR-8 |
| Ratings A–E | Summary per quality attribute | Linked to the risk register |

4. **Hand-calculated cyclomatic complexity** for `RequisitionLineItemUpdateForm.clean_quantity_issued` (BR-1):
   - Draw the CFG (nodes = statements/decisions, including the short-circuit `item and …` as its own decision node). Diagram in `docs/figures/cfg_clean_quantity_issued.svg`.
   - Compute **V(G) = E − N + 2**, cross-check with **decisions + 1** (3 `if` + 1 `and` = 4 → V(G) = 5) and with the region count.
   - Get SonarQube's **function-level** value. The UI shows complexity per file, so in a custom quality profile set rule `python:FunctionComplexity` (S1541) to threshold 1. Each function's issue message then prints its complexity. Re-check V(G) against the baseline code before finalising.
   - Compare with that SonarQube function-level value. Sonar's Python complexity counts the function, `if`/`elif`, loops and Boolean operators, so it should match (5); explain any difference in how Sonar treats `raise`/`return`.
   - Use the basis paths as test cases (they feed §6).
   - Optional second function: `Requisition.is_pending_action` (BR-2).

---

## 4. Doc §2: Test plan and test management (Test plan, estimation and traceability: 7 marks; Risk register and exit criteria: 5 marks) [Shared: M1 §4.1, §4.2, §4.8; M2 §4.5, §4.6; M3 §4.3, §4.4, §4.7]

### 4.1 Test plan → `docs/04_test_plan.md` (living; version table at the top, updated weekly) [M1]
Sections, following the structure of ISO/IEC/IEEE 29119-3:
1. **Scope:** items and features to be tested and not to be tested (from §1.5).
2. **Approach by risk level:** the table from §4.3 shows how each risk level maps to techniques and depth.
3. **Roles:** M1 (area 1), M2 (area 2), M3 (area 3), use cases and shared documents as in §2.
4. **Environment:** OS, CPU and RAM of each machine, Python 3.12, Django version (locked), Chromium version, Node LTS, Docker. CI: `ubuntu-latest`. Recorded in `docs/tool_versions.md`.
5. **Test data:** synthetic data only (`seed_team.py`) plus generator output (§7). No real personal data.
6. **Schedule:** §14.
7. **Entry criteria:** baseline reproducible from the documented commands; seed script green; scope signed off by all members; CI skeleton running.
8. **Exit criteria:** §4.4.
9. **Suspension criteria:** the SUT fails to start or seed; a blocker defect stops ≥ 30% of planned cases; CI is unavailable for > 24 h; environment drift (version mismatch).
10. **Resumption criteria:** blocker fixed or worked around and smoke suite green; environment restored to the pinned versions; re-run the suspended suite from the start.
11. **Risks:** a link to the risk register.
12. **Deliverables:** the list in §13.

### 4.2 Estimation → `docs/05_estimation.md` [M1]
- A three-point (PERT) estimate **per area**: E = (O + 4M + P) / 6, σ = (P − O) / 6. Areas: setup and scope, static analysis, unit and MCC, mutation, CI, OpenAPI and generator, API tests, use cases and E2E, usability and a11y, security, performance and recovery, test management and reporting.
- Each member (M1, M2, M3) logs their own actual hours in `docs/effort_log.csv` (date, member, area, hours, note).
- At the end: a table of estimate vs actual, variance %, and an explanation of the largest deviations.

### 4.3 Risk register → `docs/06_risk_register.md` (8+ product risks, 2+ project risks, 5×5 matrix) [M3]
Score = Likelihood (1–5) × Impact (1–5). Levels: **High ≥ 15, Medium 8–14, Low ≤ 7**.

| ID | Risk | L | I | Score | Technique and depth |
|---|---|---|---|---|---|
| PR-1 | A non-Admin (HOD or initiator) can issue items (F3) | 5 | 5 | 25 H | Access matrix in Playwright, API negative tests, decision table, security review; **deep** |
| PR-2 | Stock deducted wrongly, twice or below zero (F4/F7) | 4 | 5 | 20 H | BVA on BR-1, state-transition tests, duplicate and repeated-request checks, recovery test, mutation; **deep** |
| PR-3 | HOD approves outside their department, or Admin approves (F4) | 4 | 5 | 20 H | Decision table and MCC/MC-DC on BR-2, access matrix; **deep** |
| PR-4 | An invalid state transition is accepted (e.g. issued → authorized) | 4 | 4 | 16 H | State-transition testing (all valid transitions plus ≥ 1 invalid from each state); **deep** |
| PR-5 | Partial failure during issue leaves inconsistent state (no rollback) | 3 | 5 | 15 H | Recovery test with a test double, read-back checks; **deep** |
| PR-6 | An API input crashes the server (500) or creates orphan records (F5/F6) | 4 | 3 | 12 M | EP and 3-point BVA from generated data, invalid JSON and types; **standard** |
| PR-7 | Error messages do not explain the fix; the form is not keyboard-operable or accessible (F10) | 3 | 3 | 9 M | Playwright usability and keyboard test, Lighthouse, axe; **standard** |
| PR-8 | Session or configuration weaknesses: DEBUG pages leak information, insecure cookies (F8) | 3 | 3 | 9 M | ZAP passive scan, configuration review, pip-audit; **standard** |
| PR-9 | Approval or issue screen too slow under concurrent use (SQLite locking) | 2 | 3 | 6 L | k6 at 1 and 5 VUs; **light** |
| PR-10 | Notifications missing or duplicated | 2 | 2 | 4 L | API read-back assertions; **light** |
| PJ-1 | Uneven workload or commit history across the three members; a member unable to defend their area in the demo | 5 | 4 | 20 H | One area per member (§2); each member commits their own work; cross-review of shared documents; viva rehearsal for all three; no commits under another member's identity |
| PJ-4 | Schedule: 3 days to the hard deadline (no late submissions) | 5 | 5 | 25 H | 3-day plan (§14), scope cut line, submit early on Sunday |
| PJ-2 | Tool and infrastructure problems: SonarQube in CI, ZAP, Lighthouse login, Python 3.14 too new for Django 4.2 | 4 | 3 | 12 M | Day-0 setup with `uv` Python 3.12 and Docker images (k6, sonar-scanner, ZAP); documented fallbacks |
| PJ-3 | Repository licence unclear (F1); repo cannot be changed | 2 | 4 | 8 M | Record the README's licence statement and justification in the test basis |

- A 5×5 heat-map figure (`docs/figures/risk_matrix.png`, generated by a script) shows the risk IDs placed in cells.
- Each risk links to the test cases (RTM), defects (GitHub issue numbers) and findings. **Residual risk** is assessed in the completion report.

### 4.4 Exit criteria (measurable; also used as the release criteria in the final report) [M3]
| ID | Criterion | Target | Tied to | Type |
|---|---|---|---|---|
| **EC-1** | Access-control and stock-integrity defects | **0 open Critical/High** defects for PR-1/PR-2/PR-3 (fixed and verified by a re-run) | PR-1, PR-2, PR-3 (highest) | Security / functional |
| **EC-2** | White-box adequacy of the business-rule module | **100% statement and 100% branch coverage** of in-scope logic, and **mutation score ≥ 80%** (killed / non-equivalent). The 80% initial value is revised **once** in W4 from measured evidence (§8.2); any change is recorded in the test plan's version table. | PR-2, PR-4 (highest) | Functional |
| **EC-3** | Performance of `GET /requisition/{pk}/hod-approval/` at 5 VUs | **p95 ≤ 800 ms and unexpected failures < 1%** in both 5-VU runs (§11) | PR-9 | Performance |
| EC-4 (extra) | Requirements coverage | 100% of FR/BR have ≥ 1 passing test | all | Functional |
| EC-5 (extra) | Accessibility of the fixed screen | 0 serious or critical axe violations after the fix | PR-7 | Usability |

**Release criteria for the final PDF:** EC-1, EC-2 and EC-3, shown as actual vs target.

### 4.5 Traceability matrix → `docs/07_rtm.csv` (+ a rendered table in the PDF) [M2]
Columns: Req/BR ID → risk ID → technique → test case IDs (unit / API / E2E / security / perf) → automated test file::name → latest result → defect IDs.
- Test IDs follow the pattern `UT-xx`, `API-xx`, `E2E-UCn-x`, `SEC-xx`, `PERF-xx`, `REC-xx`. Each pytest and Playwright test name contains its ID, so the matrix can be checked against the code.
- A script `scripts/team/rtm_check.py` parses the JUnit XML results and fails if an FR/BR has no passing test. It outputs **requirements coverage %**.

### 4.6 Defect management → GitHub Issues [M2]
- Issue template `defect.yml` with fields: steps, expected, actual, evidence link (CI run, Playwright trace, screenshot), environment, linked risk, linked test ID.
- Labels: `severity:S1-critical … S4-low`, `priority:P1 … P4`, `status:new / triaged / in-progress / fixed / verified / reopened / closed`, `triage:fix / defer / wont-fix / duplicate / not-a-bug`, and category labels for the Pareto chart: `cat:access-control`, `cat:validation`, `cat:data-integrity`, `cat:error-handling`, `cat:security-config`, `cat:accessibility`, `cat:docs-mismatch`, `cat:performance`.
- Lifecycle: new → triaged (in the weekly triage meeting; decision recorded as a comment) → in-progress → fixed (linked PR) → verified (test green) → closed. A reopen is counted.
- **Root cause analysis** for at least 2 major defects (**F13 "default issue deducts no stock"** and F3 "anyone can issue"; F4 is the third candidate; **backups** if either is not confirmed: F6 orphan requisition and 500 on the create API, F7 combined over-issue or negative stock, F5 item-details crash): **5 Whys** and a **fishbone** diagram (categories: Requirements/Docs, Design, Code, Process/Review, Tools/Tests, Environment). Add **corrective actions** (code fix plus regression test) and **preventive actions** (a role-check mixin policy, an access-matrix test in CI, a custom mutation operator). Output: `docs/09_rca.md` with figures.
- **Pareto by category:** `scripts/team/export_issues.py` (`gh api` → CSV) and `pareto.py` (matplotlib: bar chart sorted by count plus a cumulative-percentage line) → `docs/figures/pareto.png`, with a short interpretation (roughly 80/20).
- Every API, accessibility, security and performance finding records **root cause, severity, risk ID and fix** (required in the PDF, Doc §6).

### 4.7 Weekly progress reports → `docs/weekly/week-N.md` (one per week, committed on the same day each week) [M3]
- Planned vs actual tasks, burn-down of planned test cases (designed / automated / passing), effort vs estimate.
- **Control actions** (e.g. "Lighthouse login failed → switch to puppeteerScript; reassign 4 h from perf to a11y").
- **GQM:** Goal = "Assess release readiness of the Requisition WF1/WF2 from the tester's viewpoint."
  - Q1 "How defect-prone is the module?" → **defect density** = confirmed defects / KLOC of in-scope code (state the measured LOC).
  - Q2 "How completely are requirements verified?" → **requirements coverage** = FR/BR with ≥ 1 passing test / total.
  - Q3 "How effective are the fixes?" → **reopen rate** = reopened / fixed.
  - Each week's values go in a trend table and are interpreted in context (for example, "density rose because the API suite started, not because quality fell").

### 4.8 Test completion report → `docs/10_completion_report.md` [M1]
Contents: what was tested and what was not (with reasons), deviations from the plan, open defects (with triage), **residual risk per risk ID** (scored again after testing), exit-criteria status (actual vs target), the estimation comparison, and a **release or hold recommendation** based on the evidence. If the access-control defects are still open, the recommendation is HOLD.

---

## 5. Test design techniques applied (Doc §2, "apply each technique wherever it fits")

Each executable case is counted once per test level. The case catalogue (`docs/08_test_design.md`) lists every case by ID.

### 5.1 Equivalence partitioning (every valid and invalid class, one invalid value per test)
| Input | Valid classes | Invalid classes |
|---|---|---|
| `action` (hod-approval) | authorized; sent_back; rejected | empty; unknown value ("approve"); multiple values |
| `rejection_reason` (when action=rejected) | non-empty text | empty; whitespace-only (check whether it is accepted) |
| `sent_back_reason` (when action=sent_back) | non-empty | empty |
| `notes` | empty; text | very long text (check for no 500) |
| `items-N-quantity_issued` | 0; 1..min(req, stock) | negative; > requested; > stock; non-numeric; empty; decimal |
| formset management fields | correct TOTAL/INITIAL | missing; tampered `id` (another requisition's line) |
| `pk` path parameter | an existing requisition in scope | non-existent; out of department; wrong status; non-integer (URL 404) |
| Role (session) | HOD in department; Admin | anonymous; initiator; HOD in another department; HOD without a department; super_admin |
| create API `purpose` | ≥ 10 characters | missing; empty; < 10; whitespace-padded to < 10; non-string |
| create API `items` | 1..n valid | missing; empty list; item id missing; non-existent id; inactive item; qty < 1; qty non-integer |
| request body (JSON endpoints) | valid JSON | malformed JSON; wrong content type; GET on a POST-only endpoint (405) |
| item search `q` / `type` | match; no match; stationery; housekeeping | unknown type (and the F5 crash) |

### 5.2 Boundary value analysis (3-point: just below, exactly at, just above every limit)
| Limit | Values |
|---|---|
| quantity_issued lower bound 0 | −1, 0, 1 |
| quantity_issued ≤ quantity_requested (e.g. req = 4) | 3, 4, 5 |
| quantity_issued ≤ stock (e.g. stock = 4 < req = 6) | 3, 4, 5 |
| stock edge: stock = 0 item (HK001) | issue 0 is valid; issue 1 is rejected |
| create qty ≥ 1 | 0, 1, 2 |
| purpose length ≥ 10 (after strip) | 9, 10, 11 |
| items count ≥ 1 | 0, 1, 2 |
| post-issue stock vs reorder level (`is_low_stock` ≤ reorder) | reorder−1, reorder, reorder+1 (unit level) |
| stock_status at 0 | −1 (impossible, guarded), 0, 1 (unit level) |

Values come from the **generator** for the API level (§7) and are written in the tests for the unit level.

### 5.3 Decision tables (every rule with ≥ 2 conditions)
- **DT-1 (BR-2 approval authority):** C1 role = hod, C2 department set, C3 same department, C4 status = pending_hod, plus a separate column for role = admin (to show F4). Full table of 2⁴ = 16 combinations, with infeasible ones marked (C3 is false when C2 is false), and the expected outcome (200 form / 404).
- **DT-2 (reason required):** action ∈ {authorized, rejected, sent_back} × rejection_reason empty/filled × sent_back_reason empty/filled → valid / error on a named field.
- **DT-3 (BR-1 issue acceptance), full table:** conditions C1 `qty < 0`, C2 `qty > requested`, C3 `qty > stock`. All 2³ = 8 combinations are listed. Infeasible rows are marked: C1 = T makes C2 and C3 false when requested and stock are ≥ 0. The expected outcome for each row is accept, or the specific message. The check order (negative → requested → stock) decides which message appears when C2 and C3 are both true. That case is tested explicitly with req = 6, stock = 4, qty = 7.
- **DT-6 (create/update API validation):** C1 purpose present and ≥ 10 after strip, C2 items non-empty, C3 every item has an id, C4 every qty ≥ 1, C5 the item exists and is active. Rows: all true, plus each condition false on its own (the validation short-circuits, so the first failing check decides). Expected: 200 and created, or 400 with a named error. For C5 the expected result is 400; the observed result (F6) is 500 with an orphan requisition.
- **DT-4 (issue permission):** role ∈ {admin, hod, initiator, anon} × status authorized / not → expected vs observed (F3).
- **DT-5 (update API):** owner? × status ∈ editable? × is_resubmission → outcome.

### 5.4 State-transition testing (BR-3)
States: draft, pending_hod, sent_back, authorized, rejected, issued, cancelled. The state diagram goes in `docs/figures/state_machine.svg`.
- **All valid transitions** (confirmed against the baseline code before the test basis is frozen): pending_hod→authorized, pending_hod→sent_back, pending_hod→rejected (HOD); pending_hod→cancelled, draft→cancelled (initiator); sent_back→pending_hod (resubmit); authorized→issued (Admin). `draft` cannot be entered (F12), so draft→cancelled is tested with a fixture row and recorded as a dead state. No `draft → pending_hod` submit path exists in the code.
- **At least one invalid transition from every state:** draft→authorized (HOD approve on draft); pending_hod→issued (issue before approval); sent_back→authorized (approve a sent-back requisition) and sent_back→cancelled (cancel is refused); authorized→authorized (approve again, HOD) and authorized→cancelled; issued→issued (repeat issue: no duplicate transaction) and issued→authorized (Admin re-approval, F4); rejected→issued; cancelled→authorized.
- Run at the unit level (model `can_be_*` and view querysets) and at the API level (HTTP status plus read-back of the persisted state).

### 5.5 Use-case testing: §9.1. MCC / MC/DC: §6.2.

---

## 6. White-box unit testing (16 marks) [Owner: M1] → `tests/team/unit/`

### 6.1 100% statement and branch coverage of all server-side business logic
- Tools: **pytest + pytest-django + coverage.py** (`--branch`). The config lives in `pyproject.toml` / `.coveragerc`:
  - `source = requisition, inventory, core`. Fully included: `requisition/models.py`, `requisition/forms.py`, `requisition/views.py`, `inventory/models.py`, `core/models.py`. **Every view behind an endpoint in API scope is also covered**: `inventory.views.get_item_details`, `core.views.login_view`/`logout_view`, `notifications_api`, `mark_notification_read`, `mark_all_notifications_read`. Function-level scoping uses `# pragma` boundaries or a dedicated coverage `include` list, and is documented.
  - `omit`, each with a written reason in `docs/11_unit_testing.md`: migrations (generated schema, no logic), `admin.py`/`apps.py`/`urls.py` (configuration only), `core/forms.py` and the remaining `core/views.py` (Super Admin user and department management and Excel upload: not part of either workflow and no endpoint in scope), `inventory/forms.py` and the remaining `inventory/views.py` (item and location CRUD, stock adjustment: not part of WF1/WF2), `scripts/` and `seed_data.py` (test-data tooling). `sonar.coverage.exclusions` is set to **exactly** the same list so that the Sonar and coverage.py figures agree.
  - `fail_under = 100` for the in-scope report (CI gate).
- Approach: Django `RequestFactory` / test client for views, model-level tests for `can_be_*`, `is_pending_action`, `save()` numbering, `get_total_*`, stock status, line-item status, `Item.save` initial transaction, `Notification.get_icon`, `User` role properties and pending counts. Form tests cover every branch of `clean_quantity_issued`, `clean_quantity_requested` and `HODActionForm.clean`.
- **All four business rules** get dedicated unit tests (UT-BR1-*, UT-BR2-*, UT-BR3-*, UT-BR4-*).
- **Uncovered code**: any line that remains uncovered is listed in `docs/11_unit_testing.md` with its reason (for example, a defensive `except` in `Item.save` that cannot be reached without patching; it is covered with a mock, or marked `# pragma: no cover` with a written justification). Exclusions are kept to a minimum and each is defended in writing.
- Evidence: HTML coverage report (`reports/coverage/`), `coverage.xml` sent to SonarQube, and a CI artifact.

### 6.2 Critical module: complete MCC, then MC/DC pairs from the MCC tables
Critical module: **BR-2 (approval authority) and BR-1 (issue quantity)**.
- Decisions analysed:
  - D1 `is_pending_action`: `user.is_hod and status=='pending_hod'` → `user.department and initiator.department == user.department`, then `elif user.is_admin and status=='authorized'`.
  - D2 `clean_quantity_issued`: `item and qty_issued > item.quantity_total`.
  - D3 `HODActionForm.clean`: `action == 'rejected' and not rejection_reason`; `action == 'sent_back' and not sent_back_reason`.
  - D4 `HODApprovalView.get_queryset`: `user.is_hod and user.department`.
- For each decision, the **complete MCC truth table**: every combination of atomic conditions. Combinations that short-circuit evaluation hides, and infeasible ones, are marked and explained. Each feasible row becomes a test (UT-MCC-Dx-row).
- **MC/DC pairs** come from the MCC table: for each condition, a pair of rows where only that condition changes and the decision outcome flips. The minimal MC/DC set (N+1 tests per decision) is listed next to the full MCC set.
- Output: `docs/11_unit_testing.md` (tables) and parametrised tests whose IDs match the table rows.

---

## 7. API and integration testing (10 marks) and automated test data generation (7 marks) [Owner: M2]

### 7.1 OpenAPI specification → `tests/team/datagen/openapi.yaml` (OpenAPI 3.1)
- Paths: `/login/` (POST form, session), `/requisition/api/create/` (POST JSON), `/requisition/{pk}/api/update/` (POST JSON), `/requisition/{pk}/hod-approval/` (GET, POST form), `/requisition/{pk}/issue/` (GET, POST form with the formset), `/requisition/{pk}/` (GET, read-back), `/requisition/{pk}/cancel/` (GET), `/requisition/api/items/` (GET q, type), `/inventory/api/item-details/` (GET q, type), `/api/notifications/` (GET).
- Each schema carries **constraints**: `minLength: 10` (purpose), `minimum: 1` (qty), `minItems: 1`, `enum` (action, type). Rules that depend on runtime data are vendor extensions, e.g. `x-maximum-ref: [quantity_requested, item.quantity_total]` on `quantity_issued`. Security scheme: `cookieAuth` (sessionid) plus a CSRF header/field.
- **Single oracle = expected behaviour.** The spec's `responses` describe the **expected** (correct) behaviour from the test basis, for example 403 for an HOD issue and 400 for a non-existent item. Where the baseline behaves differently, the observed response is recorded as `x-observed` with the GitHub issue number. The generator and the tests always assert the expected response. A mismatch is therefore a failing test linked to a defect (see the CI policy in §8.2). The spec is validated with `openapi-spec-validator` in CI.
- Inputs without a natural limit are stated explicitly in the spec: `notes` has no limit, which gives a test of a very long value but no BVA. Create `qty` has only a lower bound, so the BVA covers that one side. This makes the claim "BVA on every limit" checkable.

### 7.2 Generator → `tests/team/datagen/generator.py`
- Reads `openapi.yaml`. For every parameter and body property it produces:
  - **EP classes:** valid classes, plus invalid classes (type, missing/required, enum outside, below min, above max, length). Each invalid case changes **one** field and keeps the others valid.
  - **3-point BVA values:** min−1, min, min+1 and max−1, max, max+1 for numeric limits and length limits. `x-maximum-ref` limits are resolved at test time against the seeded data.
  - Output: `generated/cases.json` (deterministic; sorted; includes a hash of the spec version) and a readable `generated/cases.md`.
- **The API tests must use this output.** `tests/team/api/conftest.py` loads `cases.json` and parametrises tests from it. **Every field value** sent in an API test comes from the generator. Only the *context* (logged-in role, requisition state, seeded stock) comes from fixtures. No property-based or random libraries are used for API data; `hypothesis` is not used.
- Unit tests for the generator itself (`tests/team/datagen/test_generator.py`).
- **Regeneration demo:** change two constraints (e.g. purpose `minLength` 10 → 15, and add `maximum: 50` to create `qty`). Regenerate, show the `cases.json` diff, and run the API suite to show which tests now expect different results. Record the predicted vs actual failures. Commit this as a PR so the change is visible. Rehearse it for the viva live task (§16).

### 7.3 API tests → `tests/team/api/` (pytest + requests, live server started by a fixture, DB reset per test module)
- A session helper logs in as each role (GET the login page for the CSRF token, then POST the credentials).
- Coverage:
  - **EP and 3-point BVA on every input** of every in-scope endpoint, from the generator.
  - **Decision tables** DT-1..DT-5 over HTTP.
  - **State transitions** (§5.4) over HTTP.
  - **Rule rejections:** BR-1 over-issue, reason missing, purpose too short. **Invalid transitions** and **repeated requests:** POST the same issue twice, POST the same approval twice, double-submit the create call; assert **no duplicate** transactions, line items or notifications.
  - **Read-back of shared records after every success and every rejection:** requisition status, approver/issuer, line `quantity_issued`, `Item.quantity_total` (through `/requisition/api/items/` and through the ORM against the same SQLite file), Transaction count and values, Notification count.
  - **Cross-workflow checks:** WF1 approve → WF2 issue → stock and transactions; WF1 reject → WF2 issue is denied; sent_back → resubmit → approve → issue.
- **API coverage criteria**, following the black-box REST coverage criteria of Martín-López, Segura & Ruiz-Cortés (2019). If the course slides use a different list, align with them. All are met and measured by `tests/team/api/coverage_report.py`, which compares the recorded requests and responses with the spec.
  - **Input criteria:** (1) path coverage; (2) operation coverage, including unsupported methods (405); (3) parameter coverage (every parameter and body field); (4) parameter-value coverage (every enum value and boolean; every EP class); (5) content-type coverage of requests (form, JSON, malformed or wrong type).
  - **Output criteria:** (6) status-code **class** coverage (2xx/3xx/4xx observed per operation); (7) status-code coverage (every documented code); (8) response body-property coverage (every documented property asserted); (9) response content-type coverage (JSON vs HTML redirect).
  - Output: `reports/api_coverage.md` with a table of each criterion and its percentage.
- **Endpoint weaknesses report** (`docs/12_api_findings.md`): F3, F4, F5, F6, 302 instead of 401 on JSON APIs, error bodies leaking exception text (`'Server error: …'`), no idempotency or concurrency guard. Each records root cause, severity, risk ID, fix and GitHub issue number.

### 7.4 Integration (Django test client, `tests/team/integration/`)
- Transaction atomicity of the issue, cross-model consistency, and the recovery test (§11.3).

---

## 8. Mutation and CI quality gate (8 marks) [Owner: M1]

### 8.1 Mutation testing → `tests/team/mutation/`
- Tool: **Cosmic Ray**, chosen because it supports custom operators through plugins. Targets: the business-rule module `requisition/forms.py`, `requisition/models.py` and the WF1/WF2 functions in `requisition/views.py`. Test command: `pytest tests/team/unit -x -q`.
- **Runtime control:** each mutant restarts pytest-django. The targets are therefore restricted to the business-rule functions: `forms.py` fully, the `can_be_*`/`is_pending_action` functions in `models.py`, and `HODApprovalView` plus `IssueItemsView` in `views.py`, chosen through Cosmic Ray's module path and exclusion filters. The run uses the local/parallel executor and a fast unit-only test command with `--reuse-db`. Target: the PR job finishes in under 20 minutes. Measure this in W2.
- **Early baseline (W2):** run mutation on the partial suite and **archive the survivor list**. This guarantees there are at least 15 real survivors to analyse before the suite reaches 100% (otherwise too few may survive). The W2 run and the final run are both reported.
- **Custom operators** (package `tests/team/mutation/sqe_operators`, registered through Cosmic Ray's plugin entry point. In recent versions this is an *operator provider* under `cosmic_ray.operator_providers`; **check the group name against the pinned Cosmic Ray version** in the W0 spike):
  1. **WorkflowStatusSwap (BR-3):** replaces requisition status literals (`'pending_hod'`, `'authorized'`, `'issued'`, `'sent_back'`, `'rejected'`) in comparisons and assignments with another valid status.
  2. **DropConjunct (BR-2):** in `A and B` authority checks, replaces the expression with `A` or with `B`, removing one condition (a role or department check).
  3. **StockDeltaOffByOne (BR-1/BR-4):** `x -= y` → `x -= y + 1` / `y - 1`, and `qty > limit` → `qty > limit + 1` in quantity checks.
  - Each operator has its own unit tests.
- Run it, then record the **mutation score** (killed / (total − equivalent)) at baseline.
- **Analyse at least 15 surviving mutants** (`docs/13_mutation.md`): for each one, mutant ID, location, diff, classification (**equivalent / missing test / weak assertion**) and action. **Kill every mutant that can be killed** by adding or strengthening tests, then re-run and report the score before and after.

### 8.2 GitHub Actions → `.github/workflows/ci.yml` (triggers: `pull_request` to main, plus `push` to main)
Jobs (each one is a required status check):
1. `unit`: install, `pytest tests/team/unit --cov --cov-branch`, `coverage report --fail-under=100` (in-scope config). Uploads coverage.xml and the HTML report.
2. `api`: start the server (seeded), run the generator, check that `cases.json` is up to date with the spec, run `pytest tests/team/api tests/team/integration`, run the API coverage report with its threshold.
3. `e2e`: Playwright with Chromium (use cases, usability, keyboard, access matrix, axe); uploads the Playwright HTML report and traces.
4. `mutation`: Cosmic Ray on the business-rule module. A script fails the job if the score is below the threshold.
5. `sonarqube`: a `sonarqube:community` service container (`SONAR_ES_BOOTSTRAP_CHECKS_DISABLE=true`), poll `api/system/status` until UP, change the default admin password and generate a token through the web API. Then **create a custom quality gate through the web API using *overall-code* conditions**: overall coverage ≥ 100% on the in-scope sources (same exclusions as `.coveragerc`), bugs = 0, vulnerabilities = 0, reliability and security rating = A, and duplicated lines ≤ the justified %. Set it as the default gate and run `sonar-scanner -Dsonar.qualitygate.wait=true`. The "new code" conditions of the Sonar way gate are **not used**: every CI run is a first analysis on a fresh Community container (no branch/PR analysis), so those conditions would never fail. The gate script is `scripts/team/sonar_gate.sh`.
6. `deploy`: `needs: [unit, api, e2e, mutation, sonarqube]`, runs only on `main`. It publishes the test reports (GitHub Pages) as the "deployment", so a failing gate blocks deployment.
- **No escape hatches:** no `continue-on-error`, `|| true` or `set +e` anywhere in the workflows, and no `if: always()` on gate steps. Report-upload steps use `if: failure() || success()` and are not gates. A `lint-ci` job greps the workflow files for the forbidden patterns and fails if it finds any.
- **What "all tests" means in CI:** unit, API/integration (including recovery), E2E/use cases, usability and keyboard, access matrix, axe, and generator self-tests. k6 load runs and Lighthouse are run **manually** under controlled conditions (the same machine and data are needed for comparable numbers), and the reason is documented. A 10-second k6 smoke run is added as a non-measuring CI job.
- **Defect-revealing tests vs the gate (policy):** the gate must stay meaningful, and `main` must stay green.
  1. Tests that expose a confirmed but unfixed defect are developed on the defect's branch and **enter `main` only together with the fix**, through that defect's fix PR. For F3 this is exactly the "fails before, passes after" PR.
  2. **F3 and F4 are both fixed** through their own PRs (both mandatory: EC-1 requires it).
  3. Defects that are triaged as *deferred* (not fixed before release) are tested with `pytest.mark.xfail(strict=True, reason="GH-#n")` / Playwright `test.fail()`. With strict mode the test **fails if the defect disappears**, so it is a tracked, issue-linked expectation and not an escape hatch. These markers are listed in the completion report and counted as open residual risk.
  4. Evidence of failing runs (red CI before the fix) is kept through the run links in the PRs.
- **Branch protection** requires all jobs, so a failure **blocks merge**.
- **Threshold justification** (`docs/14_ci_gate.md`): based on the measured baseline. Coverage 100% (Doc requirement). Mutation ≥ X%, where X = measured score after killing the killable mutants, rounded down by a small margin for flaky tests (the margin is justified). Sonar: "Sonar way" conditions, plus coverage on new code ≥ 90%.

### 8.3 Required PR evidence
- **Documented fix PR (fails before, passes after):** fix F3 by adding an Admin role check to `IssueItemsView`. Commit 1 adds the failing access test (e.g. `SEC-03 HOD issue is denied`), and CI goes **red** (the run link is recorded). Commit 2 adds the fix, and CI goes **green**. Merge it. The PR description documents the defect, root cause and fix, links the GitHub issue, and the issue moves to fixed → verified.
- **Blocked PR:** a PR that introduces a regression (e.g. changes `qty_issued > qty_requested` to `>=` in BR-1, or deletes a test so coverage drops). The pipeline fails and merge is blocked. Leave it **open and unmerged** (or closed unmerged), with a screenshot of the blocked merge button and a link to the failing run.
- **Mandatory:** fix F4 through a second PR. Restrict `HODApprovalView` to HODs on `pending_hod` only. It follows the same fails-before, passes-after pattern.

---

## 9. Use cases, usability and accessibility [Owner: M3; use cases: 2 per member]

### 9.1 Use-case specification (3 marks) and automation (6 marks) → `docs/15_use_cases.md`, `tests/team/e2e/uc/`
Two use cases per member, 6 in total. Each one has: ID, actor, related FR/BR, preconditions, trigger, main success flow, **≥ 2 alternative flows**, **≥ 2 exception flows**, postconditions (success and failure).

| UC | Owner | Title | Alternative flows (examples) | Exception flows (examples) |
|---|---|---|---|---|
| UC-01 | M1 | HOD authorizes a requisition | A1 approve with notes; A2 open from the notification link instead of the dashboard | E1 requisition from another department → not listed, direct URL 404; E2 already actioned by another HOD → 404 / not listed |
| UC-02 | M2 | HOD sends a requisition back for revision (main: choose *Send back*, enter comments, submit → `sent_back`) | A1 HOD switches to *Reject* with a reason instead (→ `rejected`); A2 HOD changes their choice of action (Authorize → Send back) before submitting | E1 send back without comments → error, status unchanged; E2 reject without a reason → error, status unchanged |
| UC-03 | M1 | Admin issues an authorized requisition in full (main: dashboard → Issue → defaults → submit) | A1 open from the requisition detail page / notification; A2 multi-line requisition issued in one submit | E1 quantity > stock → error, nothing persisted; E2 requisition already issued (another tab) → 404, no duplicate |
| UC-04 | M2 | Admin issues a partial quantity (main: issue less than requested on one line → `issued`, line shows "Partial") | A1 issue 0 on one line and full on another (no transaction for the 0 line); A2 stock lower than requested, so issue exactly the available stock | E1 quantity > requested → error; E2 negative quantity → error |
| UC-05 | M3 | Initiator creates a requisition (FR-14; main: create screen → purpose ≥ 10 characters, one item, qty ≥ 1 → submit → `pending_hod`, the department's HODs are notified) | A1 several line items in one requisition; A2 remove a line before submitting | E1 purpose shorter than 10 characters → error, nothing persisted; E2 quantity 0 → error, nothing persisted |
| UC-06 | M3 | Initiator revises a sent-back requisition (FR-15; main: open the `sent_back` requisition → change purpose/quantity → resubmit → `pending_hod`, send-back data cleared, HODs notified again) | A1 revise only the quantities; A2 add a line item while revising | E1 try to modify a requisition that is not `sent_back` (e.g. `authorized`) → refused, unchanged; E2 resubmit with an invalid value (purpose too short) → error, status stays `sent_back` |

**Assignment:** Member 1 (M. Tahir Habib) owns UC-01 and UC-03. Member 2 (Abdul Rehman) owns UC-02 and UC-04. Member 3 (Asad Ahmed) owns UC-05 and UC-06 and the shared E2E harness (page objects, global setup, logins) that all six use.

- **Every flow** (main, alternative and exception) is automated in **Playwright with Chromium**. Each test asserts **the result shown in the UI** (message text, status badge) **and the postconditions**: read back through the JSON API or a DB check helper (status, stock, transactions, notifications).
- Page Object Model (`tests/team/e2e/pages/`), a global setup that resets and seeds the DB, and per-role `storageState` logins.

### 9.2 Usability: automated task tests (Doc §3) → `tests/team/e2e/usability/`
- **UX-01 (WF1):** HOD opens the approval screen → chooses Authorize → submits → asserts the confirmation "…has been approved." **Keyboard navigation:** using only the keyboard. Native radio semantics apply: `Tab` enters the radio group **once**, and the **arrow keys** move between Authorize, Send back and Reject. `Space` selects. Assert the tab stops in order: radio group → Additional notes → (the conditional reason textarea, which appears only for Send back/Reject; checked in a second variant) → Submit. Assert that Submit becomes enabled through JavaScript after a selection, and that `Enter` on Submit submits the form and shows the confirmation. **The expected order is first recorded from the real DOM** (`document.activeElement` per step) in W2, then frozen in the test. If the order is illogical or an element cannot be reached (F10), log a defect.
- **UX-02 (WF2):** Admin opens the Issue screen → enters a quantity greater than stock (a BR-1 rejection) → asserts the error **explains what to correct** ("Insufficient stock. Available: N…") → corrects the value → submits → asserts "Items issued for requisition REQ-…".
- These two tests can also count as use-case tests (allowed by the Doc).

### 9.3 Accessibility evaluation → `tests/team/a11y/`
- **Lighthouse CI** (`lighthouserc.js`) with a **puppeteerScript login** for each key screen: the HOD approval screen (UC-01/02), the Issue screen (UC-03/04), the requisition create screen (UC-05) and the update screen (UC-06). Categories: **accessibility, best practices, SEO**. JSON and HTML reports.
- **axe-core** through `@axe-core/playwright`: a full scan (`AxeBuilder().analyze()`, WCAG 2.1 A/AA tags) of the same screens, plus the dashboards.
- **Merged findings table** (`docs/16_a11y_findings.md`): an issue found by **both tools is counted once**. Each issue records element/selector, rule, user impact, proposed fix, severity, risk (PR-7) and priority.
- **Fix one screen:** the HOD approval screen, which has the most issues (expected: the malformed label at line 57, contrast, radio group without fieldset/legend, focus visibility, `lang`/landmarks). Fix it in the MIS through a PR. **Re-run both tools** and present a **before/after** table (score and violation count per rule).
- Submit: the scripts, the Playwright HTML report, and the Lighthouse and axe reports from before and after.

---

## 10. Defensive security assessment (6 marks) [Owner: M3]
All work runs on the local copy only, with synthetic data and test accounts. Penetration-testing work is limited to passive inspection, source review and normal application actions.

### 10.1 Attack surface and access matrix → `docs/17_security.md`, `tests/team/e2e/security/access.spec.ts`
- **Routes and data for WF1/WF2:** the endpoint list from §7.1, the data each one reads or writes (§1.4), authentication (session cookie), CSRF, and input vectors.
- **Access matrix** (roles × actions; expected comes from the README and assumption A1):

| Action | HOD (same dept) | HOD (other dept) | Admin | Initiator | Anonymous |
|---|---|---|---|---|---|
| View HOD dashboard | allow | allow (own list) | — | deny | redirect to login |
| GET/POST approve on a pending requisition | **allow** | deny (404) | **deny (expected)** | deny | redirect |
| View Admin dashboard | deny | deny | allow | deny | redirect |
| GET/POST issue on an authorized requisition | **deny (expected)** | deny | **allow** | deny | redirect |
| View any requisition detail | own department | deny | allow | own | redirect |

- Playwright checks **at least 4 access decisions across HOD and Admin**, including allowed and denied actions. Planned set: SEC-01 HOD approves own-department requisition (allow); SEC-02 HOD approves other-department requisition (deny); SEC-03 HOD issues (expected deny; checks F3); SEC-04 Admin issues (allow); SEC-05 Admin approves (expected deny; checks F4); SEC-06 anonymous POST issue → redirect.
- For each check, record **role, action, expected, observed, evidence** (HTTP status, screenshot or trace, DB state). The results table is generated from the test run as `reports/access_matrix.json` → `.md`.

### 10.2 OWASP ZAP passive scan and control review
- Run ZAP (`zaproxy/zap-stable`) in daemon mode as a proxy. Playwright uses `proxy: { server: 'http://localhost:8080' }` and runs **both workflows**. **Loopback bypass:** Chromium sends traffic to localhost and 127.0.0.1 directly, without the proxy. Launch it with `args: ['--proxy-bypass-list=<-loopback>']`, or serve the SUT as `sut.test` (`/etc/hosts`, added to `ALLOWED_HOSTS`). Confirm in ZAP's History tab that the requests appear before relying on the scan. Export the ZAP HTML/JSON report and the alert list. Passive scanning only.
- Review **at least two controls**, with corroboration from source or configuration:
  1. **Session cookie attributes:** HttpOnly (Django default), Secure (not set; `SESSION_COOKIE_SECURE` missing), SameSite=Lax. Checked in ZAP, the browser cookie jar and `settings.py`.
  2. **Role checks on workflow endpoints:** results from §10.1, corroborated by `views.py` (missing `AdminRequiredMixin` on the issue view, admin branch in `HODApprovalView`).
  3. (extra) CSRF protection (middleware on, tokens in forms; JSON APIs require the token); DEBUG error page leaking information (F8); security headers (CSP missing, X-Frame-Options present).

### 10.3 Dependency audit
- **pip-audit** on `requirements-lock.txt` (exact installed versions recorded: Django, crispy-forms, crispy-bootstrap5, Pillow, pandas, openpyxl, and their dependencies), with JSON output. Note that the upstream `requirements.txt` is **unpinned** (`>=`), which is itself a finding. Optionally run OWASP Dependency-Check for the front-end libraries loaded from a CDN in `base.html`.
- Each relevant observation records affected component and version, evidence (advisory ID), likely impact, recommended correction and linked risk. If there are no findings, document the set of controls that were verified (this also earns credit).

---

## 11. Performance and recovery (5 marks) [Owner: M3]

### 11.1 Operation and targets (set before testing) → `docs/18_performance.md`
- **Operation:** `GET /requisition/{pk}/hod-approval/`, the WF1 key screen. It runs an authenticated, department-scoped query and renders the line items with stock. It is a read, so repeated runs do not mutate state and remain comparable. (Alternative: `GET /requisition/api/items/?q=ST` if a JSON operation is preferred.)
- **Targets:** 1 VU: p95 ≤ 300 ms and unexpected failures < 1%. 5 VUs: p95 ≤ 800 ms and unexpected failures < 1%.
  - Justification: an interactive form view should feel immediate (under about 1 s by common response-time guidance). The deployment is a single-department intranet with few concurrent approvers. SQLite and a 2-worker gunicorn on a laptop are the constraints. Any 4xx/5xx or failed check counts as an unexpected failure; there are no expected failures in this script.

### 11.2 k6 runs → `tests/team/perf/approval_screen.js`
- **Sessions:** each VU logs in on its first iteration. It GETs `/login/` for the CSRF token and POSTs the credentials, and k6's per-VU cookie jar keeps `sessionid`. Login requests are tagged `phase:login` and are **excluded** from the measured metrics. (k6 does not share cookies set in `setup()` with the VUs.)
- **Scenarios:** `warmup` (`constant-vus`, N VUs, 15 s), then `measured` (`constant-vus`, N VUs, **70 s**, `startTime: '15s'`). At that point all N users are already running, so the **≥ 60 s** measurement starts after the workload reaches N. Thresholds are defined on `http_req_duration{scenario:measured}` (p(95)) and on `http_req_failed{scenario:measured}` (rate), so the summary prints the measured p95 and the pass or fail result directly. Think time 1 s.
- **Targets are committed** (`docs/18_performance.md`, dated commit) **before the first run**, as evidence that they were set in advance.
- **Runs:** 1 VU × 2 and 5 VUs × 2, all on the **same build** (commit hash recorded), the **same machine**, and the **same starting data** (golden DB restored before each run).
- For each run, report **p95 (ms)**, **requests per second** and **unexpected failure %**, compared with the targets. Raw output: `--summary-export` JSON and `--out json` gzipped, under `tests/team/perf/results/`. Environment details (CPU, RAM, OS, Python, Django, gunicorn workers, k6 version) go in `env.md`. The interpretation (variance between repeated runs, effect of concurrency) is written in the report.

### 11.3 Controlled failure-and-recovery test → `tests/team/integration/test_recovery.py`
- Operation: **WF2 issue** (state-changing; writes Item, Transaction, Requisition and Notification).
- A **test double** (`unittest.mock.patch`) makes `Transaction.objects.create` (or `Item.save`) raise `django.db.OperationalError("database unavailable")` on the **second** line item. This simulates the database becoming unavailable before the write completes. The test uses `pytest.mark.django_db(transaction=True)` so the rollback is real.
- Pre-check: the view does not catch `OperationalError` (it propagates to a 500), and `formset.save()` runs **inside** the same `transaction.atomic()` block (code: it does). If a row turns out to be half-written, that is reported as a real finding.
- Assert: the response is an error, and the **persisted state** is unchanged: status `authorized`, both items' stock unchanged, 0 outward transactions, `quantity_issued` unchanged (check whether `formset.save()` was rolled back), 0 issued notifications.
- **Restore** the dependency (stop the patch), **retry** the same POST, and assert the final state: `issued`, stock decremented **once**, **exactly one** outward Transaction per line, one notification. A third repeated POST → 404 with no duplicates.
- Optional second recovery case: `create_requisition_api` with a failure after the header insert, which should reveal an orphan requisition (F6). If it does, log it as a defect.

---

## 12. AI-use record and academic integrity (Doc §7; viva 20 marks) [Shared: M3 keeps the file; each member writes their own rows]
- `docs/19_ai_use_record.md` is a table with: date, member, **tool** (e.g. Claude Code / Opus 5.5), **purpose**, **output** (file or commit), **what we checked or changed** (e.g. "verified every FR against `views.py`; corrected the BVA values; rewrote the RCA in our own words").
- **Keep prompts:** `docs/ai_prompts/` stores the exact prompts and session exports, **including the session that produced this plan**.
- Rules: every AI output is reviewed and each member must be able to explain it. No fabricated or edited evidence: reports, CI runs and screenshots come from real runs, and links point to the actual GitHub Actions runs. Nothing is copied from other groups or online sources. If another section uses the same repository, the work stays independent; keep the design history (dated commits) to show originality.

---

## 13. Final submission package (Doc §6)

### 13.1 Repository must contain
- [ ] Upstream reference and baseline commit (`docs/UPSTREAM.md`, tag `baseline-upstream`)
- [ ] Reproducible setup and reset instructions (`docs/02_setup.md`, `scripts/team/*`)
- [ ] Runnable scripts and test data (all of `tests/team/`, seed, golden DB, generator output)
- [ ] Tool versions (`docs/tool_versions.md`, `requirements-lock.txt`, `package-lock.json`)
- [ ] CI configuration (`.github/workflows/ci.yml`)
- [ ] The documented change (fix PR) and the blocked PR (links in `docs/14_ci_gate.md`)
- [ ] The `.git` folder **inside the zip**, so the history is kept

### 13.2 PDF report (`Project_24I-3087_24I-3001_24I-3057_B.pdf`) chapters [assembled by M1]
1. Title, the three members and roll numbers (24I-3087, 24I-3001, 24I-3057), section B, **public GitHub link**, **area ownership table** (§2)
2. System and scope (§1): repo, licence, commit, workflows, FRs, BRs, roles, shared records, test basis
3. Static analysis and cyclomatic complexity (§3)
4. Test management: test plan, estimation (estimate vs actual), **risk register and matrix**, exit criteria, **traceability table** and requirements coverage
5. White-box: coverage results, justification of uncovered code, MCC/MC-DC tables
6. API and integration: technique tables, coverage criteria, read-back and cross-workflow results, endpoint weaknesses
7. Test data generation: spec, generator, regeneration demo
8. Mutation and CI: score, custom operators, 15+ survivors analysed, thresholds, fix PR, blocked PR
9. Use cases and automation results (Playwright report link)
10. Usability and accessibility: task and keyboard tests, findings, before/after
11. Security: access matrix results, ZAP, controls, dependency audit
12. Performance and recovery: targets, 4 runs, interpretation, recovery evidence
13. Defects: issue list, Pareto, RCA (5 Whys + fishbone), CAPA
14. **Every API, accessibility, security and performance finding** with root cause, severity, risk ID and fix
15. Weekly progress summaries and GQM trends
16. Test completion report: **release/hold decision** with **actual vs target for the 3 release criteria (EC-1..EC-3)**
17. **AI-use record**
18. **Evidence links** appendix: CI runs, PRs, issues, reports

### 13.3 Zip: `Project_24I-3087_24I-3001_24I-3057_B.zip` (the PDF is `Project_24I-3087_24I-3001_24I-3057_B.pdf`). Owner: M1. Build it by making a **fresh `git clone`** of the team repo (which includes `.git`, and has no `.venv`, `node_modules` or local DBs) and zipping that folder. Do **not** use `git archive`, because it leaves out `.git`. Before submitting, unzip it on a clean machine or in a container, then run the install, `reset_db.sh` and the test suites to verify.

---

## 14. Schedule: 3-day execution plan (Thu 26 → Sun 29 Nov 2026)

Rule for every block: **Claude drafts the code or docs → you read them, run them yourself, capture the evidence yourself, then commit.** The "You" column lists what must be done by a person (§18). Commit often with real timestamps; never back-date.

### Day 0: Thu 26 Nov (evening, about 4 h): foundation
| # | Task | Claude | You |
|---|---|---|---|
| 0.1 | Install Python 3.12 (through `uv`; the system Python 3.14 is too new for Django 4.2), venv, requirements, `requirements-test.txt` | scripts | run, check the app starts |
| 0.2 | Team repo: clone upstream, tag `baseline-upstream`, create a public GitHub repo, push, branch protection | commands | run `gh repo create`, set protection in the UI |
| 0.3 | `seed_team.py`, `reset_db.sh`, `run_server.sh`, `settings_test.py`, `docs/02_setup.md`, `docs/UPSTREAM.md` | write | run reset and seed, log in as HOD and Admin in the browser |
| 0.4 | Do WF1 and WF2 by hand once in the browser to confirm F3/F4 | — | **you do it** and take the screenshots (scope evidence) |
| 0.5 | Test basis `01_test_basis.md`, test plan v1, risk register, exit criteria, estimates (PERT) | draft | review, edit in your own words, commit |
| 0.6 | SonarQube baseline (Docker) | config, commands | run the scanner, **screenshot the dashboard** |

### Day 1: Fri 27 Nov (about 12 h): white-box, API, generator
| # | Task | Claude | You |
|---|---|---|---|
| 1.1 | Unit tests for all BRs and all in-scope views → 100% stmt/branch; MCC and MC/DC tables | write | run, open the HTML coverage report, read every test |
| 1.2 | CFG and hand-calculated cyclomatic complexity of `clean_quantity_issued` | draft | **redo the calculation on paper yourself**, compare with Sonar (S1541) |
| 1.3 | OpenAPI spec and generator; `cases.json` | write | run, read the output |
| 1.4 | API tests (EP, BVA, DT, state transitions, read-back, repeated requests) and the coverage-criteria report | write | run, inspect failures, log defects as GitHub Issues |
| 1.5 | Mutation baseline (Cosmic Ray) and archive of survivors; 2–3 custom operators | write | run, check the score |
| 1.6 | CI workflow skeleton (unit and API jobs); lint-ci | write | push, watch the run |

### Day 2: Sat 28 Nov (about 12 h): E2E, a11y, security, perf, CI gate
| # | Task | Claude | You |
|---|---|---|---|
| 2.1 | Playwright: 6 UCs (all flows: UC-01/03 by M1, UC-02/04 by M2, UC-05/06 by M3), UX-01 keyboard, UX-02 error-then-correct, access matrix SEC-01..06, axe scans (M3) | write | each member runs their own UCs; Playwright HTML report |
| 2.2 | Lighthouse (DevTools while logged in, which is the simplest option and allowed) on the 2 key screens | — | **you run it in Chrome DevTools**, save the HTML reports and screenshots |
| 2.3 | Fix the HOD approval screen (a11y) → re-run axe and Lighthouse **after** | write the fix | re-run Lighthouse yourself; before/after table |
| 2.4 | ZAP passive while Playwright runs WF1/WF2; cookie and role-check review; pip-audit | config, commands | **run ZAP yourself**, export the report, screenshot the alerts |
| 2.5 | k6 script; commit targets **before** the runs; 1 VU ×2 and 5 VU ×2 | write | **run all 4 yourself**, keep the raw output |
| 2.6 | Recovery test | write | run |
| 2.7 | Survivor analysis (≥ 15) and kill mutants; full CI gate (Sonar custom gate, mutation, e2e) | write | push |
| 2.8 | **F3 fix PR** (red → green), **F4 fix PR**, **blocked PR** | prepare branches | open the PRs yourself, **screenshot the red/green runs and the blocked merge button** |

### Day 3: Sun 29 Nov (until submission; aim to submit by evening): reports and package
| # | Task | Claude | You |
|---|---|---|---|
| 3.1 | RCA (5 Whys + fishbone) ×2, Pareto from GitHub Issues, defect triage | draft and scripts | review, rewrite in your own words |
| 3.2 | RTM final and requirements coverage; GQM metrics; progress reports; completion report with residual risk and release/hold | draft | review; fill in **real** actual effort |
| 3.3 | AI-use record (tool, purpose, output, what you checked or changed) and prompts export | template | **you fill in what you checked**: it must be true |
| 3.4 | PDF assembly; file names `Project_24I-3087_24I-3001_24I-3057_B` | draft structure | final read-through by all three members, export the PDF |
| 3.5 | Zip a fresh clone with `.git`; verify that it unpacks and runs | commands | run, **submit before the deadline** |

### Progress reports (honest version)
The PDF asks for weekly progress against the plan. Write them **truthfully** for the real period:
- **Week 1 (16–22 Nov):** selection and registration, which is what actually happened.
- **Week 2 (23–29 Nov):** this execution, with day-level entries per member, planned vs actual, and control actions (e.g. "scope compressed to a 3-day plan").

Do not invent activity for weeks that did not happen. Fabricated monitoring records count as fabricated evidence.

### Scope triage if time runs short (cut from the bottom first; everything above the line is required by the PDF)
- Required: everything mapped in §15.
- ───────── cut line ─────────
- Optional: 3rd custom mutation operator, OWASP Dependency-Check, k6 smoke job in CI, the second recovery case (F6), DT-5, GitHub Pages deploy (any gated `deploy` job that depends on all checks is enough), extra Sonar run after fixes.

## 15. Rubric coverage map (all 120 marks)

| Component | Marks | Plan section | Key evidence |
|---|---|---|---|
| System and scope | 5 | §0, §1 | Registration, baseline tag, `01_test_basis.md`, `02_setup.md` |
| Static analysis and metrics | 5 | §3 | Sonar reports, CFG, CC comparison |
| Test plan, estimation and traceability | 7 | §4.1, §4.2, §4.5 | Test plan, PERT vs actual, RTM and coverage % |
| Risk register and exit criteria | 5 | §4.3, §4.4 | 10+ risks, 5×5 matrix, risk → technique, EC-1..3 |
| White-box unit testing | 16 | §6 | 100% stmt/branch, uncovered code justified, MCC and MC/DC |
| API and integration testing | 10 | §5, §7.3, §7.4 | EP/BVA from the generator, 7 coverage criteria, cross-workflow read-back |
| Automated test data generation | 7 | §7.1, §7.2 | Spec, generator, regeneration diff |
| Use case specification | 3 | §9.1 | 6 UCs with 2 alternative and 2 exception flows, pre- and postconditions |
| Use case test automation | 6 | §9.1 | Every flow in Playwright with postcondition asserts |
| Mutation analysis and CI quality gate | 8 | §8 | Score, 3 custom operators, 15+ survivors, thresholds, blocked PR |
| Usability and accessibility | 5 | §9.2, §9.3 | Task and keyboard tests, LH + axe before/after |
| Defensive security | 6 | §10 | 6 access checks, ZAP, controls, pip-audit |
| Performance and recovery | 5 | §11 | 4 k6 runs vs targets, recovery test |
| Defect management and RCA | 7 | §4.6 | Issues with labels, 2 RCAs, CAPA, Pareto |
| Monitoring and test completion report | 5 | §4.7, §4.8 | Weekly GQM reports, completion report |
| Viva, live task and AI-use record | 20 | §12, §16 | AI record and prompts, rehearsals |

---

## 16. Viva preparation
- Each member can **re-run any test in their area** with a single command and explain every assertion: M1 `make test-unit` and the mutation run; M2 `make test-api` and the generator; M3 `npx playwright test usability a11y security`, `k6 run …` and the recovery test. Each member also re-runs their own two use cases (`npx playwright test uc/uc01` …).
- **Live-task drills** (rehearse at least 3): for each drill, predict the failing tests and the gate that fails, make the change, run it, and compare the result with the prediction.
  1. Business-rule change: "issue quantity may not exceed 50 per line" or "purpose minLength 20". Update the spec, regenerate, update the code, check which unit, API and mutation results change.
  2. "An HOD cannot approve their own requisition" (a new condition in BR-2): extend the decision table, MCC and MC/DC, and the API tests.
  3. Updated API spec: a new `required` field or an enum value. Regenerate and see which API tests fail.
- Each member reads **every** component (including the risk register, RTM, GQM and RCA), because marks for any component a member cannot explain may be reduced to zero.
- `docs/viva_cheatsheet.md` maps each test file to its purpose and its key assertions.

---

## 17. Independent review log
An agent with no involvement in writing this plan audited it against the course PDF (all 7 pages, item by item).
**Verdict: "mostly compliant".** All findings were applied:

| Finding | Change |
|---|---|
| Unlicensed repo; form-encoded endpoints may not count as an "HTTP API" | §1.1 step 1a: written instructor confirmation is a W0 blocker |
| Registration evidence not recorded | §1.1 step 1 |
| UC-05/UC-06 not traced to FRs | FR-14 and FR-15 added (§1.5) |
| Exit-criteria placeholders | EC-2 = 80% mutation, EC-3 = 800 ms / <1% (§4.4) |
| RCA depends on two defects being confirmed | Backup candidates named (§4.6) |
| Create-API decision table missing; DT-3 incomplete | DT-3 full table, DT-6 added (§5.3) |
| `draft` state and transitions unverified | Checked in code: draft is unreachable (F12); sent_back→cancelled added as invalid (§5.4) |
| API-scope endpoints excluded from unit coverage | Endpoint views included; each omitted file has a written reason; Sonar exclusions aligned (§6.1) |
| Actual vs expected oracle ambiguous | Single oracle = expected behaviour, with `x-observed` (§7.1) |
| hypothesis conflicts with the generator-only rule | Removed; field values come from the generator, context from fixtures (§7.2) |
| API coverage criteria self-chosen | Aligned with Martín-López et al. (9 criteria) (§7.3) |
| Too few survivors if mutation runs late; plugin entry point; runtime | W2 baseline, entry point verified in the spike, targets narrowed (§8.1) |
| Sonar "new code" gate never fails on a fresh container | Custom overall-code gate created through the API (§8.2) |
| Defect-revealing tests would block every PR | CI defect policy; F4 fix made mandatory (§8.2, §8.3) |
| UC-02 and UC-04 main flows unclear | Rewritten (§9.1) |
| Radio-group keyboard semantics | Arrow keys inside the group; focus order recorded from the DOM (§9.2) |
| ZAP sees no localhost traffic | Loopback bypass flag / hosts alias (§10.2) |
| k6 warm-up exclusion and session handling vague | Warmup and measured scenarios, per-VU login (§11.2) |
| Recovery test preconditions | Pre-check added (§11.3) |
| `git archive` drops `.git` | Zip a fresh clone (§13.3) |
| Function-level complexity in SonarQube | Rule S1541 with threshold 1 (§3) |
| Public-repo timing vs "sharing work" | Visibility decision (§1.1) |

---

## 18. Integrity and evidence rules (from the instructor's additional instructions)
1. **Screenshots must be yours.** Every screenshot comes from you doing the task yourself:
   - SonarQube dashboard
   - the browser showing WF1/WF2 and the F3/F4 defects
   - Lighthouse DevTools runs
   - ZAP alerts
   - GitHub Actions red/green runs
   - the blocked-PR merge button
   - GitHub Issues
   - k6 terminal output

   Claude writes the scripts and tests but **does not take or produce screenshots**, and does not run the final evidence runs for you.

   Playwright's own HTML report and traces are tool output from test runs **you** launch. Run the final suites yourself with `npx playwright test` and the pytest commands.
2. **Explain-or-zero.** Any component identified as AI-generated that you cannot explain gets zero marks. After each block in §14, do an **explain-back**: say or write, in your own words, what each test asserts and why. Claude can quiz you.

   Code is kept deliberately simple: no clever abstractions you could not defend. `docs/viva_cheatsheet.md` is written **by you**, from your understanding.
3. **Plagiarism.** Another section may have chosen the same repo, so the analysis must be specific to *your* observations: your run outputs, your numbers, your screenshots, your wording. Rewrite AI-drafted prose in your own words before committing. Generic text is the most likely to match another group. Plagiarism in one component gives zero for the whole project.
4. **AI-use record.** Disclose truthfully: tool = Claude Code (Claude Opus 5.5); purpose per component; output; what you checked or changed. Keep the prompts. Note that disclosure does **not** excuse similarity, so points 2 and 3 still apply.
5. **No fabricated or edited evidence.** Only real runs, real timestamps and real CI links. Never back-date commits. Never commit as another member.
6. **Members.** The demo examines each member on their owned area (§2): Member 1 on area 1, Member 2 on area 2, Member 3 on area 3. Each member must be able to re-run and explain their area and their two use cases. Rehearse together before the demo.
