import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import OrderCheckoutSection from '../OrderCheckoutSection';
import { MY_CHECKOUT_PAYMENT, MY_CHECKOUT_SHIPMENTS } from '../../orders-history-page/checkout.queries';
import { fallbackT } from '../../../i18n/fallback';

const h = vi.hoisted(() => ({ useQuery: vi.fn(), summary: vi.fn() }));
vi.mock('@apollo/client/react', async (orig) => ({ ...(await orig<object>()), useQuery: h.useQuery }));
vi.mock('../../orders-history-page/CheckoutPaymentSummary', () => ({
  default: (props: { orders: Array<{ id: string }>; onRetry: () => void }) => {
    h.summary(props);
    return <button data-testid="summary-retry" onClick={props.onRetry} />;
  },
}));
vi.mock('../../../utils/dateFormat', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../utils/dateFormat')>()),
  useDateFormat: () => ({ formatDate: (d: string) => `on:${d}` }),
}));

const shipment = (over: object = {}) => ({
  id: 'o2',
  order_no: 'PO-2',
  payment_id: 'pay-1',
  fulfilment_method: 'SHIP',
  fulfilment_status: 'SHIPPED',
  delivered_at: null,
  cancelled_at: null,
  refund: { status: 'NONE', amount: 0, coins: 0, refunded_at: null },
  line_items: [{ name: 'Mug', qty: 1, brand_id: 'b2', brand_name: 'Clay Co' }],
  shiprocket: { etd: 'Sep 23, 2026' },
  ...over,
});
const order = { id: 'o1', payment_id: 'pay-1' } as never;

const answers = (payment: object, shipments: object) =>
  h.useQuery.mockImplementation((doc: unknown) => (doc === MY_CHECKOUT_PAYMENT ? payment : shipments));

const show = () =>
  render(
    <MemoryRouter>
      <OrderCheckoutSection order={order} returns={[]} />
    </MemoryRouter>,
  );

const ok = (data: object) => ({ data, loading: false, error: undefined, refetch: vi.fn().mockResolvedValue(undefined) });

beforeEach(() => vi.clearAllMocks());

describe('OrderCheckoutSection', () => {
  it('reads this payment, and the siblings without touching the cache', () => {
    answers(ok({ myPayment: null }), ok({ myProductOrders: [] }));
    show();
    expect(h.useQuery).toHaveBeenCalledWith(MY_CHECKOUT_PAYMENT, expect.objectContaining({ variables: { id: 'pay-1' } }));
    expect(h.useQuery).toHaveBeenCalledWith(MY_CHECKOUT_SHIPMENTS, { fetchPolicy: 'no-cache' });
    expect(screen.queryByTestId('order-other-shipments')).not.toBeInTheDocument();
  });

  it('lists the other shipments of the checkout with their seller, status and date, each linked', () => {
    answers(
      ok({ myPayment: null }),
      ok({
        myProductOrders: [
          shipment({ id: 'o1' }),
          shipment(),
          shipment({
            id: 'o3',
            order_no: 'PO-3',
            fulfilment_status: 'DELIVERED',
            delivered_at: '2026-09-21',
            line_items: [{ name: 'Leash', qty: 2, brand_id: 'gone', brand_name: '' }],
          }),
          shipment({ id: 'o4', payment_id: 'pay-2' }),
        ],
      }),
    );
    show();
    const first = screen.getByTestId('checkout-shipment-o2');
    expect(first).toHaveTextContent('Sold by Clay Co · Mug × 1');
    expect(first).toHaveTextContent('Courier estimate: Sep 23, 2026');
    const second = screen.getByTestId('checkout-shipment-o3');
    expect(second).toHaveTextContent('Leash × 2');
    expect(second).not.toHaveTextContent('Sold by');
    expect(second).toHaveTextContent('Delivered on on:2026-09-21');
    expect(second).not.toHaveTextContent('Courier estimate');
    expect(screen.queryByTestId('checkout-shipment-o1')).not.toBeInTheDocument();
    expect(screen.queryByTestId('checkout-shipment-o4')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View details of order #PO-2' })).toHaveAttribute('href', '/orders/o2');
    expect(h.summary.mock.lastCall?.[0].orders.map((o: { id: string }) => o.id)).toEqual(['o1', 'o2', 'o3']);
  });

  it('says the shipments could not be read and reloads both, surviving a failed reload', async () => {
    const payment = ok({ myPayment: null });
    const shipments = { data: undefined, loading: false, error: new Error('x'), refetch: vi.fn().mockRejectedValue(new Error('offline')) };
    answers(payment, shipments);
    show();
    expect(screen.getByTestId('order-shipments-error')).toHaveTextContent(fallbackT('mweb.ordersHistory.loadFailed'));
    fireEvent.click(screen.getByTestId('order-shipments-retry'));
    fireEvent.click(screen.getByTestId('summary-retry'));
    await waitFor(() => expect(shipments.refetch).toHaveBeenCalledTimes(2));
    expect(payment.refetch).toHaveBeenCalledTimes(2);
  });
});
