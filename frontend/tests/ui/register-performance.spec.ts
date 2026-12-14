import { test, expect } from '@playwright/test';
import { mockAccountsApi, manyEntries } from './fixtures';

/* SC-003: register and reconcile panels load in under 1 second with up to 250
   transactions present (measured in the UI test harness with mock data). */
test('register renders 250 transactions within the 1s budget', async ({ page }) => {
  await mockAccountsApi(page, undefined, manyEntries(250));
  await page.goto('/', { waitUntil: 'networkidle' });

  await page.getByTestId('account-tree').getByText('Checking', { exact: true }).dblclick();

  const start = Date.now();
  const register = page.getByTestId('register');
  await expect(register).toBeVisible();
  await expect(register.getByText('Transaction 249', { exact: false })).toBeVisible();
  const elapsedMs = Date.now() - start;

  expect(elapsedMs).toBeLessThan(1000);
});
