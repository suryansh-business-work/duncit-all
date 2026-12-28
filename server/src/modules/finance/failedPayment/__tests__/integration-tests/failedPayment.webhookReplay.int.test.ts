jest.mock('@services/notify/staffAlert', () => ({ alertStaff: jest.fn().mockResolvedValue(undefined) }));
jest.mock('../../failedPayment.webhookEvents', () => {
  const actual = jest.requireActual('../../failedPayment.webhookEvents');
  return { ...actual, applyRazorpayEvent: jest.fn(actual.applyRazorpayEvent) };
});
jest.mock('@utils/clusterJob', () => ({ startClusterJob: jest.fn() }));

import { Types } from 'mongoose';
import { alertStaff } from '@services/notify/staffAlert';
import { startClusterJob } from '@utils/clusterJob';
import { PaymentGatewayRefundModel } from '@modules/finance/payment/payment.gatewayRefund.model';
import { applyRazorpayEvent, summarize } from '../../failedPayment.webhookEvents';
import { applyDelivery, MAX_REPLAYS, startRazorpayWebhookReplay, sweepFailedDeliveries } from '../../failedPayment.webhookReplay';
import { RazorpayWebhookEventModel } from '../../razorpayWebhookEvent.model';

const apply = applyRazorpayEvent as jest.Mock;
const HOUR = 3600_000;

/** A `refund.processed` delivery kept an hour ago that nothing has applied yet. */
async function keptDelivery(over: Record<string, unknown> = {}) {
  const refund = await PaymentGatewayRefundModel.create({
    idempotency_key: `k:${new Types.ObjectId()}`,
    payment_doc_id: new Types.ObjectId(),
    payment_id: 'PAY-1',
    source: 'BACKOUT',
    amount_paise: 5000,
    razorpay_payment_id: 'pay_1',
    status: 'PROCESSING',
  });
  const body = {
    event: 'refund.processed',
    payload: {
      payment: { entity: { id: 'pay_1', order_id: 'order_1', status: 'captured', amount: 9000, email: 'buyer@example.com' } },
      refund: { entity: { id: 'rfnd_1', payment_id: 'pay_1', amount: 5000, receipt: `dr_${String(refund._id)}_1`, status: 'processed' } },
    },
  };
  const delivery = await RazorpayWebhookEventModel.create({
    event_id: `evt_${new Types.ObjectId()}`,
    event: body.event,
    summary: summarize(body),
    received_at: new Date(Date.now() - HOUR),
    error: 'db down',
    ...over,
  });
  return { refundId: refund._id, eventId: delivery.event_id };
}
const deliveryOf = (eventId: string) => RazorpayWebhookEventModel.findOne({ event_id: eventId }).lean().orFail();

it('never throws, even when what went wrong cannot be saved either', async () => {
  const { eventId } = await keptDelivery({ error: '' });
  apply.mockRejectedValueOnce(new Error('db down'));
  const save = jest.spyOn(RazorpayWebhookEventModel, 'updateOne').mockReturnValueOnce(Promise.reject(new Error('still down')) as never);

  expect(await applyDelivery({ event: 'refund.processed' }, eventId)).toBe(false);
  save.mockRestore();
  expect(await deliveryOf(eventId)).toMatchObject({ processed_at: null, error: '' });
});

describe('sweepFailedDeliveries', () => {
  it('applies a delivery that failed, from what was kept of it, and only once', async () => {
    const { refundId, eventId } = await keptDelivery();

    expect(await sweepFailedDeliveries()).toBe(1);

    expect(await PaymentGatewayRefundModel.findById(refundId)).toMatchObject({ status: 'SUCCEEDED', razorpay_refund_id: 'rfnd_1' });
    expect(await deliveryOf(eventId)).toMatchObject({ outcome: 'APPLIED', error: '', replays: 1, processed_at: expect.any(Date) });
    expect(await sweepFailedDeliveries()).toBe(0);
  });

  it('leaves alone a delivery that is still on its first run, or is done', async () => {
    await keptDelivery({ received_at: new Date() });
    await keptDelivery({ processed_at: new Date() });
    expect(await sweepFailedDeliveries()).toBe(0);
    expect(apply).not.toHaveBeenCalled();
  });

  it('tells Finance once when it never goes through, and carries on with the others', async () => {
    const stuck = await keptDelivery({ replays: MAX_REPLAYS - 1, received_at: new Date(Date.now() - 2 * HOUR) });
    const fine = await keptDelivery();
    apply.mockRejectedValueOnce('db still down');

    expect(await sweepFailedDeliveries()).toBe(1);

    expect(await deliveryOf(stuck.eventId)).toMatchObject({ processed_at: null, error: 'db still down', replays: MAX_REPLAYS });
    expect((await deliveryOf(fine.eventId)).outcome).toBe('APPLIED');
    expect(alertStaff).toHaveBeenCalledTimes(1);
    expect(alertStaff).toHaveBeenCalledWith(
      expect.objectContaining({ desk: 'FINANCE', lines: expect.arrayContaining(['Razorpay payment: pay_1', 'Razorpay refund: rfnd_1']) })
    );
    expect(await sweepFailedDeliveries()).toBe(0);
    expect(alertStaff).toHaveBeenCalledTimes(1);
  });

  it('says so without ids when the delivery named none, and only after the last try', async () => {
    const early = await keptDelivery({ summary: {} });
    apply.mockRejectedValueOnce(new Error('db down'));
    expect(await sweepFailedDeliveries()).toBe(0);
    expect(alertStaff).not.toHaveBeenCalled();

    await RazorpayWebhookEventModel.updateOne({ event_id: early.eventId }, { $set: { replays: MAX_REPLAYS - 1 } });
    apply.mockRejectedValueOnce(new Error('db down'));
    await sweepFailedDeliveries();
    expect(alertStaff).toHaveBeenCalledWith(expect.objectContaining({ lines: expect.arrayContaining(['Razorpay payment: -', 'Razorpay refund: -']) }));
  });
});

describe('startRazorpayWebhookReplay', () => {
  it('runs the sweep as one cluster-wide job', async () => {
    startRazorpayWebhookReplay();
    const { eventId } = await keptDelivery();
    const job = (startClusterJob as jest.Mock).mock.calls[0][0];
    expect(job.component).toBe('razorpay-webhook-replay');
    expect(await job.run()).toBe(1);
    expect((await deliveryOf(eventId)).processed_at).toBeInstanceOf(Date);
  });
});
