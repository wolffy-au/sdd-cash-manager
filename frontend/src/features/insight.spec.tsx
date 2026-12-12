import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { vi } from 'vitest';
import ReconciliationFeature from './reconciliation';
import { useReconciliationStore } from '../stores/reconciliationStore';
import { ReconciliationTransaction } from '../types';

vi.mock('../services/apiClient', () => ({
  fetchUnreconciled: vi.fn(),
  applySelection: vi.fn()
}));

import { fetchUnreconciled, applySelection } from '../services/apiClient';

const sampleTransactions: ReconciliationTransaction[] = Array.from({ length: 8 }, (_, index) => ({
  id: `recon-${index}`,
  date: `2026-03-${index + 1}`,
  description: `Statement ${index + 1}`,
  amount: index % 2 === 0 ? 220 : -110,
  status: index % 3 === 0 ? 'UNCLEARED' : 'CLEARED',
  processing_status: 'COMPLETED'
}));

test('discrepancy insight surfaces guidance and filters UNCLEARED rows', async () => {
  (fetchUnreconciled as ReturnType<typeof vi.fn>).mockResolvedValue(sampleTransactions);
  (applySelection as ReturnType<typeof vi.fn>).mockResolvedValue({
    amount: 0,
    difference_status: 'balanced',
    remaining_uncleared: 0,
    guidance_text: 'All selected transactions have been reconciled.'
  });
  useReconciliationStore.setState({
    activeSessionId: 'session-1',
    difference: {
      amount: 120.5,
      difference_status: 'under',
      remaining_uncleared: 3,
      guidance_text: 'Review missing transactions and uncleared balances.'
    }
  });

  render(<ReconciliationFeature />);
  fireEvent.click(screen.getByRole('button', { name: /Fetch Unreconciled/i }));

  const insight = screen.getByTestId('discrepancy-insight');
  await waitFor(() => expect(within(insight).getByText(/Remaining: 3/)).toBeInTheDocument());
  expect(within(insight).getByText(/Difference under target/i)).toBeInTheDocument();

  const filter = screen.getByRole('button', { name: /Highlight UNCLEARED rows/i });
  fireEvent.click(filter);

  await waitFor(() => {
    const selectedCheckboxes = screen.getAllByRole('checkbox').filter((checkbox) => (checkbox as HTMLInputElement).checked);
    expect(selectedCheckboxes).toHaveLength(3);
  });
});
