import { screen } from '@testing-library/react-native';

import { CheckoutSavingsCard } from '@/components/checkout/CheckoutSavingsCard';
import { renderWithProviders } from '@/utils/test-utils';

const coupon = {
  code: '',
  setCode: jest.fn(),
  applied: null,
  error: null,
  applying: false,
  currency: '₹',
  available: [],
  onApply: jest.fn(),
  onRemove: jest.fn(),
};

/** The shop checkout's card: no Duncit Coins are passed. */
describe('CheckoutSavingsCard without coins', () => {
  it('draws no coin field, and strikes the bill through against what is left to pay', () => {
    renderWithProviders(<CheckoutSavingsCard {...coupon} originalTotal={200} payable={150} />);
    expect(screen.getByTestId('coupon-input')).toBeOnTheScreen();
    expect(screen.queryByText(/Duncit Coin/i)).toBeNull();
    expect(screen.getByTestId('coupon-total')).toHaveTextContent('150', { exact: false });
  });

  it('shows no discounted total when nothing says the bill changed', () => {
    renderWithProviders(<CheckoutSavingsCard {...coupon} originalTotal={200} />);
    expect(screen.queryByTestId('coupon-total')).toBeNull();
  });
});
