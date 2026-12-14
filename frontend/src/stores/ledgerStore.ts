import { create } from 'zustand';
import { AccountNode, LedgerRow } from '../types';

type LedgerCommands = {
  expandAccount: (id: string) => void;
  selectRow: (id: string) => void;
};

export type LedgerStoreState = {
  selectedAccountId: string | null;
  registerRows: LedgerRow[];
  isLoading: boolean;
  accountDialogOpen: boolean;
  accountDialogMode: 'create' | 'edit';
  accountDialogInitial: AccountNode | null;
  filterDialogOpen: boolean;
  deleteDialogOpen: boolean;
  adjustBalanceDialogOpen: boolean;
  commands: LedgerCommands;
  openAccountDialog: (mode: 'create' | 'edit', initial?: AccountNode | null) => void;
  closeAccountDialog: () => void;
  openFilterDialog: () => void;
  closeFilterDialog: () => void;
  openDeleteDialog: () => void;
  closeDeleteDialog: () => void;
  openAdjustBalanceDialog: () => void;
  closeAdjustBalanceDialog: () => void;
};

export const useLedgerStore = create<LedgerStoreState>((set) => ({
  selectedAccountId: null,
  registerRows: [],
  isLoading: false,
  accountDialogOpen: false,
  accountDialogMode: 'create',
  accountDialogInitial: null,
  filterDialogOpen: false,
  deleteDialogOpen: false,
  adjustBalanceDialogOpen: false,
  commands: {
    expandAccount: (id) =>
      set(() => ({
        selectedAccountId: id,
        isLoading: true
      })),
    selectRow: (id) =>
      set((state) => ({
        registerRows: state.registerRows.map((row) =>
          row.id === id ? { ...row, description: `${row.description} (selected)` } : row
        )
      }))
  },
  openAccountDialog: (mode, initial = null) => set({ accountDialogOpen: true, accountDialogMode: mode, accountDialogInitial: initial }),
  closeAccountDialog: () => set({ accountDialogOpen: false, accountDialogInitial: null }),
  openFilterDialog: () => set({ filterDialogOpen: true }),
  closeFilterDialog: () => set({ filterDialogOpen: false }),
  openDeleteDialog: () => set({ deleteDialogOpen: true }),
  closeDeleteDialog: () => set({ deleteDialogOpen: false }),
  openAdjustBalanceDialog: () => set({ adjustBalanceDialogOpen: true }),
  closeAdjustBalanceDialog: () => set({ adjustBalanceDialogOpen: false })
}));
