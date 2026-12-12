import { AccountNode, FilterState } from '../types';

const passesLeafFilters = (node: AccountNode, filter: FilterState): boolean => {
  if (node.hidden && !filter.showHidden) return false;
  if (node.balance === 0 && !filter.showZeroTotal) return false;
  if (node.category && !filter.accountTypes.has(node.category)) return false;
  // `showUnused` would need a transaction count the backend doesn't expose yet;
  // leave it as a pass-through until that data is available.
  return true;
};

/** Filters the tree client-side, always keeping a placeholder whose children still pass. */
export const filterTree = (nodes: AccountNode[], filter: FilterState): AccountNode[] =>
  nodes.reduce<AccountNode[]>((acc, node) => {
    const filteredChildren = node.children ? filterTree(node.children, filter) : undefined;
    const hasVisibleChildren = !!filteredChildren && filteredChildren.length > 0;

    if (node.placeholder) {
      if (hasVisibleChildren) acc.push({ ...node, children: filteredChildren });
      return acc;
    }

    if (passesLeafFilters(node, filter)) {
      acc.push(filteredChildren ? { ...node, children: filteredChildren } : node);
    }
    return acc;
  }, []);
