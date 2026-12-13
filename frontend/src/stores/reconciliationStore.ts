import { create } from 'zustand';
import { createReconciliationSession, fetchUnreconciled as fetchUnreconciledApi, applySelection as applySelectionApi } from '../services/apiClient';
import { DifferencePayload, ReconciliationTransaction } from '../types';

type ReconciliationCommands = {
  fetchSessions: (statementBalance: number, statementDate?: string) => Promise<void>;
  fetchUnreconciled: () => Promise<void>;
  applySelection: (selection: string[]) => Promise<void>;
};

export type ReconciliationStoreState = {
  activeSessionId: string | null;
  statementBalance: number;
  unreconciled: ReconciliationTransaction[];
  selectedIds: Set<string>;
  difference: DifferencePayload;
  statusFlags: Record<string, number>;
  commands: ReconciliationCommands;
};

const defaultDifference: DifferencePayload = {
  amount: 0,
  difference_status: 'balanced',
  remaining_uncleared: 0,
  guidance_text: 'Balanced'
};

const todayIsoDate = () => new Date().toISOString().slice(0, 10);

/**
 * Mirrors the backend's `_difference_status`/`_guidance_message` (see
 * `sdd_cash_manager.services.reconciliation_service`) so the panel reflects the
 * outstanding uncleared amount as soon as `fetchUnreconciled()` resolves, before
 * any selection has been applied to the active session.
 */
const differenceStatusFor = (amount: number): DifferencePayload['difference_status'] => {
  if (amount === 0) return 'balanced';
  return amount > 0 ? 'under' : 'over';
};

const guidanceTextFor = (amount: number): string => {
  if (amount === 0) return 'All selected transactions have been reconciled.';
  return amount > 0
    ? 'Review missing transactions or adjust the ending balance downward.'
    : 'Verify you have not overselected transactions or adjust the statement balance upward.';
};

export const useReconciliationStore = create<ReconciliationStoreState>((set, get) => ({
  activeSessionId: null,
  statementBalance: 0,
  unreconciled: [],
  selectedIds: new Set(),
  difference: defaultDifference,
  statusFlags: { pending: 0, completed: 0, failed: 0 },
  commands: {
    fetchSessions: async (statementBalance, statementDate = todayIsoDate()) => {
      const { sessionId, difference } = await createReconciliationSession(statementDate, statementBalance);
      set(() => ({
        activeSessionId: sessionId,
        statementBalance,
        selectedIds: new Set(),
        difference
      }));
    },
    fetchUnreconciled: async () => {
      const transactions = await fetchUnreconciledApi();
      const unclearedTransactions = transactions.filter((tx) => tx.status === 'UNCLEARED');
      const unclearedAmount = unclearedTransactions.reduce((sum, tx) => sum + tx.amount, 0);
      set((state) => ({
        unreconciled: transactions,
        difference: {
          ...state.difference,
          amount: unclearedAmount,
          difference_status: differenceStatusFor(unclearedAmount),
          remaining_uncleared: unclearedTransactions.length,
          guidance_text: guidanceTextFor(unclearedAmount)
        }
      }));
    },
    applySelection: async (selection) => {
      const { activeSessionId } = get();
      if (!activeSessionId) return;
      const difference = await applySelectionApi(activeSessionId, selection);
      set(() => ({ selectedIds: new Set(selection), difference }));
      await get().commands.fetchUnreconciled();
    }
  }
}));
