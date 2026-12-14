import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { buildAccountTree } from '../lib/buildAccountTree';
import {
  AccountCreateRequest,
  AccountEntryResponse,
  AccountUpdateRequest,
  AdjustmentRequest,
  adjustBalance,
  createAccount,
  deleteAccount,
  getAccountEntries,
  getAccounts,
  updateAccount
} from '../services/accountsApi';
import { LedgerRow } from '../types';

const ACCOUNTS_QUERY_KEY = ['accounts'];

export const useAccounts = () =>
  useQuery({
    queryKey: ACCOUNTS_QUERY_KEY,
    queryFn: async () => buildAccountTree(await getAccounts())
  });

/* Backend sends uncleared entries as reconciled: null; the register column
   renders a blank cell for that case, keyed internally as 'n'. */
export const toLedgerRow = (entry: AccountEntryResponse): LedgerRow => ({
  id: entry.id,
  date: entry.date,
  num: entry.num ?? undefined,
  description: entry.description,
  transfer: entry.transfer ?? undefined,
  reconciled: entry.reconciled ?? 'n',
  amount: Number(entry.amount),
  balance: Number(entry.balance)
});

export const useAccountEntries = (accountId: string | undefined) =>
  useQuery({
    queryKey: ['accounts', accountId, 'entries'],
    queryFn: async () => (await getAccountEntries(accountId!)).map(toLedgerRow),
    enabled: !!accountId
  });

export const useCreateAccount = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: AccountCreateRequest) => createAccount(payload),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ACCOUNTS_QUERY_KEY })
  });
};

export const useUpdateAccount = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: AccountUpdateRequest }) => updateAccount(id, data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ACCOUNTS_QUERY_KEY })
  });
};

export const useAdjustBalance = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ accountId, data }: { accountId: string; data: AdjustmentRequest }) => adjustBalance(accountId, data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ACCOUNTS_QUERY_KEY })
  });
};

export const useDeleteAccount = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteAccount(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ACCOUNTS_QUERY_KEY })
  });
};
