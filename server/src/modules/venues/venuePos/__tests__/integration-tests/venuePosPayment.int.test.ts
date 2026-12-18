/**
 * Taking money on a counter bill, against the in-memory database: a UPI QR on
 * the venue's OWN Razorpay account (confirmed only on a capture of exactly the
 * QR's amount), cash with the change worked out here, a card recorded with its
 * slip, the bill turning PAID exactly once, and the sweep finishing what a
 * till started. Razorpay's QR API is the only seam replaced.
 */
jest.mock('@modules/finance/payment/razorpay.qrCode');
jest.mock('@modules/finance/payment/razorpay.gateway');
jest.mock('@utils/clusterJob', () => ({ startClusterJob: jest.fn() }));

import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import * as qrCode from '@modules/finance/payment/razorpay.qrCode';
import { PartnerIntegrationModel } from '@modules/venues/ecommBrand/partnerIntegration.model';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { pairDevice, refusal, setVenueSmartFlags } from '@modules/venues/venueDevice/__tests__/smartTestKit';
import { logs } from '@observability/log';
import { startClusterJob } from '@utils/clusterJob';
import { VenuePosEventModel } from '../../venuePosEvent.model';
import { VenuePosOrderModel } from '../../venuePosOrder.model';
import { confirmPayment, failPayment, reconcileUpiPayment } from '../../venuePosPayment.settle';
import { startVenuePosSweep, sweepVenuePos } from '../../venuePosPayment.sweep';
import { VenueRegisterModel } from '../../venueRegister.model';
import { Mutation, counter, initPosModels, makePosVenue, makeTill, managerApproval, op, payCash, ringUp, type PosVenue, type Till } from '../posTestKit';

const qr = jest.mocked(qrCode);
const clusterJob = jest.mocked(startClusterJob);

let qrSeq = 0;
const qrOf = (amount: number, over: Partial<qrCode.RazorpayQrCode> = {}): qrCode.RazorpayQrCode => {
  qrSeq += 1;
  return { id: `qr_${qrSeq}`, status: 'active', image_url: `https://rzp.io/qr/${qrSeq}.png`, payment_amount: amount, close_by: Math.floor(Date.now() / 1000) + 900, close_reason: '', ...over };
};

beforeAll(initPosModels);
beforeEach(async () => {
  await setVenueSmartFlags(true);
  qr.createRazorpayUpiQr.mockImplementation(async (args) => qrOf(args.amountPaise));
  qr.fetchRazorpayQrPayments.mockResolvedValue([]);
  qr.fetchRazorpayQr.mockResolvedValue(qrOf(0));
});
afterEach(() => jest.restoreAllMocks());

const startUpi = (till: Till, orderId: string, amount: number, opId = op('upi')) =>
  Mutation.startVenuePosUpiPayment({}, { input: { order_id: orderId, client_op_id: opId, amount_paise: amount }, deviceSession: till.session }, counter());

const checkUpi = (till: Till, orderId: string, paymentId: string) =>
  Mutation.checkVenuePosUpiPayment({}, { input: { order_id: orderId, payment_id: paymentId }, deviceSession: till.session }, counter());

/** Let the next check ask Razorpay again, as if a few seconds had passed. */
const ageChecks = (orderId: string) =>
  VenuePosOrderModel.updateOne({ _id: new Types.ObjectId(orderId) }, { $set: { 'payments.$[].checked_at': new Date(Date.now() - 60_000) } });

const events = (type: string) => VenuePosEventModel.countDocuments({ type });
async function dbOrder(orderId: string) {
  const order = await VenuePosOrderModel.findById(orderId);
  if (!order) throw new Error('order is missing');
  return order;
}

async function discounted(venue: PosVenue, till: Till) {
  const order = await ringUp(venue, till);
  return Mutation.applyVenuePosDiscount(
    {},
    { input: { order_id: order.id, client_op_id: op('disc'), kind: 'AMOUNT', value: 6000, reason: 'Regular guest', approval: managerApproval(till) }, deviceSession: till.session },
    counter()
  );
}

describe('the worked example', () => {
  it('takes ₹300 by UPI and ₹200 cash on a ₹500 bill, gives ₹100 change, and pays the bill exactly once', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue);
    const order = await discounted(venue, till);
    expect(order.total_paise).toBe(50000);

    const started = await startUpi(till, order.id, 30000);
    expect(started.payment).toMatchObject({ method: 'UPI', amount_paise: 30000, status: 'PENDING', shift_id: till.shiftId, qr_image_url: expect.stringMatching(/^https:\/\/rzp\.io\/qr\//), qr_close_by: expect.any(String) });
    expect(started.order).toMatchObject({ pending_paise: 30000, due_paise: 20000, status: 'OPEN' });
    const call = qr.createRazorpayUpiQr.mock.calls[0][0];
    expect(call).toMatchObject({ amountPaise: 30000, name: 'Brew Lab', description: 'Bill #001', account: { keyId: 'rzp_test_venue', keySecret: 'venue-secret' } });
    expect(call.notes).toEqual({ kind: 'venue_pos', order_no: '#001', payment_id: started.payment?.id });
    expect(call.closeBy.getTime() - Date.now()).toBeGreaterThan(14 * 60_000);
    const paymentId = started.payment?.id ?? '';

    // A capture of another amount is not this QR's money: left for a person.
    const warn = jest.spyOn(logs.server, 'warn').mockImplementation(() => undefined);
    qr.fetchRazorpayQrPayments.mockResolvedValue([{ id: 'pay_short', status: 'captured', amount: 29900 }]);
    expect((await checkUpi(till, order.id, paymentId)).payment).toMatchObject({ status: 'PENDING', razorpay_payment_id: null });
    expect(warn).toHaveBeenCalledWith('venue-pos', 'upiAmountMismatch', expect.objectContaining({ orderNo: '#001', paymentId }));

    await ageChecks(order.id);
    qr.fetchRazorpayQrPayments.mockResolvedValue([{ id: 'pay_ok', status: 'captured', amount: 30000 }]);
    const confirmed = await checkUpi(till, order.id, paymentId);
    expect(confirmed.payment).toMatchObject({ status: 'CONFIRMED', razorpay_payment_id: 'pay_ok', qr_image_url: null, confirmed_at: expect.any(String) });
    expect(confirmed.order).toMatchObject({ status: 'OPEN', paid_paise: 30000, due_paise: 20000 });

    const cash = await payCash(till, order.id, 20000, 30000);
    expect(cash.payment).toMatchObject({ method: 'CASH', amount_paise: 20000, tendered_paise: 30000, change_paise: 10000, status: 'CONFIRMED', recorded_by: 'Counter phone' });
    expect(cash.order).toMatchObject({ status: 'PAID', paid_paise: 50000, due_paise: 0, paid_at: expect.any(String) });
    expect((await dbOrder(order.id)).paid_shift_id?.toHexString()).toBe(till.shiftId);

    expect(await events('ORDER_PAID')).toBe(1);
    expect(await events('PAYMENT_CONFIRMED')).toBe(2);
    expect(await events('PAYMENT_STARTED')).toBe(1);
    expect((await refusal(() => payCash(till, order.id, 100))).code).toBe('POS_ORDER_CLOSED');
  });
});

describe('a share for some of the items', () => {
  const payItems = (till: Till, orderId: string, amount: number, lineIds: string[]) =>
    Mutation.recordVenuePosCashPayment({}, { input: { order_id: orderId, client_op_id: op('cash'), amount_paise: amount, tendered_paise: amount, line_ids: lineIds }, deviceSession: till.session }, counter());

  it('remembers what each payment was for, refuses an item twice, and frees the items of a QR that failed', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue);
    const order = await ringUp(venue, till);
    const [coffee, croissant] = order.lines.map((line) => line.id);

    const first = await payItems(till, order.id, 14000, [croissant, croissant]);
    expect(first.payment).toMatchObject({ amount_paise: 14000, line_ids: [croissant] });
    expect(first.order.payments.map((each) => each.line_ids)).toEqual([[croissant]]);
    expect(await refusal(() => payItems(till, order.id, 14000, [croissant]))).toMatchObject({ code: 'BAD_USER_INPUT', fields: { line_ids: 'One of these items is already in another payment' } });

    const started = await Mutation.startVenuePosUpiPayment({}, { input: { order_id: order.id, client_op_id: op('upi'), amount_paise: 42000, line_ids: [coffee] }, deviceSession: till.session }, counter());
    expect(started.payment).toMatchObject({ status: 'PENDING', line_ids: [coffee] });
    const waiting = await dbOrder(order.id);
    await failPayment(waiting, new Types.ObjectId(started.payment?.id), 'The QR closed', null);
    const card = await Mutation.recordVenuePosCardPayment({}, { input: { order_id: order.id, client_op_id: op('card'), amount_paise: 42000, card_reference: '004512', line_ids: [coffee] }, deviceSession: till.session }, counter());
    expect(card.payment).toMatchObject({ method: 'CARD', line_ids: [coffee] });
    expect(card.order.status).toBe('PAID');
  });

  it('refuses an item that is not on the bill, and takes a payment that names none as before', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue);
    const order = await ringUp(venue, till);
    const stranger = new Types.ObjectId().toHexString();
    expect(await refusal(() => payItems(till, order.id, 100, [stranger]))).toMatchObject({ code: 'BAD_USER_INPUT', fields: { line_ids: 'Choose items that are on this bill' } });
    expect((await payCash(till, order.id, 100)).payment).toMatchObject({ line_ids: [] });
  });
});

describe('cash and card', () => {
  it('refuses more than the bill still needs, counting a QR still open', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue);
    const order = await ringUp(venue, till);
    expect(await refusal(() => payCash(till, order.id, 56001))).toMatchObject({ code: 'POS_OVERPAYMENT', message: 'Only 56000 paise is still due on this bill' });
    await startUpi(till, order.id, 50000);
    expect(await refusal(() => payCash(till, order.id, 10000))).toMatchObject({ code: 'POS_OVERPAYMENT', message: 'Only 6000 paise is still due on this bill' });
  });

  it('refuses cash received below the amount, worked out on the server', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue);
    const order = await ringUp(venue, till);
    expect(await refusal(() => payCash(till, order.id, 20000, 10000))).toMatchObject({ code: 'BAD_USER_INPUT', fields: { tendered_paise: 'The cash received is less than the amount due' } });
    expect((await dbOrder(order.id)).payments).toHaveLength(0);
  });

  it('settles a bill discounted to nothing without money, once, and refuses ₹0 on a bill that costs something', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue);
    const free = await ringUp(venue, till, []);
    const settled = await payCash(till, free.id, 0);
    expect(settled.payment).toBeNull();
    expect(settled.order).toMatchObject({ status: 'PAID', total_paise: 0, payments: [] });
    expect((await refusal(() => payCash(till, free.id, 0))).code).toBe('POS_ORDER_CLOSED');
    const bill = await ringUp(venue, till);
    expect(await refusal(() => payCash(till, bill.id, 0))).toMatchObject({ code: 'BAD_USER_INPUT', fields: { amount_paise: 'Enter an amount' } });
  });

  it('records a card swiped on the venue’s own terminal with its slip reference, audited', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue);
    const order = await ringUp(venue, till);
    const input = { order_id: order.id, client_op_id: op('card'), amount_paise: 56000, card_reference: ' AUTH 4411 ' };
    const card = await Mutation.recordVenuePosCardPayment({}, { input, deviceSession: till.session }, counter());
    expect(card.payment).toMatchObject({ method: 'CARD', status: 'CONFIRMED', card_reference: 'AUTH 4411', amount_paise: 56000 });
    expect(card.order.status).toBe('PAID');
    const again = await Mutation.recordVenuePosCardPayment({}, { input, deviceSession: till.session }, counter());
    expect(again.payment?.id).toBe(card.payment?.id);
    expect(again.order.payments).toHaveLength(1);
    expect(await VenuePosEventModel.findOne({ type: 'PAYMENT_CONFIRMED' }).lean()).toMatchObject({ data: { method: 'CARD', amount_paise: 56000, order_no: '#001' } });
    expect(await events('ORDER_PAID')).toBe(1);
  });

  it('refuses a payment whose operation id already did something else on the bill', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue);
    const order = await ringUp(venue, till);
    const holdOp = op('hold');
    await Mutation.holdVenuePosOrder({}, { input: { order_id: order.id, client_op_id: holdOp }, deviceSession: till.session }, counter());
    const reused = { order_id: order.id, client_op_id: holdOp, amount_paise: 100, tendered_paise: 100 };
    expect(await refusal(() => Mutation.recordVenuePosCashPayment({}, { input: reused, deviceSession: till.session }, counter()))).toMatchObject({ code: 'NOT_FOUND', message: 'Payment not found' });
  });
});

describe('which till the money goes into', () => {
  it('puts a register’s money into its own shift, and the owner’s or manager’s into the bill’s', async () => {
    const venue = await makePosVenue();
    const first = await makeTill(venue);
    const second = await makeTill(venue);
    const order = await ringUp(venue, first);
    expect((await payCash(second, order.id, 100)).payment?.shift_id).toBe(second.shiftId);
    const owned = await Mutation.recordVenuePosCashPayment({}, { input: { order_id: order.id, client_op_id: op(), amount_paise: 100, tendered_paise: 100 } }, venue.owner);
    expect(owned.payment?.shift_id).toBe(first.shiftId);
    const manager = await pairDevice(venue, 'MANAGER');
    const managed = await Mutation.recordVenuePosCashPayment({}, { input: { order_id: order.id, client_op_id: op(), amount_paise: 100, tendered_paise: 100 }, deviceSession: manager.session }, counter());
    expect(managed.payment?.shift_id).toBe(first.shiftId);
  });

  it('refuses a REGISTER device that no longer runs a register', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue);
    const order = await ringUp(venue, till);
    await VenueRegisterModel.updateOne({ _id: new Types.ObjectId(till.registerId) }, { $set: { device_id: null } });
    expect(await refusal(() => payCash(till, order.id, 100))).toMatchObject({ code: 'POS_SHIFT_REQUIRED', message: 'This device is not set up as a register' });
  });
});

describe('starting a UPI payment', () => {
  it('refuses UPI without the venue’s Razorpay account, or with its keys gone, before anything is written', async () => {
    const bare = await makePosVenue({ razorpay: false });
    const bareTill = await makeTill(bare);
    const bareBill = await ringUp(bare, bareTill);
    expect(await refusal(() => startUpi(bareTill, bareBill.id, 100))).toMatchObject({ code: 'POS_PAYMENT_ACCOUNT_MISSING', message: 'Connect the venue’s Razorpay account to take UPI' });
    const venue = await makePosVenue();
    const till = await makeTill(venue);
    const order = await ringUp(venue, till);
    await PartnerIntegrationModel.updateOne({ _id: venue.integrationId }, { $set: { 'integrations.razorpay.key_secret': '' } });
    expect((await refusal(() => startUpi(till, order.id, 100))).code).toBe('FOOD_ORDERING_CLOSED');
    expect((await dbOrder(order.id)).payments).toHaveLength(0);
    expect(qr.createRazorpayUpiQr).not.toHaveBeenCalled();
  });

  it('answers a retried start with the same QR, never a second one', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue);
    const order = await ringUp(venue, till);
    const opId = op('upi');
    const first = await startUpi(till, order.id, 30000, opId);
    const again = await startUpi(till, order.id, 30000, opId);
    expect(again.payment).toEqual(first.payment);
    expect(qr.createRazorpayUpiQr).toHaveBeenCalledTimes(1);
  });

  it('fails the payment when Razorpay cannot make the QR, says so, and frees the amount', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue);
    const order = await ringUp(venue, till);
    qr.createRazorpayUpiQr.mockRejectedValueOnce(new GraphQLError('Razorpay QR code failed: HTTP 500', { extensions: { code: 'BAD_GATEWAY' } }));
    const opId = op('upi');
    expect(await refusal(() => startUpi(till, order.id, 30000, opId))).toMatchObject({ code: 'BAD_GATEWAY', message: 'Razorpay QR code failed: HTTP 500' });
    const stored = await dbOrder(order.id);
    expect(stored.payments.map((payment) => [payment.status, payment.failed_reason])).toEqual([['FAILED', 'Razorpay could not make the QR']]);
    expect(await events('PAYMENT_FAILED')).toBe(1);
    // The same tap again answers with the failed payment; a new tap starts afresh.
    expect((await startUpi(till, order.id, 30000, opId)).payment?.status).toBe('FAILED');
    expect(qr.createRazorpayUpiQr).toHaveBeenCalledTimes(1);
    expect((await payCash(till, order.id, 56000)).order.status).toBe('PAID');
  });

  it('names a venue without a name “Venue” on the QR', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue);
    await VenueModel.collection.updateOne({ _id: new Types.ObjectId(venue.venueId) }, { $set: { venue_name: '' } });
    await startUpi(till, (await ringUp(venue, till)).id, 100);
    expect(qr.createRazorpayUpiQr.mock.calls[0][0].name).toBe('Venue');
  });

  it('keeps the payment as decided elsewhere when it stopped waiting while the QR was being made', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue);
    const order = await ringUp(venue, till);
    qr.createRazorpayUpiQr.mockImplementationOnce(async (args) => {
      await VenuePosOrderModel.updateOne({ _id: new Types.ObjectId(order.id) }, { $set: { 'payments.0.status': 'FAILED' } });
      return qrOf(args.amountPaise);
    });
    const started = await startUpi(till, order.id, 100);
    expect(started.payment).toMatchObject({ status: 'FAILED', qr_image_url: null });
    expect((await dbOrder(order.id)).payments[0].razorpay_qr_id).toBe('');
  });
});

describe('checking a UPI payment', () => {
  async function waiting(amount = 30000) {
    const venue = await makePosVenue();
    const till = await makeTill(venue);
    const order = await ringUp(venue, till);
    const started = await startUpi(till, order.id, amount);
    return { venue, till, order, paymentId: started.payment?.id ?? '' };
  }

  it('asks Razorpay at most every few seconds per payment', async () => {
    const { till, order, paymentId } = await waiting();
    await checkUpi(till, order.id, paymentId);
    await checkUpi(till, order.id, paymentId);
    expect(qr.fetchRazorpayQrPayments).toHaveBeenCalledTimes(1);
    expect(qr.fetchRazorpayQrPayments).toHaveBeenCalledWith(expect.stringMatching(/^qr_/), { keyId: 'rzp_test_venue', keySecret: 'venue-secret' });
    await ageChecks(order.id);
    await checkUpi(till, order.id, paymentId);
    expect(qr.fetchRazorpayQrPayments).toHaveBeenCalledTimes(2);
  });

  it('waits on money Razorpay holds but has not taken, and on a QR still open', async () => {
    const { till, order, paymentId } = await waiting();
    qr.fetchRazorpayQrPayments.mockResolvedValueOnce([{ id: 'pay_a', status: 'authorized', amount: 30000 }]);
    expect((await checkUpi(till, order.id, paymentId)).payment?.status).toBe('PENDING');
    expect(qr.fetchRazorpayQr).not.toHaveBeenCalled();
    await ageChecks(order.id);
    expect((await checkUpi(till, order.id, paymentId)).payment?.status).toBe('PENDING');
    expect(qr.fetchRazorpayQr).toHaveBeenCalledTimes(1);
  });

  it('fails a payment whose QR closed unpaid', async () => {
    const { till, order, paymentId } = await waiting();
    qr.fetchRazorpayQr.mockResolvedValueOnce(qrOf(30000, { status: 'closed', close_reason: 'on_demand' }));
    const checked = await checkUpi(till, order.id, paymentId);
    expect(checked.payment).toMatchObject({ status: 'FAILED', failed_reason: 'The QR closed without a payment', qr_image_url: null });
    expect(checked.order.pending_paise).toBe(0);
  });

  it('refuses a payment that is not on the bill, and leaves cash alone', async () => {
    const { till, order } = await waiting(100);
    expect((await refusal(() => checkUpi(till, order.id, new Types.ObjectId().toHexString()))).code).toBe('NOT_FOUND');
    const cash = await payCash(till, order.id, 100);
    expect((await checkUpi(till, order.id, cash.payment?.id ?? '')).payment?.status).toBe('CONFIRMED');
    expect(qr.fetchRazorpayQrPayments).not.toHaveBeenCalled();
  });

  it('stamps a payment whose QR was never stored, without asking Razorpay', async () => {
    const { till, order, paymentId } = await waiting();
    await VenuePosOrderModel.updateOne({ _id: new Types.ObjectId(order.id) }, { $set: { 'payments.0.razorpay_qr_id': '' } });
    expect((await checkUpi(till, order.id, paymentId)).payment?.status).toBe('PENDING');
    expect(qr.fetchRazorpayQrPayments).not.toHaveBeenCalled();
    expect((await dbOrder(order.id)).payments[0].checked_at).toBeInstanceOf(Date);
  });

  it('confirms once when two tills and the sweep land on the same capture together', async () => {
    const { till, order, paymentId } = await waiting(56000);
    qr.fetchRazorpayQrPayments.mockResolvedValue([{ id: 'pay_full', status: 'captured', amount: 56000 }]);
    await Promise.all([checkUpi(till, order.id, paymentId), checkUpi(till, order.id, paymentId), sweepVenuePos(Date.now() + 5 * 60_000)]);
    const stored = await dbOrder(order.id);
    expect(stored.payments.map((payment) => [payment.status, payment.razorpay_payment_id])).toEqual([['CONFIRMED', 'pay_full']]);
    expect(stored.status).toBe('PAID');
    expect(await events('PAYMENT_CONFIRMED')).toBe(1);
    expect(await events('ORDER_PAID')).toBe(1);
  });

  it('confirms a capture on a bill closed by hand without paying the bill again', async () => {
    const { till, order, paymentId } = await waiting();
    await VenuePosOrderModel.updateOne({ _id: new Types.ObjectId(order.id) }, { $set: { status: 'VOID' } });
    qr.fetchRazorpayQrPayments.mockResolvedValue([{ id: 'pay_late', status: 'captured', amount: 30000 }]);
    const checked = await checkUpi(till, order.id, paymentId);
    expect(checked.payment?.status).toBe('CONFIRMED');
    expect(checked.order).toMatchObject({ status: 'VOID', paid_at: null });
    expect(await events('ORDER_PAID')).toBe(0);
  });
});

describe('settling directly', () => {
  it('leaves a payment already decided as it is', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue);
    const order = await ringUp(venue, till);
    const cash = await payCash(till, order.id, 100);
    const paymentId = new Types.ObjectId(cash.payment?.id);
    const stored = await dbOrder(order.id);
    const confirmed = await confirmPayment(stored._id, paymentId, 'pay_x', null);
    expect(confirmed.payments[0]).toMatchObject({ status: 'CONFIRMED', razorpay_payment_id: '' });
    expect(await failPayment(stored, paymentId, 'late', null)).toBe(stored);
    expect(await reconcileUpiPayment(stored, stored.payments[0], null)).toBe(stored);
    expect(await events('PAYMENT_FAILED')).toBe(0);
  });

  it('does not ask Razorpay about a payment without its account', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue);
    const order = await ringUp(venue, till);
    await startUpi(till, order.id, 100);
    await VenuePosOrderModel.updateOne({ _id: new Types.ObjectId(order.id) }, { $set: { 'payments.0.razorpay_integration_id': null } });
    const stored = await dbOrder(order.id);
    expect(await reconcileUpiPayment(stored, stored.payments[0], null)).toBe(stored);
    expect(qr.fetchRazorpayQrPayments).not.toHaveBeenCalled();
  });
});

describe('the sweep', () => {
  it('confirms a capture nobody checked, once its grace has passed, and skips fresh or recently checked ones', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue);
    const order = await ringUp(venue, till);
    const started = await startUpi(till, order.id, 56000);
    await sweepVenuePos(Date.now());
    expect(qr.fetchRazorpayQrPayments).not.toHaveBeenCalled();
    await checkUpi(till, order.id, started.payment?.id ?? '');
    qr.fetchRazorpayQrPayments.mockClear();
    await sweepVenuePos(Date.now() + 90_000);
    expect(qr.fetchRazorpayQrPayments).not.toHaveBeenCalled();
    await sweepVenuePos(Date.now() + 5 * 60_000);
    expect(qr.fetchRazorpayQrPayments).toHaveBeenCalledTimes(1);
  });

  it('confirms a waiting capture on its own, with the system as the actor', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue);
    const order = await ringUp(venue, till);
    await startUpi(till, order.id, 56000);
    await payCash(till, (await ringUp(venue, till)).id, 100);
    qr.fetchRazorpayQrPayments.mockResolvedValue([{ id: 'pay_swept', status: 'captured', amount: 56000 }]);
    await sweepVenuePos(Date.now() + 5 * 60_000);
    expect((await dbOrder(order.id)).status).toBe('PAID');
    expect(await VenuePosEventModel.findOne({ type: 'ORDER_PAID' }).lean()).toMatchObject({ actor: { kind: 'SYSTEM', label: 'System' } });
  });

  it('fails a QR that was never shown, and leaves a recent one waiting', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue);
    const order = await ringUp(venue, till);
    await startUpi(till, order.id, 100);
    await VenuePosOrderModel.updateOne({ _id: new Types.ObjectId(order.id) }, { $set: { 'payments.0.razorpay_qr_id': '' } });
    await sweepVenuePos(Date.now() + 5 * 60_000);
    expect((await dbOrder(order.id)).payments[0].status).toBe('PENDING');
    await sweepVenuePos(Date.now() + 16 * 60_000);
    expect((await dbOrder(order.id)).payments[0]).toMatchObject({ status: 'FAILED', failed_reason: 'The QR was never shown' });
  });

  it('keeps going when one bill’s step fails, and logs it', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue);
    const first = await ringUp(venue, till);
    const second = await ringUp(venue, till);
    await startUpi(till, first.id, 100);
    await startUpi(till, second.id, 200);
    const warn = jest.spyOn(logs.server, 'warn').mockImplementation(() => undefined);
    qr.fetchRazorpayQrPayments.mockRejectedValueOnce(new Error('Razorpay timed out')).mockResolvedValue([{ id: 'pay_2', status: 'captured', amount: 200 }]);
    await sweepVenuePos(Date.now() + 5 * 60_000);
    expect(warn).toHaveBeenCalledWith('venue-pos', 'sweepPayments', expect.objectContaining({ msg: 'sweep step failed' }));
    expect((await dbOrder(first.id)).payments[0].status).toBe('PENDING');
    expect((await dbOrder(second.id)).payments[0].status).toBe('CONFIRMED');
  });

  it('starts as one cluster job every two minutes, whose run sweeps now', async () => {
    startVenuePosSweep();
    expect(clusterJob).toHaveBeenCalledTimes(1);
    const job = clusterJob.mock.calls[0][0];
    expect(job).toMatchObject({ component: 'venue-pos', operation: 'sweep', firstDelayMs: 90_000, intervalMs: 120_000 });
    const venue = await makePosVenue();
    const till = await makeTill(venue);
    const order = await ringUp(venue, till);
    await startUpi(till, order.id, 100);
    await VenuePosOrderModel.updateOne({ _id: new Types.ObjectId(order.id) }, { $set: { 'payments.0.created_at': new Date(Date.now() - 5 * 60_000) } });
    qr.fetchRazorpayQrPayments.mockResolvedValue([{ id: 'pay_job', status: 'captured', amount: 100 }]);
    await job.run();
    expect((await dbOrder(order.id)).payments[0].status).toBe('CONFIRMED');
  });
});
