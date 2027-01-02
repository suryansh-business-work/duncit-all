import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { MyCheckoutPaymentsDocument } from '@/graphql/checkout-orders';
import { MyPodShopReturnsDocument } from '@/graphql/pod-shop-returns';
import * as ordersHistory from '@/hooks/useOrdersHistory';
import { OrdersHistoryScreen } from '@/screens/OrdersHistoryScreen';
import { graphqlRequest } from '@/services/graphql.client';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ canGoBack: () => true, goBack: jest.fn(), navigate: mockNavigate }),
}));

const mockRequest = graphqlRequest as jest.Mock;

const order = (over: Record<string, unknown> = {}) => ({
  id: 'o1',
  order_no: 'ord_1',
  fulfilment_method: 'PICKUP',
  fulfilment_status: 'PENDING',
  currency_symbol: '₹',
  items_total: 200,
  total: 200,
  pickup_ref: 'PU-1',
  pickup_location_id: '',
  created_at: '2026-07-20T10:00:00.000Z',
  delivered_at: null,
  cancelled_at: null,
  cancel_reason: '',
  refund: { status: 'NONE', amount: 0, coins: 0, refunded_at: null },
  returnable: [],
  pod: { id: 'p1', pod_title: 'Sunset Jam' },
  line_items: [
    {
      product_id: 'pr1',
      variant_id: 'v1',
      variant_label: 'L / Blue',
      name: 'Hoodie',
      image_url: '',
      qty: 1,
      unit_cost: 200,
      gross: 200,
    },
  ],
  shipping_address: null,
  shiprocket: { awb: '', courier_name: '', tracking_status: '', label_url: '' },
  tracking_events: [],
  ...over,
});

const podShopReturn = (over: Record<string, unknown> = {}) => ({
  id: 'r1',
  return_no: 'RET-7F3A21',
  order_id: 'o1',
  order_no: 'ord_1',
  items: [
    {
      product_id: 'pr1',
      variant_id: 'v1',
      name: 'Hoodie',
      variant_label: 'L / Blue',
      image_url: '',
      qty: 1,
      unit_cost: 200,
    },
  ],
  reason: 'Arrived damaged',
  comments: '',
  status: 'APPROVED',
  gross: 200,
  decision_note: '',
  events: [],
  pickup: { awb: '', courier_name: '', status: 'NONE', tracking_status: '', last_error: '' },
  refund: { status: 'NONE', amount: 0, coins: 0, refunded_at: null },
  created_at: '2026-07-25T10:00:00.000Z',
  ...over,
});

const payment = (over: Record<string, unknown> = {}) => ({
  id: 'pay-1',
  payment_id: 'PAY-100',
  razorpay_payment_id: 'pay_rzp',
  gateway: 'RAZORPAY',
  status: 'PAID',
  target_type: 'PRODUCT',
  total: 400,
  coins_redeemed: 0,
  coupon_discount: 0,
  currency_symbol: '₹',
  invoice_no: 'INV-1',
  paid_at: '2026-07-20T10:00:00.000Z',
  ...over,
});

/** Answer each document the screen asks for: its orders, returns and payments. */
const respond = (orders: unknown[], returns: unknown[] = [], payments: unknown[] = []) =>
  mockRequest.mockImplementation((doc: unknown) => {
    if (doc === MyPodShopReturnsDocument) return Promise.resolve({ myPodShopReturns: returns });
    if (doc === MyCheckoutPaymentsDocument) return Promise.resolve({ myPayments: payments });
    return Promise.resolve({ myProductOrders: orders });
  });

beforeEach(() => {
  mockRequest.mockReset();
  mockNavigate.mockReset();
});

describe('OrdersHistoryScreen', () => {
  it('lists every order with its pod title and the bought variant', async () => {
    respond([order(), order({ id: 'o2', order_no: 'ord_2', pod: null })]);
    renderWithProviders(<OrdersHistoryScreen />);
    expect(screen.getByTestId('orders-loading')).toBeOnTheScreen();
    await waitFor(() => expect(screen.getByText('Sunset Jam')).toBeOnTheScreen());
    expect(screen.getAllByText(/Hoodie — L \/ Blue × 1/)).toHaveLength(2);
  });

  it('shows each order’s total and opens its detail screen from the card', async () => {
    respond([order()]);
    renderWithProviders(<OrdersHistoryScreen />);
    await waitFor(() => expect(screen.getByTestId('orders-history-meta-o1')).toBeOnTheScreen());
    expect(screen.getByTestId('orders-history-meta-o1')).toHaveTextContent(/Total ₹200/);
    fireEvent.press(screen.getByLabelText('View details of order #ord_1'));
    expect(mockNavigate).toHaveBeenCalledWith('OrderDetail', { orderId: 'o1' });
  });

  it('reads one checkout as one card: its payment, then each brand’s shipment', async () => {
    const [hoodie] = order().line_items;
    respond(
      [
        order({
          payment_id: 'pay-1',
          fulfilment_method: 'SHIP',
          fulfilment_status: 'SHIPPED',
          line_items: [{ ...hoodie, brand_id: 'b1', brand_name: 'Acme' }],
          shiprocket: {
            awb: 'AWB1',
            courier_name: 'Delhivery',
            tracking_status: '',
            label_url: '',
            etd: '27 Jul',
          },
        }),
        order({
          id: 'o2',
          order_no: 'ord_2',
          payment_id: 'pay-1',
          line_items: [{ ...hoodie, brand_id: null, brand_name: '' }],
        }),
      ],
      [],
      [payment()],
    );
    renderWithProviders(<OrdersHistoryScreen />);
    await waitFor(() => expect(screen.getByTestId('checkout-amount')).toHaveTextContent('₹400'));
    expect(screen.getByTestId('orders-history-checkout-pay-1')).toBeOnTheScreen();
    expect(screen.getByText('Order 1 of 2 in this checkout')).toBeOnTheScreen();
    expect(screen.getByText('Order 2 of 2 in this checkout')).toBeOnTheScreen();
    expect(screen.getByText('Sold by Acme')).toBeOnTheScreen();
    expect(screen.getByText('Sold by Duncit')).toBeOnTheScreen();
    expect(screen.getByText('Courier estimate: 27 Jul')).toBeOnTheScreen();
    expect(screen.getByTestId('checkout-invoice-pay-1')).toBeOnTheScreen();
  });

  it('keeps the orders when the payments cannot be read, and retries them', async () => {
    respond([order({ payment_id: 'pay-1' })], [], [payment()]);
    const answer = mockRequest.getMockImplementation()!;
    let down = true;
    mockRequest.mockImplementation((doc: unknown) =>
      doc === MyCheckoutPaymentsDocument && down ? Promise.reject(new Error('down')) : answer(doc),
    );
    renderWithProviders(<OrdersHistoryScreen />);
    await waitFor(() => expect(screen.getByTestId('checkout-payment-error')).toBeOnTheScreen());
    expect(screen.getByText('Sunset Jam')).toBeOnTheScreen();
    down = false;
    fireEvent.press(screen.getByTestId('checkout-payment-retry'));
    await waitFor(() => expect(screen.getByTestId('checkout-amount')).toHaveTextContent('₹400'));
    expect(screen.queryByTestId('checkout-payment-error')).toBeNull();
  });

  it('keeps the orders on screen when a retry is itself refused', async () => {
    const realDesk = ordersHistory.useOrdersHistory;
    const reload = jest.fn(() => Promise.reject(new Error('still down')));
    const desk = jest
      .spyOn(ordersHistory, 'useOrdersHistory')
      .mockImplementation(() => ({ ...realDesk(), reload }));
    respond([order({ payment_id: 'pay-1' })]);
    const answer = mockRequest.getMockImplementation()!;
    mockRequest.mockImplementation((doc: unknown) =>
      doc === MyCheckoutPaymentsDocument ? Promise.reject(new Error('down')) : answer(doc),
    );
    renderWithProviders(<OrdersHistoryScreen />);
    await waitFor(() => expect(screen.getByTestId('checkout-payment-error')).toBeOnTheScreen());
    fireEvent.press(screen.getByTestId('checkout-payment-retry'));
    await waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
    expect(screen.getByText('Sunset Jam')).toBeOnTheScreen();
    desk.mockRestore();
  });

  it('shows the empty state when there are no orders', async () => {
    respond([]);
    renderWithProviders(<OrdersHistoryScreen />);
    await waitFor(() => expect(screen.getByTestId('orders-empty')).toBeOnTheScreen());
    expect(screen.UNSAFE_getByProps({ name: 'shopping-bag' })).toBeTruthy();
  });

  it('surfaces a load error', async () => {
    mockRequest.mockRejectedValue(new Error('offline'));
    renderWithProviders(<OrdersHistoryScreen />);
    // The message, with a Try again under it.
    await waitFor(() => expect(screen.getByTestId('orders-error')).toHaveTextContent(/offline/));
    expect(screen.getByTestId('orders-retry')).toBeOnTheScreen();
  });

  it('tells the buyer why a cancelled order was cancelled and where the money is', async () => {
    respond([
      order({
        fulfilment_status: 'CANCELLED',
        cancelled_at: '2026-07-22T10:00:00.000Z',
        cancel_reason: 'The brand stopped selling it',
        refund: { status: 'PENDING', amount: 200, coins: 15, refunded_at: null },
      }),
    ]);
    renderWithProviders(<OrdersHistoryScreen />);
    await waitFor(() => expect(screen.getByTestId('po-cancelled-o1')).toBeOnTheScreen());
    expect(screen.getByText('Reason: The brand stopped selling it')).toBeOnTheScreen();
    expect(screen.getByTestId('po-refund-o1-0')).toHaveTextContent(
      /initiated to your original payment/,
    );
    expect(screen.getByTestId('po-refund-o1-1')).toHaveTextContent(
      '15 coins returned to your wallet',
    );
  });

  it('lists an order’s returns under it, and offers Return items only while something can go back', async () => {
    respond(
      [
        order({
          fulfilment_status: 'PICKED_UP',
          delivered_at: '2026-07-21T10:00:00.000Z',
          returnable: [
            {
              product_id: 'pr1',
              variant_id: 'v1',
              returnable_qty: 1,
              returnable_until: '2026-07-28T10:00:00.000Z',
            },
          ],
        }),
        order({
          id: 'o2',
          order_no: 'ord_2',
          fulfilment_status: 'PICKED_UP',
          delivered_at: '2026-07-21T10:00:00.000Z',
        }),
      ],
      [podShopReturn()],
    );
    renderWithProviders(<OrdersHistoryScreen />);
    await waitFor(() => expect(screen.getByTestId('pod-shop-return-r1')).toBeOnTheScreen());
    expect(screen.getByTestId('order-return-items-o1')).toBeOnTheScreen();
    expect(screen.queryByTestId('order-return-items-o2')).toBeNull();
    // An approved return is past the point the buyer can withdraw it.
    expect(screen.queryByTestId('pod-shop-return-withdraw-r1')).toBeNull();
  });
});
