import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import CheckoutPaymentSummary from '../CheckoutPaymentSummary';
import { fallbackT } from '../../../i18n/fallback';

const download = vi.hoisted(() => vi.fn());
const useOrderDownloads = vi.hoisted(() => vi.fn(() => ({ invoiceBusy: false, downloadInvoice: download })));
vi.mock('../../order-detail-page/useOrderDownloads', () => ({ useOrderDownloads }));
vi.mock('../../../utils/dateFormat', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../utils/dateFormat')>()),
  useDateFormat: () => ({ formatDate: (d: string) => `on:${d}`, formatDateTime: (d: string) => `at:${d}` }),
}));

const payment = {
  id: 'pay-1',
  payment_id: 'DUN-1',
  razorpay_payment_id: null,
  gateway: 'RAZORPAY',
  status: 'SUCCESS',
  target_type: 'POD',
  total: 900,
  coins_redeemed: 20,
  coupon_discount: 0,
  currency_symbol: '₹',
  invoice_no: 'INV-1',
  paid_at: '2026-09-20T00:00:00.000Z',
};
const noRefund = { status: 'NONE' as const, amount: 0, coins: 0, refunded_at: null };
const orders = [{ id: 'o1', order_no: 'PO-1', refund: noRefund }];

const show = (over: Partial<Parameters<typeof CheckoutPaymentSummary>[0]> = {}) => {
  const onRetry = vi.fn();
  render(
    <CheckoutPaymentSummary
      orders={orders}
      returns={[]}
      payment={payment}
      loading={false}
      failed={false}
      onRetry={onRetry}
      withInvoice
      {...over}
    />,
  );
  return onRetry;
};

beforeEach(() => vi.clearAllMocks());

describe('CheckoutPaymentSummary', () => {
  it('lists what the payment records and says it also covered a pod booking', () => {
    show();
    expect(screen.getByTestId('checkout-amount')).toHaveTextContent('₹900');
    expect(screen.getByTestId('checkout-date')).toHaveTextContent('at:2026-09-20T00:00:00.000Z');
    expect(screen.getByTestId('checkout-method')).toHaveTextContent(fallbackT('mweb.podShopOrders.methodRazorpay'));
    expect(screen.getByTestId('checkout-reference')).toHaveTextContent('DUN-1');
    expect(screen.getByTestId('checkout-coins')).toHaveTextContent('20');
    expect(screen.queryByTestId('checkout-gateway-reference')).not.toBeInTheDocument();
    expect(screen.getByText(fallbackT('mweb.podShopOrders.includesPodBooking'))).toBeInTheDocument();
    expect(screen.queryByTestId('checkout-refunds')).not.toBeInTheDocument();
  });

  it('saves the payment’s invoice under the first order’s number', () => {
    show();
    expect(useOrderDownloads).toHaveBeenCalledWith(expect.objectContaining({ order_no: 'PO-1', payment_id: 'pay-1' }));
    fireEvent.click(screen.getByTestId('checkout-invoice-pay-1'));
    expect(download).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['the payment has no invoice', { payment: { ...payment, invoice_no: null } }],
    ['the page offers it elsewhere', { withInvoice: false }],
    ['there is no order to name it after', { orders: [] }],
  ])('offers no invoice when %s', (_name, over) => {
    show(over);
    expect(screen.queryByTestId('checkout-invoice-pay-1')).not.toBeInTheDocument();
  });

  it('shows an unknown gateway as stored', () => {
    show({ payment: { ...payment, gateway: 'NEWPAY' } });
    expect(screen.getByTestId('checkout-method')).toHaveTextContent('NEWPAY');
  });

  it('lists recorded refunds against the order and the return they are for', () => {
    show({
      orders: [{ ...orders[0], refund: { status: 'RECORDED', amount: 100, coins: 0, refunded_at: null } }],
      returns: [
        { id: 'r1', order_id: 'o1', return_no: 'RET-1', refund: { status: 'FAILED', amount: 50, coins: 0, refunded_at: null } },
      ] as never,
    });
    const refunds = screen.getByTestId('checkout-refunds');
    expect(refunds).toHaveTextContent('Order #PO-1: Refund of ₹100 recorded');
    expect(refunds).toHaveTextContent(`Return RET-1: ${fallbackT('mweb.ordersHistory.refundFailed')}`);
  });

  it('says it is loading, then that it failed, with a retry', () => {
    show({ payment: undefined, loading: true });
    expect(screen.getByTestId('checkout-payment-loading')).toBeInTheDocument();
    expect(screen.queryByTestId('checkout-amount')).not.toBeInTheDocument();
    const onRetry = show({ payment: null, failed: true });
    fireEvent.click(screen.getByTestId('checkout-payment-retry'));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('keeps the payment on screen through a reload that fails', () => {
    show({ loading: true, failed: true });
    expect(screen.queryByTestId('checkout-payment-loading')).not.toBeInTheDocument();
    expect(screen.queryByTestId('checkout-payment-error')).not.toBeInTheDocument();
  });
});
