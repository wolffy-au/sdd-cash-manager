import React, { useState } from 'react';
import Modal from '../common/Modal';
import { defaultFilterState } from '../../hooks/useFilterState';
import { ACCOUNTING_CATEGORY_LABELS, AccountingCategory, FilterState } from '../../types';

const ALL_CATEGORIES = Object.keys(ACCOUNTING_CATEGORY_LABELS) as AccountingCategory[];

type Props = {
  filterState: FilterState;
  onApply: (next: FilterState) => void;
  onClose: () => void;
};

const FilterDialog: React.FC<Props> = ({ filterState, onApply, onClose }) => {
  const [tab, setTab] = useState<'types' | 'other'>('types');
  const [draft, setDraft] = useState<FilterState>({ ...filterState, accountTypes: new Set(filterState.accountTypes) });

  const toggleType = (type: AccountingCategory) =>
    setDraft((prev) => {
      const next = new Set(prev.accountTypes);
      next.has(type) ? next.delete(type) : next.add(type);
      return { ...prev, accountTypes: next };
    });

  const handleApply = () => {
    onApply(draft);
    onClose();
  };

  return (
    <Modal
      title="Filter Accounts"
      onClose={onClose}
      footer={
        <>
          <button type="button" onClick={onClose}>
            Cancel
          </button>
          <button type="button" onClick={handleApply}>
            Apply
          </button>
        </>
      }
    >
      <div className="filter-dialog__tabs" role="tablist">
        <button type="button" role="tab" aria-selected={tab === 'types'} onClick={() => setTab('types')}>
          Account Type
        </button>
        <button type="button" role="tab" aria-selected={tab === 'other'} onClick={() => setTab('other')}>
          Other
        </button>
      </div>

      {tab === 'types' && (
        <div className="filter-dialog__section">
          {ALL_CATEGORIES.map((category) => (
            <label key={category}>
              <input
                type="checkbox"
                checked={draft.accountTypes.has(category)}
                onChange={() => toggleType(category)}
              />
              {ACCOUNTING_CATEGORY_LABELS[category]}
            </label>
          ))}
          <div className="filter-dialog__actions">
            <button type="button" onClick={() => setDraft((prev) => ({ ...prev, accountTypes: new Set(ALL_CATEGORIES) }))}>
              Select All
            </button>
            <button type="button" onClick={() => setDraft((prev) => ({ ...prev, accountTypes: new Set() }))}>
              Clear All
            </button>
            <button type="button" onClick={() => setDraft(defaultFilterState())}>
              Default
            </button>
          </div>
        </div>
      )}

      {tab === 'other' && (
        <div className="filter-dialog__section">
          <label>
            <input
              type="checkbox"
              checked={draft.showHidden}
              onChange={(e) => setDraft((prev) => ({ ...prev, showHidden: e.target.checked }))}
            />
            Show hidden accounts
          </label>
          <label>
            <input
              type="checkbox"
              checked={draft.showZeroTotal}
              onChange={(e) => setDraft((prev) => ({ ...prev, showZeroTotal: e.target.checked }))}
            />
            Show zero total accounts
          </label>
          <label>
            <input
              type="checkbox"
              checked={draft.showUnused}
              onChange={(e) => setDraft((prev) => ({ ...prev, showUnused: e.target.checked }))}
            />
            Show unused accounts
          </label>
        </div>
      )}
    </Modal>
  );
};

export default FilterDialog;
