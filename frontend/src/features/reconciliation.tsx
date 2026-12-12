import React, { useState } from 'react';
import SessionControls from '../components/reconciliation/SessionControls';
import UnreconciledList from '../components/reconciliation/UnreconciledList';
import DiscrepancyInsight from '../components/guidance/DiscrepancyInsight';
import { useReconciliationStore } from '../stores/reconciliationStore';
import { useReconciliationViewModel } from '../hooks/useReconciliationViewModel';

const ReconciliationFeature: React.FC = () => {
  const { difference, statusTotals, filteredRows, toggleSelection } = useReconciliationViewModel();
  const [statementBalance, setStatementBalance] = useState('0');
  const { commands } = useReconciliationStore();

  const handleFetchSessions = () => commands.fetchSessions(Number(statementBalance) || 0);
  const handleFetchUnreconciled = () => commands.fetchUnreconciled();

  return (
    <section className="reconciliation" data-testid="reconciliation-feature">
      <SessionControls
        statementBalance={statementBalance}
        onBalanceChange={setStatementBalance}
        onFetchSessions={handleFetchSessions}
        onFetchUnreconciled={handleFetchUnreconciled}
      />
      <DiscrepancyInsight
        difference={difference}
        onFilterUncleared={() => {
          const unclearedIds = filteredRows
            .filter((row) => row.status === 'UNCLEARED')
            .map((row) => row.id);
          commands.applySelection(unclearedIds);
        }}
      />
      <div className="reconciliation__status">
        <span>UNCLEARED: {statusTotals.UNCLEARED}</span>
        <span>CLEARED: {statusTotals.CLEARED}</span>
        <span>RECONCILED: {statusTotals.RECONCILED}</span>
      </div>
      <UnreconciledList rows={filteredRows} onToggle={toggleSelection} />
    </section>
  );
};

export default ReconciliationFeature;
