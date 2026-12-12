import { test, expect } from '@playwright/test';
import { mockAccountsApi, sampleAccounts } from './fixtures';

test('creating an account adds it to the tree without a page reload', async ({ page }) => {
  const accounts = JSON.parse(JSON.stringify(sampleAccounts));
  await mockAccountsApi(page, accounts);
  await page.goto('/', { waitUntil: 'networkidle' });

  await page.getByRole('button', { name: 'New' }).click();
  await page.getByLabel('Account Name').fill('Savings');
  await page.getByRole('button', { name: 'OK', exact: true }).click();

  await expect(page.getByText('Savings', { exact: true })).toBeVisible();
});

test('editing an account updates its row in the tree', async ({ page }) => {
  const accounts = JSON.parse(JSON.stringify(sampleAccounts));
  await mockAccountsApi(page, accounts);
  await page.goto('/', { waitUntil: 'networkidle' });

  await page.getByTestId('account-tree').getByText('Checking', { exact: true }).click();
  await page.getByRole('button', { name: 'Edit' }).click();
  await page.getByLabel('Account Name').fill('Checking Account');
  await page.getByRole('button', { name: 'OK', exact: true }).click();

  await expect(page.getByText('Checking Account', { exact: true })).toBeVisible();
});

test('deleting an account removes its row from the tree', async ({ page }) => {
  const accounts = JSON.parse(JSON.stringify(sampleAccounts));
  await mockAccountsApi(page, accounts);
  await page.goto('/', { waitUntil: 'networkidle' });

  await page.getByTestId('account-tree').getByText('Checking', { exact: true }).click();
  await page.getByRole('button', { name: 'Delete' }).click();
  await page.getByRole('button', { name: 'OK', exact: true }).click();

  await expect(page.getByText('Checking', { exact: true })).not.toBeVisible();
});
