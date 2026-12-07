/**
 * openCaseForFinalizeFailure → Finance Slack alert. What matters: when captured
 * money has no booking and a case is actually opened, Finance is told with that
 * case, the payment and the finalizer's error; nothing is announced when no case
 * opens (a non-Razorpay payment) or the payment no longer needs a refund, and a
 * failure inside never escapes into the payment flow.
 */
const announceBookingFailed = jest.fn();
const paymentFindById = jest.fn();
const caseExists = jest.fn();
const caseFindOneAndUpdate = jest.fn();
const recordPaymentEvent = jest.fn();

jest.mock('@modules/finance/finance/finance.slack', () => ({
  announceBookingFailed: (a: unknown) => announceBookingFailed(a),
}));
jest.mock('@observability/log', () => ({ logs: { server: { warn: jest.fn(), error: jest.fn(), info: jest.fn() } } }));
jest.mock('@modules/finance/payment/payment.model', () => ({ PaymentModel: { findById: (id: string) => paymentFindById(id) } }));
jest.mock('@modules/pods/pod/pod.model', () => ({ PodModel: { findById: jest.fn() } }));
jest.mock('../../failedPaymentCase.model', () => ({
  FailedPaymentCaseModel: {
    exists: (...a: unknown[]) => caseExists(...a),
    findOneAndUpdate: (...a: unknown[]) => caseFindOneAndUpdate(...a),
  },
}));
jest.mock('../../paymentEvent.service', () => ({
  attachEventsToCase: async () => undefined,
  recordPaymentEvent: (a: unknown) => recordPaymentEvent(a),
}));
jest.mock('../../failedPayment.ticket', () => ({ resolveCaseTicket: jest.fn(), ticketText: {} }));

import { openCaseForFinalizeFailure } from '../../failedPaymentCase.service';

const payment = (over: Record<string, unknown> = {}) => ({
  _id: 'pay-doc-1',
  payment_id: 'PAY-9',
  gateway: 'RAZORPAY',
  target_type: 'PRODUCT',
  needs_refund: true,
  total: 799,
  user_name: 'Kiran',
  metadata: { razorpay_payment_id: 'pay_rzp_9' },
  ...over,
});

beforeEach(() => {
  jest.clearAllMocks();
  caseExists.mockResolvedValue({ _id: 'case-1' });
  caseFindOneAndUpdate.mockReturnValue(Promise.resolve({ _id: 'case-1' }));
  recordPaymentEvent.mockResolvedValue(true);
});

describe('openCaseForFinalizeFailure Slack alert', () => {
  it('announces the opened case with the payment and the finalizer error', async () => {
    paymentFindById.mockResolvedValue(payment());
    await openCaseForFinalizeFailure('pay-doc-1', 'Pod is full');
    expect(announceBookingFailed).toHaveBeenCalledWith({
      caseId: 'case-1',
      paymentId: 'PAY-9',
      amount: 799,
      name: 'Kiran',
      error: 'Pod is full',
    });
  });

  it('records the event but announces nothing when no case could be opened', async () => {
    paymentFindById.mockResolvedValue(payment({ gateway: 'CASH' }));
    await openCaseForFinalizeFailure('pay-doc-1', 'Pod is full');
    expect(recordPaymentEvent).toHaveBeenCalledWith(expect.objectContaining({ type: 'FINALIZE_FAILED', caseId: undefined }));
    expect(announceBookingFailed).not.toHaveBeenCalled();
  });

  it('announces nothing for a payment that no longer needs a refund', async () => {
    paymentFindById.mockResolvedValue(payment({ needs_refund: false }));
    await openCaseForFinalizeFailure('pay-doc-1', 'x');
    expect(caseFindOneAndUpdate).not.toHaveBeenCalled();
    expect(announceBookingFailed).not.toHaveBeenCalled();
  });

  it('swallows a failure without announcing', async () => {
    paymentFindById.mockResolvedValue(payment());
    recordPaymentEvent.mockRejectedValue(new Error('db down'));
    await expect(openCaseForFinalizeFailure('pay-doc-1', 'x')).resolves.toBeUndefined();
    expect(announceBookingFailed).not.toHaveBeenCalled();
  });
});
