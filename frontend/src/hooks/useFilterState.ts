import { useCallback, useState } from 'react';
import { AccountingCategory, FilterState } from '../types';

const STORAGE_KEY = 'account-filter';
const ALL_CATEGORIES: AccountingCategory[] = ['ASSET', 'LIABILITY', 'EQUITY', 'REVENUE', 'EXPENSE'];

export const defaultFilterState = (): FilterState => ({
  accountTypes: new Set(ALL_CATEGORIES),
  showHidden: false,
  showZeroTotal: true,
  showUnused: true
});

type StoredFilterState = {
  accountTypes: AccountingCategory[];
  showHidden: boolean;
  showZeroTotal: boolean;
  showUnused: boolean;
};

const readFilterState = (): FilterState => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultFilterState();
    const parsed = JSON.parse(raw) as StoredFilterState;
    return {
      accountTypes: new Set(parsed.accountTypes ?? ALL_CATEGORIES),
      showHidden: parsed.showHidden ?? false,
      showZeroTotal: parsed.showZeroTotal ?? true,
      showUnused: parsed.showUnused ?? true
    };
  } catch {
    return defaultFilterState();
  }
};

const writeFilterState = (state: FilterState) => {
  const serializable: StoredFilterState = {
    accountTypes: [...state.accountTypes],
    showHidden: state.showHidden,
    showZeroTotal: state.showZeroTotal,
    showUnused: state.showUnused
  };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(serializable));
};

export const useFilterState = () => {
  const [filterState, setFilterStateRaw] = useState<FilterState>(readFilterState);

  const setFilter = useCallback((patch: Partial<FilterState>) => {
    setFilterStateRaw((prev) => {
      const next = { ...prev, ...patch };
      writeFilterState(next);
      return next;
    });
  }, []);

  return { filterState, setFilter };
};
