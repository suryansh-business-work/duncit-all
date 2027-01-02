import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import RentalRefundRules from '../RentalRefundRules';

const rentals = (count: number, rentBack?: boolean) =>
  ({
    totals: { count },
    settings: rentBack === undefined ? undefined : { rent_refundable_on_backout: rentBack },
  }) as never;

describe('RentalRefundRules', () => {
  it("states Finance's rent rule for a paid spot", () => {
    render(<RentalRefundRules rentals={rentals(1, false)} paidSpot />);
    expect(screen.getByTestId('rental-refund-left')).toHaveTextContent('any deposit back but not the rent.');
    expect(screen.getByTestId('rental-refund-unfilled')).toHaveTextContent('the rent is not refunded.');
    expect(screen.getByRole('region', { name: 'Refunds on rented items' })).toBeInTheDocument();
  });

  it('gives a free spot its own rule', () => {
    render(<RentalRefundRules rentals={rentals(1, true)} paidSpot={false} />);
    expect(screen.getByTestId('rental-refund-left')).toHaveTextContent('If you give up your spot, you get the rent');
    expect(screen.queryByTestId('rental-refund-unfilled')).toBeNull();
  });

  it('shows nothing with no item picked, or before the rule has loaded', () => {
    const { container, rerender } = render(<RentalRefundRules rentals={rentals(0, true)} paidSpot />);
    expect(container).toBeEmptyDOMElement();
    rerender(<RentalRefundRules rentals={rentals(1)} paidSpot />);
    expect(container).toBeEmptyDOMElement();
  });
});
