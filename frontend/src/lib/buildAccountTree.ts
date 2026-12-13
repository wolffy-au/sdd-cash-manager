import { AccountResponse } from '../services/accountsApi';
import { ACCOUNTING_CATEGORY_LABELS, AccountingCategory, AccountNode, BANKING_PRODUCT_TYPE_LABELS, BankingProductType } from '../types';

const CATEGORY_ORDER: AccountingCategory[] = ['ASSET', 'LIABILITY', 'EQUITY', 'REVENUE', 'EXPENSE'];

/* The backend returns accounting_category Title Case ("Asset"), but FilterState,
   CATEGORY_ORDER, and ACCOUNTING_CATEGORY_LABELS all key on the uppercase
   AccountingCategory literal ("ASSET"); normalize once here at the boundary. */
const normalizeCategory = (raw: string): AccountingCategory => raw.toUpperCase() as AccountingCategory;

const typeLabel = (account: AccountResponse): string =>
  account.placeholder
    ? ACCOUNTING_CATEGORY_LABELS[normalizeCategory(account.accounting_category)] ?? account.accounting_category
    : BANKING_PRODUCT_TYPE_LABELS[account.banking_product_type as BankingProductType] ?? account.banking_product_type ?? '';

const toNode = (account: AccountResponse): AccountNode => ({
  id: account.id,
  name: account.name,
  type: typeLabel(account),
  category: normalizeCategory(account.accounting_category),
  code: account.account_number ?? undefined,
  balance: Number(account.hierarchy_balance),
  placeholder: account.placeholder,
  hidden: account.hidden,
  notes: account.notes ?? undefined,
  currency: account.currency,
  parentId: account.parent_account_id ?? undefined,
  children: []
});

const sortSiblings = (nodes: AccountNode[], accountsById: Map<string, AccountResponse>): AccountNode[] =>
  [...nodes].sort((a, b) => {
    const rawA = accountsById.get(a.id)?.accounting_category;
    const rawB = accountsById.get(b.id)?.accounting_category;
    const rankA = rawA ? CATEGORY_ORDER.indexOf(normalizeCategory(rawA)) : CATEGORY_ORDER.length;
    const rankB = rawB ? CATEGORY_ORDER.indexOf(normalizeCategory(rawB)) : CATEGORY_ORDER.length;
    if (rankA !== rankB) return rankA - rankB;
    return a.name.localeCompare(b.name);
  });

/** Maps a flat AccountResponse[] into a hierarchy of AccountNode, O(n). */
export const buildAccountTree = (accounts: AccountResponse[]): AccountNode[] => {
  const accountsById = new Map(accounts.map((a) => [a.id, a]));
  const nodesById = new Map(accounts.map((a) => [a.id, toNode(a)]));

  const roots: AccountNode[] = [];

  for (const account of accounts) {
    const node = nodesById.get(account.id)!;
    const parent = account.parent_account_id ? nodesById.get(account.parent_account_id) : undefined;
    if (parent) {
      parent.children!.push(node);
    } else {
      roots.push(node);
    }
  }

  const sortRecursively = (nodes: AccountNode[]): AccountNode[] =>
    sortSiblings(nodes, accountsById).map((node) => ({
      ...node,
      children: node.children && node.children.length > 0 ? sortRecursively(node.children) : undefined
    }));

  return sortRecursively(roots);
};
