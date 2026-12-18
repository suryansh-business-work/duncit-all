import { Types } from 'mongoose';
import { z } from 'zod';
import { createRazorpayUpiQr } from '@modules/finance/payment/razorpay.qrCode';
import { razorpayKeysFor } from '@modules/venues/venueFood/venueFoodOrder.shared';
import { idField, parseInput } from '@modules/venues/venueDevice/venueSmart.shared';
import { POS_ERROR, POS_LIMITS, POS_POWER, POS_UPI_QR_MINUTES, POS_UPI_RECHECK_MS, type PosPaymentMethod } from './venuePos.constants';
import { posCashChange } from './venuePos.math';
import { badField, fail, money, notFound, openShiftOf, opIdField, recordPosEvent, type VenueActor } from './venuePos.shared';
import { loadPosVenue } from './venuePos.venue';
import { committedPaise } from './venuePosOrder.lines';
import { VenuePosOrderModel, type IPosPayment, type IVenuePosOrder } from './venuePosOrder.model';
import { orderAndActor, type PosCaller } from './venuePosOrder.service';
import { assertLive, changeOrder, loadOrder } from './venuePosOrder.write';
import { VenueRegisterModel } from './venueRegister.model';
import { auditPaymentStart, failPayment, paidFields, paymentIn, reconcileUpiPayment } from './venuePosPayment.settle';

/**
 * Taking money on a bill: a UPI QR on the venue's own Razorpay account, cash
 * (change worked out here, never by the register), or a card swiped on the
 * venue's own terminal and recorded. Every payment names the shift whose
 * drawer it went into, and no payment may take a bill past its total.
 */

const amountField = z.number({ error: 'Enter the amount' }).int({ message: 'Enter the amount in whole paise' }).min(1, { message: 'Enter an amount' });

/** The items a share is for, when the guests split the bill by item. Left out for any other payment. */
const itemsField = z.array(idField('Choose a valid item')).max(POS_LIMITS.linesPerOrder).nullish();

const upiSchema = z.object({ order_id: idField('Choose a valid bill'), client_op_id: opIdField, amount_paise: amountField, line_ids: itemsField });
const checkSchema = z.object({ order_id: idField('Choose a valid bill'), payment_id: idField('Choose a valid payment') });
const cashSchema = z.object({
  order_id: idField('Choose a valid bill'),
  client_op_id: opIdField,
  amount_paise: z.number({ error: 'Enter the amount' }).int({ message: 'Enter the amount in whole paise' }).min(0),
  tendered_paise: z.number({ error: 'Enter the cash received' }).int({ message: 'Enter the cash in whole paise' }).min(0),
  line_ids: itemsField,
});
const cardSchema = z.object({
  order_id: idField('Choose a valid bill'),
  client_op_id: opIdField,
  amount_paise: amountField,
  card_reference: z.string({ error: 'Enter the card slip reference' }).trim().min(2, { message: 'Enter the card slip reference' }).max(POS_LIMITS.cardReference),
  line_ids: itemsField,
});

/** The till money is taken at: a REGISTER device's own till, otherwise the bill's. */
export async function tillShift(actor: VenueActor, order: Pick<IVenuePosOrder, 'register_id' | 'venue_id'>) {
  const own = actor.kind === 'DEVICE' && actor.role === 'REGISTER'
    ? await VenueRegisterModel.findOne({ device_id: new Types.ObjectId(actor.deviceId), venue_id: order.venue_id, active: true }).select('_id').lean()
    : null;
  if (actor.kind === 'DEVICE' && actor.role === 'REGISTER' && !own) fail(POS_ERROR.shiftRequired, 'This device is not set up as a register');
  return openShiftOf(own?._id ?? order.register_id);
}

interface NewPayment {
  method: PosPaymentMethod;
  amount_paise: number;
  /** The items it is for, when splitting by item. */
  line_ids: readonly string[] | null | undefined;
  confirmed: boolean;
  extra: Partial<IPosPayment>;
}

/** The items of a by-item share: on the bill, and not in another payment already (a failed one frees them). */
function shareItems(order: IVenuePosOrder, wanted: readonly string[]): Types.ObjectId[] {
  const onBill = new Set(order.lines.filter((line) => !line.voided).map((line) => line._id.toHexString()));
  const taken = new Set(order.payments.filter((each) => each.status !== 'FAILED').flatMap((each) => each.line_ids.map((id) => id.toHexString())));
  return [...new Set(wanted)].map((id) => {
    if (!onBill.has(id)) badField('line_ids', 'Choose items that are on this bill');
    if (taken.has(id)) badField('line_ids', 'One of these items is already in another payment');
    return new Types.ObjectId(id);
  });
}

/** Add one payment in one guarded write, refusing anything past what the bill still needs. */
async function addPayment(order: IVenuePosOrder, opId: string, actor: VenueActor, shift: { _id: Types.ObjectId; register_id: Types.ObjectId }, next: NewPayment) {
  const paymentId = new Types.ObjectId();
  const change = await changeOrder(order._id, opId, (current) => {
    assertLive(current);
    const due = current.total_paise - committedPaise(current);
    if (next.amount_paise > due) fail(POS_ERROR.overpayment, `Only ${due} paise is still due on this bill`);
    const lineIds = shareItems(current, next.line_ids ?? []);
    const now = new Date();
    return {
      $push: {
        payments: {
          _id: paymentId,
          method: next.method,
          amount_paise: next.amount_paise,
          status: next.confirmed ? 'CONFIRMED' : 'PENDING',
          client_op_id: opId,
          line_ids: lineIds,
          register_id: shift.register_id,
          shift_id: shift._id,
          recorded_by: actor.label,
          created_at: now,
          confirmed_at: next.confirmed ? now : null,
          ...next.extra,
        },
      },
      ...(next.confirmed ? { $set: paidFields(current, next.amount_paise, shift._id) } : {}),
    };
  });
  const payment = change.order.payments.find((each) => each.client_op_id === opId) ?? notFound('Payment');
  if (change.applied) await auditPaymentStart(change.before, change.order, payment, actor);
  return { order: change.order, payment };
}

/** A bill discounted to nothing is settled without money: there is nothing to take. */
async function settleZeroBill(order: IVenuePosOrder, opId: string, shiftId: Types.ObjectId) {
  return (await changeOrder(order._id, opId, (current) => {
    assertLive(current);
    if (current.total_paise !== 0) badField('amount_paise', 'Enter an amount');
    return { $set: { status: 'PAID', paid_at: new Date(), paid_shift_id: shiftId } };
  })).order;
}

export const venuePosPaymentService = {
  /** A single-use QR for exactly this amount, on the venue's own Razorpay account. */
  async startUpi(caller: PosCaller, raw: unknown) {
    const input = parseInput(upiSchema, raw);
    const { order, actor } = await orderAndActor(caller, input.order_id, POS_POWER.payments);
    const shift = await tillShift(actor, order);
    const venue = await loadPosVenue(order.venue_id);
    const integrationId = venue.razorpayIntegrationId ?? fail(POS_ERROR.gateway, 'Connect the venue’s Razorpay account to take UPI');
    const keys = await razorpayKeysFor(integrationId);
    const added = await addPayment(order, input.client_op_id, actor, shift, {
      method: 'UPI',
      amount_paise: input.amount_paise,
      line_ids: input.line_ids,
      confirmed: false,
      extra: { razorpay_integration_id: integrationId },
    });
    if (added.payment.razorpay_qr_id || added.payment.status !== 'PENDING') return added;
    let qr;
    try {
      qr = await createRazorpayUpiQr({
        amountPaise: added.payment.amount_paise,
        name: venue.name || 'Venue',
        description: `Bill ${added.order.order_no}`,
        closeBy: new Date(Date.now() + POS_UPI_QR_MINUTES * 60_000),
        notes: { kind: 'venue_pos', order_no: added.order.order_no, payment_id: added.payment._id.toHexString() },
        account: keys,
      });
    } catch (error) {
      await failPayment(added.order, added.payment._id, 'Razorpay could not make the QR', actor);
      throw error;
    }
    const order2 = await VenuePosOrderModel.findOneAndUpdate(
      { _id: order._id, payments: { $elemMatch: { _id: added.payment._id, status: 'PENDING' } } },
      { $set: { 'payments.$.razorpay_qr_id': qr.id, 'payments.$.razorpay_qr_image_url': qr.image_url, 'payments.$.qr_close_by': new Date(qr.close_by * 1000) } },
      { new: true }
    );
    // Decided elsewhere while the QR was being made (it is then not shown): answer with the bill as it is now.
    const current = order2 ?? (await loadOrder(order._id));
    return { order: current, payment: paymentIn(current, added.payment._id.toHexString()) };
  },

  /** Ask Razorpay now. At most every few seconds per payment, however often the till polls. */
  async checkUpi(caller: PosCaller, raw: unknown) {
    const input = parseInput(checkSchema, raw);
    const { order, actor } = await orderAndActor(caller, input.order_id, POS_POWER.payments);
    const payment = paymentIn(order, input.payment_id);
    const fresh = payment.checked_at && Date.now() - payment.checked_at.getTime() < POS_UPI_RECHECK_MS;
    const after = fresh ? order : await reconcileUpiPayment(order, payment, actor);
    return { order: after, payment: paymentIn(after, input.payment_id) };
  },

  async recordCash(caller: PosCaller, raw: unknown) {
    const input = parseInput(cashSchema, raw);
    const { order, actor } = await orderAndActor(caller, input.order_id, POS_POWER.payments);
    const shift = await tillShift(actor, order);
    if (input.amount_paise === 0) return { order: await settleZeroBill(order, input.client_op_id, shift._id), payment: null };
    const change = money(() => posCashChange(input.amount_paise, input.tendered_paise));
    return addPayment(order, input.client_op_id, actor, shift, {
      method: 'CASH',
      amount_paise: input.amount_paise,
      line_ids: input.line_ids,
      confirmed: true,
      extra: { tendered_paise: input.tendered_paise, change_paise: change },
    });
  },

  /** A card swiped on the venue's own terminal: recorded by the cashier with the slip's reference, and audited. */
  async recordCard(caller: PosCaller, raw: unknown) {
    const input = parseInput(cardSchema, raw);
    const { order, actor } = await orderAndActor(caller, input.order_id, POS_POWER.payments);
    const shift = await tillShift(actor, order);
    return addPayment(order, input.client_op_id, actor, shift, {
      method: 'CARD',
      amount_paise: input.amount_paise,
      line_ids: input.line_ids,
      confirmed: true,
      extra: { card_reference: input.card_reference },
    });
  },
};
