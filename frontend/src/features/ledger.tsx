import React, { useEffect, useMemo, useRef, useState } from 'react';
import AccountTree from '../components/ledger/AccountTree';
import Register from '../components/ledger/Register';
import ReconciliationFeature from './reconciliation';
import TabBar, { TabEntry } from '../components/common/TabBar';
import LedgerToolbar from '../components/ledger/LedgerToolbar';
import AccountDialog from '../components/ledger/AccountDialog';
import AdjustBalanceDialog from '../components/ledger/AdjustBalanceDialog';
import DeleteConfirmDialog from '../components/ledger/DeleteConfirmDialog';
import FilterDialog from '../components/ledger/FilterDialog';
import { useLedgerStore } from '../stores/ledgerStore';
import { useAccountEntries, useAccounts, useUpdateAccount } from '../hooks/useAccounts';
import { useCurrentRole } from '../hooks/useCurrentRole';
import { useFilterState } from '../hooks/useFilterState';
import { filterTree } from '../lib/filterTree';
import { AccountNode, LedgerRow } from '../types';

/* Stable empty-array references so a query with no data yet doesn't hand back a
   fresh array identity on every render — that would retrigger any effect keyed
   on it, looping forever. */
const EMPTY_TREE: AccountNode[] = [];
const EMPTY_ROWS: LedgerRow[] = [];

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
    adjustBalanceDialogOpen,
    openAccountDialog,
    closeAccountDialog,
    openFilterDialog,
    closeFilterDialog,
    openDeleteDialog,
    closeDeleteDialog,
    openAdjustBalanceDialog,
    closeAdjustBalanceDialog
  } = useLedgerStore();
  const { data: accountTree = EMPTY_TREE, isLoading, isError, refetch } = useAccounts();
  const updateAccount = useUpdateAccount();
  const { filterState, setFilter } = useFilterState();
  const { isOperator } = useCurrentRole();

  const [tabs, setTabs] = useState<TabData[]>([ACCOUNTS_TAB]);
  const [activeTabId, setActiveTabId] = useState<string>('accounts');

  const activeTab = tabs.find(t => t.id === activeTabId) ?? ACCOUNTS_TAB;

  const visibleTree = useMemo(() => filterTree(accountTree, filterState), [accountTree, filterState]);

  const selectedNode = useMemo(
    () => (selectedAccountId ? findNode(accountTree, selectedAccountId) : undefined),
    [accountTree, selectedAccountId]
  );

  const canActOnSelected = !!selectedNode && !selectedNode.placeholder;

  const activeRegisterAccountId = activeTab.type === 'register' ? activeTab.id.slice('reg-'.length) : undefined;
  const {
    data: entryRows = EMPTY_ROWS,
    isLoading: entriesLoading,
    isError: entriesError,
    refetch: refetchEntries
  } = useAccountEntries(activeRegisterAccountId);

  /* registerRows stays Zustand-owned ephemeral UI state (FR-004); its content is
     synced here from the active register tab's React Query result so commands
     (e.g. selectRow) keep operating on the store as before. */
  useEffect(() => {
    useLedgerStore.setState({ registerRows: activeRegisterAccountId ? entryRows : [] });
  }, [activeRegisterAccountId, entryRows]);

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
          onAdjustBalance={() => openAdjustBalanceDialog()}
          canAdjustBalance={isOperator}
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
                {entriesLoading && <div className="ledger__status ledger__status--loading">Loading register…</div>}
                {entriesError && (
                  <div className="ledger__status ledger__status--error">
                    Could not load this account's transactions.{' '}
                    <button type="button" onClick={() => refetchEntries()}>
                      Retry
                    </button>
                  </div>
                )}
                {!entriesLoading && !entriesError && (
                  <Register rows={registerRows} onSelect={commands.selectRow} />
                )}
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
      {adjustBalanceDialogOpen && selectedNode && (
        <AdjustBalanceDialog account={selectedNode} onClose={closeAdjustBalanceDialog} />
      )}
    </section>
  );
};

export default LedgerFeature;
