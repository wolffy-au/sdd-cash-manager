import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { vi } from 'vitest';
import App from './App';

vi.mock('./services/accountsApi', () => ({
  getAccounts: vi.fn().mockResolvedValue([])
}));

test('renders app and hides reconciliation by default', () => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  );
  expect(screen.getByText('SDD Cash Manager')).toBeInTheDocument();
  expect(screen.queryByTestId('reconciliation-feature')).not.toBeInTheDocument();
});
