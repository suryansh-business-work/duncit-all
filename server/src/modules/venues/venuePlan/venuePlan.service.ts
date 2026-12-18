import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import { getGstRegistration } from '@modules/finance/finance/gstRegistration';
import { createRazorpayOrder, getRazorpayKeys, verifyRazorpaySignature } from '@modules/finance/payment/razorpay.gateway';
import { logs } from '@observability/log';
import { validate } from '@utils/validate';
import { applyPurchase, holdingOf } from './venuePlan.apply';
import { CHECKOUT_REUSE_MS, MIN_ONLINE_PAISE, PLAN_LOG, type PaidVenuePlanKey } from './venuePlan.constants';
import { planMove, quotePlan, type PlanMove } from './venuePlan.math';
import { VenuePlanHoldingModel, VenuePlanPurchaseModel, type IVenuePlanHolding, type IVenuePlanPurchase } from './venuePlan.model';
import { adoptCapture } from './venuePlan.payment';
import { venuePlanPrices } from './venuePlan.prices';
import { purchasePub, statusPub } from './venuePlan.pub';
import { planChoiceSchema, planConfirmSchema, planPaymentSchema, planPurchaseSchema } from './venuePlan.validator';

const DUPLICATE_KEY = 11000;

const refuse = (code: string, message: string): never => {
  throw new GraphQLError(message, { extensions: { code } });
};

const heldBy = (venueId: string) => VenuePlanHoldingModel.findOne({ venue_id: venueId }).lean<IVenuePlanHolding>();

const WHY_NOT: Partial<Record<PlanMove, string>> = {
  RENEW_LATER: 'This plan can be renewed in its last 60 days',
  COVERED: 'This venue already has a higher plan',
};

/** The bill for a plan right now; refused when the plan cannot be bought. */
async function billFor(venueId: string, plan: PaidVenuePlanKey, now: Date) {
  const [held, price, gst] = await Promise.all([heldBy(venueId), venuePlanPrices.of(plan), getGstRegistration()]);
  const move = planMove(held, plan, now);
  const why = WHY_NOT[move];
  if (why) refuse('VENUE_PLAN_NOT_AVAILABLE', why);
  return { move, quote: quotePlan(held, plan, price, gst.effective_gst_pct, now) };
}

async function openCheckout(row: IVenuePlanPurchase) {
  const { keyId } = await getRazorpayKeys();
  return {
    purchase: purchasePub(row),
    razorpay_key_id: keyId,
    razorpay_order_id: row.razorpay_order_id,
    amount_paise: row.total_paise,
    currency: 'INR',
  };
}

export const venuePlanService = {
  async status(venueId: string, now = new Date()) {
    return statusPub(venueId, await heldBy(venueId), now);
  },

  async quote(input: unknown) {
    const values = await validate(planPurchaseSchema, input);
    const { move, quote } = await billFor(values.venue_id, values.plan as PaidVenuePlanKey, new Date());
    return { plan: values.plan, move, ...quote };
  },

  async history(venueId: string) {
    const rows = await VenuePlanPurchaseModel.find({ venue_id: venueId }).sort({ created_at: -1 }).limit(100);
    return rows.map(purchasePub);
  },

  /** Remember the plan picked before it is paid for. It switches nothing on. */
  async choose(input: unknown) {
    const values = await validate(planChoiceSchema, input);
    const venueId = new Types.ObjectId(values.venue_id);
    await holdingOf(venueId);
    await VenuePlanHoldingModel.updateOne({ venue_id: venueId }, { $set: { requested_plan: values.plan } });
    return this.status(values.venue_id);
  },

  /** Open a Razorpay checkout on Duncit's own account. The plan stays as it is until the money is in. */
  async startOnline(input: unknown, buyerId: string) {
    const values = await validate(planPurchaseSchema, input);
    const plan = values.plan as PaidVenuePlanKey;
    const now = new Date();
    if (!(await venuePlanPrices.onSale(plan))) refuse('VENUE_PLAN_NOT_AVAILABLE', 'This plan is coming soon');
    const { quote } = await billFor(values.venue_id, plan, now);
    if (quote.total_paise < MIN_ONLINE_PAISE) refuse('VENUE_PLAN_NOT_AVAILABLE', 'Contact Duncit to make this change');

    const open = await VenuePlanPurchaseModel.findOne({
      venue_id: values.venue_id,
      plan,
      method: 'RAZORPAY',
      status: 'PENDING',
      total_paise: quote.total_paise,
      created_at: { $gte: new Date(now.getTime() - CHECKOUT_REUSE_MS) },
    });
    if (open) return openCheckout(open);

    const id = new Types.ObjectId();
    const order = await createRazorpayOrder({
      amountPaise: quote.total_paise,
      currency: 'INR',
      receipt: `vplan_${id.toHexString()}`,
      notes: { kind: 'venue_plan', plan, venue_id: values.venue_id },
    });
    const row = await VenuePlanPurchaseModel.create({
      _id: id,
      venue_id: values.venue_id,
      plan,
      ...quote,
      method: 'RAZORPAY',
      razorpay_order_id: order.id,
      bought_by_id: buyerId,
    });
    return openCheckout(row);
  },

  async purchase(id: string) {
    const row = Types.ObjectId.isValid(id) ? await VenuePlanPurchaseModel.findById(id) : null;
    return row ?? refuse('NOT_FOUND', 'This payment was not found');
  },

  /** The owner's page says it paid. The signature proves who says so; Razorpay is asked whether the money is in. */
  async confirmOnline(input: unknown) {
    const values = await validate(planConfirmSchema, input);
    const row = await this.purchase(values.purchase_id);
    if (row.status !== 'PENDING') return purchasePub(row);
    const genuine = await verifyRazorpaySignature({
      orderId: row.razorpay_order_id,
      paymentId: values.razorpay_payment_id,
      signature: values.razorpay_signature,
    });
    if (!genuine) refuse('BAD_USER_INPUT', 'This payment could not be verified');
    return purchasePub(await adoptCapture(row));
  },

  /** Money an admin has received outside Razorpay. It must be the whole bill. */
  async recordPayment(input: unknown, adminId: string) {
    const values = await validate(planPaymentSchema, input);
    const plan = values.plan as PaidVenuePlanKey;
    const now = new Date();
    const { quote } = await billFor(values.venue_id, plan, now);
    if (values.amount_paise !== quote.total_paise) {
      refuse('BAD_USER_INPUT', `The amount received must be ₹${(quote.total_paise / 100).toFixed(2)}`);
    }
    const row = await VenuePlanPurchaseModel.create({
      venue_id: values.venue_id,
      plan,
      ...quote,
      method: values.method,
      status: 'PAID',
      reference: values.reference,
      note: values.note,
      recorded_by_id: adminId,
      paid_at: now,
    }).catch((error: { code?: number }) => {
      if (error.code === DUPLICATE_KEY) return refuse('CONFLICT', 'This reference number is already recorded');
      throw error;
    });
    logs.server.info(PLAN_LOG, 'recorded', {
      adminId,
      purchaseId: row._id.toHexString(),
      venueId: values.venue_id,
      plan,
      method: values.method,
      totalPaise: quote.total_paise,
    });
    return purchasePub(await applyPurchase(row, now));
  },
};
