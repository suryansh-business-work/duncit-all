import { describe, it, expect } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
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

  const folded = (defaultOpen?: boolean) => (
    <PayoutBreakdownRow
      title="Sunday Yoga"
      status="PENDING"
      statusColor="warning"
      lines={[{ label: 'Customer Paid', value: '₹7485.00' }]}
      total={{ label: 'You receive', value: '₹3308.90' }}
      testId="row"
      collapsible
      defaultOpen={defaultOpen}
    />
  );

  it('folds the breakdown behind the payable amount until it is opened', () => {
    render(folded());
    const toggle = screen.getByTestId('row-toggle');
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(toggle).toHaveTextContent('₹3308.90');
    expect(screen.queryByText('Customer Paid')).not.toBeInTheDocument();
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('Customer Paid').nextSibling).toHaveTextContent('₹7485.00');
  });

  it('can start open', () => {
    render(folded(true));
    expect(screen.getByTestId('row-toggle')).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('Customer Paid')).toBeInTheDocument();
  });
});
