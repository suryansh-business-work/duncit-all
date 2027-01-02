import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { OrderCheckoutSection } from '@/components/order-detail/OrderCheckoutSection';
import { MyCheckoutPaymentDocument } from '@/graphql/checkout-orders';
import * as orderCheckout from '@/hooks/useOrderCheckout';
import type { OrderDetail } from '@/hooks/useOrderDetail';
import { graphqlRequest } from '@/services/graphql.client';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
const mockRequest = graphqlRequest as jest.Mock;

const noRefund = { status: 'NONE', amount: 0, coins: 0, refunded_at: null };

const payment = {
  id: 'pay-1',
  payment_id: 'PAY-100',
  razorpay_payment_id: 'pay_rzp',
  gateway: 'RAZORPAY',
  status: 'PAID',
  target_type: 'PRODUCT',
  total: 700,
  coins_redeemed: 0,
  coupon_discount: 0,
  currency_symbol: '₹',
  invoice_no: 'INV-1',
  paid_at: '2026-07-20T10:00:00.000Z',
};

const sibling = (over: Record<string, unknown> = {}) => ({
  id: 'o2',
  order_no: 'ord_2',
  payment_id: 'pay-1',
  fulfilment_method: 'SHIP',
  fulfilment_status: 'SHIPPED',
  delivered_at: null,
  cancelled_at: null,
  refund: noRefund,
  line_items: [{ name: 'Mug', qty: 2, brand_id: 'b1', brand_name: 'Acme' }],
  shiprocket: { etd: '27 Jul' },
  ...over,
});

const order = {
  id: 'o1',
  order_no: 'ord_1',
  payment_id: 'pay-1',
  refund: noRefund,
} as unknown as OrderDetail;

const onOpen = jest.fn();

const answer = (shipments: unknown[], myPayment: unknown = payment) =>
  mockRequest.mockImplementation(async (document: unknown) =>
    document === MyCheckoutPaymentDocument ? { myPayment } : { myProductOrders: shipments },
  );

const renderSection = () =>
  renderWithProviders(<OrderCheckoutSection order={order} returns={[]} onOpen={onOpen} />);

beforeEach(() => {
  mockRequest.mockReset();
  onOpen.mockReset();
});

describe('OrderCheckoutSection', () => {
  it('shows the payment and the other shipments, each with its own delivery line', async () => {
    answer([
      sibling({ id: 'o1', order_no: 'ord_1' }),
      sibling(),
      sibling({
        id: 'o3',
        order_no: 'ord_3',
        fulfilment_status: 'DELIVERED',
        delivered_at: '2026-07-25T10:00:00.000Z',
        line_items: [{ name: 'Cap', qty: 1, brand_id: 'gone', brand_name: '' }],
      }),
      sibling({ id: 'o9', order_no: 'ord_9', payment_id: 'pay-2' }),
    ]);
    renderSection();
    await waitFor(() => expect(screen.getByTestId('checkout-shipment-o2')).toBeOnTheScreen());
    expect(mockRequest).toHaveBeenCalledWith(
      MyCheckoutPaymentDocument,
      { id: 'pay-1' },
      { auth: true },
    );
    expect(screen.getByTestId('checkout-amount')).toHaveTextContent('₹700');
    // The order on screen is not listed again, nor is another checkout's.
    expect(screen.queryByTestId('checkout-shipment-o1')).toBeNull();
    expect(screen.queryByTestId('checkout-shipment-o9')).toBeNull();
    expect(screen.getByTestId('checkout-shipment-o2')).toHaveTextContent(/Sold by Acme · Mug × 2/);
    expect(screen.getByTestId('checkout-shipment-o2')).toHaveTextContent(
      /Courier estimate: 27 Jul/,
    );
    expect(screen.getByTestId('checkout-shipment-o3')).toHaveTextContent(/Cap × 1/);
    expect(screen.getByTestId('checkout-shipment-o3')).toHaveTextContent(/Delivered/);
    expect(screen.getByTestId('checkout-shipment-o3')).not.toHaveTextContent(/Courier estimate/);
    expect(screen.queryByTestId('checkout-invoice-pay-1')).toBeNull();

    fireEvent.press(screen.getByTestId('checkout-shipment-view-o2'));
    expect(onOpen).toHaveBeenCalledWith('o2');
  });

  it('lists no other shipment for a checkout of one, and no payment it cannot find', async () => {
    answer([sibling({ id: 'o1' })], null);
    renderSection();
    await waitFor(() => expect(screen.queryByTestId('checkout-payment-loading')).toBeNull());
    expect(screen.queryByTestId('order-other-shipments')).toBeNull();
    expect(screen.queryByTestId('checkout-amount')).toBeNull();
    expect(screen.queryByTestId('checkout-payment-error')).toBeNull();
  });

  it('stays on screen when asking to load again is itself refused', async () => {
    const realDesk = orderCheckout.useOrderCheckout;
    const reload = jest.fn(() => Promise.reject(new Error('still down')));
    const desk = jest
      .spyOn(orderCheckout, 'useOrderCheckout')
      .mockImplementation((paymentId) => ({ ...realDesk(paymentId), reload }));
    mockRequest.mockRejectedValue(new Error('down'));
    renderSection();
    await waitFor(() => expect(screen.getByTestId('order-shipments-error')).toBeOnTheScreen());
    fireEvent.press(screen.getByTestId('order-shipments-retry'));
    await waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
    expect(screen.getByTestId('order-shipments-error')).toBeOnTheScreen();
    desk.mockRestore();
  });

  it('says what could not be read and loads both again on retry', async () => {
    mockRequest.mockRejectedValue(new Error('down'));
    renderSection();
    await waitFor(() => expect(screen.getByTestId('order-shipments-error')).toBeOnTheScreen());
    expect(screen.getByTestId('checkout-payment-error')).toBeOnTheScreen();

    answer([sibling()]);
    fireEvent.press(screen.getByTestId('order-shipments-retry'));
    await waitFor(() => expect(screen.getByTestId('checkout-shipment-o2')).toBeOnTheScreen());
    expect(screen.getByTestId('checkout-amount')).toHaveTextContent('₹700');
    expect(screen.queryByTestId('order-shipments-error')).toBeNull();
    expect(screen.queryByTestId('checkout-payment-error')).toBeNull();
  });
});
