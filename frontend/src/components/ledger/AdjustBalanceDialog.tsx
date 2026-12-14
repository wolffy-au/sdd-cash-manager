import React, { useState } from 'react';
import Modal from '../common/Modal';
import Toast from '../common/Toast';
import { useAdjustBalance } from '../../hooks/useAccounts';
import { AccountNode } from '../../types';

type Props = {
  account: AccountNode;
  onClose: () => void;
};

const todayIsoDate = () => new Date().toISOString().slice(0, 10);

/* Edge case: effective dates outside the current statement range get a
   non-blocking warning rather than being disallowed. The account's last
   reconciliation date is the only statement boundary the frontend has, so a
   date before it (already-closed statement) or in the future (not yet
   stated) counts as out of range. */
const isOutsideStatementRange = (effectiveDate: string, lastReconcileDate: string | undefined): boolean => {
  if (effectiveDate > todayIsoDate()) return true;
  if (lastReconcileDate && effectiveDate < lastReconcileDate) return true;
  return false;
};

const AdjustBalanceDialog: React.FC<Props> = ({ account, onClose }) => {
  const adjustBalance = useAdjustBalance();
  const [targetBalance, setTargetBalance] = useState(account.balance);
  const [targetBalanceInput, setTargetBalanceInput] = useState(String(account.balance));
  const [effectiveDate, setEffectiveDate] = useState(todayIsoDate());
  const [validationError, setValidationError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<string | null>(null);
  const [rangeWarning, setRangeWarning] = useState<string | null>(null);

  const handleDateChange = (value: string) => {
    setEffectiveDate(value);
    setRangeWarning(
      isOutsideStatementRange(value, account.lastReconcileDate)
        ? 'This date falls outside the current statement range.'
        : null
    );
  };

  const handleSubmit = () => {
    if (targetBalanceInput.trim() === '' || targetBalance < 0 || Number.isNaN(targetBalance)) {
      setValidationError('Target balance must be zero or greater');
      return;
    }
    setValidationError(null);

    adjustBalance.mutate(
      {
        accountId: account.id,
        data: {
          target_balance: targetBalance,
          effective_date: effectiveDate,
          submitted_by_user_id: ''
        }
      },
      {
        onSuccess: (response) => {
          setConfirmation(
            response.status === 'ZERO_DIFFERENCE'
              ? 'No difference from the current balance — the attempt was still recorded.'
              : `Adjustment scheduled for ${effectiveDate}; the ledger will reflect the correction.`
          );
        }
      }
    );
  };

  return (
    <Modal
      title="Adjust Balance"
      onClose={onClose}
      footer={
        <>
          <button type="button" onClick={onClose}>
            Cancel
          </button>
          <button type="button" onClick={handleSubmit} disabled={adjustBalance.isPending}>
            OK
          </button>
        </>
      }
    >
      {validationError && (
        <p className="account-dialog__error" role="alert">
          {validationError}
        </p>
      )}
      {adjustBalance.error && (
        <p className="account-dialog__error" role="alert">
          {(adjustBalance.error as Error).message}
        </p>
      )}
      {confirmation && <p className="adjust-balance-dialog__confirmation">{confirmation}</p>}

      <div className="account-dialog__section">
        <label>
          Target Balance
          <input
            type="number"
            min={0}
            step="0.01"
            value={targetBalanceInput}
            onChange={(e) => {
              setTargetBalanceInput(e.target.value);
              setTargetBalance(Number(e.target.value));
            }}
          />
        </label>
        <label>
          Effective Date
          <input type="date" value={effectiveDate} onChange={(e) => handleDateChange(e.target.value)} />
        </label>
      </div>

      {rangeWarning && <Toast message={rangeWarning} onDismiss={() => setRangeWarning(null)} />}
    </Modal>
  );
};

export default AdjustBalanceDialog;
