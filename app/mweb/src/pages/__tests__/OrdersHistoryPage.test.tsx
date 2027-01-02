import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { GraphQLError } from 'graphql';
import { MemoryRouter, Route, Routes } from 'react-router';
import { MockedProvider } from '@apollo/client/testing/react';
import OrdersHistoryPage from '../OrdersHistoryPage';
import { MY_PRODUCT_ORDERS, type ProductOrder } from '../pod-history-page/productOrders';
import { MY_POD_SHOP_RETURNS } from '../orders-history-page/podShopReturns.queries';
import { MY_CHECKOUT_PAYMENTS } from '../orders-history-page/checkout.queries';

const baseOrder = (over: Partial<ProductOrder> = {}): ProductOrder => ({
  id: 'ord-1',
  order_no: 'PO-1001',
  payment_id: 'pay-1',
  fulfilment_method: 'SHIP',
  fulfilment_status: 'SHIPPED',
  currency_symbol: '₹',
  items_total: 1500,
  total: 1600,
  pickup_ref: '',
  pickup_location_id: '',
  created_at: '2026-07-01T00:00:00.000Z',
  delivered_at: null,
  cancelled_at: null,
  cancel_reason: '',
  refund: { status: 'NONE', amount: 0, coins: 0, refunded_at: null },
  returnable: [],
  pod: { id: 'pod-1', pod_title: 'Morning Yoga Pod' },
  line_items: [
    {
      product_id: 'p-1',
      brand_id: 'brand-1',
      brand_name: 'Asana Co',
      variant_id: 'v-1',
      variant_label: 'Blue / M',
      name: 'Yoga Mat',
      image_url: 'https://img/mat.jpg',
      qty: 1,
      unit_cost: 1500,
      gross: 1500,
    },
  ],
  shipping_address: { name: 'A', line1: 'L1', city: 'Pune', state: 'MH', pincode: '411001' },
  shiprocket: { awb: 'AWB123', courier_name: 'BlueDart', tracking_status: 'IN_TRANSIT', label_url: '', etd: '' },
  tracking_events: [],
  ...over,
});

const ordersMock = (orders: ProductOrder[]) => ({
  request: { query: MY_PRODUCT_ORDERS },
  result: { data: { myProductOrders: orders } },
});

// The page also lists the buyer's returns under each order; none by default.
const returnsMock = {
  request: { query: MY_POD_SHOP_RETURNS },
  result: { data: { myPodShopReturns: [] } },
};

const payment = {
  __typename: 'Payment',
  id: 'pay-1',
  payment_id: 'DUN-1',
  razorpay_payment_id: 'pay_abc',
  gateway: 'RAZORPAY',
  status: 'SUCCESS',
  target_type: 'PRODUCT',
  total: 3100,
  coins_redeemed: 0,
  coupon_discount: 100,
  currency_symbol: '₹',
  invoice_no: 'INV-9',
  paid_at: '2026-07-01T00:00:00.000Z',
};
const paymentsMock = {
  request: { query: MY_CHECKOUT_PAYMENTS },
  result: { data: { myPayments: [payment] } },
};

// Each card links to its order's detail page, so the page needs a router.
const renderPage = (mocks: readonly unknown[], payments: unknown = paymentsMock) =>
  render(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={[...mocks, returnsMock, payments] as never}>
      <MemoryRouter initialEntries={['/orders']}>
        <Routes>
          <Route path="/orders" element={<OrdersHistoryPage />} />
          <Route path="/orders/:orderId" element={<div data-testid="order-detail-stub" />} />
        </Routes>
      </MemoryRouter>
    </MockedProvider>,
  );

describe('OrdersHistoryPage', () => {
  it('shows a spinner while loading with no cached data', () => {
    renderPage([ordersMock([baseOrder()])]);
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
  });

  it('renders the empty state when the buyer has no product orders', async () => {
    renderPage([ordersMock([])]);
    expect(await screen.findByText('No product orders yet')).toBeInTheDocument();
    expect(screen.getByTestId('orders-empty')).toBeInTheDocument();
    expect(screen.getByTestId('ShoppingBagOutlinedIcon')).toBeInTheDocument();
    expect(screen.queryByTestId('orders-history-order-ord-1')).not.toBeInTheDocument();
  });

  it('renders the populated list with header, pod title and order item', async () => {
    renderPage([ordersMock([baseOrder()])]);
    expect(await screen.findByText('My Product Orders')).toBeInTheDocument();
    expect(screen.getByTestId('orders-history-order-ord-1')).toBeInTheDocument();
    // the returns list loaded, so no returns warning is shown
    expect(screen.queryByTestId('orders-returns-error')).not.toBeInTheDocument();
    // pod title caption
    expect(screen.getByText('Morning Yoga Pod')).toBeInTheDocument();
    // order item content (from PodProductOrderItem)
    expect(screen.getByText('#PO-1001')).toBeInTheDocument();
    expect(screen.getByText(/Yoga Mat/)).toBeInTheDocument();
  });

  it('shows each order’s total and opens its detail page from the card', async () => {
    renderPage([ordersMock([baseOrder()])]);
    await screen.findByText('My Product Orders');
    expect(screen.getByTestId('orders-history-meta-ord-1')).toHaveTextContent('Total ₹1,600');
    const view = screen.getByRole('link', { name: 'View details of order #PO-1001' });
    expect(view).toHaveAttribute('href', '/orders/ord-1');
    fireEvent.click(view);
    expect(await screen.findByTestId('order-detail-stub')).toBeInTheDocument();
  });

  it('omits the pod title caption when the order has no pod', async () => {
    renderPage([ordersMock([baseOrder({ id: 'ord-2', order_no: 'PO-2002', pod: null })])]);
    await screen.findByText('My Product Orders');
    expect(screen.getByText('#PO-2002')).toBeInTheDocument();
    expect(screen.queryByText('Morning Yoga Pod')).not.toBeInTheDocument();
  });

  it('renders an error alert when the query fails', async () => {
    const errorMock = {
      request: { query: MY_PRODUCT_ORDERS },
      result: { errors: [new GraphQLError('Boom failed')] },
    };
    renderPage([errorMock]);
    expect(await screen.findByText(/Boom failed/)).toBeInTheDocument();
  });

  it('shows one card per checkout: what was paid, then each shipment under its brand', async () => {
    const second = baseOrder({
      id: 'ord-2',
      order_no: 'PO-2002',
      pod: null,
      delivered_at: '2026-07-04T00:00:00.000Z',
      fulfilment_status: 'DELIVERED',
    });
    renderPage([ordersMock([baseOrder(), second])]);
    const card = await screen.findByTestId('orders-history-checkout-pay-1');
    expect(await screen.findByTestId('checkout-amount')).toHaveTextContent('₹3,100');
    expect(screen.getByTestId('checkout-gateway-reference')).toHaveTextContent('pay_abc');
    expect(screen.getByTestId('checkout-invoice-pay-1')).toBeInTheDocument();
    expect(card).toHaveTextContent('Order 1 of 2 in this checkout');
    expect(card).toHaveTextContent('Order 2 of 2 in this checkout');
    expect(screen.getAllByRole('list', { name: 'Sold by Asana Co' })).toHaveLength(2);
    // Only the delivered shipment carries a delivery date.
    expect(screen.getByTestId('po-delivered-ord-2')).toBeInTheDocument();
    expect(screen.queryByTestId('po-delivered-ord-1')).not.toBeInTheDocument();
  });

  it('keeps the orders on screen when the payments cannot be read, and offers a retry', async () => {
    renderPage([ordersMock([baseOrder()])], {
      request: { query: MY_CHECKOUT_PAYMENTS },
      result: { errors: [new GraphQLError('Payments down')] },
    });
    expect(await screen.findByTestId('checkout-payment-error')).toBeInTheDocument();
    expect(screen.getByTestId('orders-history-order-ord-1')).toBeInTheDocument();
    expect(screen.queryByText(/Order 1 of/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('checkout-payment-retry'));
    expect(screen.getByTestId('orders-history-order-ord-1')).toBeInTheDocument();
  });
});
