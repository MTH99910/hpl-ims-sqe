/**
 * UC-06  Initiator revises a sent-back requisition and resubmits it (WF1 re-entry, FR-15)   owner: Member 3
 * Preconditions: "Single pen request for review" (user_it_1, ST001 x1) is sent_back with the HOD comment
 *                "Add cost centre"; initiator logged in.
 * Postconditions (success): the SAME requisition back in pending_hod, send-back comment/time and HOD
 *                           decision cleared, new purpose/lines saved, the IT HOD notified again.
 *                (failure):  status, comment and lines unchanged; no notification.
 */
import { Page } from '@playwright/test';
import { test, expect, login, dbState, pickItem, SEED } from '../helpers/fixtures';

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
});
