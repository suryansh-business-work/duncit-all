import { Schema, model, Types, type Document } from 'mongoose';
import { copiedInTransaction } from '@utils/copiedInTransaction';

export type PaymentStatus = 'PENDING' | 'SUCCESS' | 'FAILED' | 'REFUNDED';
export type PaymentTargetType = 'POD' | 'PRODUCT' | 'GIFT_CARD' | 'OTHER';

/**
 * Every thing checkout is supposed to do after the money lands, in execution
 * order. They used to be eight unrecorded best-effort calls, so a booking that
 * came out half-built left nothing behind saying which half failed.
 */
export type PaymentStepKey =
  | 'PAYMENT_CAPTURED'
  | 'INVOICE_NUMBER'
  | 'SEATS_CLAIMED'
  | 'MEMBERSHIP'
  | 'TICKET'
  | 'LEADERBOARD_POINTS'
  | 'PRODUCT_ORDERS'
  | 'STOCK_ADJUSTED'
  | 'RENTALS_BOOKED'
  | 'GIFT_CARD_ISSUED'
  | 'COUPON_REDEEMED'
  | 'COINS_REDEEMED'
  | 'COINS_EARNED'
  | 'BACKOUT_FILL'
  | 'LINK_ATTRIBUTION'
  | 'TICKET_EMAIL'
  | 'INVOICE_PDF'
  | 'RECEIPT_EMAIL'
  | 'GIFT_CARD_EMAIL'
  | 'SHIPMENT'
  /** The one step that belongs to a payment that did NOT book: the buyer being
   * told so. Everything above it runs only when the money landed a booking. */
  | 'PAYMENT_FAILED_NOTICE';

export type PaymentStepStatus = 'PENDING' | 'DONE' | 'SKIPPED' | 'FAILED';

export interface IPaymentStep {
  key: PaymentStepKey;
  status: PaymentStepStatus;
  /** Why it was skipped, or the failure message. Empty when it simply worked. */
  detail: string;
  /** Ids of the documents this step created (membership id, ticket id, order ids...). */
  refs: string[];
  at: Date | null;
}

/**
 * How far finalization got. CORE_DONE means the booking core committed and only
 * the deferred side effects (PDF, email, shipment) are outstanding; FAILED means
 * the core rolled back and Finance has money to answer for.
 */
export type PaymentFinalizeState = 'NOT_STARTED' | 'CORE_DONE' | 'COMPLETE' | 'FAILED';

export interface IBillingDetails {
  name: string;
  email: string;
  phone: string;
  gstin: string;
  line1: string;
  line2: string;
  landmark: string;
  city: string;
  state: string;
  pincode: string;
  country: string;
}

export interface IPayment extends Document {
  payment_id: string;
  invoice_no: string | null;
  /** Null only for a pet-store GUEST checkout — the payer is then its email. */
  user_id: Types.ObjectId | null;
  user_name: string;
  user_email: string;
  user_phone: string | null;
  billing_address: string;
  billing: IBillingDetails;
  checkout_url: string;
  target_type: PaymentTargetType;
  pod_id: Types.ObjectId | null;
  description: string;
  subtotal: number;
  platform_fee_pct: number;
  platform_fee_amount: number;
  gst_pct: number;
  gst_amount: number;
  total: number;
  /** What rounding the bill UP to a whole rupee added (0 ≤ x < 1), already
   * inside `total`. Never taxable and never part of a fee, commission or
   * settlement — see payment.roundoff.ts. Absent on older payments: read as 0. */
  round_off: number;
  currency_symbol: string;
  coupon_code: string | null;
  coupon_discount: number;
  /** Duncit Coins the buyer spent on this payment (1 coin = 1 rupee off). Like
   * the coupon, they cut the gross before GST, so total == amount charged. */
  coins_redeemed: number;
  /** The member's unlocked Smart Incentive, frozen at checkout: rupees taken off
   * the ticket money (never add-on products) before the coupon, coins and GST,
   * so `total` is already net of it — host-funded by construction. 0 when none
   * applied. */
  smart_incentive_amount: number;
  /** The offer's percentage that produced `smart_incentive_amount` (0 when none). */
  smart_incentive_pct: number;
  status: PaymentStatus;
  gateway: string;
  gateway_ref: string | null;
  paid_at: Date | null;
  metadata: Record<string, any>;
  steps: IPaymentStep[];
  finalize_state: PaymentFinalizeState;
  finalize_attempts: number;
  finalized_at: Date | null;
  finalize_error: string | null;
  /** Money captured but the booking core could not be written — Finance must refund. */
  needs_refund: boolean;
  /** Duncit Coins this payment earned the buyer (mirror of the CREDIT ledger row). */
  coins_earned: number;
  /** When the reconciler's capture sweep last looked at this payment. It is the
   * sweep's cursor: without it the batch limit pins every sweep to the same
   * newest rows and anything behind them ages out of the window unexamined. */
  reconcile_checked_at: Date | null;
  /** When a phase-2 run last claimed this payment. The lease that stops the
   * fire-and-forget run and the reconciler's sweep from both booking the same
   * shipment or sending the same receipt twice. */
  side_effects_lease_at: Date | null;
  /** How many times the reconciler has re-run phase 2 for this payment. Its
   * retry budget: a step that fails permanently (a dead courier credential, an
   * address the mail server rejects) would otherwise re-hit that service every
   * five minutes forever and, inside a bounded batch, hold newer payments back. */
  side_effect_attempts: number;
  created_at: Date;
  updated_at: Date;
}

// The finalization audit trail. Stored on the payment rather than in its own
// collection because a step only means anything next to the money that caused
// it, and Finance reads them together on the Payment Logs detail page.
const paymentStepSchema = new Schema<IPaymentStep>(
  {
    key: { type: String, required: true },
    status: { type: String, enum: ['PENDING', 'DONE', 'SKIPPED', 'FAILED'], default: 'PENDING' },
    detail: { type: String, default: '' },
    refs: { type: [String], default: [] },
    at: { type: Date, default: null },
  },
  { _id: false }
);

// Structured billing snapshot — frozen on the payment so the invoice bill-to
// prints the exact address the buyer entered, independent of later profile edits.
const billingSchema = new Schema<IBillingDetails>(
  {
    name: { type: String, default: '', trim: true, maxlength: 160 },
    email: { type: String, default: '', trim: true, lowercase: true, maxlength: 254 },
    phone: { type: String, default: '', trim: true, maxlength: 24 },
    gstin: { type: String, default: '', trim: true, uppercase: true, maxlength: 20 },
    line1: { type: String, default: '', trim: true, maxlength: 200 },
    line2: { type: String, default: '', trim: true, maxlength: 200 },
    landmark: { type: String, default: '', trim: true, maxlength: 160 },
    city: { type: String, default: '', trim: true, maxlength: 120 },
    state: { type: String, default: '', trim: true, maxlength: 120 },
    pincode: { type: String, default: '', trim: true, maxlength: 12 },
    country: { type: String, default: 'India', trim: true, maxlength: 80 },
  },
  { _id: false }
);

const paymentSchema = new Schema<IPayment>(
  {
    payment_id: { type: String, required: true, unique: true, index: true },
    invoice_no: { type: String, default: null, index: true },
    user_id: { type: Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    user_name: { type: String, required: true },
    user_email: { type: String, required: true },
    user_phone: { type: String, default: null },
    billing_address: { type: String, default: '' },
    billing: { type: billingSchema, default: () => ({}) },
    checkout_url: { type: String, default: '' },
    target_type: { type: String, enum: ['POD', 'PRODUCT', 'GIFT_CARD', 'OTHER'], default: 'POD' },
    pod_id: { type: Schema.Types.ObjectId, ref: 'Pod', default: null, index: true },
    description: { type: String, default: '' },
    subtotal: { type: Number, required: true, min: 0 },
    platform_fee_pct: { type: Number, default: 0 },
    platform_fee_amount: { type: Number, default: 0 },
    gst_pct: { type: Number, default: 0 },
    gst_amount: { type: Number, default: 0 },
    total: { type: Number, required: true, min: 0 },
    round_off: { type: Number, default: 0, min: 0, max: 0.99 },
    currency_symbol: { type: String, default: '₹' },
    coupon_code: { type: String, default: null, index: true },
    coupon_discount: { type: Number, default: 0, min: 0 },
    coins_redeemed: { type: Number, default: 0, min: 0 },
    smart_incentive_amount: { type: Number, default: 0, min: 0 },
    smart_incentive_pct: { type: Number, default: 0, min: 0, max: 90 },
    status: { type: String, enum: ['PENDING', 'SUCCESS', 'FAILED', 'REFUNDED'], default: 'PENDING' },
    gateway: { type: String, default: 'DUMMY' },
    gateway_ref: { type: String, default: null },
    paid_at: { type: Date, default: null },
    metadata: { type: Schema.Types.Mixed, default: {} },
    steps: { type: [paymentStepSchema], default: [] },
    finalize_state: {
      type: String,
      enum: ['NOT_STARTED', 'CORE_DONE', 'COMPLETE', 'FAILED'],
      default: 'NOT_STARTED',
    },
    finalize_attempts: { type: Number, default: 0 },
    finalized_at: { type: Date, default: null },
    finalize_error: { type: String, default: null },
    needs_refund: { type: Boolean, default: false },
    coins_earned: { type: Number, default: 0, min: 0 },
    reconcile_checked_at: { type: Date, default: null },
    side_effects_lease_at: { type: Date, default: null },
    side_effect_attempts: { type: Number, default: 0, min: 0 },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);
paymentSchema.plugin(copiedInTransaction);

paymentSchema.index({ status: 1, created_at: -1 });
// The reconciler's sweep: every payment stuck short of COMPLETE, newest first.
paymentSchema.index({ finalize_state: 1, created_at: -1 });
// The held-refund release sweep, which asks "what is due by now?" every few
// minutes. PARTIAL on purpose: held refunds are a handful of rows out of every
// payment ever taken, and an index over all of them to find them would be the
// scan it is meant to replace.
paymentSchema.index(
  { 'metadata.refund_hold_release_at': 1 },
  { partialFilterExpression: { 'metadata.refund_hold': true } }
);

// Finance > User Refund Logs, which lists every payment carrying a refund stamp
// newest-refund-first. PARTIAL for the same reason as the hold sweep above: the
// refunded are a slice of every payment ever taken, and the page's own filter
// carries this exact predicate, so the planner can sort straight off the index
// instead of scanning the collection.
paymentSchema.index(
  { 'metadata.refunded_at': -1 },
  { partialFilterExpression: { 'metadata.refunded_at': { $exists: true } } }
);

// Finance > Round Offs, which lists only the payments rounding added something
// to, newest first. PARTIAL like the two above: most bills are already whole,
// and the page's base filter carries this exact predicate.
paymentSchema.index(
  { created_at: -1 },
  { name: 'round_off_created_at', partialFilterExpression: { round_off: { $gt: 0 } } }
);

// Loyalty > Smart Incentive's conversions: only the bookings an unlocked offer
// priced, by month. PARTIAL like the round-off index above, and for the same
// reason — they are a slice of every payment and the dashboard filters on it.
paymentSchema.index(
  { created_at: -1 },
  { name: 'smart_incentive_created_at', partialFilterExpression: { smart_incentive_amount: { $gt: 0 } } }
);

// The Razorpay webhook finds the payment a `payment.failed` / `payment.captured`
// belongs to by its order id. PARTIAL: only Razorpay checkouts carry one.
paymentSchema.index(
  { 'metadata.razorpay_order_id': 1 },
  { partialFilterExpression: { 'metadata.razorpay_order_id': { $exists: true } } }
);

// Payment Trace and every table's Razorpay-id search match these exactly. With
// them every branch of that `$or` is indexed, so a pasted id never scans the
// collection. PARTIAL: only Razorpay checkouts carry them.
paymentSchema.index(
  { gateway_ref: 1 },
  { name: 'gateway_ref_trace', partialFilterExpression: { gateway_ref: { $type: 'string' } } }
);
paymentSchema.index(
  { 'metadata.razorpay_payment_id': 1 },
  { name: 'razorpay_payment_id_trace', partialFilterExpression: { 'metadata.razorpay_payment_id': { $exists: true } } }
);
paymentSchema.index(
  { 'metadata.razorpay_refund_ids': 1 },
  { name: 'razorpay_refund_ids_trace', partialFilterExpression: { 'metadata.razorpay_refund_ids': { $exists: true } } }
);

// The dates of one multi-date booking of a (now retired) recurring pod, found
// together when the first date's payment is verified. Partial: most payments
// are not grouped.
paymentSchema.index(
  { 'metadata.checkout_group.id': 1 },
  { partialFilterExpression: { 'metadata.checkout_group.id': { $exists: true } } }
);

export const PaymentModel = model<IPayment>('Payment', paymentSchema);
