const createRefund = jest.fn();
jest.mock('@modules/finance/payment/razorpay.gateway', () => ({
  createRazorpayRefund: (...a: unknown[]) => createRefund(...a),
  listRazorpayRefunds: jest.fn().mockResolvedValue([]),
}));
jest.mock('@services/email/email.service', () => ({
  sendEmail: jest.fn().mockResolvedValue(undefined),
  sendPodRefundEmail: jest.fn().mockResolvedValue(undefined),
  sendBackoutSpotFilledEmail: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('@services/notify/notify.service', () => {
  const mocked = {
    notifyEach: jest.fn().mockResolvedValue([]), notifyEvent: jest.fn().mockResolvedValue(undefined),
  };
  // The fire-and-forget door sends the same event, so one mock records both.
  return { ...mocked, notifyLater: mocked.notifyEvent };
});
jest.mock('@modules/platform/whatsapp/whatsapp.service', () => ({ whatsappService: { send: jest.fn().mockResolvedValue(undefined) } }));
jest.mock('@modules/engagement/notification/notification.service', () => ({ notificationService: { create: jest.fn().mockResolvedValue({}) } }));

import { Types } from 'mongoose';
import { useReplicaSet } from '@test/replica-set';
import { sendPodRefundEmail } from '@services/email/email.service';
import { UserModel } from '@modules/access/user/user.model';
import { CoinTransactionModel } from '@modules/finance/coin/coin.model';
import { coinService } from '@modules/finance/coin/coin.service';
import { FinanceSettingsModel } from '@modules/finance/finance/finance.model';
import { PaymentModel } from '@modules/finance/payment/payment.model';
import { PaymentGatewayRefundModel } from '@modules/finance/payment/payment.gatewayRefund.model';
import { PodModel } from '@modules/pods/pod/pod.model';
import { TicketModel } from '@modules/pods/ticket/ticket.model';
import { rentalLifecycleService } from '@modules/venues/venueRental/rentalLifecycle.service';
import { BackoutRequestModel } from '../../backoutRequest.model';
import { PodMemberModel } from '../../podMember.model';
import { decideScheduleChange, offerScheduleChoice } from '../../podMember.scheduleChange';
import { fillBackoutsAfterJoin, markSpotFilled, podMemberService } from '../../podMember.service';

/** Giving a booking back, and its refund, on a database that really has transactions — as production does. */
useReplicaSet();

const DAY = 86_400_000;
let seq = 0;

async function bookingOf(seats: number, over: { payment?: Record<string, unknown>; member?: Record<string, unknown> } = {}) {
  const n = ++seq;
  const user = await UserModel.create({ auth: { email: `tx${n}@x.com` }, profile: { first_name: 'Asha', last_name: 'Rao' } });
  const pod = await PodModel.create({
    pod_id: `tx-${n}`,
    pod_title: 'Group pod',
    pod_hosts_id: [new Types.ObjectId()],
    club_id: new Types.ObjectId(),
    pod_description: 'd',
    pod_type: 'PAID',
    pod_date_time: new Date(Date.now() + 3 * DAY),
    no_of_spots: 10,
    is_active: true,
    pod_attendees: [user._id],
    extra_seats: seats - 1,
  });
  const payment = await PaymentModel.create({
    payment_id: `PAY-TXM-${n}`,
    user_id: user._id,
    user_name: 'Asha Rao',
    user_email: `tx${n}@x.com`,
    target_type: 'POD',
    pod_id: pod._id,
    description: 'Pod booking',
    subtotal: 400,
    total: 400,
    currency_symbol: '₹',
    status: 'SUCCESS',
    gateway: 'RAZORPAY',
    metadata: { seats, razorpay_payment_id: `rzp_txm_${n}` },
    ...over.payment,
  });
  const member = await PodMemberModel.create({
    pod_id: pod._id,
    user_id: user._id,
    status: 'JOINED',
    source: 'PAID',
    seats,
    payment_id: payment._id,
    ...over.member,
  });
  await TicketModel.collection.insertOne({ membership_id: member._id, pod_id: pod._id, user_id: user._id, status: 'VALID', seats, ticket_code: `TX-${n}` } as never);
  return { uid: String(user._id), podId: String(pod._id), pod, payment, member };
}
type Booking = Awaited<ReturnType<typeof bookingOf>>;

const memberOf = (b: Booking) => PodMemberModel.findById(b.member._id).lean().orFail();
const paymentOf = (b: Booking) => PaymentModel.findById(b.payment._id).lean().orFail();
const seatsTaken = async (b: Booking) => {
  const pod = await PodModel.findById(b.pod._id).lean().orFail();
  return pod.pod_attendees.length + (pod.extra_seats ?? 0);
};
const requestsOf = (b: Booking) => BackoutRequestModel.find({ member_id: b.member._id }).sort({ attempt_no: 1 }).lean();
const requestFor = (b: Booking, over: Record<string, unknown> = {}) =>
  BackoutRequestModel.create({
    backout_no: `BKO-TX-${++seq}`,
    pod_id: b.pod._id,
    user_id: b.member.user_id,
    member_id: b.member._id,
    payment_id: b.payment._id,
    attempt_no: 1,
    status: 'SPOT_FILLED',
    payment_amount: 400,
    refund_amount: 360,
    coins_paid: 50,
    coins_refunded: 45,
    ...over,
  });
/** One write that fails, as a database hiccup would make it. */
const failOnce = (model: object, method: string) =>
  jest.spyOn(model as never, method as never).mockRejectedValueOnce(new Error('db down') as never);

beforeEach(async () => {
  jest.clearAllMocks();
  createRefund.mockResolvedValue({ id: 'rfnd_tx', status: 'processed', amount: 36000, receipt: '' });
  await FinanceSettingsModel.updateOne({ singleton_key: 'finance' }, { $set: { default_backout_deduction_pct: 0 } }, { upsert: true });
});
afterEach(() => jest.restoreAllMocks());

describe('backing out', () => {
  it('releases a seat once when the button is pressed twice', async () => {
    const booking = await bookingOf(4);

    const answers = await Promise.allSettled([
      podMemberService.backout(booking.podId, booking.uid, 3),
      podMemberService.backout(booking.podId, booking.uid, 3),
    ]);

    expect(answers.map((answer) => answer.status).sort((a, b) => a.localeCompare(b))).toEqual(['fulfilled', 'rejected']);
    expect(answers.find((answer) => answer.status === 'rejected')).toMatchObject({ reason: { extensions: { code: 'CONFLICT' } } });
    expect((await memberOf(booking)).seats).toBe(1);
    expect(await seatsTaken(booking)).toBe(1);
    // One request, for three quarters of what was paid: never six seats' worth.
    expect((await requestsOf(booking)).map((request) => request.refund_amount)).toEqual([300]);
  });

  it('keeps the booking whole when the request cannot be saved', async () => {
    const booking = await bookingOf(2);
    failOnce(BackoutRequestModel, 'create');

    await expect(podMemberService.backout(booking.podId, booking.uid)).rejects.toThrow('db down');
    expect(await memberOf(booking)).toMatchObject({ status: 'JOINED', seats: 2, backout_count: 0 });
    expect(await seatsTaken(booking)).toBe(2);

    expect(await podMemberService.backout(booking.podId, booking.uid)).toMatchObject({ status: 'BACKOUT_IN_PROCESS', refund_status: 'PENDING' });
    expect(await seatsTaken(booking)).toBe(0);
  });
});

describe('Keep My Spot against a replacement', () => {
  it('refuses to refund a seat its member has just kept', async () => {
    const booking = await bookingOf(1);
    await podMemberService.backout(booking.podId, booking.uid);
    const request = await BackoutRequestModel.findOne({ member_id: booking.member._id }).orFail();
    await podMemberService.cancelBackout(booking.podId, booking.uid);

    // The joiner's fill still holds the request as it was a moment ago.
    expect(await markSpotFilled(booking.pod, request, String(new Types.ObjectId()))).toBe(false);

    expect((await requestsOf(booking))[0].status).toBe('CANCELLED');
    expect((await memberOf(booking)).status).toBe('JOINED');
  });

  it('gives no seat back when the replacement got there first', async () => {
    const booking = await bookingOf(3);
    await podMemberService.backout(booking.podId, booking.uid, 2);
    const claimSeat = PodModel.findOneAndUpdate.bind(PodModel);
    const filled = jest.spyOn(PodModel, 'findOneAndUpdate').mockImplementationOnce(((...args: Parameters<typeof claimSeat>) => {
      filled.mockRestore();
      return BackoutRequestModel.updateOne({ member_id: booking.member._id }, { $set: { status: 'SPOT_FILLED' } }).then(() => claimSeat(...args));
    }) as never);

    await expect(podMemberService.cancelBackout(booking.podId, booking.uid)).rejects.toThrow('replacement has been confirmed');

    expect((await memberOf(booking)).seats).toBe(1);
    expect(await seatsTaken(booking)).toBe(1);
  });

  it('gives the seats back once when it is pressed twice', async () => {
    const booking = await bookingOf(3);
    await podMemberService.backout(booking.podId, booking.uid, 2);
    const answers = await Promise.allSettled([
      podMemberService.cancelBackout(booking.podId, booking.uid),
      podMemberService.cancelBackout(booking.podId, booking.uid),
    ]);
    expect(answers.filter((answer) => answer.status === 'fulfilled')).toHaveLength(1);
    expect((await memberOf(booking)).seats).toBe(3);
    expect(await seatsTaken(booking)).toBe(3);
  });

  it('marks the request and the membership together', async () => {
    const booking = await bookingOf(1);
    await podMemberService.backout(booking.podId, booking.uid);
    const request = await BackoutRequestModel.findOne({ member_id: booking.member._id }).orFail();
    failOnce(PodMemberModel, 'findOneAndUpdate');

    await expect(markSpotFilled(booking.pod, request, String(new Types.ObjectId()))).rejects.toThrow('db down');
    expect((await requestsOf(booking))[0].status).toBe('IN_PROCESS');

    expect(await markSpotFilled(booking.pod, request, String(new Types.ObjectId()))).toBe(true);
    expect((await requestsOf(booking))[0]).toMatchObject({ status: 'SPOT_FILLED', refund_due_at: expect.any(Date) });
    expect(await memberOf(booking)).toMatchObject({ status: 'BACKED_OUT', active_backout_id: null });
  });
});

describe('a joiner who takes a released seat', () => {
  const joiner = String(new Types.ObjectId());
  /** The pod as the joiner's booking left it: `spots` places, all of them needed. */
  const fullPod = async (b: Booking, spots: number) => {
    await PodModel.updateOne({ _id: b.pod._id }, { $set: { no_of_spots: spots } });
    return PodModel.findById(b.pod._id).orFail();
  };

  it('fills part of a booking, whose member keeps the other seats and a payment that still counts', async () => {
    const booking = await bookingOf(3);
    await podMemberService.backout(booking.podId, booking.uid, 2);
    const pod = await fullPod(booking, 1);

    await fillBackoutsAfterJoin(pod, joiner);

    const [request] = await requestsOf(booking);
    expect(request.status).toBe('SPOT_FILLED');
    expect(await memberOf(booking)).toMatchObject({ status: 'JOINED', seats: 1 });

    await podMemberService.processBackoutRefund(String(request._id));
    expect((await requestsOf(booking))[0].refund_processed_at).toBeInstanceOf(Date);
    expect((await paymentOf(booking)).status).toBe('SUCCESS');
    expect((await memberOf(booking)).refund_status).not.toBe('PROCESSED');
  });

  it('passes over a seat its member has just taken back', async () => {
    const booking = await bookingOf(1);
    await podMemberService.backout(booking.podId, booking.uid);
    const pod = await fullPod(booking, 0.5);
    const fill = BackoutRequestModel.findOneAndUpdate.bind(BackoutRequestModel);
    const kept = jest.spyOn(BackoutRequestModel, 'findOneAndUpdate').mockImplementationOnce(((...args: Parameters<typeof fill>) => {
      kept.mockRestore();
      return BackoutRequestModel.updateOne({ member_id: booking.member._id }, { $set: { status: 'CANCELLED' } }).then(() => fill(...args));
    }) as never);

    await fillBackoutsAfterJoin(pod, joiner);

    expect((await requestsOf(booking))[0].status).toBe('CANCELLED');
  });

  it('still counts when the rented items could not be released', async () => {
    const booking = await bookingOf(1);
    await podMemberService.backout(booking.podId, booking.uid);
    const [request] = await BackoutRequestModel.find({ member_id: booking.member._id });
    const release = jest.spyOn(rentalLifecycleService, 'releaseForPayment').mockRejectedValueOnce(new Error('db down'));

    expect(await markSpotFilled(booking.pod, request, joiner)).toBe(true);
    expect(release).toHaveBeenCalledTimes(1);
    expect((await memberOf(booking)).status).toBe('BACKED_OUT');
  });
});

describe('Finance refunds a backout', () => {
  it('stamps a booking that was paid in coins alone, with no money to send', async () => {
    const booking = await bookingOf(1, { payment: { coins_redeemed: 50, total: 0, subtotal: 0 } });
    const id = String((await requestFor(booking, { payment_amount: 0, refund_amount: 0 }))._id);

    await podMemberService.processBackoutRefund(id);

    expect(createRefund).not.toHaveBeenCalled();
    expect(await coinService.balanceOf(booking.uid)).toBe(45);
    expect(await paymentOf(booking)).toMatchObject({ status: 'REFUNDED', metadata: { refunded_amount: 0, refund_reason: 'backout_spot_filled' } });
  });

  it('marks no part paid when its money could not be recorded', async () => {
    const booking = await bookingOf(1, { payment: { coins_redeemed: 50 } });
    const id = String((await requestFor(booking))._id);

    failOnce(PaymentGatewayRefundModel, 'findOneAndUpdate');
    await expect(podMemberService.processBackoutRefund(id, 'CASH')).rejects.toThrow('db down');
    expect((await paymentOf(booking)).metadata.refunded_amount).toBeUndefined();
    failOnce(CoinTransactionModel, 'create');
    await expect(podMemberService.processBackoutRefund(id, 'COINS')).rejects.toThrow('db down');
    expect((await requestsOf(booking))[0]).toMatchObject({ cash_refund_processed_at: null, coins_refund_processed_at: null });
    expect(createRefund).not.toHaveBeenCalled();

    const row = await podMemberService.processBackoutRefund(id);
    expect(row).toMatchObject({ refund_status: 'PROCESSED', pending_refund_parts: [] });
    expect(createRefund).toHaveBeenCalledTimes(1);
    expect(createRefund).toHaveBeenCalledWith(expect.objectContaining({ amountPaise: 36000 }));
    expect(await coinService.balanceOf(booking.uid)).toBe(45);
    expect(await paymentOf(booking)).toMatchObject({ status: 'REFUNDED', metadata: { refunded_amount: 360 } });
    expect(await memberOf(booking)).toMatchObject({ refund_status: 'PROCESSED' });
  });

  it('closes the request with its last part or not at all', async () => {
    const booking = await bookingOf(1);
    const id = String((await requestFor(booking, { coins_paid: 0, coins_refunded: 0 }))._id);
    failOnce(PodMemberModel, 'updateOne');

    await expect(podMemberService.processBackoutRefund(id, 'CASH')).rejects.toThrow('db down');
    expect((await requestsOf(booking))[0]).toMatchObject({ cash_refund_processed_at: null, refund_processed_at: null });
    expect((await paymentOf(booking)).status).toBe('SUCCESS');
    expect(sendPodRefundEmail).not.toHaveBeenCalled();

    await podMemberService.processBackoutRefund(id, 'CASH');
    expect((await paymentOf(booking)).status).toBe('REFUNDED');
    expect(sendPodRefundEmail).toHaveBeenCalledTimes(1);
  });

  it('pays a part once when two people press it together', async () => {
    const booking = await bookingOf(1);
    const id = String((await requestFor(booking))._id);
    const answers = await Promise.allSettled([podMemberService.processBackoutRefund(id, 'CASH'), podMemberService.processBackoutRefund(id, 'CASH')]);
    expect(answers.filter((answer) => answer.status === 'fulfilled')).toHaveLength(1);
    expect((await paymentOf(booking)).metadata.refunded_amount).toBe(360);
    expect(createRefund).toHaveBeenCalledTimes(1);
  });

  it('finishes a request whose parts were all paid before it could be closed', async () => {
    const booking = await bookingOf(1);
    const at = new Date();
    const id = String((await requestFor(booking, { cash_refund_processed_at: at, coins_refund_processed_at: at }))._id);

    const answers = await Promise.all([podMemberService.processBackoutRefund(id), podMemberService.processBackoutRefund(id)]);
    expect(answers.map((row) => row.refund_status)).toEqual(['PROCESSED', 'PROCESSED']);
    expect(createRefund).not.toHaveBeenCalled();
    expect(sendPodRefundEmail).toHaveBeenCalledTimes(1);
  });

  it('pays nothing when the pod was cancelled, and fully refunded, a moment before', async () => {
    const booking = await bookingOf(1);
    const id = String((await requestFor(booking))._id);
    const claim = BackoutRequestModel.findOneAndUpdate.bind(BackoutRequestModel);
    const cancelled = jest.spyOn(BackoutRequestModel, 'findOneAndUpdate').mockImplementationOnce(((...args: Parameters<typeof claim>) => {
      cancelled.mockRestore();
      return PaymentModel.updateOne({ _id: booking.payment._id }, { $set: { status: 'REFUNDED', 'metadata.refunded_amount': 400 } }).then(() => claim(...args));
    }) as never);

    await expect(podMemberService.processBackoutRefund(id, 'CASH')).rejects.toThrow('cannot be refunded');
    expect((await paymentOf(booking)).metadata.refunded_amount).toBe(400);
    expect((await requestsOf(booking))[0].cash_refund_processed_at).toBeNull();
    expect(createRefund).not.toHaveBeenCalled();
  });
});

describe('giving up a booking whose pod moved', () => {
  async function movedBooking() {
    const booking = await bookingOf(2, { payment: { coins_redeemed: 30 } });
    const before = await PodModel.findById(booking.pod._id).orFail();
    const after = await PodModel.findByIdAndUpdate(booking.pod._id, { $set: { pod_date_time: new Date(Date.now() + 5 * DAY) } }, { new: true }).orFail();
    await offerScheduleChoice(after, before);
    const changeId = String((await memberOf(booking)).schedule_change?.change_id);
    return { booking, giveUp: () => decideScheduleChange({ podId: booking.podId, changeId, accept: false, userId: booking.uid }) };
  }

  it('keeps the booking when its refund cannot be recorded, so pressing again pays it', async () => {
    const { booking, giveUp } = await movedBooking();
    failOnce(PaymentGatewayRefundModel, 'findOneAndUpdate');

    await expect(giveUp()).rejects.toThrow('db down');
    expect((await memberOf(booking)).status).toBe('JOINED');
    expect((await paymentOf(booking)).status).toBe('SUCCESS');
    expect(await seatsTaken(booking)).toBe(2);

    expect(await giveUp()).toMatchObject({ decision: 'CANCELLED', refund_amount: 400 });
    expect(await PaymentGatewayRefundModel.countDocuments({ payment_doc_id: booking.payment._id })).toBe(1);
    expect(await coinService.balanceOf(booking.uid)).toBe(30);
    expect(await seatsTaken(booking)).toBe(0);
  });

  it('answers again without inventing a refund when none was kept', async () => {
    const { booking, giveUp } = await movedBooking();
    await giveUp();
    await PaymentModel.updateOne({ _id: booking.payment._id }, { $unset: { 'metadata.schedule_change_refund_amount': 1 } });
    expect(await giveUp()).toMatchObject({ decision: 'CANCELLED', refund_amount: 0 });
    expect(await PaymentGatewayRefundModel.countDocuments({ payment_doc_id: booking.payment._id })).toBe(1);
  });

  it('leaves out the coins an earlier backout already returned', async () => {
    const { booking, giveUp } = await movedBooking();
    await coinService.refundForBackout({ userId: booking.uid, backoutId: 'b1', paymentId: booking.payment.payment_id, coins: 15, reason: 'Backout' });
    await giveUp();
    expect(await coinService.balanceOf(booking.uid)).toBe(30);
  });
});
