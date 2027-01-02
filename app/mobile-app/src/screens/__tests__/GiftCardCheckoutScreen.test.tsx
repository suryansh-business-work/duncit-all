import { motion } from '@duncit/auth-tokens';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { Animated } from 'react-native';

import { GiftCardCheckoutScreen } from '@/screens/GiftCardCheckoutScreen';
import { useGiftCardCheckout } from '@/hooks/useGiftCardCheckout';
import { fallbackT } from '@/i18n/fallback';
import { graphqlRequest } from '@/services/graphql.client';
import type { GiftCardSelection } from '@/utils/gift-cards';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/hooks/useGiftCardCheckout', () => ({ useGiftCardCheckout: jest.fn() }));
// The payment-failure ticket and the address picker both read via graphqlRequest.
jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
// buildCheckoutContact is imported from the real useCheckout, which pulls these
// native modules in transitively.
jest.mock('expo-file-system/legacy', () => ({
  cacheDirectory: 'file:///cache/',
  writeAsStringAsync: jest.fn(),
  EncodingType: { Base64: 'base64' },
}));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));

const mockNavigate = jest.fn();
let mockSelection: GiftCardSelection;
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ canGoBack: () => true, navigate: mockNavigate, goBack: jest.fn() }),
  useRoute: () => ({ params: { selection: mockSelection } }),
}));

const mockedCheckout = useGiftCardCheckout as jest.Mock;
const mockRequest = graphqlRequest as jest.Mock;
const pay = jest.fn();
const createRazorpayGiftCardOrder = jest.fn();
const verifyRazorpay = jest.fn();
const downloadInvoice = jest.fn();

const finance = { currency_symbol: '₹', dummy_mode: true, razorpay_enabled: false };
const contactValues = {
  full_name: 'Riya Sharma',
  email: 'r@d.com',
  phone_extension: '+91',
  phone_number: '9876543210',
};
const order = {
  payment_doc_id: 'd1',
  key_id: 'rzp',
  order_id: 'order_1',
  amount: 50000,
  currency: 'INR',
  name: 'Duncit',
  description: 'Gift card',
  prefill_email: '',
  prefill_contact: '',
  currency_symbol: '₹',
  total: 500,
};
const success = {
  id: 'pay1',
  payment_id: 'pay_abc1',
  invoice_no: 'INV-1',
  total: 500,
  currency_symbol: '₹',
  status: 'SUCCESS',
  paid_at: '2030-01-01T10:00:00.000Z',
  created_at: '2030-01-01T10:00:00.000Z',
};

const selection = (over: Partial<GiftCardSelection> = {}): GiftCardSelection => ({
  design_id: 'd1',
  design_name: 'Pet Lovers',
  front_url: 'https://img/front.png',
  back_url: 'https://img/back.png',
  amount: 500,
  quantity: 1,
  delivery_mode: 'DIGITAL',
  shipping_fee: 0,
  gift: true,
  recipient_email: 'friend@example.com',
  recipient_name: 'Friend',
  message: 'Enjoy',
  ...over,
});

const hook = (overrides: Record<string, unknown> = {}) => ({
  finance,
  me: null,
  initialValues: contactValues,
  isLoading: false,
  pay,
  createRazorpayGiftCardOrder,
  verifyRazorpay,
  confirmingMessage: 'Confirming…',
  downloadInvoice,
  ...overrides,
});
const liveHook = () => hook({ finance: { ...finance, dummy_mode: false, razorpay_enabled: true } });

/** Types the billing address into its sheet; a printed order's delivery fields
 * sit on the page under the same ids, so the sheet's are the last ones. */
function fill() {
  fireEvent.press(screen.getByTestId('checkout-row-billing'));
  const last = (id: string) => screen.getAllByTestId(id).at(-1)!;
  fireEvent.changeText(last('field-line1'), '12 Main Street');
  fireEvent.changeText(last('field-city'), 'Pune');
  fireEvent.changeText(last('field-state'), 'Maharashtra');
  fireEvent.changeText(last('field-pincode'), '411001');
  fireEvent.press(screen.getByTestId('checkout-sheet-billing-close'));
}

function submit() {
  renderWithProviders(<GiftCardCheckoutScreen />);
  fill();
  fireEvent.press(screen.getByTestId('checkout-submit'));
}

async function postToRazorpay(data: Record<string, unknown>) {
  const frame = await screen.findByTestId('razorpay-webview-frame');
  fireEvent(frame, 'message', { nativeEvent: { data: JSON.stringify(data) } });
}
const razorpaySuccess = () =>
  postToRazorpay({
    type: 'success',
    razorpay_order_id: 'o',
    razorpay_payment_id: 'p',
    razorpay_signature: 's',
  });

beforeEach(() => {
  jest.clearAllMocks();
  mockSelection = selection();
  mockedCheckout.mockReturnValue(hook());
  pay.mockResolvedValue(success);
  mockRequest.mockResolvedValue({ myAddresses: [] });
});

describe('GiftCardCheckoutScreen — summary', () => {
  it('shows the spinner while finance is still loading', () => {
    mockedCheckout.mockReturnValue(hook({ finance: null, isLoading: true }));
    renderWithProviders(<GiftCardCheckoutScreen />);
    expect(screen.getByTestId('gift-card-checkout-loading')).toBeOnTheScreen();
    expect(screen.queryByTestId('checkout-submit')).toBeNull();
  });

  it('summarises the design, who it is for and the total', () => {
    renderWithProviders(<GiftCardCheckoutScreen />);
    expect(mockedCheckout).toHaveBeenCalledWith(mockSelection, 500);
    expect(screen.getAllByText('Pet Lovers').length).toBeGreaterThan(0);
    expect(screen.getByTestId('gift-card-checkout-recipient')).toHaveTextContent(
      fallbackT('mweb.giftCards.checkoutFor', { vars: { who: 'friend@example.com' } }),
    );
    expect(screen.getByTestId('gift-card-total-value')).toHaveTextContent('₹500.00');
    expect(screen.queryByTestId('gift-card-delivery-address')).toBeNull();
  });

  it('names the buyer when the card is kept, and totals several cards', () => {
    mockSelection = selection({ recipient_email: '', gift: false, quantity: 3 });
    renderWithProviders(<GiftCardCheckoutScreen />);
    expect(screen.getByTestId('gift-card-checkout-recipient')).toHaveTextContent(
      fallbackT('mweb.giftCards.checkoutFor', {
        vars: { who: fallbackT('mweb.giftCards.checkoutSelf') },
      }),
    );
    expect(screen.getByTestId('gift-card-total-value')).toHaveTextContent('₹1500.00');
  });

  it('adds the delivery fee once and asks where printed cards go', () => {
    mockSelection = selection({
      delivery_mode: 'PHYSICAL',
      quantity: 2,
      shipping_fee: 99,
      recipient_email: '',
      gift: false,
    });
    renderWithProviders(<GiftCardCheckoutScreen />);
    expect(screen.getByTestId('gift-card-total-delivery-value')).toHaveTextContent('₹99.00');
    expect(screen.getByTestId('gift-card-total-value')).toHaveTextContent('₹1099.00');
    expect(screen.getByTestId('gift-card-delivery-address')).toBeOnTheScreen();
    // Where the cards go is asked above what they cost.
    const ids = screen.getAllByTestId(/^gift-card-(delivery-address|order-total)$/);
    expect(ids.map((node) => node.props.testID)).toEqual([
      'gift-card-delivery-address',
      'gift-card-order-total',
    ]);
  });

  it('will not take a printed order without a courier-ready address', async () => {
    mockSelection = selection({
      delivery_mode: 'PHYSICAL',
      shipping_fee: 99,
      recipient_email: '',
      gift: false,
    });
    renderWithProviders(<GiftCardCheckoutScreen />);
    // Only the billing address is filled, so the delivery one is still missing.
    fill();
    fireEvent.press(screen.getByTestId('checkout-submit'));
    expect(
      await screen.findAllByText(fallbackT('mweb.giftCards.deliveryAddressHint')),
    ).not.toHaveLength(0);
    expect(pay).not.toHaveBeenCalled();
  });

  it('keeps the buyer details behind rows that open sheets, and pins Pay', () => {
    renderWithProviders(<GiftCardCheckoutScreen />);
    expect(screen.getByTestId('checkout-row-contact-subtitle')).toHaveTextContent(/Riya Sharma/);
    expect(screen.getByTestId('checkout-row-billing')).toBeOnTheScreen();
    expect(screen.getByTestId('checkout-row-gst')).toBeOnTheScreen();
    expect(screen.queryByTestId('field-line1')).toBeNull();
    fireEvent.press(screen.getByTestId('checkout-row-billing'));
    expect(screen.getByTestId('field-line1')).toBeOnTheScreen();
  });

  it('opens the billing sheet on Pay when the address is missing, charging nothing', async () => {
    renderWithProviders(<GiftCardCheckoutScreen />);
    fireEvent.press(screen.getByTestId('checkout-submit'));
    await waitFor(() => expect(screen.getByTestId('line1-error')).toBeOnTheScreen());
    expect(pay).not.toHaveBeenCalled();
  });

  it('still renders the form when finance never arrives', () => {
    mockedCheckout.mockReturnValue(hook({ finance: null, isLoading: false }));
    renderWithProviders(<GiftCardCheckoutScreen />);
    expect(screen.getByTestId('checkout-submit')).toBeOnTheScreen();
  });
});

/** How many whole bodies have risen in (PageRise) since the spy was set or cleared. */
const rises = (timing: jest.SpyInstance) =>
  timing.mock.calls.filter(([, config]) => config.duration === motion.base && config.delay === 0)
    .length;

describe('GiftCardCheckoutScreen — dummy engine', () => {
  it('pays, then offers the cards, home and the invoice', async () => {
    const timing = jest.spyOn(Animated, 'timing');
    submit();
    await waitFor(() => expect(screen.getByTestId('gift-card-purchase-success')).toBeOnTheScreen());
    // The screen rose once as it opened, and the purchase once as it replaced the form.
    expect(rises(timing)).toBe(2);
    timing.mockRestore();
    // A gift icon on its disc, not the booking's drawn tick, still announced as success.
    expect(screen.queryByTestId('drawn-tick')).toBeNull();
    expect(screen.getByTestId('gift-card-success-icon').props['aria-label']).toBe(
      fallbackT('mweb.paymentLottie.paymentSuccessful'),
    );
    expect(screen.getByText(fallbackT('mweb.checkout.paymentId'))).toBeOnTheScreen();
    expect(screen.getByText('pay_abc1')).toBeOnTheScreen();
    // The amount paid is the rolling figure: equal-width digits.
    expect(screen.getByText('₹500.00')).toHaveStyle({ fontVariant: ['tabular-nums'] });
    expect(pay).toHaveBeenCalledWith(expect.objectContaining({ line1: '12 Main Street' }), null);
    const bar = screen.getByTestId('gift-card-success-bar');
    expect(bar).toContainElement(screen.getByTestId('gift-card-success-my-cards'));
    expect(bar).toContainElement(screen.getByTestId('gift-card-success-home'));

    fireEvent.press(screen.getByTestId('gift-card-success-my-cards'));
    expect(mockNavigate).toHaveBeenCalledWith('GiftCards');
    fireEvent.press(screen.getByTestId('gift-card-success-home'));
    expect(mockNavigate).toHaveBeenCalledWith('Home');

    downloadInvoice.mockResolvedValue(undefined);
    fireEvent.press(screen.getByTestId('gift-card-download-invoice'));
    await waitFor(() => expect(downloadInvoice).toHaveBeenCalledWith('pay1', 'INV-1'));
  });

  it('names the invoice file "invoice" when the payment has no number', async () => {
    pay.mockResolvedValueOnce({ ...success, invoice_no: null });
    downloadInvoice.mockResolvedValue(undefined);
    submit();
    await waitFor(() => expect(screen.getByTestId('gift-card-purchase-success')).toBeOnTheScreen());
    fireEvent.press(screen.getByTestId('gift-card-download-invoice'));
    await waitFor(() => expect(downloadInvoice).toHaveBeenCalledWith('pay1', 'invoice'));
  });

  it('surfaces a payment the engine did not complete', async () => {
    pay.mockResolvedValueOnce({ status: 'FAILED' });
    submit();
    await waitFor(() =>
      expect(screen.getByTestId('checkout-error')).toHaveTextContent(
        fallbackT('mweb.giftCards.failureBody'),
      ),
    );
  });

  it('surfaces a thrown payment error', async () => {
    pay.mockRejectedValueOnce(new Error('gateway down'));
    submit();
    await waitFor(() =>
      expect(screen.getByTestId('checkout-error')).toHaveTextContent('gateway down'),
    );
  });

  it('defaults to the dummy engine when finance does not say', async () => {
    mockedCheckout.mockReturnValue(hook({ finance: { currency_symbol: '₹' } }));
    submit();
    await waitFor(() => expect(pay).toHaveBeenCalledTimes(1));
  });

  it('refuses to charge when live mode has no gateway configured', async () => {
    mockedCheckout.mockReturnValue(hook({ finance: { ...finance, dummy_mode: false } }));
    submit();
    await waitFor(() =>
      expect(screen.getByTestId('checkout-error')).toHaveTextContent(
        fallbackT('mweb.checkout.errorNotConfigured'),
      ),
    );
    expect(pay).not.toHaveBeenCalled();
    expect(createRazorpayGiftCardOrder).not.toHaveBeenCalled();
  });
});

describe('GiftCardCheckoutScreen — Razorpay', () => {
  beforeEach(() => {
    mockedCheckout.mockReturnValue(liveHook());
    createRazorpayGiftCardOrder.mockResolvedValue(order);
  });

  it('runs order → verify → success', async () => {
    verifyRazorpay.mockResolvedValue(success);
    submit();
    await razorpaySuccess();
    await waitFor(() =>
      expect(verifyRazorpay).toHaveBeenCalledWith('d1', {
        razorpay_order_id: 'o',
        razorpay_payment_id: 'p',
        razorpay_signature: 's',
      }),
    );
    await waitFor(() => expect(screen.getByTestId('gift-card-purchase-success')).toBeOnTheScreen());
    expect(pay).not.toHaveBeenCalled();
  });

  it('surfaces a verification that did not succeed', async () => {
    verifyRazorpay.mockResolvedValueOnce(null);
    submit();
    await razorpaySuccess();
    await waitFor(() =>
      expect(screen.getByTestId('checkout-error')).toHaveTextContent(
        fallbackT('mweb.checkout.errorNotVerified'),
      ),
    );
  });

  it('surfaces a thrown verification error', async () => {
    verifyRazorpay.mockRejectedValueOnce(new Error('verify boom'));
    submit();
    await razorpaySuccess();
    await waitFor(() =>
      expect(screen.getByTestId('checkout-error')).toHaveTextContent('verify boom'),
    );
  });

  it('shows the failure dialog when the sheet is closed, and retry clears it', async () => {
    submit();
    await postToRazorpay({ type: 'dismiss' });
    expect(await screen.findByTestId('payment-failure-dialog')).toBeOnTheScreen();
    expect(mockRequest).not.toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ input: expect.objectContaining({ subject: expect.any(String) }) }),
      expect.anything(),
    );
    fireEvent.press(screen.getByTestId('payment-failure-retry'));
    await waitFor(() => expect(screen.queryByTestId('payment-failure-dialog')).toBeNull());
    expect(screen.queryByTestId('checkout-error')).toBeNull();
  });

  it('raises a support ticket for a timed-out payment and quotes its number', async () => {
    mockRequest.mockImplementation((_doc: unknown, vars?: { input?: { subject?: string } }) =>
      vars?.input?.subject
        ? Promise.resolve({ createTicket: { id: 't1', ticket_no: 'TCK-9' } })
        : Promise.resolve({ myAddresses: [] }),
    );
    submit();
    await postToRazorpay({ type: 'failed', error: { reason: 'payment_timeout' } });
    await waitFor(() => expect(screen.getByTestId('payment-ticket-no')).toBeOnTheScreen());
    expect(screen.getByTestId('payment-ticket-no')).toHaveTextContent(/TCK-9/);
    fireEvent.press(screen.getByTestId('payment-failure-close'));
    await waitFor(() => expect(screen.queryByTestId('payment-failure-dialog')).toBeNull());
  });
});
