import { useState } from 'react';
import { Modal } from 'react-native';
import { fireEvent, screen } from '@testing-library/react-native';

import { CheckoutSavingsCard } from '@/components/checkout/CheckoutSavingsCard';
import { CouponScope } from '@/generated/graphql/graphql';
import type { CouponPreview } from '@/hooks/useCheckout';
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

const offer = (id: string) => ({
  id,
  code: `SAVE${id}`,
  description: '',
  discount_pct: 10,
  min_order_amount: 0,
  scope: CouponScope.Global,
});

const press = (testID: string) => fireEvent.press(screen.getByTestId(testID));
const openSheets = () => screen.UNSAFE_getAllByType(Modal).filter((modal) => modal.props.visible);

/** Applying and removing, as a checkout does it. */
function Stateful({ balance }: Readonly<{ balance: number }>) {
  const [applied, setApplied] = useState<CouponPreview | null>(null);
  const [spent, setSpent] = useState(0);
  return (
    <CheckoutSavingsCard
      {...coupon}
      code="TEN"
      applied={applied}
      onApply={() => setApplied({ ok: true, code: 'TEN', discount_amount: 10 } as CouponPreview)}
      onRemove={() => setApplied(null)}
      coins={{
        balance,
        applied: spent,
        max: balance,
        effectiveTotal: 200 - spent,
        roundOff: 0,
        taxable: 0,
        onApply: () => setSpent(balance),
        onRemove: () => setSpent(0),
      }}
      originalTotal={200}
    />
  );
}

/** The shop checkout's card: no Duncit Coins are passed. */
describe('CheckoutSavingsCard without coins', () => {
  it('draws no coin row, and strikes the bill through against what is left to pay', () => {
    renderWithProviders(<CheckoutSavingsCard {...coupon} originalTotal={200} payable={150} />);
    expect(screen.queryByTestId('checkout-row-coins')).toBeNull();
    expect(screen.queryByTestId('checkout-row-coupon-subtitle')).toBeNull();
    press('checkout-row-coupon');
    expect(screen.getByTestId('coupon-input')).toBeOnTheScreen();
    expect(screen.queryByText(/Duncit Coin/i)).toBeNull();
    expect(screen.getByTestId('coupon-total')).toHaveTextContent('150', { exact: false });
    press('checkout-sheet-coupon-close');
    expect(openSheets()).toHaveLength(0);
  });

  it('shows no discounted total when nothing says the bill changed', () => {
    renderWithProviders(<CheckoutSavingsCard {...coupon} originalTotal={200} />);
    expect(screen.queryByTestId('coupon-total')).toBeNull();
  });

  it('counts the coupons on offer, and says on the row why one was refused', () => {
    const view = renderWithProviders(
      <CheckoutSavingsCard {...coupon} available={[offer('1'), offer('2')]} originalTotal={200} />,
    );
    expect(screen.getByTestId('checkout-row-coupon-subtitle')).toHaveTextContent(/2/);
    view.rerender(
      <CheckoutSavingsCard {...coupon} error="That code has expired" originalTotal={200} />,
    );
    expect(screen.getByTestId('checkout-row-coupon-subtitle')).toHaveTextContent(
      'That code has expired',
    );
  });
});

describe('CheckoutSavingsCard with coins', () => {
  it('applies from the sheets, shows each applied state on the card and removes it', () => {
    renderWithProviders(<Stateful balance={120} />);

    press('checkout-row-coupon');
    press('coupon-apply');
    expect(screen.getByTestId('coupon-applied')).toBeOnTheScreen();
    expect(openSheets()).toHaveLength(0);
    press('coupon-remove');
    expect(screen.getByTestId('checkout-row-coupon')).toBeOnTheScreen();
    expect(openSheets()).toHaveLength(0);

    expect(screen.getByTestId('checkout-row-coins-subtitle')).toHaveTextContent(/120/);
    press('checkout-row-coins');
    press('coin-apply');
    expect(screen.getByTestId('coin-remove')).toBeOnTheScreen();
    expect(openSheets()).toHaveLength(0);
    press('coin-remove');
    expect(screen.getByTestId('checkout-row-coins')).toBeOnTheScreen();
  });

  it('says there are no coins to redeem, and closes the coins sheet', () => {
    renderWithProviders(<Stateful balance={0} />);
    press('checkout-row-coins');
    expect(openSheets()).toHaveLength(1);
    press('checkout-sheet-coins-close');
    expect(openSheets()).toHaveLength(0);
  });
});
