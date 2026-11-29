# Accessibility and usability evaluation (Area 3a)

**Scope:** the key screens of both workflows — HOD approval (WF1, UC-01/UC-02) and Admin issue (WF2, UC-03/UC-04) — the key screens of UC-05/UC-06 (requisition create and resubmit, §5) — plus the HOD dashboard, Admin dashboard and login page (scanned, not key screens). Risk addressed: **PR-7** (errors do not tell the user what to fix; forms not keyboard / screen-reader usable).

## 1. Tools and method

| Tool | Version | How it was run | Output |
|---|---|---|---|
| axe-core via `@axe-core/playwright` | 4.10.1 (axe engine 4.10.3) | `tests/team/e2e/a11y/axe-scan.spec.ts`, tags `wcag2a, wcag2aa, wcag21a, wcag21aa, best-practice`; logged in as the screen's role | `reports/a11y/<before\|after>/axe-<screen>.json` + full-page screenshot |
| Lighthouse (Node API) | 12.6.0 | `tests/team/e2e/a11y/lighthouse.mjs`, categories accessibility, best-practices, SEO | `reports/a11y/<before\|after>/lighthouse-<screen>.{json,html}`, `lighthouse-summary.json` |
| Playwright usability task tests | 1.52.0 | `tests/team/e2e/usability/ux-tasks.spec.ts` | `reports/playwright/index.html` (full E2E run on `main` after PR #20: 35 passed, no expected failures) |

**Logged-in Lighthouse.** Lighthouse audits whatever page the browser shows, so it must run in the session of a logged-in user. The runner starts Chromium with a remote-debugging port through a Playwright **persistent** context, logs in through the real login form, then points Lighthouse at the same browser. A first attempt with an isolated context audited the login page instead (redirect, no session cookie) and was discarded; every summary row therefore records `finalUrl`, and all four rows used here end on the intended screen (`/requisition/1/hod-approval/`, `/requisition/4/issue/`).

Commands (27 Nov 2026, Windows 11, Chromium 136):
```
cd tests/team/e2e
A11Y_LABEL=after npx playwright test a11y            # axe, 5 screens
node a11y/lighthouse.mjs after                        # Lighthouse, E2E server on :8010
```
The `before` reports were produced with the same commands on the baseline templates (`A11Y_LABEL=before`, `node a11y/lighthouse.mjs before`).

**Counting rule.** An issue reported by both tools on the same element is counted **once** in the findings table (column *Tools*). axe scores nothing; Lighthouse's accessibility category runs a subset of axe rules, so most overlaps are the same rule id.

## 2. Findings (before the fix), merged

Severity: S2 = blocks or seriously hinders a user group; S3 = degrades the experience; S4 = minor / technical. Risk: every row is linked to **PR-7** in `docs/06_risk_register.md` (usability / accessibility).

| # | Element / selector | Rule | Tools | Screens | User impact | Root cause | Proposed fix | Sev | Status |
|---|---|---|---|---|---|---|---|---|---|
| A1 | `#notificationDropdown` (icon-only bell link) | `link-name` (axe: serious) | axe + Lighthouse | all logged-in screens | screen-reader users hear "link" with no purpose | link content is only an `<i class="bi bi-bell">` icon; no text alternative in `navbar.html` | `aria-label="Notifications"` | S2 | **fixed** |
| A2 | card titles `<h5>` directly after the page `<h1>` | `heading-order` (axe: moderate) | axe + Lighthouse | HOD approval, issue items, dashboards | heading navigation skips levels; structure unclear | heading level chosen for visual size (`h5`), not document structure | `<h2 class="h5">` (same look) | S3 | **fixed on HOD approval**; residual on issue items + dashboards |
| A3 | `#sidebarMenu` and top navbar — two `<nav>` landmarks without distinct names | `landmark-unique` (axe: moderate) | axe | all logged-in screens | landmark list shows two identical "navigation" entries | both `<nav>` elements in the shared layout were written without `aria-label` | `aria-label="Main menu"` / `aria-label="Top bar"` | S4 | **fixed** |
| A4 | missing `<meta name="description">` | `meta-description` (SEO) | Lighthouse | all screens | none for users; SEO score 90 | `base.html` has no meta description | meta description in `base.html` | S4 | **fixed** |
| A5 | decision radios on HOD approval not grouped (`<label>` + radios, no `<fieldset>`/`<legend>`) | manual review | — (code review) | HOD approval | screen readers do not announce "Select Action" as the group name | radios styled as cards under a plain `<label>`; no grouping element | `<fieldset>` + `<legend>` | S3 | **fixed** |
| A6 | malformed attribute `<label classcol-md-6="text-muted small">Department</label>` (**F10**, code review) | manual review | — | HOD approval | label loses its styling; invalid HTML | typo in the template attribute (`class` merged with `col-md-6`) | `class="text-muted small"` | S4 | **fixed** |
| A7 | server-side "Rejection reason is required." rendered inside the hidden reason section (**F20 #13**) | usability (UC-02 E2) | Playwright | HOD approval | user presses Submit, page reloads, no visible error — cannot tell what to fix | reason sections are shown only by client-side JS on click; after a server re-render nothing re-opens them | re-open the section that has an error, restore the chosen decision, `role="alert"` on errors | S2 | **fixed** |
| A8 | issue-items `quantity_issued` and `notes` inputs — placeholder / column header only, no `<label>` (found while writing UC-03 A2) | manual review | — (axe accepts a placeholder as a name) | issue items | placeholder disappears while typing; name not tied to the row's item | formset fields rendered in table cells; the column header was assumed to act as the label | `aria-label="Issue quantity for <code>"` or visually hidden label | S3 | residual |
| A9 | KPI cards (white / `opacity-75` text on coloured cards) | `color-contrast` (axe: serious) | axe | HOD dashboard (4 nodes), Admin dashboard (6 nodes) | low-vision users cannot read the KPI captions | white / `opacity-75` text on light Bootstrap backgrounds (`bg-info`, `bg-success`) | darker card colours or no opacity | S3 | residual |
| A10 | icon-only "view" eye buttons `a[href="/requisition/<pk>/"]` | `link-name` (axe: serious) | axe | HOD dashboard (9 nodes), Admin dashboard (5 nodes) | "link" with no purpose, repeated per row | icon-only `<i class="bi bi-eye">` links without text | `aria-label="View <number>"` | S2 | residual |
| A11 | empty KPI `<h2>` on the HOD dashboard | `empty-heading` (axe: minor) | axe | HOD dashboard (1 node) | empty heading announced | KPI `<h2>` rendered even when its value is empty | render the value or drop the heading | S4 | residual |
| A12 | login page without `<main>` / `<h1>`, content outside landmarks | `landmark-one-main`, `page-has-heading-one`, `region` (axe: moderate) | axe | login | no landmark / heading to jump to | login uses `base.html`'s `auth_content` block, which has no `<main>` and no `<h1>` | wrap in `<main>`, title as `<h1>` | S4 | residual |
| A13 | role badge `span.badge.bg-info` ("Initiator") in the top navbar | `color-contrast` (axe: serious; 1.95 : 1, needs 4.5 : 1) | axe + Lighthouse | create, resubmit (UC-05/UC-06; every initiator screen) | low-vision users cannot read their own role | white text on Bootstrap's light `bg-info` cyan for the initiator role in `navbar.html` | `text-dark` on the badge, or a darker background | S3 | residual |
| A14 | read-only *Initiator* and *Department* inputs | `label` (axe: critical, 2 nodes) | axe + Lighthouse | create, resubmit | screen readers announce two unnamed text fields | `<label>` elements without `for`, inputs without `id` in `requisition_form.html` | `id` on the input + `for` on the label | S3 | residual |
| A15 | quantity input of every item row `#id_items-N-quantity_requested` | `label` (axe: critical, 1 node per row) | axe + Lighthouse | create, resubmit | the main task field has no name; with several rows the user cannot tell which item a quantity belongs to | rows are built by JavaScript in table cells; only the column header says "Qty Requested" | `aria-label="Quantity for <item code>"` set when the row is built / the item is chosen | S2 | residual |
| A16 | unit-of-measure select of every row `#id_items-N-uom` | `select-name` (axe: critical, 1 node per row) | axe + Lighthouse | create, resubmit | unnamed combo box | same as A15 | `aria-label="Unit for <item code>"` | S3 | residual |
| A17 | empty header cell of the row-actions column | `empty-table-header` (axe: minor) | axe | create, resubmit | the delete-button column is announced without a name | `<th style="width: 8%;"></th>` | visually hidden text "Actions" | S4 | residual |
| A18 | card title "Basic Information" `<h5>` after the page `<h1>` | `heading-order` (axe: moderate) | axe + Lighthouse | create, resubmit | as A2 | same cause as A2, in `requisition_form.html` | `<h2 class="h5">`, as done on the HOD approval screen | S3 | residual |

Prioritisation: A7 and A1 first (S2, on the workflow's key screen), then the structural fixes on the same screen (A2, A3, A5, A6) because they share the same templates. A8–A12 are outside the fixed screen or need a design change (colours); they are recorded as residual risk for PR-7 in `docs/10_completion_report.md`. A13–A18 were found on the two key screens added with UC-05/UC-06 (§5); A15 comes first among them because it is the field the initiator's task depends on.

## 3. Fix and before/after (PR #20 `fix/a11y-hod-approval-screen`, fixes F20 #13, merged 29 Nov with all CI jobs green)

Changed: `templates/base.html` (A4), `templates/partials/navbar.html` + `sidebar.html` (A1, A3), `templates/requisition/hod_approval.html` (A2, A5, A6, A7). Why each works:
* **aria-label** gives an icon-only link / a landmark an accessible name — the name screen readers announce.
* **Distinct landmark names** make the two `<nav>` elements distinguishable in the landmark list.
* **`<h2 class="h5">`** restores the h1 → h2 order while Bootstrap's `h5` class keeps the visual size.
* **`<fieldset>` + `<legend>`** is the native way to name a radio group.
* **F20:** when the bound form has an error on `rejection_reason` / `sent_back_reason`, the template adds `active` to that section so it is shown, and a script re-selects the previous decision — only if the posted value is one of `authorized`, `sent_back`, `rejected` (a tampered value is ignored; the value is passed through `escapejs`). Errors get `role="alert"` so they are announced.

### Lighthouse (`reports/a11y/before|after/lighthouse-summary.json`)

| Screen | Accessibility | Best practices | SEO | Failed audits after |
|---|---|---|---|---|
| HOD approval (fixed screen) | **92 → 100** | 100 → 100 | **90 → 100** | none (before: `heading-order`, `link-name`, `meta-description`) |
| Issue items (shared layout fixes only) | 92 → 98 | 100 → 100 | 90 → 100 | `heading-order` (card titles not changed on this screen) |

### axe-core (violation rules / nodes, `reports/a11y/before|after/axe-*.json`)

| Screen | Before | After | Remaining after |
|---|---|---|---|
| HOD approval | 3 rules / 3 nodes | **0** | — |
| Issue items | 3 rules / 3 nodes | 1 rule / 1 node | `heading-order` |
| HOD dashboard | 5 rules / 20 nodes | 4 rules / 18 nodes | `color-contrast` ×4, `empty-heading` ×1, `heading-order` ×4, `link-name` ×9 |
| Admin dashboard | 4 rules / 18 nodes | 3 rules / 16 nodes | `color-contrast` ×6, `heading-order` ×5, `link-name` ×5 |
| Login | 3 rules / 6 nodes | 3 rules / 6 nodes | `landmark-one-main`, `page-has-heading-one`, `region` ×4 |

The dashboard improvements are side effects of the shared layout fix (`landmark-unique` and the bell icon's `link-name` node disappear everywhere). The login page does not use the logged-in layout, so it is unchanged.

## 4. Usability task tests (`tests/team/e2e/usability/ux-tasks.spec.ts`)

| Test | Workflow | Task and assertions | Result |
|---|---|---|---|
| **UX-01** keyboard only | WF1 | Focus the first decision radio, **Space** selects it and enables Submit (Submit is `disabled` before a decision, so it is not a tab stop then). **Tab** order: radio group (one tab stop) → Additional Notes → Cancel → Submit. **Shift+Tab** back to the group; **ArrowRight** selects *Send back* and shows the comments field, **ArrowLeft** returns to *Authorize* (native radio-group behaviour). Tab to Submit, **Enter** → confirmation "Requisition … has been approved." and status `authorized` in the DB. | pass |
| **UX-02** error then correct | WF2 | Enter 7 for a line with 4 requested (BR-1) → alert "Cannot issue more than requested (4)." — the message names the limit; status still `authorized`. Correct to 3 → "Items issued for requisition …", status `issued`, line issued 3, stock 10 → 7. | pass |

Both pass before and after the fix (they do not depend on the changed markup). The usability finding that the task tests surfaced is **F20** (A7): the server rule worked but the user could not see its message. UC-02 E2 asserts that the message is **visible**; it was an expected failure (`test.fail`) before the fix and passes as a normal test after it (`npx playwright test uc/uc02-hod-send-back.spec.ts` → 5 passed).

## 5. Key screens of UC-05 and UC-06 (create and resubmit) — added 29 Nov, Member 3

With six use cases there are two more key screens: **requisition create** (`/requisition/create/`, UC-05) and **resubmit** (`/requisition/<pk>/update/` of the sent-back requisition, UC-06). Both use the same template (`requisition_form.html`). They were scanned with the same tools and settings as the other screens, logged in as `user_it_1`:
```
cd tests/team/e2e
A11Y_LABEL=after npx playwright test a11y -g "requisition-"
LH_SCREENS=requisition-create,requisition-resubmit node a11y/lighthouse.mjs after
```
**before** = the baseline layout (`base.html`, `navbar.html`, `sidebar.html` as before PR #20, restored temporarily for the scan); **after** = `main` with PR #20. The form template itself was not changed by PR #20.

| Screen | Lighthouse a11y | Best practices | SEO | axe before | axe after | Remaining after |
|---|---|---|---|---|---|---|
| Create (UC-05) | 84 → 88 | 100 → 100 | 90 → 100 | 7 rules / 9 nodes | 5 rules / 7 nodes | A13–A18 |
| Resubmit (UC-06) | 84 → 88 | 100 → 100 | 90 → 100 | 7 rules / 9 nodes | 5 rules / 7 nodes | A13–A18 |

The improvement comes only from the shared layout part of PR #20 (A1 `link-name`, A3 `landmark-unique`, A4 `meta-description` disappear here too). The six remaining issues are in the form template and the navbar role badge; they are recorded as residual risk for PR-7 (no second screen fix is required by the course; the fixed screen remains HOD approval). Reports: `reports/a11y/before|after/axe-requisition-*.json|png`, `lighthouse-requisition-*.html|json`, `lighthouse-summary.json`.

