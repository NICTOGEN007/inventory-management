import { expect, type Page } from '@playwright/test';

export type Role = 'Admin' | 'Manager' | 'Cashier';

/** Signs in with one of the demo accounts from the login page. */
export async function signIn(page: Page, role: Role) {
  await page.goto('/login');
  await page.getByRole('button', { name: role, exact: true }).click();
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL((url) => !url.pathname.startsWith('/login'));
}

/**
 * Reads from the API as the signed-in user, to check what the screens did (e.g. stock levels).
 * The access token lives only in the page's memory, so a fresh one is fetched with the refresh
 * cookie, exactly as the app does after a reload.
 */
export async function api<T>(page: Page, path: string): Promise<T> {
  const refresh = await page.request.post('/api/auth/refresh');
  expect(refresh.ok()).toBe(true);
  const { accessToken } = (await refresh.json()) as { accessToken: string };
  const res = await page.request.get(`/api${path}`, {
    headers: { authorization: `Bearer ${accessToken}` },
  });
  expect(res.ok(), `GET ${path}`).toBe(true);
  return (await res.json()) as T;
}

/** Barcodes from the demo catalogue. */
export const RICE = '2100000000012';
export const SOAP = '2100000000302';

export const stockOf = async (page: Page, barcode: string) =>
  (await api<{ product: { stock: number } }>(page, `/products/lookup?code=${barcode}`)).product
    .stock;

/** Rings up items at the till by barcode and completes the sale paid by UPI. */
export async function sell(page: Page, barcodes: string[]) {
  await page.goto('/pos');
  const add = page.getByRole('combobox', { name: 'Add product' });
  for (const code of barcodes) {
    await add.fill(code);
    await add.press('Enter');
    // The box clears once the item is on the bill, as a scanner pauses between items.
    await expect(add).toHaveValue('');
  }
  await page.getByRole('button', { name: 'UPI', exact: true }).click();
  await page.getByRole('button', { name: /Complete sale/ }).click();
  const done = page.getByRole('dialog', { name: 'Sale complete' });
  await expect(done).toBeVisible();
  const invoice = (await done.innerText()).match(/INV\/\d\d-\d\d\/\d+/)?.[0];
  expect(invoice).toBeTruthy();
  return { done, invoice: invoice! };
}
