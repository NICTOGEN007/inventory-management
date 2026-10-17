import { expect, test } from '@playwright/test';
import { signIn } from './helpers';

test('the owner reviews a restock plan and confirms it, which places the orders', async ({
  page,
}) => {
  await signIn(page, 'Manager');
  await expect(page.getByText(/products? needs? restocking/)).toBeVisible();

  await page.goto('/restock');
  await expect(page.getByRole('table', { name: /Demand forecast/ })).toBeVisible();
  await page.getByRole('button', { name: 'Prepare restock plan' }).click();
  await page
    .getByRole('dialog', { name: 'Prepare a restock plan' })
    .getByRole('button', { name: 'Prepare plan' })
    .click();
  await expect(page.getByRole('heading', { name: /Restock plan RST\// })).toBeVisible();
  await expect(page.getByText('Nothing has been ordered yet.', { exact: false })).toBeVisible();

  // Change the first quantity: confirming waits until the change is saved.
  const first = page.getByLabel(/^Quantity of /).first();
  await first.fill('12');
  await expect(page.getByRole('button', { name: 'Confirm & place orders' })).toBeDisabled();
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('Changes saved')).toBeVisible();
  await expect(first).toHaveValue('12');

  await page.getByRole('button', { name: 'Confirm & place orders' }).click();
  const dialog = page.getByRole('dialog', { name: 'Confirm and place the orders?' });
  await dialog.getByRole('button', { name: /^Place \d+ orders?$/ }).click();
  await expect(page.getByText('Confirmed', { exact: true }).first()).toBeVisible();
  const orders = page.getByRole('link', { name: /^PO\// });
  await expect(orders.first()).toBeVisible();

  await orders.first().click();
  await expect(page.getByText('From restock plan RST/', { exact: false })).toBeVisible();
});

test('each product has its own forecast with a chart and a table', async ({ page }) => {
  await signIn(page, 'Manager');
  await page.goto('/restock?status=dead');
  await page.goto('/restock');
  await page.getByRole('link', { name: 'Sunflower Oil 1 L' }).click();
  await expect(page.getByRole('heading', { name: 'Sunflower Oil 1 L' })).toBeVisible();
  await expect(page.getByRole('group', { name: /daily sales chart/ })).toBeVisible();
  await page.getByRole('button', { name: 'Show as table' }).click();
  await expect(page.getByRole('table', { name: /daily sales/ }).getByRole('row')).toHaveCount(85);
});
