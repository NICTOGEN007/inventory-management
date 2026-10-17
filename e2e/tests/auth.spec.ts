import { expect, test } from '@playwright/test';
import { signIn } from './helpers';

test('a wrong password is refused', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Email').fill('manager@stocksmart.test');
  await page.getByLabel('Password', { exact: true }).fill('not-the-password');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByText('Invalid email or password')).toBeVisible();
  await expect(page).toHaveURL(/\/login/);
});

test('cashiers go straight to billing and see only what they may use', async ({ page }) => {
  await signIn(page, 'Cashier');
  await expect(page).toHaveURL(/\/pos$/);
  const nav = page.getByRole('navigation', { name: 'Main' });
  await expect(nav.getByRole('link')).toHaveText([
    'Point of Sale',
    'Products',
    'Inventory',
    'Customers',
  ]);

  await page.goto('/reports');
  await expect(page.getByRole('heading', { name: /permission|not allowed|access/i })).toBeVisible();
});

test('managers see the dashboard, and signing out ends the session', async ({ page }) => {
  await signIn(page, 'Manager');
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
  await expect(page.getByText('Net sales').first()).toBeVisible();
  await expect(
    page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Users' }),
  ).toHaveCount(0);

  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/login/);
  await page.goto('/');
  await expect(page).toHaveURL(/\/login/);
});
