/**
 * A pod that moved after it was paid for: the guest keeps the spot, or gives it
 * up for everything they paid, once. Money, seats, tickets and rentals are real
 * here; only the messages and Razorpay's own network are stood in for.
 */
jest.mock('@services/email/email.service', () => ({
  sendEmail: jest.fn().mockResolvedValue(undefined),
  sendPodRefundEmail: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('@services/notify/notify.service', () => {
  const mocked = {
    notifyEach: jest.fn().mockResolvedValue([]),
    notifyEvent: jest.fn().mockResolvedValue(undefined),
  };
  // The fire-and-forget door sends the same event, so one mock records both.
  return { ...mocked, notifyLater: mocked.notifyEvent };
});
jest.mock('@modules/commerce/shiprocket/shiprocket.shipment', () => ({
  accountForOrder: jest.fn().mockRejectedValue(new Error('courier down')),
}));
jest.mock('@modules/engagement/notification/notification.service', () => ({
  notificationService: { create: jest.fn().mockResolvedValue({}) },
}));

import { Types } from 'mongoose';
import type { GraphQLContext } from '@context';
import { sendPodRefundEmail } from '@services/email/email.service';
import { notificationService } from '@modules/engagement/notification/notification.service';
import { notifyPodRescheduled } from '@modules/pods/pod/pod.rescheduleNotify';
import { podService } from '@modules/pods/pod/pod.service';
import { PodModel } from '@modules/pods/pod/pod.model';
import { TicketModel } from '@modules/pods/ticket/ticket.model';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { RentalBookingModel } from '@modules/venues/venueRental/rentalBooking.model';
import { rentalLifecycleService } from '@modules/venues/venueRental/rentalLifecycle.service';
import { ProductOrderModel } from '@modules/commerce/productOrder/productOrder.model';
import { CoinTransactionModel } from '@modules/finance/coin/coin.model';
import { PaymentModel } from '@modules/finance/payment/payment.model';
import { PaymentGatewayRefundModel } from '@modules/finance/payment/payment.gatewayRefund.model';
import { notifyAttendeesOfVenueChange } from '@modules/pods/podChangeRequest/podChangeRequest.notify';
import { logs } from '@observability/log';
import { BackoutRequestModel } from '../../backoutRequest.model';
import { PodMemberModel } from '../../podMember.model';
import { podMemberResolvers } from '../../podMember.resolver';
import { podMemberService } from '../../podMember.service';
import { decideScheduleChange, myScheduleChange, offerScheduleChoice } from '../../podMember.scheduleChange';

const DAY = 86_400_000;
const { Query, Mutation } = podMemberResolvers;
const notify = notificationService.create as jest.Mock;
const mailed = sendPodRefundEmail as jest.Mock;
const asUser = (id: unknown) => ({ user: { id: String(id), roles: ['USER'] } }) as unknown as GraphQLContext;
const soon = (days: number) => new Date(Date.now() + days * DAY);
let seq = 0;

beforeAll(async () => {
  await Promise.all([CoinTransactionModel.init(), PaymentGatewayRefundModel.init(), PodMemberModel.init()]);
});
beforeEach(() => jest.clearAllMocks());

const venue = (venue_name: string) =>
  VenueModel.collection.insertOne({ venue_name, owner_user_id: new Types.ObjectId() } as never).then((r) => r.insertedId as unknown as Types.ObjectId);

const podAt = (over: Record<string, unknown> = {}) =>
  PodModel.create({
    pod_id: `move-${++seq}`,
    pod_title: 'Hike',
    pod_hosts_id: [new Types.ObjectId()],
    club_id: new Types.ObjectId(),
    pod_description: 'd',
    pod_type: 'PAID',
    pod_amount: 500,
    pod_date_time: soon(3),
    no_of_spots: 10,
    ...over,
  });

/** One guest booked and paid on a pod. */
async function book(podId: Types.ObjectId, over: { seats?: number; payment?: Record<string, unknown>; member?: Record<string, unknown> } = {}) {
  const user = new Types.ObjectId();
  const seats = over.seats ?? 1;
  const n = ++seq;
  const payment = await PaymentModel.create({
    payment_id: `pay-move-${n}`,
    user_id: user,
    user_name: 'Asha',
    user_email: 'asha@x.com',
    billing_address: 'a',
    checkout_url: 'https://app/checkout',
    target_type: 'POD',
    description: 'Pod booking',
    pod_id: podId,
    subtotal: 500,
    total: 500,
    currency_symbol: '₹',
    status: 'SUCCESS',
    gateway: 'RAZORPAY',
    metadata: { razorpay_payment_id: `rzp_${n}` },
    ...over.payment,
  });
  const member = await PodMemberModel.create({
    pod_id: podId,
    user_id: user,
    status: 'JOINED',
    source: 'PAID',
    seats,
    payment_id: payment._id,
    ...over.member,
  });
  await PodModel.updateOne({ _id: podId }, { $push: { pod_attendees: user }, $inc: { extra_seats: seats - 1 } });
  await TicketModel.collection.insertOne({ membership_id: member._id, pod_id: podId, user_id: user, status: 'VALID', seats, ticket_code: `T-${n}` } as never);
  return { user: String(user), payment, member };
}

/** Move the pod and offer the choice, as an edit does. */
async function move(podId: Types.ObjectId, to: Record<string, unknown>) {
  const before = await PodModel.findById(podId).orFail();
  const after = await PodModel.findByIdAndUpdate(podId, { $set: to }, { new: true }).orFail();
  return offerScheduleChoice(after, before);
}

const ask = (podId: unknown, user: string) => myScheduleChange(String(podId), user);
async function giveUp(podId: unknown, user: string) {
  const change = await ask(podId, user);
  return decideScheduleChange({ podId: String(podId), changeId: change!.id, accept: false, userId: user });
}
const stateOf = async (b: Awaited<ReturnType<typeof book>>) => ({
  member: await PodMemberModel.findById(b.member._id).orFail(),
  payment: await PaymentModel.findById(b.payment._id).orFail(),
  ticket: await TicketModel.collection.findOne({ membership_id: b.member._id }),
});

describe('offering the choice', () => {
  it('asks only the guests who paid, and shows the old and the new plan with the refund', async () => {
    const [cafe, park] = [await venue('Dek Cafe'), await venue('Lake Park')];
    const from = soon(3);
    const pod = await podAt({ venue_id: cafe, pod_date_time: from });
    const paid = await book(pod._id);
    const free = new Types.ObjectId();
    await PodMemberModel.create({ pod_id: pod._id, user_id: free, status: 'JOINED', source: 'HOST_ADD' });
    const to = soon(5);

    expect(await move(pod._id, { venue_id: park, pod_date_time: to })).toEqual([paid.user]);

    expect(await Query.myPodScheduleChange(null, { pod_doc_id: String(pod._id) }, asUser(paid.user))).toMatchObject({
      pod_id: String(pod._id),
      previous_date_time: from.toISOString(),
      previous_venue_name: 'Dek Cafe',
      new_date_time: to.toISOString(),
      new_venue_name: 'Lake Park',
      decision: null,
      refund_amount: 500,
      currency_symbol: '₹',
    });
    expect(await ask(pod._id, String(free))).toBeNull();
    await expect(Query.myPodScheduleChange(null, { pod_doc_id: String(pod._id) }, {} as GraphQLContext)).rejects.toThrow('Authentication required');
  });

  it('keeps the plan first booked across two moves, asks again with a new id, and drops the question when the pod moves back', async () => {
    const from = soon(3);
    const pod = await podAt({ pod_date_time: from });
    const b = await book(pod._id);
    await move(pod._id, { pod_date_time: soon(4) });
    const first = await ask(pod._id, b.user);
    await move(pod._id, { pod_date_time: soon(6) });
    const second = await ask(pod._id, b.user);
    expect(second).toMatchObject({ previous_date_time: from.toISOString(), previous_venue_name: '', new_venue_name: '' });
    expect(second!.id).not.toBe(first!.id);
    await expect(decideScheduleChange({ podId: String(pod._id), changeId: first!.id, accept: true, userId: b.user })).rejects.toMatchObject({
      extensions: { code: 'CONFLICT' },
    });
    expect(await move(pod._id, { pod_date_time: from })).toEqual([]);
    expect(await ask(pod._id, b.user)).toBeNull();
  });

  it('asks about the second move from where the guest said yes', async () => {
    const pod = await podAt();
    const b = await book(pod._id);
    const agreed = soon(4);
    await move(pod._id, { pod_date_time: agreed });
    const change = await ask(pod._id, b.user);
    await decideScheduleChange({ podId: String(pod._id), changeId: change!.id, accept: true, userId: b.user });
    await move(pod._id, { pod_date_time: soon(6) });
    expect(await ask(pod._id, b.user)).toMatchObject({ previous_date_time: agreed.toISOString() });
  });

  it('asks nobody once the pod has started, and nothing about a pod that is gone', async () => {
    const pod = await podAt();
    const b = await book(pod._id);
    expect(await move(pod._id, { pod_date_time: soon(-1) })).toEqual([]);
    await move(pod._id, { pod_date_time: soon(5) });
    await PodModel.updateOne({ _id: pod._id }, { pod_date_time: soon(-1) });
    expect(await ask(pod._id, b.user)).toBeNull();
    await PodModel.updateOne({ _id: pod._id }, { deleted_at: new Date() });
    expect(await ask(pod._id, b.user)).toBeNull();
    expect(await ask('not-an-id', b.user)).toBeNull();
  });

  it('leaves blank what is no longer known about the old plan', async () => {
    const pod = await podAt({ venue_id: new Types.ObjectId() });
    const b = await book(pod._id);
    await offerScheduleChoice(pod, {});
    expect(await ask(pod._id, b.user)).toMatchObject({ previous_date_time: null, previous_venue_name: '', new_venue_name: '' });
  });

  it('never fails the edit it follows', async () => {
    const pod = await podAt();
    const error = jest.spyOn(logs.server, 'error').mockImplementation(() => undefined as never);
    const find = jest.spyOn(PodMemberModel, 'find').mockImplementationOnce(() => {
      throw new Error('db down');
    });
    expect(await offerScheduleChoice(pod, { pod_date_time: soon(1) })).toEqual([]);
    expect(error).toHaveBeenCalledWith('podMember', 'offerScheduleChoice', expect.anything());
    find.mockRestore();
    error.mockRestore();
  });

  it('is offered by an edit in the portal, and the notice tells only the paying guest about the refund', async () => {
    const pod = await podAt();
    const paid = await book(pod._id);
    const other = new Types.ObjectId();
    await PodModel.updateOne({ _id: pod._id }, { $push: { pod_attendees: other } });
    await podService.update(String(pod._id), { pod_date_time: soon(5).toISOString(), location_id: String(new Types.ObjectId()) });
    expect(await ask(pod._id, paid.user)).toMatchObject({ refund_amount: 500 });
    const bodies = notify.mock.calls.map(([row]) => row).filter((row) => row.title === 'Hike has moved');
    expect(bodies.map((row) => [row.target_user_ids, row.body.includes('full refund')])).toEqual([
      [[String(other)], false],
      [[paid.user], true],
    ]);
  });

  it('still finishes when the in-app notice cannot be written', async () => {
    const pod = await podAt({ pod_attendees: [new Types.ObjectId()] });
    const warn = jest.spyOn(logs.server, 'warn').mockImplementation(() => undefined as never);
    notify.mockRejectedValueOnce(new Error('inbox down'));
    await expect(notifyPodRescheduled(pod)).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalledWith('pod', 'rescheduleInApp', expect.objectContaining({ pod_id: String(pod._id) }));
    warn.mockRestore();
  });

  it('says the same when a new venue takes the pod', async () => {
    const pod = await podAt({ pod_attendees: [new Types.ObjectId(), new Types.ObjectId()] });
    const [plain, asked] = (pod.pod_attendees ?? []).map(String);
    await notifyAttendeesOfVenueChange(pod, 'Lake Park', 'Friday', [asked]);
    expect(notify.mock.calls.map(([row]) => [row.target_user_ids, row.body.includes('full refund')])).toEqual([
      [[plain], false],
      [[asked], true],
    ]);
    notify.mockClear();
    await notifyAttendeesOfVenueChange(pod, 'Lake Park', 'Friday');
    await notifyPodRescheduled(pod);
    expect(notify.mock.calls.every(([row]) => !row.body.includes('full refund'))).toBe(true);
    expect(notify).toHaveBeenCalledTimes(2);
  });
});

describe('answering', () => {
  it('keeps the booking on yes, once, and stops asking', async () => {
    const pod = await podAt();
    const b = await book(pod._id);
    await move(pod._id, { pod_date_time: soon(5) });
    const change = await ask(pod._id, b.user);
    const args = { pod_doc_id: String(pod._id), change_id: change!.id, accept: true };
    expect(await Mutation.answerPodScheduleChange(null, args, asUser(b.user))).toMatchObject({ decision: 'ACCEPTED', refund_amount: 0 });
    expect(await Mutation.answerPodScheduleChange(null, args, asUser(b.user))).toMatchObject({ decision: 'ACCEPTED' });
    expect(await ask(pod._id, b.user)).toBeNull();
    await expect(Mutation.answerPodScheduleChange(null, { ...args, accept: false }, asUser(b.user))).rejects.toThrow('already answered');
    const { member, payment } = await stateOf(b);
    expect(member.status).toBe('JOINED');
    expect(payment.status).toBe('SUCCESS');
  });

  it('returns everything on no: cash, coins, rentals, seats, ticket and the wait for a refill', async () => {
    const pod = await podAt();
    const b = await book(pod._id, {
      seats: 3,
      payment: { total: 620, coins_redeemed: 40, metadata: { razorpay_payment_id: 'rzp_all', rental_total: 120, rental_lines: [{ item_id: String(new Types.ObjectId()), name: 'Mat', quantity: 1, units: 1, unit: 'SLOT', rate: 100, rent: 100, deposit: 20 }] } },
    });
    const rental = await RentalBookingModel.create({
      payment_doc_id: b.payment._id,
      payment_ref: b.payment.payment_id,
      pod_id: pod._id,
      venue_id: new Types.ObjectId(),
      user_id: b.payment.user_id,
      item_id: new Types.ObjectId(),
      name: 'Mat',
      unit: 'SLOT',
      rate: 100,
      units: 1,
      quantity: 1,
      rent_amount: 100,
      deposit_amount: 20,
      status: 'BOOKED',
    });
    const waiting = await BackoutRequestModel.create({
      backout_no: `BKO-${++seq}`,
      pod_id: pod._id,
      user_id: b.payment.user_id,
      member_id: b.member._id,
      payment_id: b.payment._id,
      attempt_no: 1,
      seats: 1,
      seats_before: 4,
      status: 'IN_PROCESS',
    });
    await move(pod._id, { pod_date_time: soon(5) });

    expect(await giveUp(pod._id, b.user)).toMatchObject({ decision: 'CANCELLED', refund_amount: 620, currency_symbol: '₹' });

    const { member, payment, ticket } = await stateOf(b);
    expect(member).toMatchObject({ status: 'BACKED_OUT', refund_status: 'PROCESSED', schedule_change: { decision: 'CANCELLED' } });
    expect(payment.status).toBe('REFUNDED');
    expect(payment.metadata).toMatchObject({ refunded_amount: 620, schedule_change_refund_amount: 620, refund_initiated_by: 'GUEST' });
    expect(payment.metadata).not.toHaveProperty('cancel_refund_amount');
    expect(ticket?.status).toBe('CANCELLED');
    expect(await PodModel.findById(pod._id)).toMatchObject({ extra_seats: 0 });
    expect((await PodModel.findById(pod._id))!.pod_attendees).toHaveLength(0);
    expect(await PaymentGatewayRefundModel.find({ payment_doc_id: b.payment._id })).toMatchObject([{ amount_paise: 62_000 }]);
    expect((await CoinTransactionModel.find({ user_id: b.payment.user_id })).map((row) => row.amount)).toEqual([40]);
    expect(await RentalBookingModel.findById(rental._id)).toMatchObject({ status: 'CANCELLED' });
    expect((await BackoutRequestModel.findById(waiting._id))!.status).toBe('CANCELLED');
    expect(mailed).toHaveBeenCalledWith(expect.objectContaining({ to: 'asha@x.com', amount: '₹620' }));
    // The seat was paid back, so coming again means booking again.
    await expect(podMemberService.rejoin(String(pod._id), b.user)).rejects.toThrow('refunded');
  });

  it('pays once however often it is pressed, and finishes a refund that stopped half way', async () => {
    const pod = await podAt();
    const b = await book(pod._id);
    await move(pod._id, { pod_date_time: soon(5) });
    const change = await ask(pod._id, b.user);
    const no = () => decideScheduleChange({ podId: String(pod._id), changeId: change!.id, accept: false, userId: b.user });
    const both = await Promise.allSettled([no(), no()]);
    expect(both.some((r) => r.status === 'fulfilled')).toBe(true);
    await PaymentGatewayRefundModel.deleteMany({ payment_doc_id: b.payment._id });
    expect(await no()).toMatchObject({ decision: 'CANCELLED', refund_amount: 500 });
    await no();
    expect(await PaymentGatewayRefundModel.countDocuments({ payment_doc_id: b.payment._id })).toBe(1);
    expect((await stateOf(b)).payment.metadata).toMatchObject({ refunded_amount: 500 });
    expect(mailed).toHaveBeenCalledTimes(1);
  });

  it('moves nothing for a press that finds the booking already given up under it', async () => {
    const pod = await podAt();
    const b = await book(pod._id);
    await move(pod._id, { pod_date_time: soon(5) });
    const change = await ask(pod._id, b.user);
    // The other press saves between this one reading the booking and writing it.
    jest.spyOn(rentalLifecycleService, 'cancellableMoney').mockImplementationOnce(async () => {
      await PodMemberModel.updateOne(
        { user_id: b.payment.user_id, pod_id: pod._id },
        { $set: { status: 'BACKED_OUT', 'schedule_change.decision': 'CANCELLED' } }
      );
      return 0;
    });

    await expect(
      decideScheduleChange({ podId: String(pod._id), changeId: change!.id, accept: false, userId: b.user })
    ).rejects.toThrow('has just changed');
    const { payment } = await stateOf(b);
    expect(payment.status).toBe('SUCCESS');
    expect(payment.metadata).not.toHaveProperty('schedule_change_refund_amount');
    expect(await PaymentGatewayRefundModel.countDocuments({ payment_doc_id: b.payment._id })).toBe(0);
    expect(mailed).not.toHaveBeenCalled();
  });

  it('returns only what is left after a part refund, and leaves out rentals settled on their own', async () => {
    const pod = await podAt();
    const b = await book(pod._id, {
      payment: { total: 600, metadata: { refunded_amount: 200, rental_total: 100, rental_lines: [{ item_id: String(new Types.ObjectId()), name: 'Mat', quantity: 1, units: 1, unit: 'SLOT', rate: 100, rent: 100, deposit: 0 }] } },
    });
    await move(pod._id, { pod_date_time: soon(5) });
    expect(await ask(pod._id, b.user)).toMatchObject({ refund_amount: 300 });
    expect(await giveUp(pod._id, b.user)).toMatchObject({ refund_amount: 300 });
  });

  it('mails nothing when a coin booking has no cash to return, and only logs a mail that fails', async () => {
    const pod = await podAt();
    const coins = await book(pod._id, { payment: { total: 0, coins_redeemed: 500 } });
    const cash = await book(pod._id);
    await move(pod._id, { pod_date_time: soon(5) });
    expect(await giveUp(pod._id, coins.user)).toMatchObject({ refund_amount: 0 });
    expect(mailed).not.toHaveBeenCalled();
    const warn = jest.spyOn(logs.server, 'warn').mockImplementation(() => undefined as never);
    mailed.mockRejectedValueOnce(new Error('smtp'));
    expect(await giveUp(pod._id, cash.user)).toMatchObject({ refund_amount: 500 });
    expect(warn).toHaveBeenCalledWith('podMember', 'scheduleChangeEmail', expect.anything());
    warn.mockRestore();
  });

  it('cancels products still on their way and leaves the guest what was already delivered', async () => {
    const pod = await podAt();
    const b = await book(pod._id, { payment: { total: 1000, coins_redeemed: 100, metadata: { razorpay_payment_id: 'rzp_goods', product_cost_total: 440 } } });
    const order = (over: Record<string, unknown>) =>
      ProductOrderModel.create({
        order_no: `ord-move-${++seq}`,
        payment_id: b.payment._id,
        buyer_name: 'Asha',
        buyer_email: 'asha@x.com',
        items_total: 220,
        total: 220,
        channel: 'POD_SHOP',
        fulfilment_method: 'SHIP',
        fulfilment_status: 'AWAITING_SHIPMENT',
        pickup_location_id: `WH-${seq}`,
        line_items: [{ product_id: new Types.ObjectId(), name: 'Leash', qty: 1, unit_cost: 220, gross: 220 }],
        ...over,
      });
    const waiting = await order({});
    const delivered = await order({ fulfilment_status: 'DELIVERED' });
    await move(pod._id, { pod_date_time: soon(5) });
    // 1000 paid behind 1100 of booking: the delivered 220 stays bought, worth 200 of the cash.
    expect(await ask(pod._id, b.user)).toMatchObject({ refund_amount: 800 });
    expect(await giveUp(pod._id, b.user)).toMatchObject({ refund_amount: 800 });
    expect((await ProductOrderModel.findById(waiting._id))!.cancelled_by).toBe(`GUEST:${b.user}`);
    expect((await ProductOrderModel.findById(delivered._id))!.cancelled_at).toBeNull();
    expect((await stateOf(b)).payment.metadata).toMatchObject({ refunded_amount: 800, schedule_change_refund_amount: 600 });
    const back = await CoinTransactionModel.find({ user_id: b.payment.user_id });
    expect(back.reduce((sum, row) => sum + row.amount, 0)).toBe(80);
  });

  it('leaves a parcel the courier will not stop with the guest, unrefunded', async () => {
    const pod = await podAt();
    const b = await book(pod._id, { payment: { total: 500, metadata: { razorpay_payment_id: 'rzp_stuck', product_cost_total: 100 } } });
    await ProductOrderModel.create({
      order_no: `ord-stuck-${++seq}`,
      payment_id: b.payment._id,
      buyer_name: 'Asha',
      buyer_email: 'asha@x.com',
      items_total: 100,
      total: 100,
      channel: 'POD_SHOP',
      fulfilment_method: 'SHIP',
      fulfilment_status: 'AWB_ASSIGNED',
      pickup_location_id: 'WH-STUCK',
      shiprocket: { order_id: '901' },
      line_items: [{ product_id: new Types.ObjectId(), name: 'Leash', qty: 1, unit_cost: 100, gross: 100 }],
    });
    await move(pod._id, { pod_date_time: soon(5) });
    const warn = jest.spyOn(logs.server, 'warn').mockImplementation(() => undefined as never);
    expect(await giveUp(pod._id, b.user)).toMatchObject({ refund_amount: 400 });
    expect(warn).toHaveBeenCalledWith('podMember', 'scheduleChangeOrder', expect.anything());
    warn.mockRestore();
  });

  it('refuses after the start, after check-in, after a refund, for a stranger and for a missing pod', async () => {
    const pod = await podAt();
    const b = await book(pod._id);
    await move(pod._id, { pod_date_time: soon(5) });
    const { id } = (await ask(pod._id, b.user))!;
    const no = (over: Record<string, unknown> = {}) =>
      decideScheduleChange({ podId: String(pod._id), changeId: id, accept: false, userId: b.user, ...over });
    await expect(no({ podId: 'x' })).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
    await expect(no({ userId: String(new Types.ObjectId()) })).rejects.toMatchObject({ extensions: { code: 'CONFLICT' } });
    await TicketModel.collection.updateOne({ membership_id: b.member._id }, { $set: { status: 'CHECKED_IN' } });
    await expect(no()).rejects.toMatchObject({ extensions: { code: 'ALREADY_CHECKED_IN' } });
    await TicketModel.collection.updateOne({ membership_id: b.member._id }, { $set: { status: 'VALID' } });
    await PaymentModel.updateOne({ _id: b.payment._id }, { status: 'REFUNDED', 'metadata.refunded_amount': 500 });
    expect(await ask(pod._id, b.user)).toMatchObject({ refund_amount: 0 });
    await expect(no()).rejects.toThrow('already been refunded');
    await PodModel.updateOne({ _id: pod._id }, { pod_date_time: soon(-1) });
    await expect(no()).rejects.toThrow('already started');
    expect((await stateOf(b)).member.status).toBe('JOINED');
  });

  it('changes nothing when another refund lands in between', async () => {
    const pod = await podAt();
    const b = await book(pod._id);
    await move(pod._id, { pod_date_time: soon(5) });
    const claim = jest.spyOn(PaymentModel, 'findOneAndUpdate').mockResolvedValueOnce(null as never);
    await expect(giveUp(pod._id, b.user)).rejects.toThrow('has just changed');
    claim.mockRestore();
    const { member, ticket } = await stateOf(b);
    expect(member.status).toBe('JOINED');
    expect(ticket?.status).toBe('VALID');
  });

  it('answers with nothing to show for money when the payment row itself is gone', async () => {
    const pod = await podAt();
    const b = await book(pod._id);
    await move(pod._id, { pod_date_time: soon(5) });
    await PaymentModel.deleteOne({ _id: b.payment._id });
    expect(await ask(pod._id, b.user)).toMatchObject({ refund_amount: 0, currency_symbol: '' });
  });
});

describe('rejoining a paid booking', () => {
  it('is refused while the pod waits for its venue', async () => {
    const pod = await podAt({ venue_approval_status: 'PENDING' });
    const b = await book(pod._id, { member: { status: 'BACKED_OUT' } });
    await expect(podMemberService.rejoin(String(pod._id), b.user)).rejects.toThrow('not confirmed by the venue');
  });
});
