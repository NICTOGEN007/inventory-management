import { expect, test } from '@playwright/test';
import { RICE, sell, signIn, SOAP, stockOf } from './helpers';

test('a sale at the till takes the goods out of stock and gives a GST invoice', async ({
  page,
}) => {
  await signIn(page, 'Cashier');
  const before = { rice: await stockOf(page, RICE), soap: await stockOf(page, SOAP) };

  const { done, invoice } = await sell(page, [RICE, RICE, SOAP]);
  await expect(done.getByText(/₹[\d,]+\.\d\d/).first()).toBeVisible();
  const [pdf] = await Promise.all([
    page.waitForEvent('download'),
    done.getByRole('button', { name: 'Download PDF' }).click(),
  ]);
  expect(pdf.suggestedFilename()).toBe(`${invoice.replaceAll('/', '-')}.pdf`);

  expect(await stockOf(page, RICE)).toBe(before.rice - 2);
  expect(await stockOf(page, SOAP)).toBe(before.soap - 1);
});

test('a return puts goods back on the shelf and issues a credit note', async ({ page }) => {
  await signIn(page, 'Cashier');
  const { done, invoice } = await sell(page, [RICE]);
  await done.getByRole('button', { name: 'New sale' }).click();
  const afterSale = await stockOf(page, RICE);

  await page.goto('/pos/sales');
  await page.getByRole('button', { name: 'Today' }).click();
  await page.getByRole('link', { name: invoice }).click();
  await page.getByRole('link', { name: 'Return items' }).click();
  await page.getByRole('button', { name: 'Return everything' }).click();
  await page.getByLabel('Reason').fill('Wrong pack size');
  await page.getByRole('button', { name: /^Refund ₹/ }).click();

  await expect(page.getByRole('heading', { level: 1, name: /^RET\// })).toBeVisible();
  expect(await stockOf(page, RICE)).toBe(afterSale + 1);
});
