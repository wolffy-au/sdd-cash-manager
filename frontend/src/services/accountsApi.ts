import axios from 'axios';

export type AccountResponse = {
  id: string;
  name: string;
  currency: string;
  accounting_category: string;
  banking_product_type: string | null;
  account_number: string | null;
  available_balance: string;
  hierarchy_balance: string;
  credit_limit: string | null;
  notes: string | null;
  parent_account_id: string | null;
  hidden: boolean;
  placeholder: boolean;
};

export type AccountCreateRequest = {
  name: string;
  currency: string;
  accounting_category: string;
  banking_product_type: string;
  account_number?: string | null;
  available_balance?: number;
  notes?: string | null;
  parent_account_id?: string | null;
  hidden?: boolean;
  placeholder?: boolean;
};

export type AccountUpdateRequest = Partial<AccountCreateRequest>;

export type AdjustmentRequest = {
  target_balance: number;
  effective_date: string;
  submitted_by_user_id: string;
};

export type AdjustmentResponse = {
  id: number;
  account_id: string;
  target_balance: string;
  effective_date: string;
  submitted_by_user_id: string;
  adjustment_attempt_timestamp: string;
  created_transaction_id: string | null;
  status: 'PENDING' | 'COMPLETED' | 'ZERO_DIFFERENCE';
};

export type AccountEntryResponse = {
  id: string;
  date: string;
  num: string | null;
  description: string;
  transfer: string | null;
  reconciled: 'y' | 'c' | null;
  amount: string;
  balance: string;
};

const backend = axios.create({
  baseURL: 'http://127.0.0.1:8000',
  timeout: 15_000
});

backend.interceptors.request.use((config) => {
  const token = localStorage.getItem('auth-token');
  if (token) {
    config.headers = config.headers ?? {};
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export const getAccounts = async (): Promise<AccountResponse[]> => {
  const { data } = await backend.get<AccountResponse[]>('/accounts/', {
    params: { include_hidden: 'true', include_placeholder: 'true' }
  });
  return data;
};

export const createAccount = async (payload: AccountCreateRequest): Promise<AccountResponse> => {
  const { data } = await backend.post<AccountResponse>('/accounts/', payload);
  return data;
};

export const updateAccount = async (id: string, payload: AccountUpdateRequest): Promise<AccountResponse> => {
  const { data } = await backend.put<AccountResponse>(`/accounts/${id}`, payload);
  return data;
};

export const deleteAccount = async (id: string): Promise<void> => {
  await backend.delete(`/accounts/${id}`);
};

export const getAccountEntries = async (id: string): Promise<AccountEntryResponse[]> => {
  const { data } = await backend.get<AccountEntryResponse[]>(`/accounts/${id}/entries`);
  return data;
};

export const adjustBalance = async (accountId: string, payload: AdjustmentRequest): Promise<AdjustmentResponse> => {
  const { data } = await backend.post<AdjustmentResponse>(`/accounts/${accountId}/adjust-balance`, payload);
  return data;
};
