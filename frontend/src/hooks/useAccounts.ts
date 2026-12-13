import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { buildAccountTree } from '../lib/buildAccountTree';
import { AccountCreateRequest, AccountUpdateRequest, createAccount, deleteAccount, getAccounts, updateAccount } from '../services/accountsApi';

const ACCOUNTS_QUERY_KEY = ['accounts'];

export const useAccounts = () =>
  useQuery({
    queryKey: ACCOUNTS_QUERY_KEY,
    queryFn: async () => buildAccountTree(await getAccounts())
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

export const useDeleteAccount = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteAccount(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ACCOUNTS_QUERY_KEY })
  });
};
