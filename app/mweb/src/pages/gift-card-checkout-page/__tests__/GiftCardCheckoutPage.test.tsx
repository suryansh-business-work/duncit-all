/** The gift card's pay button waits for the same one proved contact the server asks for. */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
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

const flow = vi.hoisted(() => ({
  pay: vi.fn(),
  deliveryValid: vi.fn(async () => true),
  reveal: vi.fn(),
}));

vi.mock('../../../utils/showFirstError', () => ({ showFirstErrorSoon: flow.reveal }));
vi.mock('@apollo/client/react', () => ({ useQuery: () => ({ data: undefined }) }));
vi.mock('../useGiftCardPayment', () => ({
  useGiftCardPayment: () => ({
    ...payment,
    finance: undefined,
    meLoading: false,
    setError: vi.fn(),
    pay: flow.pay,
    billingForm: {
      control: {},
      mainAddress: null,
      hasMainAddress: false,
      handleSubmit: (onValid: (values: object) => unknown) => () => onValid({}),
    },
  }),
}));
vi.mock('../DeliveryAddressCard', () => ({
  default: () => null,
  useDeliveryAddressForm: () => ({ trigger: flow.deliveryValid, getValues: () => ({ name: 'Riya' }) }),
}));
vi.mock('../../checkout-page/CheckoutDetailRows', () => ({
  default: (props: { addressRequired: boolean; contact: { fullName: string } | null }) => (
    <div data-testid="checkout-detail-rows" data-required={String(props.addressRequired)}>
      {props.contact?.fullName}
    </div>
  ),
}));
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

const mount = (extra: object = {}) =>
  render(
    <MemoryRouter
      initialEntries={[
        { pathname: '/gift-cards/checkout', state: { design_id: 'd1', amount: 500, quantity: 1, ...extra } },
      ]}
    >
      <GiftCardCheckoutPage />
    </MemoryRouter>,
  );

describe('GiftCardCheckoutPage', () => {
  beforeEach(() => {
    gate.blocked = false;
    vi.clearAllMocks();
  });

  it('takes the buyer to the missing delivery detail instead of charging', async () => {
    flow.deliveryValid.mockResolvedValueOnce(false);
    mount({ delivery_mode: 'PHYSICAL' });
    fireEvent.click(screen.getByTestId('gift-card-checkout-pay'));
    await waitFor(() => expect(flow.reveal).toHaveBeenCalledTimes(1));
    expect(flow.pay).not.toHaveBeenCalled();
  });

  it('charges a printed card once its delivery address is complete', async () => {
    mount({ delivery_mode: 'PHYSICAL' });
    fireEvent.click(screen.getByTestId('gift-card-checkout-pay'));
    await waitFor(() => expect(flow.pay).toHaveBeenCalledWith(expect.anything(), {}, { name: 'Riya' }));
    expect(flow.reveal).not.toHaveBeenCalled();
  });

  it('can be paid once one contact is proved, with no email on the account', () => {
    mount();
    expect(screen.getByTestId('contact-gate')).toBeInTheDocument();
    expect(screen.getByTestId('gift-card-checkout-pay')).toBeEnabled();
  });

  it('keeps the buyer details in the checkout rows, billing address required', () => {
    mount();
    const rows = screen.getByTestId('checkout-detail-rows');
    expect(rows).toHaveAttribute('data-required', 'true');
    expect(rows).toHaveTextContent('Riya S');
  });

  it('keeps Pay shut while no contact is proved', () => {
    gate.blocked = true;
    mount();
    expect(screen.getByTestId('gift-card-checkout-pay')).toBeDisabled();
  });
});
