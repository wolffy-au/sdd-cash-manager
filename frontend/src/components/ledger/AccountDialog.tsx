import React, { useMemo, useState } from 'react';
import Modal from '../common/Modal';
import ColourSwatch from '../common/ColourSwatch';
import { useCreateAccount, useUpdateAccount } from '../../hooks/useAccounts';
import {
  ACCOUNTING_CATEGORY_LABELS,
  AccountFormData,
  AccountNode,
  AccountingCategory,
  BANKING_PRODUCT_TYPE_LABELS,
  BankingProductType
} from '../../types';
import { AccountCreateRequest, AccountUpdateRequest } from '../../services/accountsApi';

const CURRENCIES = ['USD', 'EUR', 'GBP', 'CAD', 'AUD', 'JPY', 'CHF', 'NZD', 'SGD', 'CNY'];
const NAME_PATTERN = /^[A-Za-z0-9. ,\-_()&']{1,100}$/;

type Props = {
  mode: 'create' | 'edit';
  initial: AccountNode | null;
  accountTree: AccountNode[];
  onClose: () => void;
};

const flattenParents = (nodes: AccountNode[], depth = 0): { id: string; label: string }[] =>
  nodes.flatMap((node) => [
    { id: node.id, label: `${'— '.repeat(depth)}${node.name}` },
    ...(node.children ? flattenParents(node.children, depth + 1) : [])
  ]);

const defaultFormData = (initial: AccountNode | null): AccountFormData => ({
  name: initial?.name ?? '',
  accountCode: initial?.code ?? '',
  notes: initial?.notes ?? '',
  parentAccountId: initial?.parentId ?? null,
  accountingCategory: 'ASSET',
  bankingProductType: 'BANK',
  currency: initial?.currency ?? 'AUD',
  placeholder: initial?.placeholder ?? false,
  hidden: initial?.hidden ?? false,
  openingBalance: 0,
  openingBalanceDate: new Date().toISOString().slice(0, 10),
  higherBalanceLimit: null,
  lowerBalanceLimit: null
});

const AccountDialog: React.FC<Props> = ({ mode, initial, accountTree, onClose }) => {
  const createAccount = useCreateAccount();
  const updateAccount = useUpdateAccount();
  const [tab, setTab] = useState<'general' | 'more' | 'opening'>('general');
  const [form, setForm] = useState<AccountFormData>(() => defaultFormData(initial));
  const [validationError, setValidationError] = useState<string | null>(null);

  const parentOptions = useMemo(() => flattenParents(accountTree), [accountTree]);

  const mutation = mode === 'create' ? createAccount : updateAccount;

  const set = <K extends keyof AccountFormData>(key: K, value: AccountFormData[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const validate = (): string | null => {
    if (!NAME_PATTERN.test(form.name)) return 'Name is required (1-100 chars, letters/numbers and . , - _ ( ) & \' only)';
    if (!CURRENCIES.includes(form.currency)) return `Currency must be one of ${CURRENCIES.join(', ')}`;
    return null;
  };

  const handleSubmit = () => {
    const error = validate();
    if (error) {
      setValidationError(error);
      return;
    }
    setValidationError(null);

    if (mode === 'create') {
      const payload: AccountCreateRequest = {
        name: form.name,
        currency: form.currency,
        accounting_category: form.accountingCategory,
        banking_product_type: form.bankingProductType,
        account_number: form.accountCode || null,
        notes: form.notes || null,
        parent_account_id: form.parentAccountId,
        hidden: form.hidden,
        placeholder: form.placeholder,
        available_balance: form.openingBalance
      };
      createAccount.mutate(payload, { onSuccess: onClose });
      return;
    }

    if (!initial) return;
    const baseline = defaultFormData(initial);
    const data: AccountUpdateRequest = {};
    if (form.name !== baseline.name) data.name = form.name;
    if (form.accountCode !== baseline.accountCode) data.account_number = form.accountCode || null;
    if (form.notes !== baseline.notes) data.notes = form.notes || null;
    if (form.parentAccountId !== baseline.parentAccountId) data.parent_account_id = form.parentAccountId;
    if (form.currency !== baseline.currency) data.currency = form.currency;
    if (form.hidden !== baseline.hidden) data.hidden = form.hidden;
    if (form.placeholder !== baseline.placeholder) data.placeholder = form.placeholder;

    updateAccount.mutate({ id: initial.id, data }, { onSuccess: onClose });
  };

  return (
    <Modal
      title={mode === 'create' ? 'New Account' : 'Edit Account'}
      onClose={onClose}
      footer={
        <>
          <button type="button" onClick={onClose}>
            Cancel
          </button>
          <button type="button" onClick={handleSubmit} disabled={mutation.isPending}>
            OK
          </button>
        </>
      }
    >
      <div className="account-dialog__tabs" role="tablist">
        <button type="button" role="tab" aria-selected={tab === 'general'} onClick={() => setTab('general')}>
          General
        </button>
        <button type="button" role="tab" aria-selected={tab === 'more'} onClick={() => setTab('more')}>
          More Properties
        </button>
        {mode === 'create' && (
          <button type="button" role="tab" aria-selected={tab === 'opening'} onClick={() => setTab('opening')}>
            Opening Balance
          </button>
        )}
      </div>

      {validationError && <p className="account-dialog__error" role="alert">{validationError}</p>}
      {mutation.error && (
        <p className="account-dialog__error" role="alert">
          {(mutation.error as Error).message}
        </p>
      )}

      {tab === 'general' && (
        <div className="account-dialog__section">
          <label>
            Account Name
            <input value={form.name} onChange={(e) => set('name', e.target.value)} />
          </label>
          <label>
            Account Code
            <input value={form.accountCode} onChange={(e) => set('accountCode', e.target.value)} />
          </label>
          <label>
            Description
            <textarea value={form.notes} onChange={(e) => set('notes', e.target.value)} aria-label="Notes" />
          </label>
          <label>
            Parent Account
            <select value={form.parentAccountId ?? ''} onChange={(e) => set('parentAccountId', e.target.value || null)}>
              <option value="">(none)</option>
              {parentOptions.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Account Type
            <select
              value={form.accountingCategory}
              onChange={(e) => set('accountingCategory', e.target.value as AccountingCategory)}
            >
              {Object.entries(ACCOUNTING_CATEGORY_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
            <select
              value={form.bankingProductType}
              onChange={(e) => set('bankingProductType', e.target.value as BankingProductType)}
            >
              {Object.entries(BANKING_PRODUCT_TYPE_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Currency
            <input value={form.currency} onChange={(e) => set('currency', e.target.value.toUpperCase())} />
          </label>
          {initial && <ColourSwatch accountId={initial.id} />}
          <label>
            <input type="checkbox" checked={form.placeholder} onChange={(e) => set('placeholder', e.target.checked)} />
            Placeholder
          </label>
          <label>
            <input type="checkbox" checked={form.hidden} onChange={(e) => set('hidden', e.target.checked)} />
            Hidden
          </label>
        </div>
      )}

      {tab === 'more' && (
        <div className="account-dialog__section">
          <label>
            Higher Balance Limit
            <input
              type="number"
              value={form.higherBalanceLimit ?? ''}
              onChange={(e) => set('higherBalanceLimit', e.target.value === '' ? null : Number(e.target.value))}
            />
          </label>
          <label>
            Lower Balance Limit
            <input
              type="number"
              value={form.lowerBalanceLimit ?? ''}
              onChange={(e) => set('lowerBalanceLimit', e.target.value === '' ? null : Number(e.target.value))}
            />
          </label>
        </div>
      )}

      {tab === 'opening' && mode === 'create' && (
        <div className="account-dialog__section">
          <label>
            Opening Balance
            <input
              type="number"
              min={0}
              step="0.01"
              value={form.openingBalance}
              onChange={(e) => set('openingBalance', Number(e.target.value))}
            />
          </label>
          <label>
            Date
            <input type="date" value={form.openingBalanceDate} onChange={(e) => set('openingBalanceDate', e.target.value)} />
          </label>
        </div>
      )}
    </Modal>
  );
};

export default AccountDialog;
