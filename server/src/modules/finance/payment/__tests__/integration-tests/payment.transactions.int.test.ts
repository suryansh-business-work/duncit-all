const gateway = {
  createRazorpayRefund: jest.fn(),
  listRazorpayRefunds: jest.fn(),
  fetchRazorpayPayment: jest.fn(),
  fetchRazorpayOrderPayments: jest.fn(),
};
jest.mock('../../razorpay.gateway', () => ({
  ...jest.requireActual('../../razorpay.gateway'),
  createRazorpayRefund: (...a: unknown[]) => gateway.createRazorpayRefund(...a),
  listRazorpayRefunds: (...a: unknown[]) => gateway.listRazorpayRefunds(...a),
  fetchRazorpayPayment: (...a: unknown[]) => gateway.fetchRazorpayPayment(...a),
  fetchRazorpayOrderPayments: (...a: unknown[]) => gateway.fetchRazorpayOrderPayments(...a),
  verifyRazorpaySignature: async () => true,
}));
jest.mock('@services/email/email.service', () => ({ sendEmail: jest.fn().mockResolvedValue(undefined) }));
jest.mock('@modules/platform/whatsapp/whatsapp.service', () => ({ whatsappService: { send: jest.fn().mockResolvedValue(undefined) } }));
jest.mock('@services/notify/notify.service', () => {
  const mocked = {
    notifyEvent: jest.fn(),
  };
  // The fire-and-forget door sends the same event, so one mock records both.
  return { ...mocked, notifyLater: mocked.notifyEvent };
});
jest.mock('@services/notify/staffAlert', () => ({ alertStaff: jest.fn().mockResolvedValue(undefined) }));
jest.mock('@modules/finance/finance/finance.slack', () => ({ announceRefundStuck: jest.fn() }));

import { Types } from 'mongoose';
import { useReplicaSet } from '@test/replica-set';
import { sendEmail } from '@services/email/email.service';
import { announceRefundStuck } from '@modules/finance/finance/finance.slack';
import { FailedPaymentCaseModel } from '@modules/finance/failedPayment/failedPaymentCase.model';
import { initiateFailedPaymentRefund } from '@modules/finance/failedPayment/failedPayment.refund';
import { completeRefund } from '@modules/finance/failedPayment/failedPayment.refundOutcome';
import { SYSTEM_ACTOR } from '@modules/finance/failedPayment/failedPayment.types';
import { paymentFinalizer } from '../../payment.finalize';
import { applyRazorpayRefund, GATEWAY_REFUND_MAX_ATTEMPTS, queueGatewayRefund, runGatewayRefundSweep } from '../../payment.gatewayRefund';
import { PaymentGatewayRefundModel } from '../../payment.gatewayRefund.model';
import { PaymentModel } from '../../payment.model';
import { recordPaymentRefund } from '../../payment.refundRecord';
import { paymentService, verifyRazorpayAndSettle } from '../../payment.service';

/** Payments and their refunds, on a database that really has transactions — as production does. */
useReplicaSet();

let seq = 0;
const seedPayment = (over: Record<string, unknown> = {}) => {
  seq += 1;
  return PaymentModel.create({
    payment_id: `PAY-TX-${seq}`,
    user_id: new Types.ObjectId(),
    user_name: 'Asha',
    user_email: 'asha@x.com',
    subtotal: 500,
    total: 500,
    target_type: 'OTHER',
    description: 'Top-up',
    gateway: 'RAZORPAY',
    gateway_ref: `order_${seq}`,
    metadata: { razorpay_order_id: `order_${seq}` },
    ...over,
  });
};
const paid = (over: Record<string, unknown> = {}) =>
  seedPayment({ status: 'SUCCESS', finalize_state: 'COMPLETE', metadata: { razorpay_payment_id: 'pay_booked', razorpay_order_id: 'order_x' }, ...over });
const reload = (id: unknown) => PaymentModel.findById(id).lean().orFail();
const capture = (id: string, order: string) => ({
  id,
  status: 'captured',
  amount: 50000,
  amount_refunded: 0,
  order_id: order,
  references: [],
  error_code: '',
  error_description: '',
});
const seedCase = (payment: { _id: unknown; payment_id: string; gateway_ref?: string | null }, over: Record<string, unknown> = {}) =>
  FailedPaymentCaseModel.create({ payment_doc_id: payment._id, payment_id: payment.payment_id, razorpay_order_id: payment.gateway_ref, ...over });

beforeEach(() => {
  gateway.listRazorpayRefunds.mockResolvedValue([]);
  gateway.createRazorpayRefund.mockImplementation(async ({ amountPaise, receipt }) => ({
    id: `rfnd_${receipt}`,
    status: 'processed',
    amount: amountPaise,
    receipt,
  }));
});
afterEach(() => jest.restoreAllMocks());

describe('a payment is booked or refunded, never both', () => {
  it('does not book a payment whose refund has started', async () => {
    const payment = await seedPayment({ metadata: { failed_payment_refund_case: 'case1' } });

    await expect(paymentFinalizer.finalizePayment(String(payment._id), 'Razorpay')).rejects.toMatchObject({
      extensions: { code: 'REFUND_UNDER_WAY' },
    });
    // Nothing failed and nothing more is owed: its refund has its own case.
    expect(await reload(payment._id)).toMatchObject({ status: 'PENDING', needs_refund: false, finalize_state: 'NOT_STARTED' });
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it('does not book a payment that was already refunded', async () => {
    const payment = await seedPayment({ status: 'REFUNDED' });
    await expect(paymentFinalizer.finalizePayment(String(payment._id), 'Razorpay')).rejects.toThrow('being refunded');
    expect((await reload(payment._id)).status).toBe('REFUNDED');
  });

  it('keeps the refund mark that landed while a verify was asking Razorpay', async () => {
    const payment = await seedPayment();
    const order = String(payment.gateway_ref);
    gateway.fetchRazorpayPayment.mockImplementation(async () => {
      await PaymentModel.updateOne({ _id: payment._id }, { $set: { 'metadata.failed_payment_refund_case': 'case2' } });
      return capture('pay_v', order);
    });

    await expect(
      verifyRazorpayAndSettle(payment, { razorpay_order_id: order, razorpay_payment_id: 'pay_v', razorpay_signature: 's' }, 'test')
    ).rejects.toMatchObject({ extensions: { code: 'REFUND_UNDER_WAY' } });

    const row = await reload(payment._id);
    expect(row.status).toBe('PENDING');
    expect(row.gateway_ref).toBe('pay_v');
    expect(row.metadata).toMatchObject({ failed_payment_refund_case: 'case2', razorpay_payment_id: 'pay_v', razorpay_order_id: order });
  });

  it('does not refund a payment that was booked while the refund was being checked', async () => {
    const payment = await seedPayment();
    const kase = await seedCase(payment);
    gateway.fetchRazorpayOrderPayments.mockResolvedValue([capture('pay_b', String(payment.gateway_ref))]);
    gateway.fetchRazorpayPayment.mockResolvedValue(capture('pay_b', String(payment.gateway_ref)));
    gateway.listRazorpayRefunds.mockImplementationOnce(async () => {
      await paymentFinalizer.finalizePayment(String(payment._id), 'Razorpay');
      return [];
    });

    await expect(initiateFailedPaymentRefund(String(kase._id), 'req-1', SYSTEM_ACTOR)).rejects.toThrow('has just been booked');

    expect(gateway.createRazorpayRefund).not.toHaveBeenCalled();
    expect((await reload(payment._id)).status).toBe('SUCCESS');
    expect((await FailedPaymentCaseModel.findById(kase._id))?.refund.status).toBe('');
  });
});

describe('Finance refunds a payment', () => {
  it('marks nothing when the refund cannot be queued, so pressing Refund again works', async () => {
    const payment = await paid();
    jest.spyOn(PaymentGatewayRefundModel, 'findOneAndUpdate').mockRejectedValueOnce(new Error('db down') as never);

    await expect(paymentService.refund(String(payment._id), 'Venue closed')).rejects.toThrow('db down');
    expect((await reload(payment._id)).status).toBe('SUCCESS');

    expect(await paymentService.refund(String(payment._id), 'Venue closed')).toMatchObject({ status: 'REFUNDED', refund_status: 'SUCCEEDED' });
    expect(gateway.createRazorpayRefund).toHaveBeenCalledTimes(1);
  });

  it('sends back only what a rented item on the same payment has not returned already', async () => {
    const payment = await paid();
    const rental = { payment_doc_id: payment._id, payment_id: payment.payment_id, source: 'RENTAL', amount_paise: 12050 };
    await PaymentGatewayRefundModel.create([
      { ...rental, idempotency_key: `r1:${seq}`, status: 'SUCCEEDED' },
      { ...rental, idempotency_key: `r2:${seq}`, status: 'NOT_APPLICABLE' },
    ]);

    await paymentService.refund(String(payment._id), 'Pod moved');

    expect(gateway.createRazorpayRefund).toHaveBeenCalledWith(expect.objectContaining({ amountPaise: 37950 }));
  });
});

describe('the running refunded total', () => {
  it('counts two refunds recorded at the same moment', async () => {
    const payment = await paid();
    await Promise.all([
      recordPaymentRefund(payment, 100.1, 'First', 'FINANCE', 'rfnd_a'),
      recordPaymentRefund(payment, 200.2, '$total', 'FINANCE', 'rfnd_b'),
    ]);

    const row = await reload(payment._id);
    expect(row.metadata.refunded_amount).toBe(300.3);
    expect([...row.metadata.razorpay_refund_ids].sort((a, b) => a.localeCompare(b))).toEqual(['rfnd_a', 'rfnd_b']);
    expect(['First', '$total']).toContain(row.metadata.refund_reason);
    expect(row.status).toBe('SUCCESS');
  });

  it('ends the payment once everything went back, and keeps a refund id once', async () => {
    const payment = await paid({ needs_refund: true });
    await recordPaymentRefund(payment, 200, 'Part', 'FINANCE', 'rfnd_a');
    await recordPaymentRefund(payment, 300, 'Rest', 'FINANCE', 'rfnd_a');
    await recordPaymentRefund(payment, 0, 'Nothing', 'FINANCE');

    const row = await reload(payment._id);
    expect(row).toMatchObject({ status: 'REFUNDED', needs_refund: false });
    expect(row.metadata).toMatchObject({ refunded_amount: 500, razorpay_refund_ids: ['rfnd_a'], refund_reason: 'Rest' });
  });
});

describe('a failed payment refund that Razorpay finished', () => {
  const refund = { status: 'PENDING', razorpay_payment_id: 'pay_f', razorpay_refund_id: 'rfnd_f', amount_paise: 50000 };

  it('is completed again when saving it failed the first time', async () => {
    const payment = await seedPayment({ needs_refund: true });
    const kase = await seedCase(payment, { refund });
    jest.spyOn(PaymentModel, 'updateOne').mockRejectedValueOnce(new Error('db down') as never);

    await expect(completeRefund(String(kase._id), 'rfnd_f', 'WEBHOOK')).rejects.toThrow('db down');
    expect((await FailedPaymentCaseModel.findById(kase._id))?.refund.status).toBe('PENDING');

    await completeRefund(String(kase._id), 'rfnd_f', 'SYSTEM');
    await completeRefund(String(kase._id), 'rfnd_f', 'SYSTEM');
    const row = await reload(payment._id);
    expect(row).toMatchObject({ status: 'REFUNDED', needs_refund: false });
    expect(row.metadata.refunded_amount).toBe(500);
    expect((await FailedPaymentCaseModel.findById(kase._id))?.refund).toMatchObject({ status: 'PROCESSED', finance_recorded: true });
  });

  it('leaves the booking alone when the refunded money was a second capture', async () => {
    const payment = await paid();
    const kase = await seedCase(payment, { refund: { ...refund, razorpay_payment_id: 'pay_twice' } });

    await completeRefund(String(kase._id), 'rfnd_f', 'WEBHOOK');

    const row = await reload(payment._id);
    expect(row.status).toBe('SUCCESS');
    expect(row.metadata.refunded_amount).toBeUndefined();
    expect(row.metadata.razorpay_refund_ids).toEqual(['rfnd_f']);
  });

  it('still closes a case whose payment row is gone', async () => {
    const kase = await seedCase({ _id: new Types.ObjectId(), payment_id: 'PAY-GONE' }, { refund });
    expect((await completeRefund(String(kase._id), 'rfnd_f', 'WEBHOOK'))?.refund.status).toBe('PROCESSED');
  });
});

describe('one refund queued from two places at once', () => {
  const lostRace = () =>
    jest.spyOn(PaymentGatewayRefundModel, 'findOneAndUpdate').mockRejectedValueOnce(Object.assign(new Error('E11000 duplicate key'), { code: 11000 }) as never);
  const queue = (payment: Awaited<ReturnType<typeof paid>>, key: string) =>
    queueGatewayRefund({ payment, amount: 100, key, source: 'FINANCE_REFUND', reason: 'Twice', initiatedBy: 'FINANCE' });

  it('reads the record the other one made', async () => {
    const payment = await paid();
    const first = await queue(payment, `race:${seq}`);
    lostRace();
    expect(String((await queue(payment, `race:${seq}`))?._id)).toBe(String(first?._id));
  });

  it('answers nothing when that record is gone again', async () => {
    const payment = await paid();
    lostRace();
    expect(await queue(payment, `gone:${seq}`)).toBeNull();
    expect((await reload(payment._id)).metadata.refund_gateway_status).toBeUndefined();
  });
});

describe('a refund Razorpay fails after the last retry', () => {
  it('is left as it is when somebody settled it a moment before', async () => {
    const payment = await paid();
    const last = await PaymentGatewayRefundModel.create({
      payment_doc_id: payment._id,
      payment_id: payment.payment_id,
      source: 'FINANCE_REFUND',
      amount_paise: 100,
      razorpay_payment_id: 'pay_m',
      idempotency_key: `moment:${seq}`,
      status: 'PROCESSING',
      attempts: GATEWAY_REFUND_MAX_ATTEMPTS,
    });
    const update = PaymentGatewayRefundModel.findOneAndUpdate.bind(PaymentGatewayRefundModel);
    jest
      .spyOn(PaymentGatewayRefundModel, 'findOneAndUpdate')
      .mockImplementationOnce(update as never)
      .mockImplementationOnce(((...args: Parameters<typeof update>) =>
        PaymentGatewayRefundModel.updateOne({ _id: last._id }, { $set: { status: 'SUCCEEDED' } }).then(() => update(...args))) as never);

    await applyRazorpayRefund(last._id, { id: 'rfnd_m', status: 'failed', amount: 100, receipt: '' }, 'WEBHOOK');

    expect((await PaymentGatewayRefundModel.findById(last._id))?.status).toBe('SUCCEEDED');
  });

  it('is handed to Finance instead of waiting in silence', async () => {
    const payment = await paid();
    const row = { payment_doc_id: payment._id, payment_id: payment.payment_id, source: 'FINANCE_REFUND', amount_paise: 100, razorpay_payment_id: 'pay_l' };
    const last = await PaymentGatewayRefundModel.create({ ...row, idempotency_key: `last:${seq}`, status: 'PROCESSING', attempts: GATEWAY_REFUND_MAX_ATTEMPTS });
    const early = await PaymentGatewayRefundModel.create({ ...row, idempotency_key: `early:${seq}`, status: 'PROCESSING', attempts: 1 });
    const failed = { id: 'rfnd_l', status: 'failed', amount: 100, receipt: '' };

    expect((await applyRazorpayRefund(last._id, failed, 'WEBHOOK'))?.status).toBe('RECONCILIATION_REQUIRED');
    expect((await applyRazorpayRefund(early._id, failed, 'WEBHOOK'))?.status).toBe('FAILED');

    expect(announceRefundStuck).toHaveBeenCalledTimes(1);
    expect((await reload(payment._id)).metadata.refund_gateway_status).toBe('FAILED');
    expect(await runGatewayRefundSweep()).toBe(1);
  });
});
