import { test, expect } from '@playwright/test';
import { mockAccountsApi, mockReconciliationApi } from './fixtures';

test('fetching unreconciled shows the discrepancy guidance panel', async ({ page }) => {
  await mockAccountsApi(page);
  await mockReconciliationApi(page);
  await page.goto('/', { waitUntil: 'networkidle' });

  await page.getByTestId('account-tree').getByText('Checking', { exact: true }).click();
  await page.getByRole('button', { name: 'Reconcile' }).click();

  await page.getByRole('button', { name: 'Fetch Unreconciled' }).click();
  const insight = page.getByTestId('discrepancy-insight');
  await expect(insight).toBeVisible();
  await expect(insight).toContainText('Difference under target');
  await expect(page.getByRole('button', { name: 'Highlight UNCLEARED rows' })).toBeVisible();
});
