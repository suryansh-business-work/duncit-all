import { motion } from '@duncit/auth-tokens';
import { fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { Animated } from 'react-native';

import { CheckoutScreen } from '@/screens/CheckoutScreen';
import { useCheckout } from '@/hooks/useCheckout';
import { useCheckoutRentals } from '@/hooks/useCheckoutRentals';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/hooks/useCheckout', () => ({
  ...jest.requireActual('@/hooks/useCheckout'),
  useCheckout: jest.fn(),
}));
const mockPodGstPct = jest.fn();
jest.mock('@/hooks/useCheckoutGst', () => ({
  usePodGstPct: (...args: unknown[]) => mockPodGstPct(...args),
}));
jest.mock('@/hooks/useCheckoutRentals', () => {
  const actual = jest.requireActual('@/hooks/useCheckoutRentals');
  return { ...actual, useCheckoutRentals: jest.fn(actual.useCheckoutRentals) };
});
const mockDownloadTicket = jest.fn().mockResolvedValue(undefined);
jest.mock('@/hooks/usePodHistory', () => ({
  usePodTicket: () => ({ download: mockDownloadTicket }),
}));
const mockRecordFailure = jest.fn().mockResolvedValue(undefined);
jest.mock('@/components/payment-failure/paymentFailureApi', () => ({
  recordPaymentFailure: (...args: unknown[]) => mockRecordFailure(...args),
  submitPaymentClaim: jest.fn(),
}));
jest.mock('expo-crypto', () => ({ randomUUID: () => 'req-1' }));
const mockNavigate = jest.fn();
type RouteParams = { podId: string };
let mockRouteParams: RouteParams | undefined = { podId: 'p1' };
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ canGoBack: () => true, navigate: mockNavigate, goBack: jest.fn() }),
  useRoute: () => ({ params: mockRouteParams }),
}));

const mockedCheckout = useCheckout as jest.Mock;
const mockedRentals = useCheckoutRentals as jest.Mock;
const actualRentals = jest.requireActual<typeof import('@/hooks/useCheckoutRentals')>(
  '@/hooks/useCheckoutRentals',
).useCheckoutRentals;
const pay = jest.fn();
const createRazorpayOrder = jest.fn();
const verifyRazorpay = jest.fn();
const previewCoupon = jest.fn();
const downloadInvoice = jest.fn();
const finance = { platform_fee_pct: 10, gst_pct: 18, currency_symbol: '₹', dummy_mode: true };
const pod = { id: 'p1', pod_title: 'Pod', pod_amount: 500, pod_images_and_videos: [] };
const order = {
  payment_doc_id: 'd1',
  key_id: 'rzp',
  order_id: 'order_1',
  amount: 59000,
  currency: 'INR',
  name: 'Duncit',
  description: 'desc',
  prefill_email: '',
  prefill_contact: '',
  currency_symbol: '₹',
  total: 590,
};

// Contact is read-only — it arrives prefilled via initialValues; the test only
// fills the editable billing address fields.
function fill() {
  fireEvent.press(screen.getByTestId('checkout-row-billing'));
  fireEvent.changeText(screen.getByTestId('field-line1'), '12 Main Street');
  fireEvent.changeText(screen.getByTestId('field-city'), 'Pune');
  fireEvent.changeText(screen.getByTestId('field-state'), 'Maharashtra');
  fireEvent.changeText(screen.getByTestId('field-pincode'), '411001');
  fireEvent.press(screen.getByTestId('checkout-sheet-billing-close'));
}

/** The coupon box lives in the sheet its row opens. */
const openCoupon = () => fireEvent.press(screen.getByTestId('checkout-row-coupon'));

const contactValues = {
  full_name: 'Riya Sharma',
  email: 'r@d.com',
  phone_extension: '+91',
  phone_number: '9876543210',
};

const baseHook = (overrides: Record<string, unknown> = {}) => ({
  finance,
  pod,
  me: null,
  initialValues: contactValues,
  availableCoupons: [],
  isLoading: false,
  pay,
  createRazorpayOrder,
  verifyRazorpay,
  previewCoupon,
  downloadInvoice,
  ...overrides,
});

beforeEach(() => {
  jest.clearAllMocks();
  mockRouteParams = { podId: 'p1' };
  pay.mockResolvedValue({
    id: 'pay1',
    invoice_no: 'INV-1',
    total: 500,
    currency_symbol: '₹',
    status: 'SUCCESS',
  });
  mockedCheckout.mockReturnValue(baseHook());
  mockedRentals.mockImplementation(actualRentals);
  mockPodGstPct.mockReturnValue(undefined);
});

const liveHook = () =>
  baseHook({ finance: { ...finance, dummy_mode: false, razorpay_enabled: true } });

async function fireRazorpaySuccess() {
  const frame = await screen.findByTestId('razorpay-webview-frame');
  fireEvent(frame, 'message', {
    nativeEvent: {
      data: JSON.stringify({
        type: 'success',
        razorpay_order_id: 'o',
        razorpay_payment_id: 'p',
        razorpay_signature: 's',
      }),
    },
  });
}

/** How many whole bodies have risen in (PageRise) since the spy was set or cleared. */
const rises = (timing: jest.SpyInstance) =>
  timing.mock.calls.filter(([, config]) => config.duration === motion.base && config.delay === 0)
    .length;

describe('CheckoutScreen', () => {
  it('shows the loader and the unavailable state', () => {
    mockedCheckout.mockReturnValue({
      finance: null,
      pod: null,
      me: null,
      isLoading: true,
      pay,
      downloadInvoice,
    });
    const { rerender } = renderWithProviders(<CheckoutScreen />);
    expect(screen.getByTestId('checkout-loading')).toBeOnTheScreen();

    mockedCheckout.mockReturnValue({
      finance: null,
      pod: null,
      me: null,
      isLoading: false,
      pay,
      downloadInvoice,
    });
    rerender(<CheckoutScreen />);
    expect(screen.getByTestId('checkout-unavailable')).toBeOnTheScreen();
  });

  it('renders the contact from the loaded profile (not just the form prefill)', () => {
    mockedCheckout.mockReturnValue(
      baseHook({
        me: {
          first_name: 'Neha',
          last_name: 'Verma',
          email: 'neha@d.com',
          phone_extension: '+91',
          phone_number: '9000000000',
        },
      }),
    );
    renderWithProviders(<CheckoutScreen />);
    // The row says what will be sent; the sheet lays it out.
    expect(screen.getByTestId('checkout-row-contact-subtitle')).toHaveTextContent(
      'Neha Verma · neha@d.com · +91 9000000000',
    );
    fireEvent.press(screen.getByTestId('checkout-row-contact'));
    expect(screen.getByText('Neha Verma')).toBeOnTheScreen();
    expect(screen.getByText('neha@d.com')).toBeOnTheScreen();
    expect(screen.getByText('+91 9000000000')).toBeOnTheScreen();
  });

  it('warns before payment that the pod is at an external venue', () => {
    const host_venue = { name: 'Chai Courtyard', image_urls: ['https://img/a.jpg'] };
    mockedCheckout.mockReturnValue(baseHook({ pod: { ...pod, host_venue } }));
    renderWithProviders(<CheckoutScreen />);
    expect(screen.getByTestId('external-venue-notice')).toBeOnTheScreen();
    expect(screen.queryByLabelText('Photo of Chai Courtyard')).toBeNull();
  });

  it('shows a spinner in the contact card while the profile is still loading', () => {
    mockedCheckout.mockReturnValue(baseHook({ me: null, isLoading: true }));
    renderWithProviders(<CheckoutScreen />);
    fireEvent.press(screen.getByTestId('checkout-row-contact'));
    expect(screen.getByTestId('checkout-contact-loading')).toBeOnTheScreen();
  });

  it('pays the pod membership amount only (no products mixed in)', async () => {
    mockedCheckout.mockReturnValue(baseHook());
    renderWithProviders(<CheckoutScreen />);
    fill();
    fireEvent.press(screen.getByTestId('checkout-submit'));
    // pod_amount 500 only — products are a separate product-checkout payment.
    // Trailing 0 = no Duncit Coins redeemed (the buyer has no balance here); [] = no rented items picked.
    await waitFor(() => expect(pay).toHaveBeenCalledWith(expect.anything(), 500, null, 0, [], 500));
  });

  it('pays and shows the success view, which rises in as it replaces the form', async () => {
    const timing = jest.spyOn(Animated, 'timing');
    renderWithProviders(<CheckoutScreen />);
    expect(screen.getByTestId('order-summary')).toBeOnTheScreen();
    fill();
    timing.mockClear();
    fireEvent.press(screen.getByTestId('checkout-submit'));
    await waitFor(() => expect(pay).toHaveBeenCalled());
    await waitFor(() => expect(screen.getByTestId('checkout-success')).toBeOnTheScreen());
    expect(rises(timing)).toBe(1);
    timing.mockRestore();
    fireEvent.press(screen.getByTestId('success-home'));
    expect(mockNavigate).toHaveBeenCalledWith('Home');
  });

  it("bills at the pod's own GST rate once the server answers it", () => {
    mockPodGstPct.mockReturnValue(5);
    renderWithProviders(<CheckoutScreen />);
    expect(mockPodGstPct).toHaveBeenCalledWith('p1', 500);
    fireEvent.press(screen.getByTestId('checkout-row-price'));
    expect(screen.getByTestId('order-summary-gst')).toHaveTextContent('GST (5%)₹23.81');
    expect(screen.getByTestId('order-summary-amount')).toHaveTextContent('₹500.00');
  });

  it('lists the rented items inside the order summary and adds them to its total', () => {
    mockedRentals.mockReturnValue({
      selections: [{ item_id: 'racket', quantity: 2 }],
      totals: { rent: 300, deposit: 400, total: 700, count: 2 },
      lines: [{ id: 'racket', name: 'Racket', quantity: 2, rent: 300, deposit: 400 }],
      currency: '₹',
      venueTerms: '',
      settings: null,
      agreed: false,
      setAgreed: jest.fn(),
      blocked: true,
    });
    renderWithProviders(<CheckoutScreen />);
    const summary = screen.getByTestId('order-summary');
    expect(within(summary).getByTestId('checkout-rentals')).toBeOnTheScreen();
    expect(within(summary).getByTestId('order-summary-amount')).toHaveTextContent('₹1200.00');
  });

  it('surfaces a failed payment', async () => {
    pay.mockResolvedValueOnce({ status: 'FAILED' });
    renderWithProviders(<CheckoutScreen />);
    fill();
    fireEvent.press(screen.getByTestId('checkout-submit'));
    await waitFor(() =>
      expect(screen.getByTestId('checkout-error')).toHaveTextContent(/Payment failed/),
    );
  });

  it('surfaces a thrown payment error as a reportable server issue above the form', async () => {
    pay.mockRejectedValueOnce(new Error('gateway down'));
    renderWithProviders(<CheckoutScreen />);
    fill();
    fireEvent.press(screen.getByTestId('checkout-submit'));
    await waitFor(() =>
      expect(screen.getByTestId('issue-notice')).toHaveTextContent(/gateway down/),
    );
    // The issue is said once, by the notice — not repeated as a form error.
    expect(screen.queryByTestId('checkout-error')).toBeNull();
    expect(screen.queryByTestId('checkout-success')).toBeNull();
  });

  it('errors when live mode is on but Razorpay is not configured', async () => {
    mockedCheckout.mockReturnValue(
      baseHook({ finance: { ...finance, dummy_mode: false, razorpay_enabled: false } }),
    );
    renderWithProviders(<CheckoutScreen />);
    fill();
    fireEvent.press(screen.getByTestId('checkout-submit'));
    await waitFor(() =>
      expect(screen.getByTestId('checkout-error')).toHaveTextContent(/not configured/i),
    );
    expect(createRazorpayOrder).not.toHaveBeenCalled();
  });

  it('runs the Razorpay flow: order → verify → success', async () => {
    createRazorpayOrder.mockResolvedValue(order);
    verifyRazorpay.mockResolvedValue({
      id: 'pay1',
      invoice_no: 'INV-2',
      total: 590,
      currency_symbol: '₹',
      status: 'SUCCESS',
    });
    mockedCheckout.mockReturnValue(
      baseHook({ finance: { ...finance, dummy_mode: false, razorpay_enabled: true } }),
    );
    renderWithProviders(<CheckoutScreen />);
    fill();
    fireEvent.press(screen.getByTestId('checkout-submit'));
    await waitFor(() => expect(createRazorpayOrder).toHaveBeenCalled());
    const frame = await screen.findByTestId('razorpay-webview-frame');
    fireEvent(frame, 'message', {
      nativeEvent: {
        data: JSON.stringify({
          type: 'success',
          razorpay_order_id: 'order_1',
          razorpay_payment_id: 'pay_1',
          razorpay_signature: 'sig_1',
        }),
      },
    });
    await waitFor(() => expect(verifyRazorpay).toHaveBeenCalledWith('d1', expect.any(Object)));
    await waitFor(() => expect(screen.getByTestId('checkout-success')).toBeOnTheScreen());
  });

  it('shows the cancelled payment dialog when the Razorpay sheet is dismissed', async () => {
    createRazorpayOrder.mockResolvedValue(order);
    mockedCheckout.mockReturnValue(
      baseHook({ finance: { ...finance, dummy_mode: false, razorpay_enabled: true } }),
    );
    renderWithProviders(<CheckoutScreen />);
    fill();
    fireEvent.press(screen.getByTestId('checkout-submit'));
    const frame = await screen.findByTestId('razorpay-webview-frame');
    fireEvent(frame, 'message', { nativeEvent: { data: JSON.stringify({ type: 'dismiss' }) } });
    const dialog = await screen.findByTestId('payment-failure-dialog');
    expect(dialog).toHaveTextContent(/cancelled/i);
    // A hand-closed sheet risks no money, so no support ticket is promised.
    expect(screen.queryByTestId('payment-ticket-no')).toBeNull();
    expect(verifyRazorpay).not.toHaveBeenCalled();
    // Recorded against the payment and the order the sheet was opened for.
    await waitFor(() => expect(mockRecordFailure).toHaveBeenCalledTimes(1));
    expect(mockRecordFailure.mock.calls[0][0]).toMatchObject({
      payment_doc_id: 'd1',
      kind: 'CANCELLED',
      razorpay_order_id: 'order_1',
      retry_shown: true,
      attempt_number: 1,
      client_request_id: 'req-1',
    });
    // The pod checkout offers the deduction claim.
    expect(screen.getByTestId('payment-support-section')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('payment-failure-retry'));
    await waitFor(() => expect(screen.queryByTestId('payment-failure-dialog')).toBeNull());
  });

  it('applies a coupon and pays the discounted total via the dummy gateway', async () => {
    previewCoupon.mockResolvedValue({
      ok: true,
      message: null,
      code: 'TEN',
      discount_pct: 10,
      original_total: 500,
      discount_amount: 50,
      final_total: 450,
      currency_symbol: '₹',
    });
    renderWithProviders(<CheckoutScreen />);
    openCoupon();
    fireEvent.changeText(screen.getByTestId('coupon-input'), 'TEN');
    fireEvent.press(screen.getByTestId('coupon-apply'));
    await waitFor(() => expect(screen.getByTestId('coupon-applied')).toBeOnTheScreen());
    expect(screen.getByTestId('coupon-total')).toBeOnTheScreen();
    fill();
    fireEvent.press(screen.getByTestId('checkout-submit'));
    await waitFor(() =>
      expect(pay).toHaveBeenCalledWith(expect.anything(), 500, 'TEN', 0, [], 450),
    );
  });

  it('surfaces an invalid coupon', async () => {
    previewCoupon.mockResolvedValueOnce({ ok: false, message: 'Coupon has expired' });
    renderWithProviders(<CheckoutScreen />);
    openCoupon();
    fireEvent.changeText(screen.getByTestId('coupon-input'), 'BAD');
    fireEvent.press(screen.getByTestId('coupon-apply'));
    await waitFor(() => expect(screen.getByTestId('coupon-error')).toHaveTextContent(/expired/i));
  });

  it('applies a coupon picked from the available list (B2-#3)', async () => {
    previewCoupon.mockResolvedValue({
      ok: true,
      message: null,
      code: 'SAVE20',
      discount_pct: 20,
      original_total: 500,
      discount_amount: 100,
      final_total: 400,
      currency_symbol: '₹',
    });
    mockedCheckout.mockReturnValue(
      baseHook({
        availableCoupons: [
          {
            id: 'c1',
            code: 'SAVE20',
            description: '',
            discount_pct: 20,
            min_order_amount: 0,
            scope: 'GLOBAL',
          },
        ],
      }),
    );
    renderWithProviders(<CheckoutScreen />);
    openCoupon();
    fireEvent.press(screen.getByTestId('coupon-view-available'));
    fireEvent.press(screen.getByTestId('coupon-pick-SAVE20'));
    await waitFor(() => expect(previewCoupon).toHaveBeenCalledWith('SAVE20', 500));
    expect(screen.getByTestId('coupon-applied')).toBeOnTheScreen();
  });

  it('downloads invoice/ticket and opens bookings from the success view', async () => {
    pay.mockResolvedValueOnce({
      id: 'pay1',
      invoice_no: null,
      total: 500,
      currency_symbol: '₹',
      status: 'SUCCESS',
    });
    renderWithProviders(<CheckoutScreen />);
    fill();
    fireEvent.press(screen.getByTestId('checkout-submit'));
    await waitFor(() => expect(screen.getByTestId('checkout-success')).toBeOnTheScreen());

    fireEvent.press(screen.getByTestId('download-invoice'));
    await waitFor(() => expect(downloadInvoice).toHaveBeenCalledWith('pay1', 'invoice'));
    fireEvent.press(screen.getByTestId('download-ticket'));
    await waitFor(() => expect(mockDownloadTicket).toHaveBeenCalledWith('p1'));
    fireEvent.press(screen.getByTestId('success-profile'));
    expect(mockNavigate).toHaveBeenCalledWith('PodHistory');
  });

  it('omits the ticket button in the success view when no pod id is set', async () => {
    mockRouteParams = undefined; // route.params?.podId ?? ''
    renderWithProviders(<CheckoutScreen />);
    fill();
    fireEvent.press(screen.getByTestId('checkout-submit'));
    await waitFor(() => expect(screen.getByTestId('checkout-success')).toBeOnTheScreen());
    expect(screen.queryByTestId('download-ticket')).toBeNull();
  });

  it('ignores an empty coupon code', () => {
    renderWithProviders(<CheckoutScreen />);
    openCoupon();
    fireEvent.press(screen.getByTestId('coupon-apply'));
    expect(previewCoupon).not.toHaveBeenCalled();
  });

  it('surfaces a coupon apply error', async () => {
    previewCoupon.mockRejectedValueOnce(new Error('coupon service down'));
    renderWithProviders(<CheckoutScreen />);
    openCoupon();
    fireEvent.changeText(screen.getByTestId('coupon-input'), 'TEN');
    fireEvent.press(screen.getByTestId('coupon-apply'));
    await waitFor(() =>
      expect(screen.getByTestId('coupon-error')).toHaveTextContent('coupon service down'),
    );
  });

  it('uses a generic message for an invalid coupon with no message', async () => {
    previewCoupon.mockResolvedValueOnce({ ok: false, message: null });
    renderWithProviders(<CheckoutScreen />);
    openCoupon();
    fireEvent.changeText(screen.getByTestId('coupon-input'), 'BAD');
    fireEvent.press(screen.getByTestId('coupon-apply'));
    await waitFor(() =>
      expect(screen.getByTestId('coupon-error')).toHaveTextContent('Invalid coupon code'),
    );
  });

  it('removes an applied coupon', async () => {
    previewCoupon.mockResolvedValue({
      ok: true,
      message: null,
      code: 'TEN',
      discount_pct: 10,
      original_total: 500,
      discount_amount: 50,
      final_total: 450,
      currency_symbol: '₹',
    });
    renderWithProviders(<CheckoutScreen />);
    openCoupon();
    fireEvent.changeText(screen.getByTestId('coupon-input'), 'TEN');
    fireEvent.press(screen.getByTestId('coupon-apply'));
    await waitFor(() => expect(screen.getByTestId('coupon-applied')).toBeOnTheScreen());
    fireEvent.press(screen.getByTestId('coupon-remove'));
    await waitFor(() => expect(screen.queryByTestId('coupon-applied')).toBeNull());
  });

  it('shows an error when Razorpay verification reports a non-success', async () => {
    createRazorpayOrder.mockResolvedValue(order);
    verifyRazorpay.mockResolvedValueOnce({ status: 'FAILED' });
    mockedCheckout.mockReturnValue(liveHook());
    renderWithProviders(<CheckoutScreen />);
    fill();
    fireEvent.press(screen.getByTestId('checkout-submit'));
    await fireRazorpaySuccess();
    await waitFor(() =>
      expect(screen.getByTestId('checkout-error')).toHaveTextContent(/could not be verified/i),
    );
  });

  it('surfaces a thrown Razorpay verification error', async () => {
    createRazorpayOrder.mockResolvedValue(order);
    verifyRazorpay.mockRejectedValueOnce(new Error('verify boom'));
    mockedCheckout.mockReturnValue(liveHook());
    renderWithProviders(<CheckoutScreen />);
    fill();
    fireEvent.press(screen.getByTestId('checkout-submit'));
    await fireRazorpaySuccess();
    await waitFor(() =>
      expect(screen.getByTestId('checkout-error')).toHaveTextContent('verify boom'),
    );
  });

  it('completes a 100%-off coupon for free without the gateway sheet', async () => {
    createRazorpayOrder.mockResolvedValue({
      ...order,
      free: true,
      payment: {
        id: 'pay-free',
        invoice_no: 'INV-F',
        total: 0,
        currency_symbol: '₹',
        status: 'SUCCESS',
      },
    });
    mockedCheckout.mockReturnValue(
      baseHook({ finance: { ...finance, dummy_mode: false, razorpay_enabled: true } }),
    );
    renderWithProviders(<CheckoutScreen />);
    fill();
    fireEvent.press(screen.getByTestId('checkout-submit'));
    await waitFor(() => expect(screen.getByTestId('checkout-success')).toBeOnTheScreen());
    expect(screen.queryByTestId('razorpay-webview-frame')).toBeNull();
  });
});
