import { test, expect } from '@playwright/test';
import { mockAccountsApi } from './fixtures';

test('ledger tree renders and selects account', async ({ page }) => {
  await mockAccountsApi(page);
  await page.goto('/', { waitUntil: 'networkidle' });
  const accountTree = page.getByTestId('account-tree');
  await expect(accountTree).toBeVisible();
  await page.getByText('Assets').click();
  await expect(accountTree.getByText('checking', { exact: false })).toBeVisible();
});
