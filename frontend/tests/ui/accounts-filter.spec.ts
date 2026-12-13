import { test, expect } from '@playwright/test';
import { mockAccountsApi } from './fixtures';

test('filtering by account type hides and restores rows, and persists across reload', async ({ page }) => {
  await mockAccountsApi(page);
  await page.goto('/', { waitUntil: 'networkidle' });

  await expect(page.getByText('Expenses', { exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Filter' }).click();
  await page.getByText('Expense', { exact: true }).click();
  await page.getByRole('button', { name: 'Apply' }).click();

  await expect(page.getByText('Expenses', { exact: true })).not.toBeVisible();

  await page.getByRole('button', { name: 'Filter' }).click();
  await page.getByRole('dialog', { name: 'Filter Accounts' }).getByRole('button', { name: 'Default' }).click();
  await page.getByRole('button', { name: 'Apply' }).click();
  await expect(page.getByText('Expenses', { exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Filter' }).click();
  await page.getByText('Expense', { exact: true }).click();
  await page.getByRole('button', { name: 'Apply' }).click();
  await expect(page.getByText('Expenses', { exact: true })).not.toBeVisible();

  await page.reload({ waitUntil: 'networkidle' });
  await expect(page.getByText('Expenses', { exact: true })).not.toBeVisible();
});
