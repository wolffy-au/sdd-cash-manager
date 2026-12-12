import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import AccountDialog from './AccountDialog';
import * as useAccountsModule from '../../hooks/useAccounts';
import { AccountNode } from '../../types';

vi.mock('../../hooks/useAccounts');

const createMutation = (overrides: Partial<ReturnType<typeof makeMutationResult>> = {}) => ({ ...makeMutationResult(), ...overrides });

function makeMutationResult() {
  return {
    mutate: vi.fn(),
    isPending: false,
    error: null as Error | null
  };
}

const existingAccount: AccountNode = {
  id: 'acc-1',
  name: 'Checking',
  type: 'Bank',
  code: '12345',
  balance: 100,
  notes: 'Everyday account',
  currency: 'AUD'
};

beforeEach(() => {
  vi.mocked(useAccountsModule.useCreateAccount).mockReturnValue(createMutation() as unknown as ReturnType<typeof useAccountsModule.useCreateAccount>);
  vi.mocked(useAccountsModule.useUpdateAccount).mockReturnValue(createMutation() as unknown as ReturnType<typeof useAccountsModule.useUpdateAccount>);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('AccountDialog', () => {
  test('blocks submit when name is empty', () => {
    render(<AccountDialog mode="create" initial={null} accountTree={[]} onClose={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: /^OK$/i }));
    expect(screen.getByText(/name is required/i)).toBeInTheDocument();
    expect(useAccountsModule.useCreateAccount().mutate).not.toHaveBeenCalled();
  });

  test('rejects an invalid currency code', () => {
    render(<AccountDialog mode="create" initial={null} accountTree={[]} onClose={() => {}} />);
    fireEvent.change(screen.getByLabelText(/account name/i), { target: { value: 'Savings' } });
    fireEvent.change(screen.getByLabelText(/currency/i), { target: { value: 'ZZZ' } });
    fireEvent.click(screen.getByRole('button', { name: /^OK$/i }));
    expect(screen.getByText(/currency must be one of/i)).toBeInTheDocument();
  });

  test('edit mode pre-fills name, code, and notes from the account', () => {
    render(<AccountDialog mode="edit" initial={existingAccount} accountTree={[]} onClose={() => {}} />);
    expect(screen.getByLabelText(/account name/i)).toHaveValue('Checking');
    expect(screen.getByLabelText(/account code/i)).toHaveValue('12345');
    expect(screen.getByLabelText(/notes/i)).toHaveValue('Everyday account');
  });

  test('OK in create mode calls useCreateAccount with the mapped payload', () => {
    render(<AccountDialog mode="create" initial={null} accountTree={[]} onClose={() => {}} />);
    fireEvent.change(screen.getByLabelText(/account name/i), { target: { value: 'Savings' } });
    fireEvent.click(screen.getByRole('button', { name: /^OK$/i }));

    expect(useAccountsModule.useCreateAccount().mutate).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Savings', currency: 'AUD' }),
      expect.anything()
    );
  });

  test('OK in edit mode calls useUpdateAccount with only the changed fields', () => {
    render(<AccountDialog mode="edit" initial={existingAccount} accountTree={[]} onClose={() => {}} />);
    fireEvent.change(screen.getByLabelText(/account name/i), { target: { value: 'Checking Renamed' } });
    fireEvent.click(screen.getByRole('button', { name: /^OK$/i }));

    expect(useAccountsModule.useUpdateAccount().mutate).toHaveBeenCalledWith(
      { id: 'acc-1', data: { name: 'Checking Renamed' } },
      expect.anything()
    );
  });

  test('displays a mutation error inline', () => {
    vi.mocked(useAccountsModule.useCreateAccount).mockReturnValue(
      createMutation({ error: new Error('Account already exists') }) as unknown as ReturnType<typeof useAccountsModule.useCreateAccount>
    );
    render(<AccountDialog mode="create" initial={null} accountTree={[]} onClose={() => {}} />);
    expect(screen.getByText(/Account already exists/i)).toBeInTheDocument();
  });
});
