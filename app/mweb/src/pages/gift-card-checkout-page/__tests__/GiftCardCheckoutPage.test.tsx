/** The gift card's pay button waits for the same one proved contact the server asks for. */
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import GiftCardCheckoutPage from '..';

const gate = vi.hoisted(() => ({ blocked: false }));
const payment = vi.hoisted(() => ({
  me: { first_name: 'Riya', last_name: 'S', email: '', phone_extension: '+91', phone_number: '' },
  submitting: false,
  financeLoading: false,
  success: null,
  error: null,
}));

vi.mock('@apollo/client/react', () => ({ useQuery: () => ({ data: undefined }) }));
vi.mock('../useGiftCardPayment', () => ({
  useGiftCardPayment: () => ({
    ...payment,
    finance: undefined,
    meLoading: false,
    setError: vi.fn(),
    pay: vi.fn(),
    billingForm: { control: {}, mainAddress: null, hasMainAddress: false, handleSubmit: () => vi.fn() },
  }),
}));
vi.mock('../DeliveryAddressCard', () => ({ default: () => null, useDeliveryAddressForm: () => ({}) }));
vi.mock('../../checkout-page/CheckoutContactFields', () => ({ default: () => null }));
vi.mock('../../checkout-page/GatewayChip', () => ({ default: () => null }));
vi.mock('../../gift-cards-page/GiftCardVisual', () => ({ default: () => null }));
vi.mock('../../gift-cards-page/OrderTotalCard', () => ({ default: () => null }));
vi.mock('../../../components/PageHeader', () => ({ default: () => null }));
vi.mock('../../../components/payment-failure', () => ({
  PaymentFailureDialog: () => null,
  usePaymentFailure: () => ({ failure: null, report: vi.fn(), dismiss: vi.fn() }),
}));
vi.mock('../../../components/checkout-gate', () => ({
  useContactGate: () => gate,
  CheckoutContactGate: () => <div data-testid="contact-gate" />,
}));

const mount = () =>
  render(
    <MemoryRouter
      initialEntries={[{ pathname: '/gift-cards/checkout', state: { design_id: 'd1', amount: 500, quantity: 1 } }]}
    >
      <GiftCardCheckoutPage />
    </MemoryRouter>,
  );

describe('GiftCardCheckoutPage', () => {
  beforeEach(() => {
    gate.blocked = false;
  });

  it('can be paid once one contact is proved, with no email on the account', () => {
    mount();
    expect(screen.getByTestId('contact-gate')).toBeInTheDocument();
    expect(screen.getByTestId('gift-card-checkout-pay')).toBeEnabled();
  });

  it('keeps Pay shut while no contact is proved', () => {
    gate.blocked = true;
    mount();
    expect(screen.getByTestId('gift-card-checkout-pay')).toBeDisabled();
  });
});
