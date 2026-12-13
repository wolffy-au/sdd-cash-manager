import { Page } from '@playwright/test';

export const sampleAccounts = [
  {
    id: 'assets',
    name: 'Assets',
    currency: 'AUD',
    accounting_category: 'ASSET',
    banking_product_type: null,
    account_number: null,
    available_balance: '12430.20',
    hierarchy_balance: '12430.20',
    credit_limit: null,
    notes: null,
    parent_account_id: null,
    hidden: false,
    placeholder: true
  },
  {
    id: 'checking',
    name: 'Checking',
    currency: 'AUD',
    accounting_category: 'ASSET',
    banking_product_type: 'BANK',
    account_number: '507941889',
    available_balance: '12430.20',
    hierarchy_balance: '12430.20',
    credit_limit: null,
    notes: null,
    parent_account_id: 'assets',
    hidden: false,
    placeholder: false
  },
  {
    id: 'expenses',
    name: 'Expenses',
    currency: 'AUD',
    accounting_category: 'EXPENSE',
    banking_product_type: null,
    account_number: null,
    available_balance: '0.00',
    hierarchy_balance: '456.00',
    credit_limit: null,
    notes: null,
    parent_account_id: null,
    hidden: false,
    placeholder: true
  },
  {
    id: 'groceries',
    name: 'Groceries',
    currency: 'AUD',
    accounting_category: 'EXPENSE',
    banking_product_type: null,
    account_number: null,
    available_balance: '456.00',
    hierarchy_balance: '456.00',
    credit_limit: null,
    notes: null,
    parent_account_id: 'expenses',
    hidden: false,
    placeholder: false
  }
];

/**
 * Intercepts the accounts API so Playwright specs don't need a live backend.
 * POST/PUT/DELETE change the mock's account list, so it works on its own copy
 * of `initialAccounts`: each test starts from the same data whatever ran before.
 */
export const mockAccountsApi = async (page: Page, initialAccounts = sampleAccounts) => {
  const accounts = structuredClone(initialAccounts);
  let nextId = 100;
  await page.route('**/accounts/**', async (route) => {
    const request = route.request();
    const method = request.method();

    if (method === 'GET') {
      await route.fulfill({ json: accounts });
      return;
    }
    if (method === 'POST') {
      const body = request.postDataJSON();
      const created = { ...body, id: `created-${nextId++}`, hierarchy_balance: body.available_balance ?? '0.00' };
      accounts.push(created);
      await route.fulfill({ status: 201, json: created });
      return;
    }
    if (method === 'PUT') {
      const id = request.url().split('/').pop()!;
      const body = request.postDataJSON();
      const index = accounts.findIndex((a) => a.id === id);
      if (index >= 0) accounts[index] = { ...accounts[index], ...body };
      await route.fulfill({ json: accounts[index] });
      return;
    }
    if (method === 'DELETE') {
      const id = request.url().split('/').pop()!;
      const index = accounts.findIndex((a) => a.id === id);
      if (index >= 0) accounts.splice(index, 1);
      await route.fulfill({ status: 204, body: '' });
      return;
    }
    await route.continue();
  });
};

/** Intercepts the reconciliation API so Playwright specs don't need a live backend. */
export const mockReconciliationApi = async (page: Page) => {
  await page.route('**/reconciliation/sessions/unreconciled', async (route) => {
    await route.fulfill({
      json: {
        transactions: [
          { id: 'tx-1', amount: '220.00', date: '2026-03-01', description: 'Statement 1', processing_status: 'Completed', reconciliation_status: 'Uncleared' },
          { id: 'tx-2', amount: '-110.00', date: '2026-03-02', description: 'Statement 2', processing_status: 'Completed', reconciliation_status: 'Cleared' },
          { id: 'tx-3', amount: '220.00', date: '2026-03-03', description: 'Statement 3', processing_status: 'Completed', reconciliation_status: 'Uncleared' }
        ]
      }
    });
  });

  await page.route('**/reconciliation/sessions/*/transactions', async (route) => {
    await route.fulfill({
      json: { difference: '120.50', remaining_uncleared: 1, difference_status: 'positive', guidance: 'Review missing transactions and uncleared balances.' }
    });
  });

  await page.route('**/reconciliation/sessions', async (route) => {
    await route.fulfill({
      json: {
        id: 'session-1',
        statement_date: '2026-03-01',
        ending_balance: '1000.00',
        difference: '120.50',
        state: 'OPEN',
        created_by: null,
        created_at: '2026-03-01T00:00:00Z'
      }
    });
  });
};
