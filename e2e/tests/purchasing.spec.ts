import { expect, test } from '@playwright/test';
import { api, signIn } from './helpers';

test('a purchase order adds the goods to stock when they arrive', async ({ page }) => {
  await signIn(page, 'Manager');
  const find = async () =>
    (await api<{ data: { name: string; stock: number }[] }>(page, '/products?search=Toothpaste'))
      .data[0]!.stock;
  const before = await find();

  await page.goto('/purchases/new');
  await page.getByRole('option', { name: 'Western FMCG Traders' }).waitFor({ state: 'attached' });
  await page
    .getByLabel('Supplier', { exact: true })
    .selectOption({ label: 'Western FMCG Traders' });
  await page.getByRole('combobox', { name: 'Find product' }).fill('toothpaste');
  await page.getByRole('option', { name: /Toothpaste/ }).click();
  await page.getByLabel(/^Quantity of Toothpaste/).fill('24');
  await page.getByRole('button', { name: 'Place order' }).click();
  await expect(page.getByRole('heading', { name: /^PO\// })).toBeVisible();

  await page.getByRole('button', { name: 'Receive goods' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Add to stock' }).click();
  await expect(page.getByText('All goods received and added to stock')).toBeVisible();
  expect(await find()).toBe(before + 24);
});
