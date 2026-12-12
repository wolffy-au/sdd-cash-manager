import { describe, expect, test } from 'vitest';
import { buildAccountTree } from './buildAccountTree';
import { AccountResponse } from '../services/accountsApi';

const account = (overrides: Partial<AccountResponse>): AccountResponse => ({
  id: overrides.id ?? 'id',
  name: overrides.name ?? 'Account',
  currency: 'AUD',
  accounting_category: 'ASSET',
  banking_product_type: 'BANK',
  account_number: null,
  available_balance: '0.00',
  hierarchy_balance: '0.00',
  credit_limit: null,
  notes: null,
  parent_account_id: null,
  hidden: false,
  placeholder: false,
  ...overrides
});

describe('buildAccountTree', () => {
  test('assembles a flat list into a hierarchy by parent_account_id', () => {
    const accounts = [
      account({ id: 'assets', name: 'Assets', placeholder: true, accounting_category: 'ASSET' }),
      account({ id: 'checking', name: 'Checking', parent_account_id: 'assets', hierarchy_balance: '100.00' })
    ];

    const tree = buildAccountTree(accounts);

    expect(tree).toHaveLength(1);
    expect(tree[0].id).toBe('assets');
    expect(tree[0].children).toHaveLength(1);
    expect(tree[0].children![0].id).toBe('checking');
  });

  test('sorts root nodes by category order (ASSET > LIABILITY > EQUITY > REVENUE > EXPENSE) then name', () => {
    const accounts = [
      account({ id: 'expense', name: 'Expenses', accounting_category: 'EXPENSE' }),
      account({ id: 'equity', name: 'Equity', accounting_category: 'EQUITY' }),
      account({ id: 'liability', name: 'Liabilities', accounting_category: 'LIABILITY' }),
      account({ id: 'revenue', name: 'Income', accounting_category: 'REVENUE' }),
      account({ id: 'asset-b', name: 'Bank', accounting_category: 'ASSET' }),
      account({ id: 'asset-a', name: 'Available', accounting_category: 'ASSET' })
    ];

    const tree = buildAccountTree(accounts);

    expect(tree.map((n) => n.id)).toEqual(['asset-a', 'asset-b', 'liability', 'equity', 'revenue', 'expense']);
  });

  test('leaf accounts take their type from banking_product_type', () => {
    const accounts = [account({ id: 'checking', banking_product_type: 'BANK', placeholder: false })];
    const tree = buildAccountTree(accounts);
    expect(tree[0].type).toBe('Bank');
  });

  test('placeholder accounts take their type from accounting_category', () => {
    const accounts = [account({ id: 'assets', placeholder: true, accounting_category: 'ASSET' })];
    const tree = buildAccountTree(accounts);
    expect(tree[0].type).toBe('Asset');
  });

  test('a node whose parent is missing is promoted to a root instead of dropped', () => {
    const accounts = [account({ id: 'orphan', name: 'Orphan', parent_account_id: 'does-not-exist' })];
    const tree = buildAccountTree(accounts);
    expect(tree).toHaveLength(1);
    expect(tree[0].id).toBe('orphan');
  });

  test('normalizes a Title Case accounting_category from the real backend to the uppercase AccountingCategory literal', () => {
    // The live API returns "Asset"/"Expense" (Title Case), not the "ASSET"/"EXPENSE"
    // literal FilterState and CATEGORY_ORDER key on -- without normalizing here,
    // filterTree's default filter hides every real account (regression: #see spec.md).
    const accounts = [
      account({ id: 'assets', name: 'Assets', placeholder: true, accounting_category: 'Asset' as never }),
      account({ id: 'checking', name: 'Checking', parent_account_id: 'assets', accounting_category: 'Asset' as never })
    ];
    const tree = buildAccountTree(accounts);
    expect(tree[0].category).toBe('ASSET');
    expect(tree[0].children![0].category).toBe('ASSET');
  });
});
