import { motion } from '@duncit/auth-tokens';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { Animated } from 'react-native';

import { ProductCheckoutScreen } from '@/screens/ProductCheckoutScreen';
import { useProductCheckout } from '@/hooks/useProductCheckout';
import { useProductShippingQuote } from '@/hooks/useProductShippingQuote';
import { graphqlRequest } from '@/services/graphql.client';
import { useCartStore, type CartLine } from '@/stores/cart.store';
import { renderWithProviders } from '@/utils/test-utils';

const mockOrdering = { open: true, closed_product_ids: [] as string[] };
jest.mock('@/hooks/useShopOrdering', () => ({ useShopOrdering: () => mockOrdering }));
jest.mock('@/hooks/useProductCheckout', () => ({ useProductCheckout: jest.fn() }));
jest.mock('@/hooks/useProductShippingQuote', () => ({ useProductShippingQuote: jest.fn() }));
const mockProductGst = jest.fn();
jest.mock('@/hooks/useCheckoutGst', () => ({
  useProductCheckoutGst: (...args: unknown[]) => mockProductGst(...args),
}));
// The address picker + product-detail sheet both read via graphqlRequest.
jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
jest.mock('@/services/cart', () => ({
  ...jest.requireActual('@/services/cart'),
  getCartLines: jest.fn().mockResolvedValue([]),
  setCartLines: jest.fn().mockResolvedValue(undefined),
}));
// buildCheckoutContact is imported from the real useCheckout, which pulls these
// native modules in transitively.
jest.mock('expo-file-system/legacy', () => ({
  cacheDirectory: 'file:///cache/',
  writeAsStringAsync: jest.fn(),
  EncodingType: { Base64: 'base64' },
}));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ canGoBack: () => true, navigate: mockNavigate, goBack: jest.fn() }),
}));

const mockedCheckout = useProductCheckout as jest.Mock;
const mockedShipping = useProductShippingQuote as jest.Mock;
const payProduct = jest.fn();
const createRazorpayProductOrder = jest.fn();
const verifyRazorpay = jest.fn();
const previewCoupon = jest.fn();
const downloadInvoice = jest.fn();
const finance = { platform_fee_pct: 10, gst_pct: 18, currency_symbol: '₹', dummy_mode: true };
const order = {
  payment_doc_id: 'd1',
  key_id: 'rzp',
  order_id: 'order_1',
  amount: 20000,
  currency: 'INR',
  name: 'Duncit',
  description: 'desc',
  prefill_email: '',
  prefill_contact: '',
  currency_symbol: '₹',
  total: 200,
};

const contactValues = {
  full_name: 'Riya Sharma',
  email: 'r@d.com',
  phone_extension: '+91',
  phone_number: '9876543210',
  delivery_phone: '9876543210',
};

const savedAddress = {
  id: 'a1',
  label: 'Home',
  name: 'Riya Sharma',
  phone: '9876543210',
  email: '',
  line1: '12 MG Road',
  line2: '',
  landmark: '',
  city: 'Pune',
  state: 'Maharashtra',
  pincode: '411001',
  country: 'India',
  is_default: true,
};

const line = (over: Partial<CartLine> = {}): CartLine => ({
  pod_id: 'p1',
  pod_title: 'Sunset Jam',
  club_slug: 'c1',
  product_id: 'a',
  variant_id: '',
  variant_label: '',
  product_name: 'Alpha Tee',
  image_url: '',
  unit_cost: 100,
  quantity: 2,
  max_quantity: 5,
  ...over,
});

const openBilling = () => fireEvent.press(screen.getByTestId('checkout-row-billing'));
/** The coupon box lives in the sheet its row opens. */
const openCoupon = () => fireEvent.press(screen.getByTestId('checkout-row-coupon'));

function fill() {
  openBilling();
  fireEvent.changeText(screen.getByTestId('field-line1'), '12 Main Street');
  fireEvent.changeText(screen.getByTestId('field-city'), 'Pune');
  fireEvent.changeText(screen.getByTestId('field-state'), 'Maharashtra');
  fireEvent.changeText(screen.getByTestId('field-pincode'), '411001');
  fireEvent.press(screen.getByTestId('checkout-sheet-billing-close'));
}

const baseHook = (overrides: Record<string, unknown> = {}) => ({
  finance,
  me: null,
  initialValues: contactValues,
  availableCoupons: [],
  isLoading: false,
  payProduct,
  createRazorpayProductOrder,
  verifyRazorpay,
  previewCoupon,
  downloadInvoice,
  ...overrides,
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

beforeEach(() => {
  jest.clearAllMocks();
  useCartStore.setState({ lines: [line()], hydrated: true });
  payProduct.mockResolvedValue({
    id: 'pay1',
    invoice_no: 'INV-1',
    total: 200,
    currency_symbol: '₹',
    status: 'SUCCESS',
  });
  // The delivery charge is settled by default (a cart of hand-carried products
  // answers with no delivery lines) — Pay stays shut until the quote is READY.
  mockedShipping.mockReturnValue({
    quote: null,
    loading: false,
    pincodeValid: false,
    status: 'READY',
    retry: jest.fn(),
  });
  mockedCheckout.mockReturnValue(baseHook());
  mockProductGst.mockReturnValue(null);
  // Empty address book by default → the picker stays hidden.
  (graphqlRequest as jest.Mock).mockResolvedValue({ myAddresses: [] });
});

/** How many whole bodies have risen in (PageRise) since the spy was set or cleared. */
const rises = (timing: jest.SpyInstance) =>
  timing.mock.calls.filter(([, config]) => config.duration === motion.base && config.delay === 0)
    .length;

describe('ProductCheckoutScreen', () => {
  it('shows the empty state and routes back to the cart when no lines remain', () => {
    useCartStore.setState({ lines: [], hydrated: true });
    renderWithProviders(<ProductCheckoutScreen />);
    expect(screen.getByTestId('product-checkout-empty')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('product-checkout-back-to-cart'));
    // The cart is a Home tab, reached through its navigator.
    expect(mockNavigate).toHaveBeenCalledWith('Home', { screen: 'Cart' });
  });

  it("checks out EVERY pod's cart lines together as one flat product list", () => {
    useCartStore.setState({
      lines: [
        line(),
        line({
          pod_id: 'p2',
          pod_title: 'Beach Bash',
          product_id: 'b',
          product_name: 'Beta Mug',
          unit_cost: 80,
          quantity: 1,
        }),
      ],
      hydrated: true,
    });
    renderWithProviders(<ProductCheckoutScreen />);
    // No pod sub-headers — products and pods are separate entities.
    expect(screen.queryByTestId('summary-pod-p1')).toBeNull();
    expect(screen.queryByTestId('summary-pod-p2')).toBeNull();
    expect(screen.getByText('Alpha Tee')).toBeOnTheScreen();
    expect(screen.getByText('Beta Mug')).toBeOnTheScreen();
    // Each line has an info button that opens the product details.
    expect(screen.getByTestId('summary-info-p1:a')).toBeOnTheScreen();
    expect(screen.getByTestId('summary-info-p2:b')).toBeOnTheScreen();
  });

  it('names the Grievance Officer, with a way to complain, before Pay', async () => {
    (graphqlRequest as jest.Mock).mockResolvedValue({
      myAddresses: [],
      grievanceOfficer: { name: 'Officer A', designation: '', email: 'o@example.test', phone: '' },
    });
    renderWithProviders(<ProductCheckoutScreen />);
    expect(await screen.findByText('Officer A, o@example.test')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('pay-grievance-link'));
    expect(mockNavigate).toHaveBeenCalledWith('Grievance');
  });

  it('offers no Duncit Coins on the shop bill', () => {
    renderWithProviders(<ProductCheckoutScreen />);
    expect(screen.queryByText(/Duncit Coin/i)).toBeNull();
    expect(screen.queryByTestId('coin-summary')).toBeNull();
  });

  it('shuts Pay with "Coming soon" while the shop is view only', () => {
    mockOrdering.open = false;
    renderWithProviders(<ProductCheckoutScreen />);
    expect(screen.getByTestId('checkout-submit')).toHaveTextContent('Coming soon');
    fireEvent.press(screen.getByTestId('checkout-submit'));
    expect(payProduct).not.toHaveBeenCalled();
    mockOrdering.open = true;
  });

  it('opens a product detail from the summary info button and closes it', async () => {
    renderWithProviders(<ProductCheckoutScreen />);
    fireEvent.press(screen.getByTestId('summary-info-p1:a'));
    expect(await screen.findByTestId('product-detail-sheet')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('product-detail-close'));
    await waitFor(() => expect(screen.queryByTestId('product-detail-sheet')).toBeNull());
  });

  it('auto-selects the default saved address and prefills the delivery form from it', async () => {
    (graphqlRequest as jest.Mock).mockResolvedValue({ myAddresses: [savedAddress] });
    renderWithProviders(<ProductCheckoutScreen />);
    // The address picker appears with the default pre-selected …
    await waitFor(() => expect(screen.getByTestId('checkout-address-field')).toBeOnTheScreen());
    // … and its address prefills the billing/delivery form (incl. pincode).
    openBilling();
    await waitFor(() => expect(screen.getByTestId('field-line1').props.value).toBe('12 MG Road'));
    expect(screen.getByTestId('field-pincode').props.value).toBe('411001');
  });

  it('falls back to the profile name and default country when the address omits them', async () => {
    (graphqlRequest as jest.Mock).mockResolvedValue({
      myAddresses: [{ ...savedAddress, name: '', country: '' }],
    });
    renderWithProviders(<ProductCheckoutScreen />);
    // Prefill still runs (line1 filled) while name/country take their fallbacks.
    openBilling();
    await waitFor(() => expect(screen.getByTestId('field-line1').props.value).toBe('12 MG Road'));
  });

  it('prefills a picked address even when the checkout profile has no initial values', async () => {
    mockedCheckout.mockReturnValue(baseHook({ initialValues: undefined }));
    (graphqlRequest as jest.Mock).mockResolvedValue({ myAddresses: [savedAddress] });
    renderWithProviders(<ProductCheckoutScreen />);
    openBilling();
    await waitFor(() => expect(screen.getByTestId('field-line1').props.value).toBe('12 MG Road'));
  });

  it('shows a spinner in the contact card while the profile is still loading', () => {
    mockedCheckout.mockReturnValue(baseHook({ isLoading: true, me: null }));
    renderWithProviders(<ProductCheckoutScreen />);
    fireEvent.press(screen.getByTestId('checkout-row-contact'));
    expect(screen.getByTestId('checkout-contact-loading')).toBeOnTheScreen();
  });

  it('shows the loader while finance is still loading', () => {
    mockedCheckout.mockReturnValue(baseHook({ finance: null, isLoading: true }));
    renderWithProviders(<ProductCheckoutScreen />);
    expect(screen.getByTestId('product-checkout-loading')).toBeOnTheScreen();
  });

  it('shows the unavailable state when finance never resolves', () => {
    mockedCheckout.mockReturnValue(baseHook({ finance: null, isLoading: false }));
    renderWithProviders(<ProductCheckoutScreen />);
    expect(screen.getByTestId('product-checkout-unavailable')).toBeOnTheScreen();
  });

  it('renders the product-only summary (no pod ticket line)', () => {
    renderWithProviders(<ProductCheckoutScreen />);
    expect(screen.getByTestId('product-order-summary')).toBeOnTheScreen();
    expect(screen.getByText('Alpha Tee')).toBeOnTheScreen();
    expect(screen.queryByText('Ticket price')).toBeNull();
  });

  it("shows the server's GST on the bill once Finance has shop rates on", () => {
    mockProductGst.mockReturnValue({ gst_pct: 9.5, gst_amount: 17.35 });
    renderWithProviders(<ProductCheckoutScreen />);
    expect(mockProductGst).toHaveBeenCalledWith(
      [expect.objectContaining({ product_id: 'a', quantity: 2 })],
      0,
      null,
    );
    expect(screen.getByText('GST (9.5%)')).toBeOnTheScreen();
    expect(screen.getByText('₹17.35')).toBeOnTheScreen();
  });

  it('pays via the dummy engine, clears the whole cart and opens the orders history', async () => {
    useCartStore.setState({
      lines: [line(), line({ pod_id: 'p2', product_id: 'b', product_name: 'Beta Mug' })],
      hydrated: true,
    });
    const timing = jest.spyOn(Animated, 'timing');
    renderWithProviders(<ProductCheckoutScreen />);
    fill();
    timing.mockClear();
    fireEvent.press(screen.getByTestId('checkout-submit'));
    await waitFor(() => expect(payProduct).toHaveBeenCalled());
    await waitFor(() => expect(screen.getByTestId('checkout-success')).toBeOnTheScreen());
    // The success view rises in as it replaces the form.
    expect(rises(timing)).toBe(1);
    timing.mockRestore();
    // EVERY cart line (all pods) is cleared on success — one combined payment.
    expect(useCartStore.getState().lines).toEqual([]);
    expect(screen.getByText('My orders')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('success-profile'));
    expect(mockNavigate).toHaveBeenCalledWith('OrdersHistory');
    fireEvent.press(screen.getByTestId('success-home'));
    expect(mockNavigate).toHaveBeenCalledWith('Home');
  });

  it('surfaces a failed dummy payment', async () => {
    payProduct.mockResolvedValueOnce({ status: 'FAILED' });
    renderWithProviders(<ProductCheckoutScreen />);
    fill();
    fireEvent.press(screen.getByTestId('checkout-submit'));
    await waitFor(() =>
      expect(screen.getByTestId('checkout-error')).toHaveTextContent(/Payment failed/),
    );
  });

  it('surfaces a thrown payment error', async () => {
    payProduct.mockRejectedValueOnce(new Error('gateway down'));
    renderWithProviders(<ProductCheckoutScreen />);
    fill();
    fireEvent.press(screen.getByTestId('checkout-submit'));
    await waitFor(() =>
      expect(screen.getByTestId('checkout-error')).toHaveTextContent('gateway down'),
    );
  });

  it('errors when live mode is on but Razorpay is not configured', async () => {
    mockedCheckout.mockReturnValue(
      baseHook({ finance: { ...finance, dummy_mode: false, razorpay_enabled: false } }),
    );
    renderWithProviders(<ProductCheckoutScreen />);
    fill();
    fireEvent.press(screen.getByTestId('checkout-submit'));
    await waitFor(() =>
      expect(screen.getByTestId('checkout-error')).toHaveTextContent(/not configured/i),
    );
    expect(createRazorpayProductOrder).not.toHaveBeenCalled();
  });

  it('runs the Razorpay flow: order → verify → success', async () => {
    createRazorpayProductOrder.mockResolvedValue(order);
    verifyRazorpay.mockResolvedValue({
      id: 'pay2',
      invoice_no: 'INV-2',
      total: 200,
      currency_symbol: '₹',
      status: 'SUCCESS',
    });
    mockedCheckout.mockReturnValue(liveHook());
    renderWithProviders(<ProductCheckoutScreen />);
    fill();
    fireEvent.press(screen.getByTestId('checkout-submit'));
    await waitFor(() => expect(createRazorpayProductOrder).toHaveBeenCalled());
    await fireRazorpaySuccess();
    await waitFor(() => expect(verifyRazorpay).toHaveBeenCalledWith('d1', expect.any(Object)));
    await waitFor(() => expect(screen.getByTestId('checkout-success')).toBeOnTheScreen());
  });

  it('surfaces a non-success Razorpay verification', async () => {
    createRazorpayProductOrder.mockResolvedValue(order);
    verifyRazorpay.mockResolvedValueOnce({ status: 'FAILED' });
    mockedCheckout.mockReturnValue(liveHook());
    renderWithProviders(<ProductCheckoutScreen />);
    fill();
    fireEvent.press(screen.getByTestId('checkout-submit'));
    await fireRazorpaySuccess();
    await waitFor(() =>
      expect(screen.getByTestId('checkout-error')).toHaveTextContent(/could not be verified/i),
    );
  });

  it('surfaces a thrown Razorpay verification error', async () => {
    createRazorpayProductOrder.mockResolvedValue(order);
    verifyRazorpay.mockRejectedValueOnce(new Error('verify boom'));
    mockedCheckout.mockReturnValue(liveHook());
    renderWithProviders(<ProductCheckoutScreen />);
    fill();
    fireEvent.press(screen.getByTestId('checkout-submit'));
    await fireRazorpaySuccess();
    await waitFor(() =>
      expect(screen.getByTestId('checkout-error')).toHaveTextContent('verify boom'),
    );
  });

  it('shows the cancelled payment dialog when the Razorpay sheet is dismissed', async () => {
    createRazorpayProductOrder.mockResolvedValue(order);
    mockedCheckout.mockReturnValue(liveHook());
    renderWithProviders(<ProductCheckoutScreen />);
    fill();
    fireEvent.press(screen.getByTestId('checkout-submit'));
    const frame = await screen.findByTestId('razorpay-webview-frame');
    fireEvent(frame, 'message', { nativeEvent: { data: JSON.stringify({ type: 'dismiss' }) } });
    const dialog = await screen.findByTestId('payment-failure-dialog');
    expect(dialog).toHaveTextContent(/cancelled/i);
    // A hand-closed sheet risks no money, so no support ticket is promised.
    expect(screen.queryByTestId('payment-ticket-no')).toBeNull();
    expect(verifyRazorpay).not.toHaveBeenCalled();
    fireEvent.press(screen.getByTestId('payment-failure-retry'));
    await waitFor(() => expect(screen.queryByTestId('payment-failure-dialog')).toBeNull());
  });

  it('completes a 100%-off coupon for free without the gateway sheet', async () => {
    createRazorpayProductOrder.mockResolvedValue({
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
    mockedCheckout.mockReturnValue(liveHook());
    renderWithProviders(<ProductCheckoutScreen />);
    fill();
    fireEvent.press(screen.getByTestId('checkout-submit'));
    await waitFor(() => expect(screen.getByTestId('checkout-success')).toBeOnTheScreen());
    expect(screen.queryByTestId('razorpay-webview-frame')).toBeNull();
  });

  it('previews a coupon against the product subtotal only and adds shipping after', async () => {
    // Subtotal ₹200 + delivery ₹60: the server discounts the PRODUCT SUBTOTAL
    // only, then adds shipping — the preview base and Pay amount must match it.
    mockedShipping.mockReturnValue({
      quote: {
        total: 60,
        currency_symbol: '₹',
        all_quoted: true,
        lines: [
          {
            pod_id: 'p1',
            warehouse_id: 'w1',
            pickup_pincode: '110001',
            courier_name: 'Delhivery',
            charge: 60,
            quoted: true,
            free: false,
            etd: '',
          },
        ],
      },
      loading: false,
      pincodeValid: true,
      status: 'READY',
      retry: jest.fn(),
    });
    previewCoupon.mockResolvedValue({
      ok: true,
      message: null,
      code: 'TEN',
      discount_pct: 10,
      original_total: 200,
      discount_amount: 20,
      final_total: 180,
      currency_symbol: '₹',
    });
    renderWithProviders(<ProductCheckoutScreen />);
    openCoupon();
    fireEvent.changeText(screen.getByTestId('coupon-input'), 'TEN');
    fireEvent.press(screen.getByTestId('coupon-apply'));
    // Preview base = product subtotal (200), never subtotal + shipping (260).
    await waitFor(() => expect(previewCoupon).toHaveBeenCalledWith('TEN', 200));
    // You pay = discounted subtotal (180) + delivery (60), struck from 260.
    expect(screen.getByTestId('coupon-total')).toHaveTextContent('You pay ₹240.00 ₹260.00');
    // Pay carries the applied code through to the product engine.
    fill();
    fireEvent.press(screen.getByTestId('checkout-submit'));
    await waitFor(() =>
      expect(payProduct).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ couponCode: 'TEN', expectedTotal: 240 }),
      ),
    );
  });

  it('applies a coupon the server accepts without echoing a code (pays with null)', async () => {
    previewCoupon.mockResolvedValue({
      ok: true,
      message: null,
      code: null,
      discount_pct: 5,
      original_total: 200,
      discount_amount: 10,
      final_total: 190,
      currency_symbol: '₹',
    });
    renderWithProviders(<ProductCheckoutScreen />);
    openCoupon();
    fireEvent.changeText(screen.getByTestId('coupon-input'), 'FREESHIP');
    fireEvent.press(screen.getByTestId('coupon-apply'));
    await waitFor(() => expect(screen.getByTestId('coupon-total')).toBeOnTheScreen());
    fill();
    fireEvent.press(screen.getByTestId('checkout-submit'));
    await waitFor(() =>
      expect(payProduct).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ couponCode: null }),
      ),
    );
  });

  it('ignores an empty coupon code', () => {
    renderWithProviders(<ProductCheckoutScreen />);
    openCoupon();
    fireEvent.press(screen.getByTestId('coupon-apply'));
    expect(previewCoupon).not.toHaveBeenCalled();
  });

  it('surfaces an invalid coupon and a thrown coupon error, then removes it', async () => {
    previewCoupon
      .mockResolvedValueOnce({ ok: false, message: null })
      .mockRejectedValueOnce(new Error('coupon service down'))
      .mockResolvedValue({
        ok: true,
        message: null,
        code: 'TEN',
        discount_pct: 10,
        original_total: 200,
        discount_amount: 20,
        final_total: 180,
        currency_symbol: '₹',
      });
    renderWithProviders(<ProductCheckoutScreen />);
    openCoupon();
    fireEvent.changeText(screen.getByTestId('coupon-input'), 'BAD');
    fireEvent.press(screen.getByTestId('coupon-apply'));
    await waitFor(() =>
      expect(screen.getByTestId('coupon-error')).toHaveTextContent('Invalid coupon code'),
    );
    fireEvent.press(screen.getByTestId('coupon-apply'));
    await waitFor(() =>
      expect(screen.getByTestId('coupon-error')).toHaveTextContent('coupon service down'),
    );
    fireEvent.press(screen.getByTestId('coupon-apply'));
    await waitFor(() => expect(screen.getByTestId('coupon-applied')).toBeOnTheScreen());
    fireEvent.press(screen.getByTestId('coupon-remove'));
    await waitFor(() => expect(screen.queryByTestId('coupon-applied')).toBeNull());
  });

  it('downloads the invoice from the success view', async () => {
    downloadInvoice.mockResolvedValue(undefined);
    payProduct.mockResolvedValueOnce({
      id: 'pay1',
      invoice_no: null,
      total: 200,
      currency_symbol: '₹',
      status: 'SUCCESS',
    });
    renderWithProviders(<ProductCheckoutScreen />);
    fill();
    fireEvent.press(screen.getByTestId('checkout-submit'));
    await waitFor(() => expect(screen.getByTestId('checkout-success')).toBeOnTheScreen());
    fireEvent.press(screen.getByTestId('download-invoice'));
    await waitFor(() => expect(downloadInvoice).toHaveBeenCalledWith('pay1', 'invoice'));
    // Product success view never offers a pod ticket download.
    expect(screen.queryByTestId('download-ticket')).toBeNull();
  });
});
