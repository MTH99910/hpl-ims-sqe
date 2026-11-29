/**
 * UC-05  Initiator creates a requisition (WF1 entry, FR-14)                      owner: Member 3
 * Preconditions: initiator user_it_1 (IT) logged in; active items in stock (ST001 10, HK002 50).
 * Postconditions (success): one pending_hod requisition with exactly the entered lines, the IT HOD
 *                           notified, NO stock movement.
 *                (failure):  nothing persisted - no requisition, no line, no notification.
 */
import { Page } from '@playwright/test';
import { test, expect, login, logout, dbState, dbCounts, pickItem } from '../helpers/fixtures';

async function openCreate(page: Page) {
  await login(page, 'user_it_1');
  await page.locator('a.nav-link', { hasText: 'New Requisition' }).click();          // sidebar menu
  await expect(page.getByRole('heading', { name: 'Create Requisition' })).toBeVisible();
}

async function submitAndExpectCreated(page: Page) {
  await page.getByRole('button', { name: 'Submit for Approval' }).click();
  await expect(page.locator('#formAlerts')).toContainText(/Requisition REQ-\S+ created successfully!/);
  await expect(page).toHaveURL(/\/requisition\/initiator\//);
}

test.describe('UC-05 Initiator creates a requisition', () => {
  test('UC-05 main: create a requisition with one item', async ({ page }) => {
    const purpose = 'UC-05 pens for the new IT lab';
    await openCreate(page);
    await page.getByLabel('Purpose *').fill(purpose);
    await pickItem(page, 0, 'ST001');
    await expect(page.locator('#id_items-0-quantity_requested')).toHaveAttribute('max', '10');   // limited to stock
    await page.locator('#id_items-0-quantity_requested').fill('2');
    await submitAndExpectCreated(page);

    const s = dbState(purpose);
    await expect(page.getByText(s.number)).toBeVisible();                       // listed on the initiator dashboard
    expect(s.status).toBe('pending_hod');
    expect(s.hod_approver).toBeNull();
    expect(s.lines).toEqual([{ code: 'ST001', requested: 2, issued: 0, stock: 10 }]);   // stock unchanged
    expect(s.outward).toEqual([]);
    expect(s.notifications).toEqual(['hod_it:requisition_created']);

    await logout(page);                                                         // FR-01: in the HOD's queue
    await login(page, 'hod_it');
    await expect(page.getByRole('row', { name: new RegExp(s.number) })).toBeVisible();
  });

  test('UC-05 A1: several items in one requisition', async ({ page }) => {
    const purpose = 'UC-05 pens and gloves for the lab';
    await openCreate(page);
    await page.getByLabel('Purpose *').fill(purpose);
    await pickItem(page, 0, 'ST001');
    await page.locator('#id_items-0-quantity_requested').fill('2');
    await page.getByRole('button', { name: 'Add Another Item' }).click();
    await pickItem(page, 1, 'HK002');
    await page.locator('#id_items-1-quantity_requested').fill('5');
    await submitAndExpectCreated(page);

    const s = dbState(purpose);
    expect(s.status).toBe('pending_hod');
    expect(s.lines).toEqual([
      { code: 'ST001', requested: 2, issued: 0, stock: 10 },
      { code: 'HK002', requested: 5, issued: 0, stock: 50 },
    ]);
    expect(s.outward).toEqual([]);
    expect(s.notifications).toEqual(['hod_it:requisition_created']);
  });

  test('UC-05 A2: remove a row before submitting', async ({ page }) => {
    const purpose = 'UC-05 only gloves after all';
    await openCreate(page);
    await page.getByLabel('Purpose *').fill(purpose);
    await pickItem(page, 0, 'ST001');
    await page.getByRole('button', { name: 'Add Another Item' }).click();
    await pickItem(page, 1, 'HK002');
    await page.locator('#id_items-1-quantity_requested').fill('3');
    page.on('dialog', d => d.accept());
    await page.locator('#row-0 .delete-row-btn').click();
    await expect(page.locator('.item-row:visible')).toHaveCount(1);
    await submitAndExpectCreated(page);

    const s = dbState(purpose);
    expect(s.lines).toEqual([{ code: 'HK002', requested: 3, issued: 0, stock: 50 }]);   // deleted row not saved
    expect(s.status).toBe('pending_hod');
  });

  test('UC-05 A3: purpose of exactly 10 characters is accepted (BVA at the limit)', async ({ page }) => {
    const purpose = 'Pens 10ch.';
    expect(purpose).toHaveLength(10);
    await openCreate(page);
    await page.getByLabel('Purpose *').fill(purpose);
    await pickItem(page, 0, 'ST001');
    await submitAndExpectCreated(page);

    const s = dbState(purpose);
    expect(s.status).toBe('pending_hod');
    expect(s.lines).toEqual([{ code: 'ST001', requested: 1, issued: 0, stock: 10 }]);
  });
});
