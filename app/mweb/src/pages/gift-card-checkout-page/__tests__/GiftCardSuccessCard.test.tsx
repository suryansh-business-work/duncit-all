/** The purchase confirmation: Home and the next place to go are pinned to the foot. */
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import GiftCardSuccessCard from '../GiftCardSuccessCard';

const navigate = vi.hoisted(() => vi.fn());
vi.mock('react-router', async (actual) => ({
  ...(await actual<typeof import('react-router')>()),
  useNavigate: () => navigate,
}));

const payment = { payment_id: 'pay_1', total: 500, currency_symbol: '₹' } as never;

const mount = (printed: boolean) =>
  render(
    <MemoryRouter>
      <GiftCardSuccessCard payment={payment} gift={false} recipientEmail="" printed={printed} />
    </MemoryRouter>,
  );

const pinned = () => screen.getByTestId('gift-card-success-bar');

describe('GiftCardSuccessCard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('draws the success tick and rolls the amount paid into place', () => {
    mount(false);
    expect(screen.getByTestId('payment-lottie-success')).toHaveAccessibleName('Payment successful');
    expect(screen.getByTestId('rolling-digits')).toBeInTheDocument();
    expect(screen.getByText(/₹500/)).toBeInTheDocument();
  });

  it('pins Home and my cards, with the orders link still on the page', () => {
    mount(false);
    expect(pinned().contains(screen.getByTestId('gift-card-success-home'))).toBe(true);
    expect(pinned().contains(screen.getByTestId('gift-card-success-my-cards'))).toBe(true);
    expect(pinned().contains(screen.getByTestId('gift-card-success-orders'))).toBe(false);

    fireEvent.click(screen.getByTestId('gift-card-success-my-cards'));
    expect(navigate).toHaveBeenLastCalledWith('/gift-cards?selectedtab=mycards', { replace: true });
    fireEvent.click(screen.getByTestId('gift-card-success-orders'));
    expect(navigate).toHaveBeenLastCalledWith('/gift-cards?selectedtab=orders', { replace: true });
    fireEvent.click(screen.getByTestId('gift-card-success-home'));
    expect(navigate).toHaveBeenLastCalledWith('/');
  });

  it('pins the orders link for a printed order, which has no card to show yet', () => {
    mount(true);
    expect(pinned().contains(screen.getByTestId('gift-card-success-orders'))).toBe(true);
    expect(screen.queryByTestId('gift-card-success-my-cards')).toBeNull();

    fireEvent.click(screen.getByTestId('gift-card-success-orders'));
    expect(navigate).toHaveBeenLastCalledWith('/gift-cards?selectedtab=orders', { replace: true });
  });
});
