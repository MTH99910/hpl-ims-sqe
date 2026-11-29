/**
 * UC-06  Initiator revises a sent-back requisition and resubmits it (WF1 re-entry, FR-15)   owner: Member 3
 * Preconditions: "Single pen request for review" (user_it_1, ST001 x1) is sent_back with the HOD comment
 *                "Add cost centre"; initiator logged in.
 * Postconditions (success): the SAME requisition back in pending_hod, send-back comment/time and HOD
 *                           decision cleared, new purpose/lines saved, the IT HOD notified again.
 *                (failure):  status, comment and lines unchanged; no notification.
 */
import { Page } from '@playwright/test';
import { test, expect, login, logout, dbState, dbCounts, pickItem, SEED } from '../helpers/fixtures';

/** My Requests (initiator dashboard) -> "Resubmit" on the sent-back requisition's row. */
async function openResubmit(page: Page, number: string) {
  await login(page, 'user_it_1');
  await page.locator('a.nav-link', { hasText: 'My Requests' }).click();          // sidebar menu
  await expect(page).toHaveURL(/\/requisition\/initiator\//);
  const resubmit = page.getByRole('link', { name: /Resubmit$/ });
  // The number is listed twice (all requisitions: View only; sent back: Resubmit) - use the row with Resubmit.
  // The link name starts with an icon-font glyph, so only its end is matched (not "Resubmit with Changes").
  await page.getByRole('row', { name: new RegExp(number) }).filter({ has: resubmit }).locator(resubmit).click();
  await expect(page.getByRole('heading', { name: 'Resubmit Requisition' })).toBeVisible();
}

/** The page script fills the existing lines after load; wait for it before editing or submitting. */
async function waitForExistingLines(page: Page, count: number) {
  await expect(page.locator('.item-row')).toHaveCount(count);
  await expect(page.locator('#itemsCount')).toHaveText(`${count} item${count === 1 ? '' : 's'}`);
}

async function resubmitAndExpectSuccess(page: Page, number: string) {
  await page.getByRole('button', { name: 'Resubmit for Approval' }).click();
  await expect(page.locator('#formAlerts')).toContainText(`Requisition ${number} has been resubmitted for HOD approval.`);
  await expect(page).toHaveURL(/\/requisition\/initiator\//);
}

/** Send-back data cleared, back in the HOD's queue, HOD notified once. */
function expectBackInHodQueue(s: ReturnType<typeof dbState>, pk: number, number: string) {
  expect(s.pk).toBe(pk);                                    // same requisition, not a new one
  expect(s.number).toBe(number);
  expect(s.status).toBe('pending_hod');
  expect(s.sent_back_reason).toBeNull();
  expect(s.hod_approver).toBeNull();
  expect(s.outward).toEqual([]);
  expect(s.notifications).toEqual(['hod_it:requisition_created']);
}

test.describe('UC-06 Initiator resubmits a sent-back requisition', () => {
  test('UC-06 main: revise purpose and quantity, then resubmit', async ({ page }) => {
    const before = dbState(SEED.sentBack);
    expect(before.status).toBe('sent_back');
    await openResubmit(page, before.number);
    await expect(page.getByText('HOD Comments for Revision')).toBeVisible();      // the HOD's comment is shown
    await expect(page.getByText('Add cost centre')).toBeVisible();
    const purpose = 'Single pen request for review - cost centre IT-204';
    await page.getByLabel('Purpose *').fill(purpose);
    await page.locator('[name$="quantity_requested"]').first().fill('2');
    await resubmitAndExpectSuccess(page, before.number);

    const s = dbState(purpose);
    expectBackInHodQueue(s, before.pk, before.number);
    expect(s.lines).toEqual([{ code: 'ST001', requested: 2, issued: 0, stock: 10 }]);
  });

  test('UC-06 A1: change only the quantity', async ({ page }) => {
    const before = dbState(SEED.sentBack);
    await openResubmit(page, before.number);
    await page.locator('[name$="quantity_requested"]').first().fill('3');
    await resubmitAndExpectSuccess(page, before.number);

    const s = dbState(SEED.sentBack);                                             // purpose unchanged
    expectBackInHodQueue(s, before.pk, before.number);
    expect(s.lines).toEqual([{ code: 'ST001', requested: 3, issued: 0, stock: 10 }]);
  });

  test('UC-06 A2: add an item while revising', async ({ page }) => {
    const before = dbState(SEED.sentBack);
    await openResubmit(page, before.number);
    // wait until the page script has loaded the existing line (it also wires up "Add Another Item")
    await expect(page.locator('.item-row')).toHaveCount(1);
    await expect(page.locator('.item-row .item-select').first()).not.toHaveValue('');
    await expect(page.locator('#itemsCount')).toHaveText('1 item');
    await page.getByRole('button', { name: 'Add Another Item' }).click();
    await expect(page.locator('.item-row')).toHaveCount(2);
    const newRow = page.locator('.item-row').last();
    const index = Number((await newRow.getAttribute('id'))!.split('-')[1]);
    await pickItem(page, index, 'HK002');
    await page.locator(`#id_items-${index}-quantity_requested`).fill('4');
    await resubmitAndExpectSuccess(page, before.number);

    const s = dbState(SEED.sentBack);
    expectBackInHodQueue(s, before.pk, before.number);
    expect(s.lines).toEqual([
      { code: 'ST001', requested: 1, issued: 0, stock: 10 },
      { code: 'HK002', requested: 4, issued: 0, stock: 50 },
    ]);
  });

  test('UC-06 E1: an authorized requisition cannot be modified', async ({ page }) => {
    const before = dbState(SEED.authorized);
    expect(before.status).toBe('authorized');
    const counts = dbCounts();
    await login(page, 'user_it_1');
    await page.goto(`/requisition/${before.pk}/`);
    await expect(page.getByRole('link', { name: /Edit|Resubmit/ })).toHaveCount(0);   // not offered on the detail page
    await page.goto(`/requisition/${before.pk}/update/`);                             // reachable by URL only
    await waitForExistingLines(page, 1);
    await page.getByLabel('Purpose *').fill('Pens for IT helpdesk counter - changed later');
    await page.getByRole('button', { name: 'Submit for Approval' }).click();
    await expect(page.locator('#formAlerts')).toContainText('This requisition cannot be modified');

    const after = dbState(SEED.authorized);                                           // BR-3: no authorized -> pending_hod
    expect(after).toEqual(before);
    expect(dbCounts()).toEqual(counts);
  });

  test('UC-06 E2: purpose of 9 characters on resubmit is refused, still sent back', async ({ page }) => {
    const before = dbState(SEED.sentBack);
    await openResubmit(page, before.number);
    await waitForExistingLines(page, 1);
    await page.getByLabel('Purpose *').fill('Pen 9chr.');
    await page.getByRole('button', { name: 'Resubmit for Approval' }).click();
    await expect(page.locator('#formAlerts')).toContainText('Purpose must be at least 10 characters.');

    // the server enforces the same rule without the browser check
    const items = await (await page.request.get('/requisition/api/items/?q=ST001')).json();
    const token = await page.locator('[name=csrfmiddlewaretoken]').inputValue();
    const r = await page.request.post(`/requisition/${before.pk}/api/update/`, {
      headers: { 'X-CSRFToken': token, 'Content-Type': 'application/json' },
      data: { purpose: 'Pen 9chr.', notes: '', items: [{ id: items[0].id, qty: 1, uom: 'pcs', notes: '' }] },
    });
    expect(r.status()).toBe(400);
    expect(await r.json()).toEqual({ success: false, error: 'Purpose must be at least 10 characters' });

    const after = dbState(SEED.sentBack);
    expect(after.status).toBe('sent_back');
    expect(after.sent_back_reason).toBe('Add cost centre');
    expect(after.lines).toEqual(before.lines);
    expect(after.notifications).toEqual([]);
  });

  test("UC-06 E3: another initiator cannot open someone else's requisition", async ({ page }) => {
    const before = dbState(SEED.sentBack);
    await login(page, 'user_hr_1');
    const resp = await page.goto(`/requisition/${before.pk}/update/`);
    expect(resp!.status()).toBe(404);
    await logout(page);
    expect(dbState(SEED.sentBack)).toEqual(before);
  });
});
