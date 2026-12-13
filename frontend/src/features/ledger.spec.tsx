import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { vi } from 'vitest';
import LedgerFeature from './ledger';
import { getAccounts } from '../services/accountsApi';

vi.mock('../services/accountsApi', () => ({
  getAccounts: vi.fn().mockResolvedValue([])
}));

test('renders the Accounts tab with the tree only, no split-pane register', async () => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <LedgerFeature />
    </QueryClientProvider>
  );
  expect(screen.getByTestId('ledger-feature')).toBeInTheDocument();
  await waitFor(() => expect(screen.getByTestId('account-tree')).toBeInTheDocument());
  expect(screen.queryByTestId('register')).not.toBeInTheDocument();
});

test('auto-opens the first account as a register tab, but keeps Accounts active', async () => {
  vi.mocked(getAccounts).mockResolvedValueOnce([
    {
      id: 'checking', name: 'Checking', currency: 'AUD', accounting_category: 'ASSET',
      banking_product_type: 'BANK', account_number: null, available_balance: '100',
      hierarchy_balance: '100', credit_limit: null, notes: null, parent_account_id: null,
      hidden: false, placeholder: false
    }
  ]);
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <LedgerFeature />
    </QueryClientProvider>
  );
  await waitFor(() => expect(screen.getByRole('tab', { name: /^Checking/ })).toBeInTheDocument());
  // Accounts stays the active tab/view by default, the register is just one click away
  expect(screen.getByTestId('account-tree')).toBeInTheDocument();
  expect(screen.getByRole('tab', { name: 'Accounts' })).toHaveAttribute('aria-selected', 'true');
});
