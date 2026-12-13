import axios from 'axios';
import { AccountNode, DifferencePayload, ReconciliationTransaction } from '../types';

const backend = axios.create({
  baseURL: 'http://127.0.0.1:8000',
  timeout: 15_000
});

export const fetchAccounts = () => backend.get<{accounts: AccountNode[]}>('/accounts');

/* ── Backend response shapes (sdd_cash_manager.schemas.reconciliation_schema) ── */
type ReconciliationSessionResponse = {
  id: string;
  statement_date: string;
  ending_balance: string;
  difference: string;
  state: string;
  created_by: string | null;
  created_at: string;
};

type TransactionSummary = {
  id: string;
  amount: string;
  date: string;
  description: string | null;
  processing_status: string;
  reconciliation_status: string;
};

type UnreconciledTransactionsResponse = {
  transactions: TransactionSummary[];
};

type DifferenceResponse = {
  difference: string;
  remaining_uncleared: number;
  difference_status: 'balanced' | 'positive' | 'negative';
  guidance: string | null;
};

/* ── Mappers: backend vocabulary -> frontend DifferencePayload/ReconciliationTransaction ── */
const mapReconciliationStatus = (status: string): ReconciliationTransaction['status'] => {
  const normalized = status.toUpperCase();
  return normalized === 'RECONCILED' || normalized === 'CLEARED' ? (normalized as 'RECONCILED' | 'CLEARED') : 'UNCLEARED';
};

const mapProcessingStatus = (status: string): ReconciliationTransaction['processing_status'] => {
  const normalized = status.toUpperCase();
  return normalized === 'COMPLETED' || normalized === 'FAILED' ? (normalized as 'COMPLETED' | 'FAILED') : 'PENDING';
};

const mapDifferenceStatus = (status: 'balanced' | 'positive' | 'negative'): DifferencePayload['difference_status'] =>
  status === 'balanced' ? 'balanced' : status === 'positive' ? 'under' : 'over';

const mapTransaction = (tx: TransactionSummary): ReconciliationTransaction => ({
  id: tx.id,
  date: tx.date,
  description: tx.description ?? '',
  amount: Number(tx.amount),
  status: mapReconciliationStatus(tx.reconciliation_status),
  processing_status: mapProcessingStatus(tx.processing_status)
});

const mapDifference = (payload: {
  difference: string;
  remaining_uncleared: number;
  difference_status: 'balanced' | 'positive' | 'negative';
  guidance: string | null;
}): DifferencePayload => ({
  amount: Number(payload.difference),
  difference_status: mapDifferenceStatus(payload.difference_status),
  remaining_uncleared: payload.remaining_uncleared,
  guidance_text: payload.guidance ?? ''
});

/* ── Reconciliation API (sdd_cash_manager.api.v1.endpoints.reconcile_window) ── */
export const createReconciliationSession = async (statementDate: string, endingBalance: number) => {
  const { data } = await backend.post<ReconciliationSessionResponse>('/reconciliation/sessions', {
    statement_date: statementDate,
    ending_balance: endingBalance
  });
  return {
    sessionId: data.id,
    difference: mapDifference({
      difference: data.difference,
      remaining_uncleared: 0,
      difference_status: Number(data.difference) === 0 ? 'balanced' : Number(data.difference) > 0 ? 'positive' : 'negative',
      guidance: null
    })
  };
};

export const fetchUnreconciled = async () => {
  const { data } = await backend.get<UnreconciledTransactionsResponse>('/reconciliation/sessions/unreconciled');
  return data.transactions.map(mapTransaction);
};

export const applySelection = async (sessionId: string, selectedIds: string[]) => {
  const { data } = await backend.post<DifferenceResponse>(`/reconciliation/sessions/${sessionId}/transactions`, {
    transaction_ids: selectedIds
  });
  return mapDifference(data);
};
