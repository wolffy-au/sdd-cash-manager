import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { useAccounts, useCreateAccount, useDeleteAccount, useUpdateAccount } from './useAccounts';
import * as accountsApi from '../services/accountsApi';
import { AccountResponse } from '../services/accountsApi';

vi.mock('../services/accountsApi');

const sampleAccount: AccountResponse = {
  id: 'acc-1',
  name: 'Checking',
  currency: 'AUD',
  accounting_category: 'ASSET',
  banking_product_type: 'BANK',
  account_number: null,
  available_balance: '100.00',
  hierarchy_balance: '100.00',
  credit_limit: null,
  notes: null,
  parent_account_id: null,
  hidden: false,
  placeholder: false
};

const withProvider = () => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper: React.FC<{ children: React.ReactNode }> = ({ children }) =>
    React.createElement(QueryClientProvider, { client: queryClient }, children);
  return { queryClient, wrapper };
};

beforeEach(() => {
  vi.resetAllMocks();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('useAccounts', () => {
  test('returns AccountNode[] built from the fetched accounts', async () => {
    vi.mocked(accountsApi.getAccounts).mockResolvedValue([sampleAccount]);
    const { wrapper } = withProvider();

    const { result } = renderHook(() => useAccounts(), { wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toHaveLength(1);
    expect(result.current.data![0].id).toBe('acc-1');
  });

  test('useCreateAccount calls POST and invalidates the accounts cache', async () => {
    vi.mocked(accountsApi.getAccounts).mockResolvedValue([sampleAccount]);
    vi.mocked(accountsApi.createAccount).mockResolvedValue(sampleAccount);
    const { wrapper, queryClient } = withProvider();
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');

    const { result } = renderHook(() => useCreateAccount(), { wrapper });
    result.current.mutate({ name: 'New', currency: 'AUD', accounting_category: 'ASSET', banking_product_type: 'BANK' });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(accountsApi.createAccount).toHaveBeenCalledWith({
      name: 'New',
      currency: 'AUD',
      accounting_category: 'ASSET',
      banking_product_type: 'BANK'
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['accounts'] });
  });

  test('useUpdateAccount calls PUT with only the changed fields', async () => {
    vi.mocked(accountsApi.updateAccount).mockResolvedValue(sampleAccount);
    const { wrapper } = withProvider();

    const { result } = renderHook(() => useUpdateAccount(), { wrapper });
    result.current.mutate({ id: 'acc-1', data: { hidden: true } });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(accountsApi.updateAccount).toHaveBeenCalledWith('acc-1', { hidden: true });
  });

  test('useDeleteAccount calls DELETE and invalidates the cache on success', async () => {
    vi.mocked(accountsApi.deleteAccount).mockResolvedValue(undefined);
    const { wrapper, queryClient } = withProvider();
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');

    const { result } = renderHook(() => useDeleteAccount(), { wrapper });
    result.current.mutate('acc-1');

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(accountsApi.deleteAccount).toHaveBeenCalledWith('acc-1');
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['accounts'] });
  });
});
