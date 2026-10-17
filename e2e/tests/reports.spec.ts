import { expect, test } from '@playwright/test';
import { signIn } from './helpers';

test('reports download as CSV and PDF', async ({ page }) => {
  await signIn(page, 'Manager');
  await page.goto('/reports/gst');
  await expect(page.getByText(/^GST summary ·/)).toBeVisible();

  const [pdf] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Download PDF' }).click(),
  ]);
  expect(pdf.suggestedFilename()).toMatch(/^gst-report-\d{4}-\d\d-\d\d-to-\d{4}-\d\d-\d\d\.pdf$/);

  const [csv] = await Promise.all([
    page.waitForEvent('download'),
    page
      .getByRole('button', { name: /as CSV$/ })
      .first()
      .click(),
  ]);
  expect(csv.suggestedFilename()).toMatch(/\.csv$/);
});

test('the AI assistant explains how to turn it on when no key is set', async ({ page }) => {
  await signIn(page, 'Manager');
  await page.goto('/assistant');
  await expect(
    page.getByRole('heading', { name: 'The assistant is not set up yet' }),
  ).toBeVisible();
});
