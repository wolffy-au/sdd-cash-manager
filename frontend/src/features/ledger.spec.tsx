import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { vi } from 'vitest';
import LedgerFeature from './ledger';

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
