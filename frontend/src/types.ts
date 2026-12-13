export type AccountingCategory = 'ASSET' | 'LIABILITY' | 'EQUITY' | 'REVENUE' | 'EXPENSE';

export type BankingProductType = 'BANK' | 'CREDIT_CARD' | 'LOAN' | 'CASH' | 'INVESTMENT' | 'OTHER';

export const ACCOUNTING_CATEGORY_LABELS: Record<AccountingCategory, string> = {
  ASSET: 'Asset',
  LIABILITY: 'Liability',
  EQUITY: 'Equity',
  REVENUE: 'Income',
  EXPENSE: 'Expense'
};

export const BANKING_PRODUCT_TYPE_LABELS: Record<BankingProductType, string> = {
  BANK: 'Bank',
  CREDIT_CARD: 'Credit Card',
  LOAN: 'Loan',
  CASH: 'Cash',
  INVESTMENT: 'Mutual Fund / Investment',
  OTHER: 'Other'
};

export type AccountNode = {
  id: string;
  name: string;
  type: string;
  category?: AccountingCategory;
  code?: string;
  balance: number;
  placeholder?: boolean;
  hidden?: boolean;
  notes?: string;
  currency?: string;
  parentId?: string;
  colour?: string;
  lastReconcileDate?: string;
  futureMinimum?: number;
  children?: AccountNode[];
};

export type AccountFormData = {
  name: string;
  accountCode: string;
  notes: string;
  parentAccountId: string | null;
  accountingCategory: AccountingCategory;
  bankingProductType: BankingProductType;
  currency: string;
  placeholder: boolean;
  hidden: boolean;
  openingBalance: number;
  openingBalanceDate: string;
  higherBalanceLimit: number | null;
  lowerBalanceLimit: number | null;
};

export type FilterState = {
  accountTypes: Set<AccountingCategory>;
  showHidden: boolean;
  showZeroTotal: boolean;
  showUnused: boolean;
};

export type LedgerRow = {
  id: string;
  date: string;
  num?: string;
  description: string;
  transfer?: string;
  reconciled?: 'n' | 'c' | 'y';
  amount: number;
  balance: number;
};

export type ReconciliationTransaction = {
  id: string;
  date: string;
  description: string;
  amount: number;
  status: 'UNCLEARED' | 'CLEARED' | 'RECONCILED';
  processing_status: 'PENDING' | 'COMPLETED' | 'FAILED';
};

export type DifferencePayload = {
  amount: number;
  difference_status: 'balanced' | 'under' | 'over';
  remaining_uncleared: number;
  guidance_text: string;
};
