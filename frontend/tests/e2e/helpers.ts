import { expect, type APIRequestContext, type Page } from '@playwright/test';

export type TestRole = 'admin' | 'auditor' | 'technician';
export const apiBase = (process.env.API_BASE_URL || 'http://127.0.0.1:8000').replace(/\/$/, '');
const envNames = {
  admin: ['EVAL_ADMIN_USERNAME', 'EVAL_ADMIN_PASSWORD'],
  auditor: ['EVAL_AUDITOR_USERNAME', 'EVAL_AUDITOR_PASSWORD'],
  technician: ['EVAL_TECHNICIAN_USERNAME', 'EVAL_TECHNICIAN_PASSWORD'],
} as const;

export function credentials(role: TestRole): { username: string; password: string } {
  const [userKey, passwordKey] = envNames[role];
  const username = process.env[userKey];
  const password = process.env[passwordKey];
  if (!username || !password) {
    throw new Error(`Missing ${userKey} or ${passwordKey}. Export all six EVAL_* credentials before running npm test.`);
  }
  return { username, password };
}

export async function loginUi(page: Page, role: TestRole): Promise<void> {
  const { username, password } = credentials(role);
  await page.goto('/login');
  await page.getByLabel('Username').fill(username);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/(?:$|shuttle|dashboard|users)/, { timeout: 15000 });
}

export async function loginViaApi(request: APIRequestContext, role: TestRole) {
  const response = await request.post(`${apiBase}/api/auth/login/`, { data: credentials(role) });
  if (!response.ok()) throw new Error(`API login failed for ${role} with status ${response.status()}.`);
  return response.json() as Promise<{ access: string; refresh: string; user: { id: number; username: string; role: TestRole } }>;
}

export async function authHeaders(request: APIRequestContext, role: TestRole): Promise<Record<string, string>> {
  const auth = await loginViaApi(request, role);
  return { Authorization: `Bearer ${auth.access}` };
}

export async function getFreeLocation(request: APIRequestContext, role: TestRole): Promise<string> {
  const headers = await authHeaders(request, role);
  const response = await request.get(`${apiBase}/api/warehouse/`, { headers });
  expect(response.ok()).toBeTruthy();
  const body = await response.json() as { locations: Array<{ code: string; occupied: boolean; is_transfer: boolean }> };
  const location = body.locations.find((item) => !item.occupied && !item.is_transfer);
  if (!location) throw new Error('No free storage location is available for this E2E test.');
  return location.code;
}

export function uniquePallet(): { pallet_number: string; barcode: string; product_name: string; quantity: number } {
  const suffix = `${Date.now()}-${Math.floor(Math.random() * 100000)}`;
  return { pallet_number: `E2E-${suffix}`, barcode: `E2E${suffix.replace('-', '')}`, product_name: `E2E sample ${suffix}`, quantity: 3 };
}

export async function cleanupTestPallets(request: APIRequestContext, role: TestRole = 'admin'): Promise<void> {
  try {
    const headers = await authHeaders(request, role);
    const response = await request.get(`${apiBase}/api/pallets/`, { headers });
    if (!response.ok()) return;
    const body = await response.json() as unknown;
    const pallets = Array.isArray(body) ? body : (body as { results?: unknown[] }).results ?? [];
    for (const pallet of pallets as Array<{ pallet_number?: string; location?: string | { code?: string } }>) {
      if (!pallet.pallet_number?.startsWith('E2E-') || !pallet.location) continue;
      const location = typeof pallet.location === 'string' ? pallet.location : pallet.location.code;
      if (location) await request.post(`${apiBase}/api/operations/unload/`, { headers, data: { location } });
    }
  } catch {
    // Cleanup is best-effort so an API outage does not hide the test's original failure.
  }
}
