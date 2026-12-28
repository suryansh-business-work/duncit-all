// Refunding a booking whose pod has already paid its partners: Finance is told
// which payouts went out, and one record links them to the refund.
jest.mock('@services/email/email.service', () => ({ sendEmail: jest.fn().mockResolvedValue(undefined) }));

import { Types } from 'mongoose';
import { PaymentReleaseModel } from '@modules/finance/finance/paymentRelease.model';
import { logs } from '@observability/log';
import { PaymentModel } from '../../payment.model';
import { paymentResolvers } from '../../payment.resolver';
import { PaymentReversalModel } from '../../payment.reversal.model';
import { recordPaymentReversal } from '../../payment.reversal';
import { paymentService } from '../../payment.service';

const { PaymentDetail } = paymentResolvers;
let seq = 0;
const pay = (pod_id: Types.ObjectId | null) =>
  PaymentModel.create({
    payment_id: `pay-rev-${++seq}`,
    user_name: 'Asha',
    user_email: 'asha@x.com',
    invoice_no: pod_id ? `INV-${seq}` : undefined,
    pod_id,
    subtotal: 100,
    total: 100,
    currency_symbol: '₹',
    status: 'SUCCESS',
    gateway: 'DUMMY',
  } as never);

const release = (pod_id: Types.ObjectId, over: Record<string, unknown>) =>
  PaymentReleaseModel.collection.insertOne({ release_id: `REL-${++seq}`, pod_id, kind: 'HOST_PAYMENT', status: 'APPROVED', amount_requested: 70, ...over } as never);

let warn: jest.SpyInstance;
beforeAll(() => PaymentReversalModel.init());
beforeEach(() => {
  warn = jest.spyOn(logs.server, 'warn').mockImplementation(() => undefined as never);
});
afterEach(() => warn.mockRestore());

const detail = async (id: unknown) => {
  const payment = await PaymentModel.findById(id).orFail();
  const parent = { payment: { id: String(payment._id), pod_id: payment.pod_id ? String(payment.pod_id) : null } };
  return { payouts: await PaymentDetail.released_payouts(parent), reversal: await PaymentDetail.reversal(parent) };
};

describe('refunding after payouts', () => {
  it('names the released payouts, oldest first, then links them to the refund', async () => {
    const pod = new Types.ObjectId();
    const at = new Date('2026-12-02T10:00:00Z');
    await release(pod, { release_id: 'REL-HOST', approved_amount: 60, reviewed_at: at });
    await release(pod, { release_id: 'REL-VENUE', kind: 'VENUE_BILLING' });
    await release(pod, { release_id: 'REL-WAIT', status: 'PENDING', host_user_id: new Types.ObjectId() });
    const payment = await pay(pod);
    const payouts = [
      { release_id: 'REL-VENUE', kind: 'VENUE_BILLING', amount: 70, released_at: null },
      { release_id: 'REL-HOST', kind: 'HOST_PAYMENT', amount: 60, released_at: at.toISOString() },
    ];
    expect(await detail(payment._id)).toEqual({ payouts, reversal: null });

    const actor = String(new Types.ObjectId());
    await paymentService.refund(String(payment._id), 'Host did not come', actor);

    expect((await detail(payment._id)).reversal).toMatchObject({ amount: 100, reason: 'Host did not come', payouts });
    expect(await PaymentReversalModel.findOne({ payment_doc_id: payment._id })).toMatchObject({ payment_id: payment.payment_id, invoice_no: payment.invoice_no });
    expect(warn).toHaveBeenCalledWith('payment', 'refund', expect.objectContaining({ release_ids: ['REL-VENUE', 'REL-HOST'] }));
  });

  it('keeps one record per payment, and warns about nothing when nothing was paid out', async () => {
    const payment = await pay(null);
    await recordPaymentReversal(payment, { amount: 100 });
    await recordPaymentReversal(payment, { amount: 5, reason: 'again' });
    expect(await PaymentReversalModel.find({ payment_doc_id: payment._id })).toMatchObject([{ amount: 100, reason: null, reversed_by: null, payouts: [] }]);
    expect(warn).not.toHaveBeenCalled();
    expect((await detail(payment._id)).payouts).toEqual([]);
  });

  it('lets the refund stand when the record cannot be written', async () => {
    const error = jest.spyOn(logs.server, 'error').mockImplementation(() => undefined as never);
    const write = jest.spyOn(PaymentReversalModel, 'updateOne').mockImplementationOnce(() => {
      throw new Error('db down');
    });
    const payment = await pay(null);
    await expect(paymentService.refund(String(payment._id), 'x', undefined)).resolves.toMatchObject({ status: 'REFUNDED' });
    expect(error).toHaveBeenCalledWith('payment', 'refund', expect.anything());
    write.mockRestore();
    error.mockRestore();
  });
});
