import React, { useEffect, useMemo, useRef, useState } from 'react';
import AccountTree from '../components/ledger/AccountTree';
import Register from '../components/ledger/Register';
import ReconciliationFeature from './reconciliation';
import TabBar, { TabEntry } from '../components/common/TabBar';
import LedgerToolbar from '../components/ledger/LedgerToolbar';
import AccountDialog from '../components/ledger/AccountDialog';
import DeleteConfirmDialog from '../components/ledger/DeleteConfirmDialog';
import FilterDialog from '../components/ledger/FilterDialog';
import { useLedgerStore } from '../stores/ledgerStore';
import { useAccounts, useUpdateAccount } from '../hooks/useAccounts';
import { useFilterState } from '../hooks/useFilterState';
import { filterTree } from '../lib/filterTree';
import { AccountNode, LedgerRow } from '../types';

/* ── Register rows remain sample data: the Scheduled Transactions / ledger-row
   API is a separate, not-yet-built feature; see specs/006-ui-makeover/spec.md FR-011. ── */
const sampleRows: LedgerRow[] = [
  { id: 'r0',  date: '01/04/2026', num: '',    description: 'Opening Balance',     transfer: 'Equity:Opening Balances', reconciled: 'y', amount: 12000.00, balance: 12000.00 },
  { id: 'r1',  date: '03/04/2026', num: '',    description: 'Woolworths',           transfer: 'Expenses:Groceries',      reconciled: 'y', amount: -87.45,  balance: 11912.55 },
  { id: 'r2',  date: '05/04/2026', num: '101', description: 'Council Rates',        transfer: 'Expenses:Utilities',      reconciled: 'y', amount: -456.00, balance: 11456.55 },
  { id: 'r3',  date: '08/04/2026', num: '',    description: 'Coles',                transfer: 'Expenses:Groceries',      reconciled: 'c', amount: -112.30, balance: 11344.25 },
  { id: 'r4',  date: '10/04/2026', num: '',    description: 'Salary - Stephan',     transfer: 'Income:Salary',           reconciled: 'c', amount: 4250.00, balance: 15594.25 },
  { id: 'r5',  date: '12/04/2026', num: '',    description: 'Shell Petrol',         transfer: 'Expenses:Auto:Fuel',      reconciled: 'n', amount: -95.40,  balance: 15498.85 },
  { id: 'r6',  date: '15/04/2026', num: '',    description: 'Mechanic Invoice',     transfer: 'Expenses:Auto:Repair',    reconciled: 'n', amount: -680.00, balance: 14818.85 },
  { id: 'r7',  date: '18/04/2026', num: '',    description: 'Restaurant Dinner',    transfer: 'Expenses:Dining',         reconciled: 'n', amount: -95.75,  balance: 14723.10 },
  { id: 'r8',  date: '20/04/2026', num: '',    description: 'Salary - Stephan',     transfer: 'Income:Salary',           reconciled: 'n', amount: 4250.00, balance: 18973.10 },
  { id: 'r9',  date: '22/04/2026', num: '',    description: 'Aldi',                 transfer: 'Expenses:Groceries',      reconciled: 'n', amount: -63.20,  balance: 18909.90 },
  { id: 'r10', date: '25/04/2026', num: '',    description: 'Transfer to Savings',  transfer: 'Assets:Savings',          reconciled: 'n', amount: -2000.00, balance: 16909.90 },
  { id: 'r11', date: '28/04/2026', num: '',    description: 'Credit Card Payment',  transfer: 'Liabilities:Credit Card', reconciled: 'n', amount: -500.00, balance: 16409.90 },
];

useLedgerStore.setState({ registerRows: sampleRows });

/* ── Helpers ────────────────────────────────────────────────── */
const findNode = (nodes: AccountNode[], id: string): AccountNode | undefined => {
  for (const n of nodes) {
    if (n.id === id) return n;
    const found = n.children ? findNode(n.children, id) : undefined;
    if (found) return found;
  }
  return undefined;
};

/* First transactable (non-placeholder) account in tree order, depth-first. */
const findFirstLeaf = (nodes: AccountNode[]): AccountNode | undefined => {
  for (const n of nodes) {
    if (!n.placeholder) return n;
    const found = n.children ? findFirstLeaf(n.children) : undefined;
    if (found) return found;
  }
  return undefined;
};

/* ── Feature ────────────────────────────────────────────────── */
type TabData = TabEntry & { type: 'accounts' | 'register' | 'reconciliation' };

const ACCOUNTS_TAB: TabData = { id: 'accounts', type: 'accounts', label: 'Accounts', closeable: false };
const RECONCILE_TAB: TabData = { id: 'reconciliation', type: 'reconciliation', label: 'Reconcile', closeable: true };

const LedgerFeature: React.FC = () => {
  const { registerRows, selectedAccountId, commands } = useLedgerStore();
  const {
    accountDialogOpen,
    accountDialogMode,
    accountDialogInitial,
    filterDialogOpen,
    deleteDialogOpen,
    openAccountDialog,
    closeAccountDialog,
    openFilterDialog,
    closeFilterDialog,
    openDeleteDialog,
    closeDeleteDialog
  } = useLedgerStore();
  const { data: accountTree = [], isLoading, isError, refetch } = useAccounts();
  const updateAccount = useUpdateAccount();
  const { filterState, setFilter } = useFilterState();

  const [tabs, setTabs] = useState<TabData[]>([ACCOUNTS_TAB]);
  const [activeTabId, setActiveTabId] = useState<string>('accounts');

  const activeTab = tabs.find(t => t.id === activeTabId) ?? ACCOUNTS_TAB;

  const visibleTree = useMemo(() => filterTree(accountTree, filterState), [accountTree, filterState]);

  const selectedNode = useMemo(
    () => (selectedAccountId ? findNode(accountTree, selectedAccountId) : undefined),
    [accountTree, selectedAccountId]
  );

  const canActOnSelected = !!selectedNode && !selectedNode.placeholder;

  const openRegister = (accountId: string, name: string) => {
    const id = `reg-${accountId}`;
    setTabs(prev =>
      prev.find(t => t.id === id)
        ? prev
        : [...prev, { id, type: 'register', label: name, closeable: true }]
    );
    setActiveTabId(id);
  };

  const closeTab = (id: string) => {
    setTabs(prev => prev.filter(t => t.id !== id));
    if (activeTabId === id) setActiveTabId('accounts');
  };

  const handleOpenRegister = () => {
    if (canActOnSelected) openRegister(selectedNode!.id, selectedNode!.name);
  };

  const openReconcile = () => {
    setTabs(prev => (prev.find(t => t.id === RECONCILE_TAB.id) ? prev : [...prev, RECONCILE_TAB]));
    setActiveTabId(RECONCILE_TAB.id);
  };

  /* On first successful load, open the first *visible* account's register as a tab so
     it's one click away from the Accounts tab, instead of requiring a double-click to
     discover. Uses visibleTree, not the raw accountTree, so a hidden account (or one
     excluded by the current filter) is never auto-opened. */
  const hasAutoOpenedRef = useRef(false);
  useEffect(() => {
    if (hasAutoOpenedRef.current || isLoading || isError) return;
    const defaultLeaf = findFirstLeaf(visibleTree);
    if (defaultLeaf) {
      hasAutoOpenedRef.current = true;
      openRegister(defaultLeaf.id, defaultLeaf.name);
      setActiveTabId('accounts');
    }
  }, [visibleTree, isLoading, isError]);

  return (
    <section className="ledger-workspace" data-testid="ledger-feature">
      {activeTab.type !== 'reconciliation' && (
        <LedgerToolbar
          tabType={activeTab.type}
          canActOnSelected={canActOnSelected}
          onNew={() => openAccountDialog('create')}
          onEdit={() => selectedNode && openAccountDialog('edit', selectedNode)}
          onDelete={() => openDeleteDialog()}
          onOpenRegister={handleOpenRegister}
          onReconcile={openReconcile}
          reconcileActive={false}
          onFilter={() => openFilterDialog()}
        />
      )}
      <TabBar tabs={tabs} activeId={activeTabId} onSelect={setActiveTabId} onClose={closeTab} />
      <div className="ledger-workspace__body">
        {activeTab.type === 'reconciliation' ? (
          <ReconciliationFeature />
        ) : (
          <>
            {isLoading && <div className="ledger__status ledger__status--loading">Loading accounts…</div>}
            {isError && (
              <div className="ledger__status ledger__status--error">
                Could not load accounts.{' '}
                <button type="button" onClick={() => refetch()}>
                  Retry
                </button>
              </div>
            )}
            {!isLoading && !isError && activeTab.type === 'accounts' && (
              <div className="ledger__tree-panel ledger__tree-panel--full">
                <AccountTree
                  tree={visibleTree}
                  selectedAccountId={selectedAccountId}
                  onSelect={commands.expandAccount}
                  onOpen={id => {
                    const node = findNode(accountTree, id);
                    if (node && !node.placeholder) openRegister(id, node.name);
                  }}
                  onToggleHidden={(id, hidden) => updateAccount.mutate({ id, data: { hidden } })}
                />
              </div>
            )}
            {!isLoading && !isError && activeTab.type === 'register' && (
              <div className="ledger__register-panel ledger__register-panel--full">
                <Register rows={registerRows} onSelect={commands.selectRow} />
              </div>
            )}
          </>
        )}
      </div>

      {accountDialogOpen && (
        <AccountDialog
          mode={accountDialogMode}
          initial={accountDialogInitial}
          accountTree={accountTree}
          onClose={closeAccountDialog}
        />
      )}
      {deleteDialogOpen && selectedNode && (
        <DeleteConfirmDialog
          accountId={selectedNode.id}
          accountName={selectedNode.name}
          onClose={closeDeleteDialog}
          onDeleted={() => closeTab(`reg-${selectedNode.id}`)}
        />
      )}
      {filterDialogOpen && (
        <FilterDialog filterState={filterState} onApply={setFilter} onClose={closeFilterDialog} />
      )}
    </section>
  );
};

export default LedgerFeature;
