import { test, expect } from '@playwright/test';
import { apiBase, authHeaders, cleanupTestPallets, credentials, getFreeLocation, loginUi, uniquePallet } from './helpers';

test.beforeAll(() => {
  credentials('admin');
  credentials('auditor');
  credentials('technician');
});

test.afterEach(async ({ request }) => {
  await cleanupTestPallets(request);
});

test('technician loads, inspects, and unloads a pallet', async ({ page, request }) => {
  await loginUi(page, 'technician');
  await expect(page.getByTestId('cell-A1')).toContainText('Transfer point');
  const location = await getFreeLocation(request, 'technician');
  const pallet = uniquePallet();
  await expect(page.getByTestId(`cell-${location}`)).toContainText('Free');
  await page.getByTestId('load-button').click();
  await page.getByTestId('field-pallet-number').fill(pallet.pallet_number);
  await page.getByTestId('field-barcode').fill(pallet.barcode);
  await page.getByTestId('field-product').fill(pallet.product_name);
  await page.getByTestId('field-quantity').fill(String(pallet.quantity));
  await page.getByTestId('field-location').selectOption(location);
  await page.getByTestId('load-submit').click();
  await expect(page.getByTestId('toast-success')).toContainText(`loaded to ${location}`);
  await expect(page.getByTestId(`cell-${location}`)).toContainText('Occupied');
  await page.getByTestId(`cell-${location}`).click();
  const details = page.getByRole('dialog');
  await expect(details.getByText(pallet.pallet_number)).toBeVisible();
  await expect(details.getByText(pallet.barcode)).toBeVisible();
  await expect(details.getByText(pallet.product_name)).toBeVisible();
  await expect(details.getByText('Quantity', { exact: true }).locator('..')).toContainText(String(pallet.quantity));
  await page.getByTestId('unload-button').click();
  await expect(page.getByText(/remove it from current stock/i)).toBeVisible();
  await page.getByTestId('unload-confirm').click();
  await expect(page.getByTestId('toast-success')).toContainText('removed from stock');
  await expect(page.getByTestId(`cell-${location}`)).toContainText('Free');
});

test('load form reports inline validation without changing stock', async ({ page }) => {
  await loginUi(page, 'technician');
  const occupiedBefore = await page.getByTestId('summary-occupied').innerText();
  await page.getByTestId('load-button').click();
  await page.getByTestId('field-quantity').fill('0');
  await page.getByTestId('load-submit').click();
  await expect(page.getByText('Enter a pallet number.')).toBeVisible();
  await expect(page.getByText('Enter a barcode.')).toBeVisible();
  await expect(page.getByText('Enter a product name.')).toBeVisible();
  await expect(page.getByText('Enter a whole number from 1 to 100,000.')).toBeVisible();
  await expect(page.getByTestId('summary-occupied')).toHaveText(occupiedBefore);
});

test('duplicate pallet conflicts are shown to the operator', async ({ page, request }) => {
  const headers = await authHeaders(request, 'technician');
  const target = await getFreeLocation(request, 'technician');
  const pallet = uniquePallet();
  const created = await request.post(`${apiBase}/api/operations/load/`, { headers, data: { ...pallet, location: target } });
  expect(created.ok()).toBeTruthy();
  await loginUi(page, 'technician');
  const otherLocation = await getFreeLocation(request, 'technician');
  const duplicate = await request.post(`${apiBase}/api/operations/load/`, {
    headers,
    data: { ...pallet, barcode: `B${pallet.barcode.slice(1)}`, location: otherLocation },
  });
  expect(duplicate.status()).toBe(409);
  await page.getByTestId('load-button').click();
  await page.getByTestId('field-pallet-number').fill(pallet.pallet_number);
  await page.getByTestId('field-barcode').fill(`B${pallet.barcode.slice(1)}`);
  await page.getByTestId('field-product').fill('Duplicate attempt');
  await page.getByTestId('field-quantity').fill('1');
  await page.getByTestId('field-location').selectOption(otherLocation);
  await page.getByTestId('load-submit').click();
  await expect(page.getByTestId('toast-error')).toContainText(/duplicate|already|conflict/i);
});

test('auditor can inspect dashboard but cannot operate stock', async ({ page, request }) => {
  await loginUi(page, 'auditor');
  await expect(page.getByRole('link', { name: 'Dashboard' })).toBeVisible();
  await expect(page.getByTestId('load-button')).toHaveCount(0);
  await page.getByRole('link', { name: 'Dashboard' }).click();
  await expect(page.getByTestId('kpi-occupied')).toBeVisible();
  await expect(page.getByTestId('occupancy-chart')).toBeVisible();
  const headers = await authHeaders(request, 'auditor');
  const response = await request.post(`${apiBase}/api/operations/load/`, { headers, data: { ...uniquePallet(), location: 'B2' } });
  expect(response.status()).toBe(403);
});

test('technician is blocked from dashboard and user administration', async ({ page, request }) => {
  await loginUi(page, 'technician');
  await page.goto('/dashboard');
  await expect(page.getByText('Access restricted')).toBeVisible();
  await page.goto('/users');
  await expect(page.getByText('Access restricted')).toBeVisible();
  const headers = await authHeaders(request, 'technician');
  expect((await request.get(`${apiBase}/api/users/`, { headers })).status()).toBe(403);
  expect((await request.get(`${apiBase}/api/dashboard/`, { headers })).status()).toBe(403);
});

test('admin creates an account, then deactivates it', async ({ page, request }) => {
  await loginUi(page, 'admin');
  const username = `e2e-user-${Date.now()}`;
  const password = `T8!q${crypto.randomUUID()}#p`;
  const headers = await authHeaders(request, 'admin');
  let newUserId: number | undefined;
  try {
    await page.goto('/users');
    await page.getByTestId('create-user-button').click();
    await page.getByLabel('Username').fill(username);
    await page.getByLabel('Temporary password').fill(password);
    await page.getByTestId('create-user-form').locator('select').selectOption('technician');
    await page.getByRole('button', { name: 'Create user' }).click();
    await expect(page.getByTestId('users-table').getByText(username, { exact: true })).toBeVisible();
    const listed = await request.get(`${apiBase}/api/users/`, { headers });
    const body = await listed.json() as Array<{ id: number; username: string }> | { results: Array<{ id: number; username: string }> };
    const newUser = (Array.isArray(body) ? body : body.results).find((item) => item.username === username);
    expect(newUser).toBeTruthy();
    newUserId = newUser?.id;
    const activeLogin = await request.post(`${apiBase}/api/auth/login/`, { data: { username, password } });
    expect(activeLogin.ok()).toBeTruthy();
    const row = page.getByRole('row').filter({ hasText: username });
    await row.getByRole('button', { name: 'Deactivate' }).click();
    await expect(row.getByText('Inactive')).toBeVisible();
    const deactivatedLogin = await request.post(`${apiBase}/api/auth/login/`, { data: { username, password } });
    expect(deactivatedLogin.status()).toBe(401);
  } finally {
    if (!newUserId) {
      try {
        const listed = await request.get(`${apiBase}/api/users/`, { headers });
        const body = await listed.json() as Array<{ id: number; username: string }> | { results: Array<{ id: number; username: string }> };
        newUserId = (Array.isArray(body) ? body : body.results).find((item) => item.username === username)?.id;
      } catch {
        // Keep cleanup best-effort if the API is unavailable.
      }
    }
    if (newUserId) await request.delete(`${apiBase}/api/users/${newUserId}/`, { headers });
  }
});

test('warehouse changes appear in a second session within the polling interval', async ({ browser, request, baseURL }) => {
  const headers = await authHeaders(request, 'technician');
  const location = await getFreeLocation(request, 'technician');
  const pallet = uniquePallet();
  const secondContext = await browser.newContext({ baseURL });
  const secondPage = await secondContext.newPage();
  try {
    await loginUi(secondPage, 'auditor');
    await expect(secondPage.getByTestId(`cell-${location}`)).toContainText('Free');
    const result = await request.post(`${apiBase}/api/operations/load/`, { headers, data: { ...pallet, location } });
    expect(result.ok()).toBeTruthy();
    await expect(secondPage.getByTestId(`cell-${location}`)).toContainText('Occupied', { timeout: 6000 });
  } finally {
    await secondContext.close();
  }
});

const shuttleRoles = ['admin', 'auditor', 'technician'] as const;
shuttleRoles.forEach((role) => {
  test(`${role} can view shuttle status`, async ({ browser, baseURL }) => {
    const context = await browser.newContext({ baseURL });
    const page = await context.newPage();
    try {
      await loginUi(page, role);
      await page.getByRole('link', { name: 'Shuttle', exact: true }).click();
      await expect(page.getByText(/SHUTTLE-/)).toBeVisible();
      await expect(page.getByText(/Battery level/)).toBeVisible();
    } finally {
      await context.close();
    }
  });
});

test('mobile map and load dialog fit a 375px viewport', async ({ page }) => {
  await loginUi(page, 'technician');
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/');
  await expect(page.getByTestId('map-legend')).toBeVisible();
  await page.getByTestId('load-button').click();
  await expect(page.getByTestId('load-dialog')).toBeVisible();
  await expect(page.getByTestId('field-location')).toBeVisible();
  await page.getByRole('button', { name: 'Cancel' }).click();
  const widths = await page.evaluate(() => ({ document: document.documentElement.scrollWidth, viewport: window.innerWidth }));
  expect(widths.document).toBeLessThanOrEqual(widths.viewport);
});
