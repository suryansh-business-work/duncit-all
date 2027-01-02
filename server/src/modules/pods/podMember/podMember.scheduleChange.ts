/**
 * A pod's time or venue moved after somebody paid for it: that guest may keep
 * the spot or give it up for everything they paid, until the pod starts.
 * Saying nothing keeps the booking.
 *
 * The offer sits on the booking itself. Giving the spot up is the cancellation
 * refund (no back-out deduction, no wait for the spot to be refilled), claimed
 * once on the payment, so a repeated press or a retry never pays twice.
 */
import { GraphQLError } from 'graphql';
import { Types, type ClientSession } from 'mongoose';
import { logs } from '@observability/log';
import { withTransaction } from '@utils/mongoTransaction';
import { PodModel, type IPod } from '@modules/pods/pod/pod.model';
import { normalizeSeats } from '@modules/pods/pod/pod.seats';
import { releaseSeats } from '@modules/pods/pod/pod.seats.service';
import { podWhenWhereChanged, type PodWhenWhere } from '@modules/pods/pod/pod.rescheduleNotify';
import { returnCancellationMoney } from '@modules/pods/pod/pod.refundMoney';
import { TicketModel } from '@modules/pods/ticket/ticket.model';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { paymentRentalLines } from '@modules/venues/venueRental/rentalLines';
import { rentalLifecycleService } from '@modules/venues/venueRental/rentalLifecycle.service';
import { PaymentModel, type IPayment } from '@modules/finance/payment/payment.model';
import { sendSoon } from '@modules/finance/payment/payment.gatewayRefund';
import { addRefunded } from '@modules/finance/payment/payment.refundRecord';
import { cancelPodShopOrder, openPodShopOrderFilter } from '@modules/commerce/productOrder/productOrder.cancel';
import { ProductOrderModel } from '@modules/commerce/productOrder/productOrder.model';
import { refundShare } from '@modules/commerce/productOrder/productOrder.refund';
import { sendPodRefundEmail } from '@services/email/email.service';
import { BackoutRequestModel } from './backoutRequest.model';
import { PodMemberModel, type IPodMember, type IPodScheduleChange } from './podMember.model';
import { CHECKED_IN_CANCEL_MESSAGE, podHasStarted } from './podMember.freeSpot';
import { roundAmount as round2 } from '@utils/money';

const REFUND_REASON = 'The pod moved to another time or venue and the guest gave up the spot';
/** Written on the payment and the refund record: the guest chose this, nobody at Duncit did. */
const INITIATED_BY = 'GUEST';

type Booking = IPodMember & { schedule_change: IPodScheduleChange };

interface Money {
  refunded: number;
  currency: string;
}
const NO_MONEY: Money = { refunded: 0, currency: '' };

function fail(code: string, message: string): never {
  throw new GraphQLError(message, { extensions: { code } });
}

/**
 * Give every paid booking on a moved pod the choice. A guest who has not yet
 * answered an earlier move keeps the time and place they first booked as the
 * "before"; a pod moved back to exactly that has nothing left to choose.
 * Never throws: the move is already saved. Answers who has a choice to make.
 */
export async function offerScheduleChoice(pod: IPod, was: PodWhenWhere): Promise<string[]> {
  if (podHasStarted(pod)) return [];
  try {
    const bookings = await PodMemberModel.find({
      pod_id: pod._id,
      payment_id: { $ne: null },
      status: { $in: ['JOINED', 'BACKOUT_IN_PROCESS'] },
    }).select('user_id schedule_change');
    const id = new Types.ObjectId();
    const asked: string[] = [];
    for (const booking of bookings) {
      const open = booking.schedule_change?.decision ? null : booking.schedule_change;
      const from = open
        ? { pod_date_time: open.previous_date_time, venue_id: open.previous_venue_id }
        : was;
      const change = podWhenWhereChanged(from, pod)
        ? {
            change_id: id,
            changed_at: new Date(),
            previous_date_time: from.pod_date_time ?? null,
            previous_venue_id: from.venue_id ?? null,
            decision: null,
            decided_at: null,
          }
        : null;
      await PodMemberModel.updateOne({ _id: booking._id, status: { $ne: 'BACKED_OUT' } }, { $set: { schedule_change: change } });
      if (change) asked.push(String(booking.user_id));
    }
    return asked;
  } catch (error) {
    logs.server.error('podMember', 'offerScheduleChoice', { error, pod_id: String(pod._id) });
    return [];
  }
}

const venueNameOf = async (id: unknown): Promise<string> => {
  if (!id) return '';
  const venue = await VenueModel.findById(id).select('venue_name').lean();
  return venue?.venue_name ?? '';
};

const refundedSoFar = (payment: IPayment): number => Number(payment.metadata?.refunded_amount) || 0;

/** Product orders bought with a booking, as the refund reads them. */
const ordersOf = (payment: IPayment, filter: Record<string, unknown>) =>
  ProductOrderModel.find({ ...filter, payment_id: payment._id }).select('order_no total').lean();

/**
 * Everything the guest paid, less what is already back, rentals that ended on
 * their own record, and the products that stay with the guest.
 */
async function refundOf(payment: IPayment, keptGoods: number): Promise<number> {
  const rented = paymentRentalLines(payment.metadata).reduce((sum, line) => sum + line.rent + line.deposit, 0);
  const endedRentals = Math.max(0, rented - (await rentalLifecycleService.cancellableMoney(payment._id)));
  const kept = refundShare(payment, keptGoods).amount;
  return round2(Math.max(0, payment.total - refundedSoFar(payment) - endedRentals - kept));
}

const totalOf = (orders: Array<{ total: number }>): number => orders.reduce((sum, order) => sum + order.total, 0);

/** What the guest is shown before choosing: products still on their way come back too. */
async function quoteFor(payment: IPayment): Promise<number> {
  const [standing, onTheWay] = await Promise.all([
    ordersOf(payment, { cancelled_at: null }),
    ordersOf(payment, openPodShopOrderFilter()),
  ]);
  return refundOf(payment, totalOf(standing) - totalOf(onTheWay));
}

async function toPublic(pod: IPod, change: IPodScheduleChange, money: Money) {
  const [previousVenue, venue] = await Promise.all([venueNameOf(change.previous_venue_id), venueNameOf(pod.venue_id)]);
  return {
    id: String(change.change_id),
    pod_id: String(pod._id),
    previous_date_time: change.previous_date_time?.toISOString() ?? null,
    previous_venue_name: previousVenue,
    new_date_time: pod.pod_date_time.toISOString(),
    new_venue_name: venue,
    decision: change.decision,
    refund_amount: money.refunded,
    currency_symbol: money.currency,
  };
}

const paymentsOf = (bookings: Booking[]) =>
  PaymentModel.find({ _id: { $in: bookings.map((booking) => booking.payment_id) } });

const currencyOf = (payments: IPayment[]): string => payments[0]?.currency_symbol ?? '';

/** The choice this guest still has on a pod, or null when there is none to make. */
export async function myScheduleChange(podId: string, userId: string) {
  if (!Types.ObjectId.isValid(podId)) return null;
  const pod = await PodModel.findById(podId);
  if (!pod || podHasStarted(pod)) return null;
  const bookings = await PodMemberModel.find<Booking>({
    pod_id: pod._id,
    user_id: new Types.ObjectId(userId),
    status: 'JOINED',
    'schedule_change.change_id': { $exists: true },
    'schedule_change.decision': null,
  }).sort({ created_at: 1 });
  if (bookings.length === 0) return null;
  const payments = await paymentsOf(bookings);
  let total = 0;
  // One already refunded has nothing left, so it adds nothing here.
  for (const payment of payments) total += await quoteFor(payment);
  return toPublic(pod, bookings[0].schedule_change, { refunded: round2(total), currency: currencyOf(payments) });
}

/** Stop the products bought with the booking. One the courier cannot stop stays the buyer's, and is not refunded. */
async function cancelOpenOrders(payment: IPayment, userId: string): Promise<void> {
  const open = await ordersOf(payment, openPodShopOrderFilter());
  for (const order of open) {
    await cancelPodShopOrder(String(order._id), { source: 'GUEST', actor: userId, reason: REFUND_REASON }).catch((error: unknown) =>
      logs.server.warn('podMember', 'scheduleChangeOrder', { error, order_no: order.order_no })
    );
  }
}

/** Seats of the same booking still waiting to be refilled: their money is in the full refund, so the wait is over. */
async function closeOpenBackouts(booking: Booking, session?: ClientSession): Promise<void> {
  const open = await BackoutRequestModel.find({ member_id: booking._id, status: 'IN_PROCESS' }, null, { session });
  for (const request of open) {
    request.status = 'CANCELLED';
    request.events.push({ status: 'CANCELLED', backout_count: request.attempt_no, at: new Date() });
    await request.save({ session });
  }
}

/**
 * Move the money of a booking being given up, and end its rentals. Safe to run
 * again: every write is keyed on the payment. The caller sends and announces
 * what this answers once it is saved.
 */
async function moveRefund(payment: IPayment, refund: number, userId: string, session?: ClientSession) {
  const kept = await ordersOf(payment, { cancelled_at: null });
  const record = await returnCancellationMoney({
    payment,
    refund,
    pct: 100,
    // Coins spent on what the guest keeps stay spent; a cancelled order returned its own.
    coinsKept: kept.reduce((sum, order) => sum + refundShare(payment, order.total).coins, 0),
    reason: REFUND_REASON,
    initiatedBy: INITIATED_BY,
    initiatorId: userId,
    session,
  });
  return { record, ended: await rentalLifecycleService.cancelForPayment(payment._id, session) };
}

type MovedRefund = Awaited<ReturnType<typeof moveRefund>>;

async function sendRefund({ record, ended }: MovedRefund): Promise<void> {
  sendSoon([record]);
  await rentalLifecycleService.announceCancelled(ended);
}

/** The booking, its ticket, its seats, its payment and its refund, together or not at all. Null when the payment has just changed. */
async function giveUpBooking(booking: Booking, payment: IPayment, refund: number, userId: string): Promise<MovedRefund | null> {
  const now = new Date();
  return withTransaction(async (session) => {
    // A second press that read the booking before the first saved finds it answered, and moves nothing.
    const held = await PodMemberModel.findOne({ _id: booking._id, status: 'JOINED', 'schedule_change.decision': null }, { _id: 1 }, { session }).lean();
    if (!held) return null;
    // The payment first: whoever flips it owns this refund, and nothing else moves without it.
    const claimed = await PaymentModel.findOneAndUpdate(
      // Exactly as just read: another refund landing in between changes what is left to pay.
      { _id: payment._id, status: payment.status, 'metadata.refunded_amount': payment.metadata?.refunded_amount ?? null },
      [
        addRefunded(refund, {
          status: 'REFUNDED',
          // Its own figure, not `cancel_refund_amount`: the pod was not cancelled.
          'metadata.schedule_change_refund_amount': refund,
          'metadata.refund_reason': REFUND_REASON,
          'metadata.refunded_at': now.toISOString(),
          'metadata.refund_initiated_by': INITIATED_BY,
          'metadata.refund_initiator_id': userId,
        }),
      ],
      { session }
    );
    if (!claimed) return null;
    await TicketModel.updateOne({ membership_id: booking._id }, { $set: { status: 'CANCELLED' } }, { session });
    await PodMemberModel.updateOne(
      { _id: booking._id },
      {
        $set: {
          status: 'BACKED_OUT',
          backed_out_at: now,
          spot_cancelled_at: now,
          refund_status: 'PROCESSED',
          refund_payment_id: payment._id,
          active_backout_id: null,
          'schedule_change.decision': 'CANCELLED',
          'schedule_change.decided_at': now,
        },
      },
      { session }
    );
    await releaseSeats(booking.pod_id, userId, normalizeSeats(booking.seats), session);
    await closeOpenBackouts(booking, session);
    return moveRefund(claimed, refund, userId, session);
  });
}

async function emailRefund(payment: IPayment, pod: IPod, refund: number): Promise<void> {
  if (refund <= 0) return;
  await sendPodRefundEmail({
    to: payment.user_email,
    name: payment.user_name,
    pod_title: pod.pod_title,
    amount: `${payment.currency_symbol}${refund}`,
    reason: REFUND_REASON,
  }).catch((error: unknown) => logs.server.warn('podMember', 'scheduleChangeEmail', { error, payment_id: payment.payment_id }));
}

/** Give up every booking the move covers. Answers what was paid back. */
async function cancelBookings(pod: IPod, bookings: Booking[], userId: string): Promise<Money> {
  let refunded = 0;
  let currency = '';
  for (const booking of bookings) {
    const payment = await PaymentModel.findById(booking.payment_id);
    if (payment?.status !== 'SUCCESS') fail('CONFLICT', 'This booking has already been refunded.');
    const ticket = await TicketModel.findOne({ membership_id: booking._id }).select('status').lean();
    if (ticket?.status === 'CHECKED_IN') fail('ALREADY_CHECKED_IN', CHECKED_IN_CANCEL_MESSAGE);
    await cancelOpenOrders(payment, userId);
    // Read again: each cancelled order has just put its own refund on the payment.
    const current = await PaymentModel.findById(payment._id).orFail();
    const refund = await refundOf(current, totalOf(await ordersOf(current, { cancelled_at: null })));
    const moved = await giveUpBooking(booking, current, refund, userId);
    if (!moved) fail('CONFLICT', 'The payment of this booking has just changed. Please try again.');
    await sendRefund(moved);
    await emailRefund(current, pod, refund);
    refunded += refundedSoFar(current) + refund - refundedSoFar(payment);
    currency = payment.currency_symbol;
  }
  return { refunded: round2(refunded), currency };
}

/** The answer was given before. A cancellation is settled again, for one that stopped half way before the two were saved together. */
async function repeatAnswer(bookings: Booking[], accept: boolean, userId: string): Promise<Money> {
  if (accept) return NO_MONEY;
  const payments = await paymentsOf(bookings);
  let refunded = 0;
  for (const payment of payments) {
    const refund = Number(payment.metadata?.schedule_change_refund_amount) || 0;
    await sendRefund(await withTransaction((session) => moveRefund(payment, refund, userId, session)));
    refunded += refund;
  }
  return { refunded: round2(refunded), currency: currencyOf(payments) };
}

/**
 * The guest's answer. Refused once the pod has started, or when the pod moved
 * again since they were asked. The same answer sent twice is answered the same.
 */
export async function decideScheduleChange(input: { podId: string; changeId: string; accept: boolean; userId: string }) {
  const { podId, changeId, accept, userId } = input;
  const valid = Types.ObjectId.isValid(podId) && Types.ObjectId.isValid(changeId);
  const pod = valid ? await PodModel.findById(podId) : null;
  if (!pod) fail('NOT_FOUND', 'Pod not found');
  const bookings = await PodMemberModel.find<Booking>({
    pod_id: pod._id,
    user_id: new Types.ObjectId(userId),
    'schedule_change.change_id': new Types.ObjectId(changeId),
  }).sort({ created_at: 1 });
  if (bookings.length === 0) fail('CONFLICT', 'The pod changed again. Open it to see the new details.');
  const answer = accept ? 'ACCEPTED' : 'CANCELLED';
  const same = bookings.filter((booking) => booking.schedule_change.decision === answer);
  const open = bookings.filter((booking) => !booking.schedule_change.decision && booking.status === 'JOINED');
  if (open.length === 0) {
    if (same.length === 0) fail('CONFLICT', 'You have already answered this change.');
    return toPublic(pod, same[0].schedule_change, await repeatAnswer(same, accept, userId));
  }
  if (podHasStarted(pod)) fail('BAD_REQUEST', 'This pod has already started, so the booking can no longer be changed.');

  let money = NO_MONEY;
  if (accept) {
    await PodMemberModel.updateMany(
      { _id: { $in: open.map((booking) => booking._id) }, status: 'JOINED', 'schedule_change.decision': null },
      { $set: { 'schedule_change.decision': 'ACCEPTED', 'schedule_change.decided_at': new Date() } }
    );
  } else {
    money = await cancelBookings(pod, open, userId);
  }
  logs.server.info('podMember', 'decideScheduleChange', { pod_id: podId, change_id: changeId, decision: answer, refunded: money.refunded });
  const [{ schedule_change: change }] = open;
  change.decision = answer;
  return toPublic(pod, change, money);
}
