import { describe, it, expect } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { PayoutBreakdownRow } from '../src/payout-row';

describe('PayoutBreakdownRow', () => {
  it('shows the pod, its status, each breakdown line and the payable amount', () => {
    render(
      <PayoutBreakdownRow
        title="Sunday Yoga"
        status="APPROVED"
        statusColor="success"
        lines={[
          { label: 'Your amount', value: '₹900.00' },
          { label: '− Commission (10%)', value: '₹90.00' },
        ]}
        total={{ label: 'Payout', value: '₹810.00' }}
        testId="host-share-row-p1"
      />,
    );
    const row = screen.getByTestId('host-share-row-p1');
    expect(within(row).getByText('Sunday Yoga')).toBeInTheDocument();
    expect(within(row).getByText('APPROVED').closest('.MuiChip-root')).toHaveClass('MuiChip-colorSuccess');
    expect(within(row).getByText('Your amount').nextSibling).toHaveTextContent('₹900.00');
    expect(within(row).getByText('− Commission (10%)').nextSibling).toHaveTextContent('₹90.00');
    expect(within(row).getByText('Payout').nextSibling).toHaveTextContent('₹810.00');
  });

  it('shows only the payable amount when the payout has no breakdown', () => {
    render(
      <PayoutBreakdownRow title="Old pod" status="PENDING" statusColor="warning" lines={[]} total={{ label: 'Your Commission', value: '₹500.00' }} testId="row" />,
    );
    expect(screen.getByText('Your Commission').nextSibling).toHaveTextContent('₹500.00');
    expect(screen.getAllByText(/₹/)).toHaveLength(1);
  });
});
