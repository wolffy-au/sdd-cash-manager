import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import AdjustBalanceDialog from './AdjustBalanceDialog';
import * as useAccountsModule from '../../hooks/useAccounts';
import { AccountNode } from '../../types';

vi.mock('../../hooks/useAccounts');

type MutateOptions = { onSuccess?: (response: { status: string }) => void };

const createMutation = (overrides: Partial<ReturnType<typeof makeMutationResult>> = {}) => ({
  ...makeMutationResult(),
  ...overrides
});

function makeMutationResult() {
  return {
    mutate: vi.fn(),
    isPending: false,
    error: null as Error | null
  };
}

const account: AccountNode = {
  id: 'acc-1',
  name: 'Checking',
  type: 'Bank',
  balance: 8000,
  lastReconcileDate: '2026-11-01'
};

beforeEach(() => {
  vi.mocked(useAccountsModule.useAdjustBalance).mockReturnValue(
    createMutation() as unknown as ReturnType<typeof useAccountsModule.useAdjustBalance>
  );
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('AdjustBalanceDialog', () => {
  test('blocks submit when the target balance is negative', () => {
    render(<AdjustBalanceDialog account={account} onClose={() => {}} />);
    fireEvent.change(screen.getByLabelText(/target balance/i), { target: { value: '-5' } });
    fireEvent.click(screen.getByRole('button', { name: /^OK$/i }));
    expect(screen.getByText(/must be zero or greater/i)).toBeInTheDocument();
    expect(useAccountsModule.useAdjustBalance().mutate).not.toHaveBeenCalled();
  });

  test('blocks submit when the target balance is cleared to empty', () => {
    render(<AdjustBalanceDialog account={account} onClose={() => {}} />);
    fireEvent.change(screen.getByLabelText(/target balance/i), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: /^OK$/i }));
    expect(screen.getByText(/must be zero or greater/i)).toBeInTheDocument();
    expect(useAccountsModule.useAdjustBalance().mutate).not.toHaveBeenCalled();
  });

  test('submits the target balance and effective date', () => {
    render(<AdjustBalanceDialog account={account} onClose={() => {}} />);
    fireEvent.change(screen.getByLabelText(/target balance/i), { target: { value: '8500' } });
    fireEvent.change(screen.getByLabelText(/effective date/i), { target: { value: '2026-12-10' } });
    fireEvent.click(screen.getByRole('button', { name: /^OK$/i }));

    expect(useAccountsModule.useAdjustBalance().mutate).toHaveBeenCalledWith(
      {
        accountId: 'acc-1',
        data: { target_balance: 8500, effective_date: '2026-12-10', submitted_by_user_id: '' }
      },
      expect.anything()
    );
  });

  test('shows a confirmation message on a completed adjustment', () => {
    vi.mocked(useAccountsModule.useAdjustBalance).mockReturnValue(
      createMutation({
        mutate: vi.fn((_vars: unknown, options?: MutateOptions) => options?.onSuccess?.({ status: 'COMPLETED' }))
      }) as unknown as ReturnType<typeof useAccountsModule.useAdjustBalance>
    );
    render(<AdjustBalanceDialog account={account} onClose={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: /^OK$/i }));
    expect(screen.getByText(/adjustment scheduled/i)).toBeInTheDocument();
  });

  test('shows a zero-difference confirmation distinctly', () => {
    vi.mocked(useAccountsModule.useAdjustBalance).mockReturnValue(
      createMutation({
        mutate: vi.fn((_vars: unknown, options?: MutateOptions) => options?.onSuccess?.({ status: 'ZERO_DIFFERENCE' }))
      }) as unknown as ReturnType<typeof useAccountsModule.useAdjustBalance>
    );
    render(<AdjustBalanceDialog account={account} onClose={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: /^OK$/i }));
    expect(screen.getByText(/no difference/i)).toBeInTheDocument();
  });

  test('displays a mutation error inline', () => {
    vi.mocked(useAccountsModule.useAdjustBalance).mockReturnValue(
      createMutation({ error: new Error('Forbidden') }) as unknown as ReturnType<typeof useAccountsModule.useAdjustBalance>
    );
    render(<AdjustBalanceDialog account={account} onClose={() => {}} />);
    expect(screen.getByText(/forbidden/i)).toBeInTheDocument();
  });

  test('warns, without blocking submit, when the date is before the last reconciliation', () => {
    render(<AdjustBalanceDialog account={account} onClose={() => {}} />);
    fireEvent.change(screen.getByLabelText(/effective date/i), { target: { value: '2026-01-01' } });
    expect(screen.getByRole('status')).toHaveTextContent(/outside the current statement range/i);
    expect(screen.getByRole('button', { name: /^OK$/i })).not.toBeDisabled();
  });

  test('does not warn for a date within the statement range', () => {
    render(<AdjustBalanceDialog account={account} onClose={() => {}} />);
    fireEvent.change(screen.getByLabelText(/effective date/i), { target: { value: '2026-11-15' } });
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
});
