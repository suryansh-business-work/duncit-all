/**
 * Money going back on a counter bill, against the in-memory database: a
 * cashier asks, a manager approves (their PIN on a register), cash comes out
 * of the open drawer at once, and UPI goes back through the venue's own
 * Razorpay — PROCESSED only when Razorpay says so, never sent twice, and
 * never more than was paid by that method. Razorpay is the only seam replaced.
 */
jest.mock('@modules/finance/payment/razorpay.qrCode');
jest.mock('@modules/finance/payment/razorpay.gateway');

import { Types } from 'mongoose';
import * as gateway from '@modules/finance/payment/razorpay.gateway';
import * as qrCode from '@modules/finance/payment/razorpay.qrCode';
import { refusal, setVenueSmartFlags } from '@modules/venues/venueDevice/__tests__/smartTestKit';
import { logs } from '@observability/log';
import { VenuePosEventModel } from '../../venuePosEvent.model';
import { VenuePosOrderModel } from '../../venuePosOrder.model';
import { sweepVenuePos } from '../../venuePosPayment.sweep';
import { settleUpiRefund } from '../../venuePosRefund.settle';
import { VenueRegisterModel } from '../../venueRegister.model';
import { Mutation, counter, initPosModels, makePosVenue, makeTill, managerApproval, op, payCash, ringUp, type PosVenue, type Till } from '../posTestKit';

const qr = jest.mocked(qrCode);
const rzp = jest.mocked(gateway);

beforeAll(initPosModels);
beforeEach(async () => {
  await setVenueSmartFlags(true);
  qr.createRazorpayUpiQr.mockImplementation(async (args) => ({ id: `qr_${op()}`, status: 'active', image_url: 'https://rzp.io/qr.png', payment_amount: args.amountPaise, close_by: 0, close_reason: '' }));
  rzp.listRazorpayRefunds.mockResolvedValue([]);
  rzp.createRazorpayRefund.mockImplementation(async (args) => ({ id: 'rfnd_1', status: 'processed', amount: args.amountPaise, receipt: args.receipt }));
});
afterEach(() => jest.restoreAllMocks());

async function dbOrder(orderId: string) {
  const order = await VenuePosOrderModel.findById(orderId);
  if (!order) throw new Error('order is missing');
  return order;
}

const events = (type: string) => VenuePosEventModel.countDocuments({ type });

/** The worked example paid: ₹300 by UPI (captured as pay_ok) and ₹260 in cash. */
async function paidBill(venue: PosVenue, till: Till) {
  const order = await ringUp(venue, till);
  const started = await Mutation.startVenuePosUpiPayment({}, { input: { order_id: order.id, client_op_id: op('upi'), amount_paise: 30000 }, deviceSession: till.session }, counter());
  qr.fetchRazorpayQrPayments.mockResolvedValueOnce([{ id: 'pay_ok', status: 'captured', amount: 30000 }]);
  await Mutation.checkVenuePosUpiPayment({}, { input: { order_id: order.id, payment_id: started.payment?.id ?? '' }, deviceSession: till.session }, counter());
  const cash = await payCash(till, order.id, 26000);
  expect(cash.order.status).toBe('PAID');
  return { order: cash.order, upiId: started.payment?.id ?? '', cashId: cash.payment?.id ?? '' };
}

async function setup(options: { managerApproval?: boolean } = {}) {
  const venue = await makePosVenue();
  const till = await makeTill(venue, options);
  return { venue, till, ...(await paidBill(venue, till)) };
}

const request = (till: Till, orderId: string, input: Record<string, unknown>, opId = op('refund')) =>
  Mutation.requestVenuePosRefund({}, { input: { order_id: orderId, client_op_id: opId, reason: 'Cold coffee', ...input }, deviceSession: till.session }, counter());

const approve = (till: Till, orderId: string, refundId: string, approval?: unknown) =>
  Mutation.approveVenuePosRefund({}, { input: { order_id: orderId, refund_id: refundId, approval }, deviceSession: till.session }, counter());

const approveAsOwner = (venue: PosVenue, orderId: string, refundId: string) =>
  Mutation.approveVenuePosRefund({}, { input: { order_id: orderId, refund_id: refundId } }, venue.owner);

const reject = (till: Till, orderId: string, refundId: string, reason?: string) =>
  Mutation.rejectVenuePosRefund({}, { input: { order_id: orderId, refund_id: refundId, reason }, deviceSession: till.session }, counter());

const lastRefundId = (order: { refunds: { id: string }[] }) => order.refunds[order.refunds.length - 1].id;

describe('asking for a refund', () => {
  it('holds a cash refund back as PENDING, once however often it is sent, audited', async () => {
    const { till, order } = await setup();
    const opId = op('ask');
    const asked = await request(till, order.id, { method: 'CASH_DRAWER', amount_paise: 10000 }, opId);
    expect(asked.refunds).toEqual([expect.objectContaining({ method: 'CASH_DRAWER', amount_paise: 10000, status: 'PENDING', reason: 'Cold coffee', payment_id: null, requested_by: 'Counter phone' })]);
    expect(asked).toMatchObject({ refund_requested_paise: 10000, refunded_paise: 0, status: 'PAID' });
    const again = await request(till, order.id, { method: 'CASH_DRAWER', amount_paise: 10000 }, opId);
    expect(again.refunds).toHaveLength(1);
    expect(await events('REFUND_REQUESTED')).toBe(1);
  });

  it('never lets more cash go back than was paid in cash, counting refunds asked for', async () => {
    const { till, order } = await setup();
    expect(await refusal(() => request(till, order.id, { method: 'CASH_DRAWER', amount_paise: 26001 }))).toMatchObject({ code: 'POS_REFUND_EXCEEDS', message: 'That is more cash than was paid on this bill' });
    const first = await request(till, order.id, { method: 'CASH_DRAWER', amount_paise: 20000 });
    expect((await refusal(() => request(till, order.id, { method: 'CASH_DRAWER', amount_paise: 7000 }))).code).toBe('POS_REFUND_EXCEEDS');
    const rejected = await reject(till, order.id, lastRefundId(first), 'Coffee was fine');
    expect(rejected.refunds[0]).toMatchObject({ status: 'REJECTED', reject_reason: 'Coffee was fine', decided_by: 'Counter phone' });
    expect((await request(till, order.id, { method: 'CASH_DRAWER', amount_paise: 7000 })).refunds[1].status).toBe('PENDING');
  });

  it('takes a UPI refund on one UPI payment that can carry it, never past it', async () => {
    const { till, order, upiId, cashId } = await setup();
    expect(await refusal(() => request(till, order.id, { method: 'ORIGINAL_UPI', amount_paise: 30001 }))).toMatchObject({
      code: 'POS_REFUND_EXCEEDS',
      message: 'No single UPI payment on this bill can take that refund: split it',
    });
    expect(await refusal(() => request(till, order.id, { method: 'ORIGINAL_UPI', amount_paise: 100, payment_id: cashId }))).toMatchObject({
      code: 'POS_REFUND_EXCEEDS',
      message: 'That is more than can go back on this UPI payment',
    });
    expect((await request(till, order.id, { method: 'ORIGINAL_UPI', amount_paise: 10000, payment_id: upiId })).refunds[0].payment_id).toBe(upiId);
    expect((await request(till, order.id, { method: 'ORIGINAL_UPI', amount_paise: 20000 })).refunds[1].payment_id).toBe(upiId);
    expect((await refusal(() => request(till, order.id, { method: 'ORIGINAL_UPI', amount_paise: 1, payment_id: upiId }))).code).toBe('POS_REFUND_EXCEEDS');
  });

  it('checks the items a refund is for against the bill', async () => {
    const { till, order } = await setup();
    const coffee = order.lines[0].id;
    expect((await refusal(() => request(till, order.id, { method: 'CASH_DRAWER', amount_paise: 100, allocation: [{ line_id: new Types.ObjectId().toHexString(), qty: 1 }] }))).fields).toEqual({
      'allocation.0': 'Choose items and quantities from this bill',
    });
    expect((await refusal(() => request(till, order.id, { method: 'CASH_DRAWER', amount_paise: 100, allocation: [{ line_id: coffee, qty: 1 }, { line_id: coffee, qty: 3 }] }))).fields).toEqual({
      'allocation.1': 'Choose items and quantities from this bill',
    });
    const asked = await request(till, order.id, { method: 'CASH_DRAWER', amount_paise: 21000, allocation: [{ line_id: coffee, qty: 1 }] });
    expect(asked.refunds[0].allocation).toEqual([{ line_id: coffee, qty: 1 }]);
  });

  it('refuses a refund on a void bill', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue);
    const order = await ringUp(venue, till);
    await Mutation.voidVenuePosOrder({}, { input: { order_id: order.id, client_op_id: op(), reason: 'Walked out' } }, venue.owner);
    expect(await refusal(() => request(till, order.id, { method: 'CASH_DRAWER', amount_paise: 100 }))).toMatchObject({ code: 'POS_ORDER_CLOSED', message: 'Nothing was paid on a void bill' });
  });
});

describe('approving a cash refund', () => {
  it('needs a manager’s PIN on the register, then pays it out of the open drawer at once', async () => {
    const { till, order } = await setup();
    const refundId = lastRefundId(await request(till, order.id, { method: 'CASH_DRAWER', amount_paise: 10000 }));
    expect((await refusal(() => approve(till, order.id, refundId))).code).toBe('POS_APPROVAL_REQUIRED');
    expect((await refusal(() => approve(till, order.id, refundId, managerApproval(till, '9999')))).code).toBe('POS_PIN_INVALID');
    const approved = await approve(till, order.id, refundId, managerApproval(till));
    expect(approved.refunds[0]).toMatchObject({ status: 'PROCESSED', decided_by: 'Meera (manager)', approved_by_staff_id: till.managerId, processed_at: expect.any(String) });
    expect(approved).toMatchObject({ refunded_paise: 10000, refund_requested_paise: 0 });
    expect((await dbOrder(order.id)).refunds[0].shift_id?.toHexString()).toBe(till.shiftId);
    expect(await VenuePosEventModel.findOne({ type: 'REFUND_PROCESSED' }).lean()).toMatchObject({
      shift_id: new Types.ObjectId(till.shiftId),
      actor: { approved_by_staff_id: till.managerId },
      data: { amount_paise: 10000, method: 'CASH_DRAWER', approved_by: 'Meera (manager)' },
    });
    // Approving again changes nothing; a decided refund can no longer be turned down.
    expect((await approve(till, order.id, refundId, managerApproval(till))).version).toBe(approved.version);
    expect(await events('REFUND_PROCESSED')).toBe(1);
    expect(await refusal(() => reject(till, order.id, refundId))).toMatchObject({ code: 'POS_CONFLICT', message: 'This refund has already been decided' });
    expect(rzp.createRazorpayRefund).not.toHaveBeenCalled();
  });

  it('approves once when two approvals land together', async () => {
    const { venue, till, order } = await setup();
    const refundId = lastRefundId(await request(till, order.id, { method: 'CASH_DRAWER', amount_paise: 10000 }));
    await Promise.all([approveAsOwner(venue, order.id, refundId), approveAsOwner(venue, order.id, refundId)]);
    expect((await dbOrder(order.id)).refunds[0].status).toBe('PROCESSED');
    expect(await events('REFUND_PROCESSED')).toBe(1);
  });

  it('refuses a cash refund on a register with no open drawer', async () => {
    const { till, order } = await setup({ managerApproval: false });
    const refundId = lastRefundId(await request(till, order.id, { method: 'CASH_DRAWER', amount_paise: 10000 }));
    await Mutation.closeVenueShift({}, { input: { shift_id: till.shiftId, counted_cash_paise: 226000 }, deviceSession: till.session }, counter());
    expect((await refusal(() => approve(till, order.id, refundId))).code).toBe('POS_SHIFT_REQUIRED');
    expect((await dbOrder(order.id)).refunds[0].status).toBe('PENDING');
  });

  it('leaves a refund another screen turned down while this approval was on its way', async () => {
    const { till, order } = await setup({ managerApproval: false });
    const refundId = lastRefundId(await request(till, order.id, { method: 'ORIGINAL_UPI', amount_paise: 10000 }));
    const findById = VenueRegisterModel.findById.bind(VenueRegisterModel);
    jest.spyOn(VenueRegisterModel, 'findById').mockImplementationOnce(((id: Types.ObjectId) =>
      findById(id).then(async (register) => {
        await VenuePosOrderModel.updateOne({ _id: new Types.ObjectId(order.id) }, { $set: { 'refunds.0.status': 'REJECTED' } });
        return register;
      })) as never);
    const answered = await approve(till, order.id, refundId);
    expect(answered.refunds[0].status).toBe('REJECTED');
    expect(await events('REFUND_APPROVED')).toBe(0);
    expect(rzp.createRazorpayRefund).not.toHaveBeenCalled();
  });
});

describe('approving a UPI refund', () => {
  it('sends it back on the payment it came in on and marks it PROCESSED only when Razorpay says so', async () => {
    const { venue, till, order, upiId } = await setup();
    const refundId = lastRefundId(await request(till, order.id, { method: 'ORIGINAL_UPI', amount_paise: 10000 }));
    const approved = await approveAsOwner(venue, order.id, refundId);
    expect(approved.refunds[0]).toMatchObject({ status: 'PROCESSED', payment_id: upiId, decided_by: expect.any(String), approved_by_staff_id: null });
    expect(rzp.listRazorpayRefunds).toHaveBeenCalledWith('pay_ok', { keyId: 'rzp_test_venue', keySecret: 'venue-secret' });
    expect(rzp.createRazorpayRefund).toHaveBeenCalledWith({
      paymentId: 'pay_ok',
      amountPaise: 10000,
      receipt: `pos_${refundId}`,
      notes: { kind: 'venue_pos', order_no: '#001', refund_id: refundId },
      account: { keyId: 'rzp_test_venue', keySecret: 'venue-secret' },
    });
    const stored = (await dbOrder(order.id)).refunds[0];
    expect(stored.razorpay_refund_id).toBe('rfnd_1');
    expect(stored.shift_id?.toHexString()).toBe(till.shiftId);
    expect(await events('REFUND_APPROVED')).toBe(1);
    expect(await events('REFUND_PROCESSED')).toBe(1);
  });

  it('keeps a refund Razorpay has pending as PROCESSING, and the sweep finishes it without sending it again', async () => {
    const { venue, till, order } = await setup();
    const refundId = lastRefundId(await request(till, order.id, { method: 'ORIGINAL_UPI', amount_paise: 10000 }));
    rzp.createRazorpayRefund.mockResolvedValueOnce({ id: 'rfnd_wait', status: 'pending', amount: 10000, receipt: `pos_${refundId}` });
    const approved = await approveAsOwner(venue, order.id, refundId);
    expect(approved.refunds[0].status).toBe('PROCESSING');
    expect((await dbOrder(order.id)).refunds[0].razorpay_refund_id).toBe('rfnd_wait');
    expect(approved).toMatchObject({ refund_requested_paise: 10000, refunded_paise: 0 });

    rzp.listRazorpayRefunds.mockResolvedValue([{ id: 'rfnd_other', status: 'processed', amount: 500, receipt: 'pos_someone_else' }, { id: 'rfnd_wait', status: 'processed', amount: 10000, receipt: `pos_${refundId}` }]);
    await sweepVenuePos();
    const swept = (await dbOrder(order.id)).refunds[0];
    expect(swept.status).toBe('PROCESSED');
    expect(swept.processed_at).toBeInstanceOf(Date);
    expect(rzp.createRazorpayRefund).toHaveBeenCalledTimes(1);
  });

  it('nudges a refund still PROCESSING when it is approved again', async () => {
    const { venue, till, order } = await setup();
    const refundId = lastRefundId(await request(till, order.id, { method: 'ORIGINAL_UPI', amount_paise: 10000 }));
    rzp.createRazorpayRefund.mockResolvedValueOnce({ id: 'rfnd_wait', status: 'pending', amount: 10000, receipt: `pos_${refundId}` });
    await approveAsOwner(venue, order.id, refundId);
    rzp.listRazorpayRefunds.mockResolvedValue([{ id: 'rfnd_wait', status: 'processed', amount: 10000, receipt: `pos_${refundId}` }]);
    expect((await approveAsOwner(venue, order.id, refundId)).refunds[0].status).toBe('PROCESSED');
    expect(await events('REFUND_APPROVED')).toBe(1);
  });

  it('marks a refund Razorpay failed as FAILED, freeing the money to be refunded again', async () => {
    const { venue, till, order, upiId } = await setup();
    const refundId = lastRefundId(await request(till, order.id, { method: 'ORIGINAL_UPI', amount_paise: 30000 }));
    rzp.createRazorpayRefund.mockResolvedValueOnce({ id: 'rfnd_bad', status: 'failed', amount: 30000, receipt: `pos_${refundId}` });
    const approved = await approveAsOwner(venue, order.id, refundId);
    expect(approved.refunds[0].status).toBe('FAILED');
    expect(await events('REFUND_FAILED')).toBe(1);
    expect((await request(till, order.id, { method: 'ORIGINAL_UPI', amount_paise: 30000, payment_id: upiId })).refunds[1].status).toBe('PENDING');
  });

  it('stays PROCESSING when Razorpay does not answer, logs it, and still answers the approval', async () => {
    const { venue, till, order } = await setup();
    const refundId = lastRefundId(await request(till, order.id, { method: 'ORIGINAL_UPI', amount_paise: 10000 }));
    const warn = jest.spyOn(logs.server, 'warn').mockImplementation(() => undefined);
    rzp.listRazorpayRefunds.mockRejectedValueOnce(new Error('Razorpay timed out'));
    const approved = await approveAsOwner(venue, order.id, refundId);
    expect(approved.refunds[0].status).toBe('PROCESSING');
    expect(warn).toHaveBeenCalledWith('venue-pos', 'refundNotSent', expect.objectContaining({ orderNo: '#001', refundId }));
    expect(rzp.createRazorpayRefund).not.toHaveBeenCalled();
  });

  it('finds a refund already sent by its receipt instead of sending it twice', async () => {
    const { venue, till, order } = await setup();
    const refundId = lastRefundId(await request(till, order.id, { method: 'ORIGINAL_UPI', amount_paise: 10000 }));
    rzp.listRazorpayRefunds.mockResolvedValue([{ id: 'rfnd_sent', status: 'processed', amount: 10000, receipt: `pos_${refundId}` }]);
    expect((await approveAsOwner(venue, order.id, refundId)).refunds[0].status).toBe('PROCESSED');
    expect(rzp.createRazorpayRefund).not.toHaveBeenCalled();
    expect((await dbOrder(order.id)).refunds[0].razorpay_refund_id).toBe('rfnd_sent');
  });

  it('notes no shift when none is open on the bill’s register', async () => {
    const { venue, till, order } = await setup();
    const refundId = lastRefundId(await request(till, order.id, { method: 'ORIGINAL_UPI', amount_paise: 10000 }));
    await Mutation.closeVenueShift({}, { input: { shift_id: till.shiftId, counted_cash_paise: 226000 }, deviceSession: till.session }, counter());
    await approveAsOwner(venue, order.id, refundId);
    const stored = (await dbOrder(order.id)).refunds[0];
    expect(stored.status).toBe('PROCESSED');
    expect(stored.shift_id).toBeNull();
  });

  it('leaves a refund whose payment cannot be found at Razorpay PROCESSING, and logs it', async () => {
    const { venue, till, order } = await setup();
    const refundId = lastRefundId(await request(till, order.id, { method: 'ORIGINAL_UPI', amount_paise: 10000 }));
    await VenuePosOrderModel.updateOne({ _id: new Types.ObjectId(order.id) }, { $set: { 'payments.0.razorpay_payment_id': '' } });
    const warn = jest.spyOn(logs.server, 'warn').mockImplementation(() => undefined);
    expect((await approveAsOwner(venue, order.id, refundId)).refunds[0].status).toBe('PROCESSING');
    expect(warn).toHaveBeenCalledWith('venue-pos', 'refundWithoutPayment', { orderNo: '#001', refundId });
    expect(rzp.listRazorpayRefunds).not.toHaveBeenCalled();
  });
});

describe('settling a UPI refund directly', () => {
  it('leaves a bill alone for a refund it does not hold, one not PROCESSING, or a cash one', async () => {
    const { till, order } = await setup({ managerApproval: false });
    const cash = await approve(till, order.id, lastRefundId(await request(till, order.id, { method: 'CASH_DRAWER', amount_paise: 100 })));
    const stored = await dbOrder(order.id);
    expect(await settleUpiRefund(stored, new Types.ObjectId(), null)).toBe(stored);
    expect(await settleUpiRefund(stored, new Types.ObjectId(cash.refunds[0].id), null)).toBe(stored);
    await VenuePosOrderModel.updateOne({ _id: stored._id }, { $set: { 'refunds.0.status': 'PROCESSING' } });
    const processing = await dbOrder(order.id);
    expect(await settleUpiRefund(processing, processing.refunds[0]._id, null)).toBe(processing);
    expect(rzp.listRazorpayRefunds).not.toHaveBeenCalled();
  });

  it('keeps a decision another screen wrote first', async () => {
    const { venue, till, order } = await setup();
    const refundId = lastRefundId(await request(till, order.id, { method: 'ORIGINAL_UPI', amount_paise: 10000 }));
    rzp.createRazorpayRefund.mockResolvedValueOnce({ id: 'rfnd_wait', status: 'pending', amount: 10000, receipt: `pos_${refundId}` });
    await approveAsOwner(venue, order.id, refundId);
    const stale = await dbOrder(order.id);
    await VenuePosOrderModel.updateOne({ _id: stale._id }, { $set: { 'refunds.0.status': 'FAILED' } });
    rzp.listRazorpayRefunds.mockResolvedValue([{ id: 'rfnd_wait', status: 'processed', amount: 10000, receipt: `pos_${refundId}` }]);
    expect(await settleUpiRefund(stale, stale.refunds[0]._id, null)).toBe(stale);
    expect((await dbOrder(order.id)).refunds[0].status).toBe('FAILED');
    expect(await events('REFUND_PROCESSED')).toBe(0);
  });
});

describe('turning a refund down', () => {
  it('needs no approval, frees the amount, and a repeat changes nothing', async () => {
    const { till, order } = await setup();
    const refundId = lastRefundId(await request(till, order.id, { method: 'ORIGINAL_UPI', amount_paise: 30000 }));
    const rejected = await reject(till, order.id, refundId);
    expect(rejected.refunds[0]).toMatchObject({ status: 'REJECTED', reject_reason: null });
    expect((await reject(till, order.id, refundId)).version).toBe(rejected.version);
    expect(await events('REFUND_REJECTED')).toBe(1);
    expect((await request(till, order.id, { method: 'ORIGINAL_UPI', amount_paise: 30000 })).refunds[1].status).toBe('PENDING');
  });

  it('refuses a refund the bill does not hold', async () => {
    const { till, order } = await setup();
    expect((await refusal(() => reject(till, order.id, new Types.ObjectId().toHexString()))).code).toBe('NOT_FOUND');
    expect((await refusal(() => approve(till, order.id, new Types.ObjectId().toHexString()))).code).toBe('NOT_FOUND');
  });
});
