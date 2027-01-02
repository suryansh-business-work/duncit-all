import { act, fireEvent, screen } from '@testing-library/react-native';

import { CheckoutPaymentSummary } from '@/components/orders-history/CheckoutPaymentSummary';
import { shareBase64File } from '@/components/public-page/publicPageRequests';
import { PaymentStatus, PaymentTargetType } from '@/generated/graphql/graphql';
import { fallbackT } from '@/i18n/fallback';
import { graphqlRequest } from '@/services/graphql.client';
import { renderWithProviders } from '@/utils/test-utils';
import type { CheckoutPayment, PodShopReturn } from '@/utils/product-orders';

jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
jest.mock('@/components/public-page/publicPageRequests', () => ({ shareBase64File: jest.fn() }));

const mockRequest = graphqlRequest as jest.Mock;
const mockShare = shareBase64File as jest.Mock;

const payment = (over: Partial<CheckoutPayment> = {}): CheckoutPayment => ({
  id: 'pay-1',
  payment_id: 'PAY-100',
  razorpay_payment_id: 'pay_rzp',
  gateway: 'RAZORPAY',
  status: PaymentStatus.Success,
  target_type: PaymentTargetType.Product,
  total: 450,
  coins_redeemed: 0,
  coupon_discount: 0,
  currency_symbol: '₹',
  invoice_no: 'INV-1',
  paid_at: '2026-07-20T10:00:00.000Z',
  ...over,
});

const noRefund = { status: 'NONE', amount: 0, coins: 0, refunded_at: null };
const shipment = { id: 'o1', order_no: 'ord_1', refund: noRefund };
const onRetry = jest.fn();

const renderSummary = (over: Partial<Parameters<typeof CheckoutPaymentSummary>[0]> = {}) =>
  renderWithProviders(
    <CheckoutPaymentSummary
      orders={[shipment]}
      returns={[]}
      payment={payment()}
      loading={false}
      failed={false}
      onRetry={onRetry}
      withInvoice
      {...over}
    />,
  );

const download = async () => {
  await act(async () => {
    fireEvent.press(screen.getByTestId('checkout-invoice-pay-1'));
  });
};

beforeEach(() => {
  mockRequest.mockReset().mockResolvedValue({ paymentInvoicePdfBase64: 'QUJD' });
  mockShare.mockReset().mockResolvedValue(true);
  onRetry.mockReset();
});

describe('CheckoutPaymentSummary', () => {
  it('lists what was paid, how and under which references', () => {
    renderSummary();
    expect(screen.getByTestId('checkout-amount')).toHaveTextContent('₹450');
    expect(screen.getByTestId('checkout-date')).toHaveTextContent(/2026/);
    expect(screen.getByTestId('checkout-method')).toHaveTextContent('Online (Razorpay)');
    expect(screen.getByTestId('checkout-reference')).toHaveTextContent('PAY-100');
    expect(screen.getByTestId('checkout-gateway-reference')).toHaveTextContent('pay_rzp');
    expect(screen.queryByTestId('checkout-coins')).toBeNull();
    expect(screen.queryByTestId('checkout-refunds')).toBeNull();
  });

  it('shows coins, coupon, an unnamed gateway and what the total also covered', () => {
    renderSummary({
      payment: payment({
        gateway: 'OTHERPAY',
        status: PaymentStatus.Refunded,
        target_type: PaymentTargetType.Pod,
        coins_redeemed: 20,
        coupon_discount: 30,
        razorpay_payment_id: null,
        paid_at: null,
      }),
    });
    expect(screen.getByTestId('checkout-method')).toHaveTextContent('OTHERPAY');
    expect(screen.getByTestId('checkout-coins')).toHaveTextContent('20');
    expect(screen.getByTestId('checkout-coupon')).toHaveTextContent('₹30');
    expect(screen.queryByTestId('checkout-date')).toBeNull();
    expect(screen.getByText('This payment also covered your pod booking.')).toBeOnTheScreen();
    expect(screen.getByText('This payment was refunded.')).toBeOnTheScreen();
  });

  it('lists the refunds recorded on the shipments and their returns', () => {
    const refund = { status: 'PENDING', amount: 200, coins: 15, refunded_at: null };
    renderSummary({
      orders: [{ ...shipment, refund }],
      returns: [
        { id: 'r1', order_id: 'o1', return_no: 'RET-1', refund } as unknown as PodShopReturn,
      ],
    });
    expect(screen.getByTestId('checkout-refunds')).toBeOnTheScreen();
    expect(screen.getAllByText(/Order #ord_1: /)).toHaveLength(2);
    expect(screen.getAllByText(/Return RET-1: /)).toHaveLength(2);
  });

  it('says it is loading until the payment arrives', () => {
    renderSummary({ payment: undefined, loading: true });
    expect(screen.getByTestId('checkout-payment-loading')).toBeOnTheScreen();
    expect(screen.queryByTestId('checkout-amount')).toBeNull();
    expect(screen.queryByTestId('checkout-invoice-pay-1')).toBeNull();
  });

  it('offers a retry when the payment could not be read', () => {
    renderSummary({ payment: null, failed: true });
    expect(screen.getByText('We could not load the payment details.')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('checkout-payment-retry'));
    expect(onRetry).toHaveBeenCalled();
  });

  it.each([
    ['the screen offers it elsewhere', { withInvoice: false }],
    ['the payment has no invoice', { payment: payment({ invoice_no: null }) }],
    ['there is no order to name it after', { orders: [] }],
  ])('offers no invoice when %s', (_why, over) => {
    renderSummary(over);
    expect(screen.queryByTestId('checkout-invoice-pay-1')).toBeNull();
  });

  it('hands the invoice to the share sheet under the order’s number', async () => {
    renderSummary();
    await download();
    expect(mockRequest).toHaveBeenCalledWith(expect.anything(), { id: 'pay-1' }, { auth: true });
    expect(mockShare).toHaveBeenCalledWith('QUJD', 'invoice-ord_1.pdf', 'application/pdf');
    expect(screen.queryByTestId('checkout-invoice-error')).toBeNull();
  });

  it('says when there is no share sheet to hand the invoice to', async () => {
    mockShare.mockResolvedValue(false);
    renderSummary();
    await download();
    expect(screen.getByTestId('checkout-invoice-error')).toHaveTextContent(
      fallbackT('mweb.orderDetail.noShareSheet'),
    );
  });

  it.each([
    [
      'fails',
      () => mockRequest.mockRejectedValue(new Error('Invoice not ready')),
      'Invoice not ready',
    ],
    [
      'comes back empty',
      () => mockRequest.mockResolvedValue({ paymentInvoicePdfBase64: '' }),
      fallbackT('mweb.orderDetail.downloadFailed'),
    ],
  ])('says why when the invoice %s', async (_why, arrange, message) => {
    arrange();
    renderSummary();
    await download();
    expect(screen.getByTestId('checkout-invoice-error')).toHaveTextContent(message);
    expect(mockShare).not.toHaveBeenCalled();
  });
});
