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

/** Send the create request straight to the server (bypasses the browser checks) with the page's CSRF token. */
async function postCreateApi(page: Page, purpose: string, qty: number) {
  const items = await (await page.request.get('/requisition/api/items/?q=ST001')).json();
  const st001 = items.find((i: { material_code: string }) => i.material_code === 'ST001');
  const token = await page.locator('[name=csrfmiddlewaretoken]').inputValue();
  return page.request.post('/requisition/api/create/', {
    headers: { 'X-CSRFToken': token, 'Content-Type': 'application/json' },
    data: { purpose, notes: '', items: [{ id: st001.id, qty, uom: 'pcs', notes: '' }] },
  });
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

  test('UC-05 E1: purpose of 9 characters is refused and nothing is saved', async ({ page }) => {
    const purpose = 'Pens 9ch.';
    expect(purpose).toHaveLength(9);                                            // BVA just below the limit
    const before = dbCounts();
    await openCreate(page);
    await page.getByLabel('Purpose *').fill(purpose);
    await pickItem(page, 0, 'ST001');
    await page.getByRole('button', { name: 'Submit for Approval' }).click();
    await expect(page.locator('#formAlerts')).toContainText('Purpose must be at least 10 characters.');
    await expect(page).toHaveURL(/\/requisition\/create\//);                      // stays on the form
    expect(dbCounts()).toEqual(before);

    // the same rule on the server, without the browser check
    const r = await postCreateApi(page, purpose, 1);
    expect(r.status()).toBe(400);
    expect(await r.json()).toEqual({ success: false, error: 'Purpose must be at least 10 characters' });
    expect(dbCounts()).toEqual(before);                                         // no orphan requisition
  });

  test('UC-05 E2: quantity 0 is refused and nothing is saved', async ({ page }) => {
    const purpose = 'UC-05 zero quantity request';
    const before = dbCounts();
    await openCreate(page);
    await page.getByLabel('Purpose *').fill(purpose);
    await pickItem(page, 0, 'ST001');
    const qty = page.locator('#id_items-0-quantity_requested');
    await qty.fill('0');                                                        // BVA just below the minimum 1
    await page.getByRole('button', { name: 'Submit for Approval' }).click();
    // the browser blocks the submit with the field's own message (min = 1)
    expect(await qty.evaluate((el: HTMLInputElement) => el.validity.rangeUnderflow)).toBe(true);
    expect(await qty.evaluate((el: HTMLInputElement) => el.validationMessage)).toContain('greater than or equal to 1');
    await expect(page).toHaveURL(/\/requisition\/create\//);
    expect(dbCounts()).toEqual(before);

    const r = await postCreateApi(page, purpose, 0);
    expect(r.status()).toBe(400);
    expect(await r.json()).toEqual({ success: false, error: 'Item 1: Quantity must be at least 1' });
    expect(dbCounts()).toEqual(before);
  });
});
