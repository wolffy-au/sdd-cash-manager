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
      set((state) => ({
        unreconciled: transactions,
        difference: {
          ...state.difference,
          remaining_uncleared: transactions.filter((tx) => tx.status === 'UNCLEARED').length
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
