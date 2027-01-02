import { screen } from '@testing-library/react-native';

import { RentalRefundRules } from '@/components/checkout/RentalRefundRules';
import type { CheckoutRentals } from '@/hooks/useCheckoutRentals';
import { renderWithProviders } from '@/utils/test-utils';

const rentals = (count: number, rentBack?: boolean) =>
  ({
    totals: { count },
    settings: rentBack === undefined ? undefined : { rent_refundable_on_backout: rentBack },
  }) as unknown as CheckoutRentals;

describe('RentalRefundRules', () => {
  it("states Finance's rent rule for a paid spot", () => {
    renderWithProviders(<RentalRefundRules rentals={rentals(1, false)} paidSpot />);
    expect(screen.getByTestId('rental-refund-left')).toHaveTextContent(
      /any deposit back but not the rent\./,
    );
    expect(screen.getByTestId('rental-refund-unfilled')).toHaveTextContent(
      /the rent is not refunded\./,
    );
  });

  it('gives a free spot its own rule', () => {
    renderWithProviders(<RentalRefundRules rentals={rentals(1, true)} paidSpot={false} />);
    expect(screen.getByTestId('rental-refund-left')).toHaveTextContent(/If you give up your spot/);
    expect(screen.queryByTestId('rental-refund-unfilled')).toBeNull();
  });

  it.each([
    ['no item is picked', rentals(0, true)],
    ['the rule has not loaded', rentals(1)],
  ])('shows nothing when %s', (_label, state) => {
    renderWithProviders(<RentalRefundRules rentals={state} paidSpot />);
    expect(screen.queryByTestId('rental-refund-rules')).toBeNull();
  });
});
