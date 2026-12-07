/**
 * processGatewayRefund (send failure) → Finance Slack alert. What matters: a
 * refund whose retries are used up (RECONCILIATION_REQUIRED) is announced to
 * Finance as stuck with the saved record; a refund that will still be retried,
 * a rental refund (its own desk alert covers it) and a failure write that lost
 * the race announce nothing.
 */
const announceRefundStuck = jest.fn();
const refundFindOneAndUpdate = jest.fn();
const listRazorpayRefunds = jest.fn();

jest.mock('@modules/finance/finance/finance.slack', () => ({
  announceRefundStuck: (r: unknown) => announceRefundStuck(r),
}));
jest.mock('../../payment.gatewayRefund.model', () => ({
  PaymentGatewayRefundModel: {
    findOneAndUpdate: (...a: unknown[]) => refundFindOneAndUpdate(...a),
    findById: jest.fn(),
  },
}));
jest.mock('../../payment.model', () => ({ PaymentModel: { updateOne: async () => ({}) } }));
jest.mock('../../razorpay.gateway', () => ({
  listRazorpayRefunds: (...a: unknown[]) => listRazorpayRefunds(...a),
  createRazorpayRefund: jest.fn(),
}));
jest.mock('@modules/finance/failedPayment/paymentEvent.service', () => ({ recordPaymentEvent: async () => undefined }));
jest.mock('@modules/venues/venueRental/rentalRefund.service', () => ({ syncRentalRefund: async () => undefined }));
jest.mock('@utils/clusterJob', () => ({ startClusterJob: jest.fn() }));

import { GATEWAY_REFUND_MAX_ATTEMPTS, processGatewayRefund } from '../../payment.gatewayRefund';

const claimed = (over: Record<string, unknown> = {}) => ({
  _id: 'gr1',
  payment_doc_id: 'pay-doc-1',
  payment_id: 'pay_1',
  razorpay_payment_id: 'pay_rzp_1',
  razorpay_account: null,
  amount_paise: 50000,
  source: 'POD_CANCEL',
  status: 'SENDING',
  attempts: GATEWAY_REFUND_MAX_ATTEMPTS,
  ...over,
});

/** First write claims the record; the second is failSend's status write. */
function sendFailsWith(claim: Record<string, unknown>, written: Record<string, unknown> | null) {
  refundFindOneAndUpdate.mockResolvedValueOnce(claim).mockResolvedValueOnce(written);
  listRazorpayRefunds.mockRejectedValue(new Error('Razorpay down'));
}

beforeEach(() => jest.clearAllMocks());

describe('processGatewayRefund failure → Slack', () => {
  it('announces a refund whose retries are used up', async () => {
    const stuck = claimed({ status: 'RECONCILIATION_REQUIRED', last_error: 'Razorpay down' });
    sendFailsWith(claimed(), stuck);
    await expect(processGatewayRefund('gr1')).resolves.toBe(stuck);
    expect(refundFindOneAndUpdate.mock.calls[1][1]).toEqual({
      $set: expect.objectContaining({ status: 'RECONCILIATION_REQUIRED', last_error: 'Razorpay down', next_attempt_at: null }),
    });
    expect(announceRefundStuck).toHaveBeenCalledWith(stuck);
  });

  it('does not announce a refund that will be retried', async () => {
    const retry = claimed({ attempts: 1, status: 'FAILED' });
    sendFailsWith(claimed({ attempts: 1 }), retry);
    await processGatewayRefund('gr1');
    expect(announceRefundStuck).not.toHaveBeenCalled();
  });

  it('does not announce a stuck rental refund, which has its own desk alert', async () => {
    sendFailsWith(claimed({ source: 'RENTAL' }), claimed({ source: 'RENTAL', status: 'RECONCILIATION_REQUIRED' }));
    await processGatewayRefund('gr1');
    expect(announceRefundStuck).not.toHaveBeenCalled();
  });

  it('does not announce when another worker already moved the record', async () => {
    sendFailsWith(claimed(), null);
    await expect(processGatewayRefund('gr1')).resolves.toBeNull();
    expect(announceRefundStuck).not.toHaveBeenCalled();
  });
});
