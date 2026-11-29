# Use cases (browser end-to-end)

Two use cases per member, derived from the functional requirements in `01_test_basis.md`: UC-01/UC-03 Member 1 (M. Tahir Habib), UC-02/UC-04 Member 2 (Abdul Rehman), UC-05/UC-06 Member 3 (Asad Ahmed; UC-05 initiator creates a requisition, FR-14; UC-06 initiator revises a sent-back requisition, FR-15). Every flow below — main, alternative and exception — is automated in Playwright (Chromium) in `tests/team/e2e/uc/`, and each test asserts **both** what the screen shows **and** the postconditions on the persisted records (read back with `helpers/db_state.py`: status, approver/issuer, issued quantity, stock, outward transactions, notifications).

Seeded starting data: `scripts/team/seed_team.py` (reset before every test). Password for all accounts: `Test@12345`.

---

## UC-01 — HOD authorizes a pending requisition  (owner: Member 1)
**Actor:** HOD (`hod_it`) · **Requirements:** FR-01, FR-02, FR-03, FR-06 · **Rules:** BR-2, BR-3
**Preconditions:** a requisition in `pending_hod` raised by an initiator of the HOD's department ("Pens for new IT interns batch", ST001 × 4); ST001 stock 10; HOD logged in.
**Trigger:** the HOD opens the pending queue.

**Main flow**
1. HOD logs in and lands on the HOD dashboard, which lists the department's pending requisitions.
2. HOD clicks **Review** on the requisition.
3. The approval screen shows header, purpose and line items with current stock.
4. HOD selects **Authorize** and clicks **Submit Decision**.
5. The system records the decision and shows "Requisition REQ-… has been approved." on the dashboard; the requisition is no longer offered for review.

**Alternative flows**
* **A1 – Authorize with notes:** at step 4 the HOD also types *Additional Notes* for the Admin → notes are stored with the requisition.
* **A2 – Start from the requisition detail page:** instead of steps 1–2 the HOD opens the requisition's detail page and clicks **Review & Approve**; a multi-line requisition shows every line before the decision.

**Exception flows**
* **E1 – Requisition of another department:** it is not listed on the HOD dashboard; opening its approval URL directly returns *404 Not Found*; nothing changes.
* **E2 – Already decided in another tab:** the HOD has the form open in two tabs, sends the requisition back in tab 2, then submits *Authorize* in tab 1 → *404*; the first decision (sent back) stands and only one notification exists.

**Postconditions** — success: status `authorized`, `hod_approver` = HOD, `hod_action_date` set, notifications `requisition_approved` for the initiator and every Admin, stock unchanged. Failure: status still `pending_hod`, no notifications.

**Automation:** `uc01-hod-authorize.spec.ts` — `UC-01 main`, `A1`, `A2`, `E1`, `E2`.

---

## UC-02 — HOD sends a requisition back for revision  (owner: Member 2)
**Actor:** HOD (`hod_it`) · **Requirements:** FR-04, FR-05, FR-06 · **Rules:** BR-2 (reason rule), BR-3
**Preconditions:** as UC-01.

**Main flow**
1. HOD opens the requisition from the dashboard (**Review**).
2. HOD selects **Send Back**; the *Comments for Revision* field appears.
3. HOD enters the comments and clicks **Submit Decision**.
4. The system shows "Requisition REQ-… has been sent back for revision."

**Alternative flows**
* **A1 – Reject instead:** at step 2 the HOD selects **Reject**, enters a *Reason for Rejection* and submits → status `rejected`, reason stored, initiator notified.
* **A2 – Change the decision before submitting:** the HOD first selects **Authorize** (no comment field shown), then changes to **Send Back** and continues at step 3.

**Exception flows**
* **E1 – Send back without comments:** the browser blocks submission (required field); the page stays on the form; nothing is saved.
* **E2 – Reject without a reason (server check):** with the browser check bypassed, the server refuses the decision ("Rejection reason is required.") and nothing is saved. **Defect F20 (#13):** the error is rendered inside the hidden reason section, so the user could not see it. The test was marked `test.fail` on the baseline; the a11y PR (`fix/a11y-hod-approval-screen`, fixes #13) re-opens the section that has the error, and the test now passes as a normal test.

**Postconditions** — success: status `sent_back` (or `rejected` in A1) with the comment/reason and timestamp, initiator notified (`requisition_sent_back` / `requisition_rejected`). Failure: status `pending_hod`, no reason stored, no notifications.

**Automation:** `uc02-hod-send-back.spec.ts` — `UC-02 main`, `A1`, `A2`, `E1`, `E2`.

---

## UC-03 — Admin issues an authorized requisition in full  (owner: Member 1)
**Actor:** Admin (`admin`) · **Requirements:** FR-07, FR-08, FR-10, FR-11, FR-12, FR-13 · **Rules:** BR-1, BR-3, BR-4
**Preconditions:** a requisition in `authorized` ("Pens for IT helpdesk counter", ST001 × 4, stock 10); Admin logged in.

**Main flow**
1. Admin logs in and lands on the Admin dashboard listing authorized requisitions.
2. Admin clicks **Issue Items**.
3. The issue screen pre-fills each line's quantity with the requested quantity (4).
4. Admin clicks **Issue Items & Complete**.
5. The system shows "Items issued for requisition REQ-…".

**Alternative flows**
* **A1 – Start from the detail page:** Admin opens the requisition detail page and clicks **Issue Items** (single-line paper requisition, stock = requested).
* **A2 – Multi-line requisition, quantities typed:** for a two-line requisition the Admin types each line's quantity and a note, then submits once.

**Exception flows**
* **E1 – Quantity above stock:** ST002 requested 3 with stock 1 → "Insufficient stock. Available: 1, Requested: 3."; nothing saved.
* **E2 – Already issued in another tab:** the requisition is issued in tab 2; submitting tab 1 returns *404*; exactly one outward transaction exists.

**Postconditions** — success: status `issued`, issuer = Admin, issued quantities stored, stock reduced by exactly the issued amount, one outward transaction per issued line, initiator notified. Failure: status `authorized`, stock and transactions unchanged.

**Defect F13 (#1):** in the main flow and A1 the pre-filled quantity is not saved, so stock is **not** reduced although the requisition shows *Issued*. These two tests were marked `test.fail` on the baseline; the markers were removed in the fix PR #15 and both now pass as normal tests.

**Automation:** `uc03-admin-issue-full.spec.ts` — `UC-03 main`, `A1`, `A2`, `E1`, `E2`.

---

## UC-04 — Admin issues a partial quantity  (owner: Member 2)
**Actor:** Admin · **Requirements:** FR-09, FR-10, FR-12 · **Rules:** BR-1, BR-4
**Preconditions:** an authorized requisition; Admin logged in.

**Main flow**
1. Admin opens the issue screen of the requisition (ST001 requested 4).
2. Admin changes the quantity to 2 and submits.
3. The system confirms the issue; the detail page shows the line as **Partial**.

**Alternative flows**
* **A1 – Zero on one line:** for a two-line requisition the Admin issues 0 of ST001 and 4 of HK002 → only HK002 gets an outward transaction.
* **A2 – Stock lower than requested:** ST002 requested 3, stock 1 → the Admin issues exactly 1; the item becomes *Out of Stock* in the inventory list.

**Exception flows**
* **E1 – More than requested:** 5 for a request of 4 → "Cannot issue more than requested (4)."; nothing saved.
* **E2 – Negative quantity:** −1 → blocked by the field's minimum (0); nothing saved.

**Postconditions** — success: status `issued`; each line's `quantity_issued` equals the typed value; stock reduced by exactly that amount; outward transactions only for lines > 0. Failure: status `authorized`, nothing changed.

**Automation:** `uc04-admin-issue-partial.spec.ts` — `UC-04 main`, `A1`, `A2`, `E1`, `E2`.

---

## UC-05 — Initiator creates a requisition  (owner: Member 3)
**Actor:** Initiator (`user_it_1`, IT department) · **Requirements:** FR-14 (FR-01 for the HOD's queue) · **Rules:** BR-1 (create boundaries: purpose ≥ 10 characters after trimming, ≥ 1 item, quantity ≥ 1), BR-3 (a new requisition starts in `pending_hod`)
**Preconditions:** initiator logged in; active items exist (ST001 stock 10, HK002 stock 50); ST099 is inactive.
**Trigger:** the initiator clicks **New Requisition**.

**Main flow**
1. The *Create Requisition* screen opens with one empty item row.
2. The initiator types the purpose ("UC-05 pens for the new IT lab").
3. In the item row the initiator clicks the search button, searches "ST001" and clicks **Select**; the quantity is set to 1 and limited to the available stock.
4. The initiator changes the quantity to 2 and clicks **Submit for Approval**.
5. The system shows "Requisition REQ-… created successfully!" and returns to the initiator dashboard, where the new requisition is listed.

**Alternative flows**
* **A1 – Several items:** at step 3 the initiator also clicks **Add Another Item** and selects HK002 with quantity 5 → one requisition with two lines.
* **A2 – Remove a row before submitting:** the initiator adds ST001 and HK002, then deletes the ST001 row with its delete button and confirms → only the HK002 line is saved.
* **A3 – Purpose exactly at the limit:** a purpose of exactly 10 characters is accepted (boundary value "at").

**Exception flows**
* **E1 – Purpose too short:** a purpose of 9 characters → "Purpose must be at least 10 characters."; the screen stays on the form and nothing is saved. The same body sent directly to `POST /requisition/api/create/` is refused by the server with **400** "Purpose must be at least 10 characters", so the rule does not depend on the browser check.
* **E2 – Quantity 0:** the browser blocks the submit with its own message "Value must be greater than or equal to 1." (field minimum 1); nothing is saved. Sent directly to the API, quantity 0 is refused with **400** "Item 1: Quantity must be at least 1".

**Postconditions** — success: one requisition owned by the initiator in `pending_hod` with exactly the entered lines; the department's HOD is notified (`requisition_created`) and sees it in the pending queue; **no stock movement** (ST001 stays 10, no outward transaction). Failure: no requisition, no line item, no notification.

**Notes:** an inactive item (ST099) is not offered by the item search ("No items found"). Defects that touch this screen but not these flows: F6 #5 (unknown item id through the API → 500 and an orphan requisition) and F17 #9 (inactive item accepted by the API), both tested at API level.

**Automation:** `uc05-initiator-create.spec.ts` — `UC-05 main`, `A1`, `A2`, `A3`, `E1`, `E2`.

---

## UC-06 — Initiator revises a sent-back requisition and resubmits it  (owner: Member 3)
**Actor:** Initiator (`user_it_1`) · **Requirements:** FR-15 (FR-05 for how the requisition reached `sent_back`) · **Rules:** BR-3 (`sent_back → pending_hod`; an authorized requisition cannot be modified), BR-1 (same create boundaries)
**Preconditions:** the initiator's requisition "Single pen request for review" is `sent_back` (ST001 × 1, HOD comment "Add cost centre"); initiator logged in.
**Trigger:** the initiator clicks **Resubmit** on the dashboard.

**Main flow**
1. The *Resubmit Requisition* screen opens, showing the HOD's comment ("HOD Comments for Revision: Add cost centre") and the current purpose and lines.
2. The initiator adds the cost centre to the purpose and changes the ST001 quantity from 1 to 2.
3. The initiator clicks **Resubmit for Approval**.
4. The system shows "Requisition REQ-… has been resubmitted for HOD approval." and returns to the initiator dashboard.

**Alternative flows**
* **A1 – Change only the quantity:** the purpose stays as it was; the quantity becomes 3.
* **A2 – Add an item while revising:** the initiator clicks **Add Another Item**, selects HK002 with quantity 4 and resubmits → the requisition now has two lines.

**Exception flows**
* **E1 – Requisition that is no longer editable:** the initiator opens the update URL of the authorized requisition "Pens for IT helpdesk counter", changes the purpose and submits → "This requisition cannot be modified"; status stays `authorized` and nothing changes. (The detail page offers no Edit button for it; the screen is reachable only by URL.)
* **E2 – Purpose too short on resubmit:** a purpose of 9 characters → "Purpose must be at least 10 characters."; the requisition stays `sent_back` with the HOD's comment; the API refuses the same body with **400**.
* **E3 – Another initiator's requisition:** `user_hr_1` opens the update URL of the IT requisition → *404 Not Found*; nothing changes.

**Postconditions** — success: the **same** requisition (same number) is back in `pending_hod`; the send-back comment, send-back time, HOD approver and HOD action date are cleared; the new purpose and lines are saved; the HOD is notified again (`requisition_created`). Failure: status, comment and lines unchanged; no notification.

**Notes:** in E1 the update screen of a non-editable requisition opens normally and, after the refusal, the button label changes from "Submit for Approval" to "Resubmit for Approval". The server rule holds; the screen should not be offered at all — logged as **F22 (#28)**, S4, triaged *defer* (risk PR-7).

**Automation:** `uc06-initiator-resubmit.spec.ts` — `UC-06 main`, `A1`, `A2`, `E1`, `E2`, `E3`.

---

## Results (Playwright, Chromium 136)
All 20 use-case flows + 2 usability tasks ran: **22 passed**. On the baseline this included 3 expected failures (F13 ×2, F20 — Playwright counts an expected failure that does fail as a pass); after #15 (F13) and the a11y PR (F20) there are **no expected failures** left (29 Nov, rebased branch: full E2E 35 passed). Report: `reports/playwright/index.html`.

**UC-05 / UC-06 (added 29 Nov, Member 3):** 12 more flows, one test each — UC-05 6 passed, UC-06 6 passed, no expected failures. With them the use cases cover **32 flows** (6 use cases); the full E2E suite (use cases, usability, access matrix, axe on 7 screens) is **49 passed** on `feature/uc05-uc06-initiator` (29 Nov). F22 (#28) was found by UC-06 E1; its test asserts the correct server outcome, so it passes while the defect (an editable form that can never be saved) stays open as residual risk.
