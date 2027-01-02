import { Schema, model, Types, type Document } from 'mongoose';
import {
  commissionWaivedSchema,
  podCommissionOfferSchema,
} from '@modules/engagement/commissionOffer/commissionOffer.snapshot.model';
import type { CommissionWaived, PodCommissionOffer } from '@modules/engagement/commissionOffer/commissionOffer.rules';
import { copiedInTransaction } from '@utils/copiedInTransaction';
import { releaseTaxSchema, type IReleaseTax } from './taxDeduction.model';
import { commissionInvoiceSchema, type ICommissionInvoice } from './commissionInvoice.model';

/** VENUE_RENTAL: a venue's rented-item money (rent less Duncit's rental
 * commission, plus deposits it kept) — raised by the rentals sweep, never by a
 * completion. */
export type PaymentReleaseKind = 'VENUE_BILLING' | 'HOST_PAYMENT' | 'CLUB_ADMIN' | 'ECOMM_PAYMENT' | 'VENUE_RENTAL';
export type PaymentReleaseStatus = 'PENDING' | 'APPROVED' | 'REJECTED';
export type PaymentReleaseApprovalType = 'FULL' | 'PARTIAL';

export interface IPaymentReleaseMedia {
  url: string;
  type: 'IMAGE' | 'VIDEO';
}

// Snapshot of the settlement waterfall that produced this release's amount, so
// the payout PDF + Host Share UI can render the exact lines without
// recomputing. version 1 = legacy venue-bill reimbursement lines; version 2 =
// GST-inclusive share-of-pool waterfall (the extra fields below). Historical
// snapshots are never recomputed — each renders under the math that made it.
export interface IPaymentReleaseBreakdown {
  collected_total: number;
  venue_bill: number;
  gst_pct: number;
  gst_amount: number;
  duncit_pct: number;
  duncit_amount: number;
  payout_pct: number;
  payout_amount: number;
  // v2 waterfall lines (0 on v1 docs). share/commission are THIS party's side;
  // duncit_revenue is the pod-level total (fee + both commissions + unallocated
  // pool) — stamped on both releases, aggregated from HOST_PAYMENT only.
  version: number;
  net_amount: number;
  platform_fee_pct: number;
  platform_fee_amount: number;
  pool_amount: number;
  club_admin_pct: number;
  club_admin_amount: number;
  share_pct: number;
  share_amount: number;
  commission_pct: number;
  commission_amount: number;
  duncit_revenue: number;
  /**
   * The attendance this payout was computed from, frozen at completion.
   *
   * A pod settles on the seats a host scanned in, so without these a reviewer
   * reading the release later cannot tell a small payout from a wrong one —
   * and re-deriving it is impossible, because a later scan would change the
   * answer. 0 on v1/v2 docs written before attendance drove the money.
   */
  attended_seats: number;
  booked_seats: number;
  /** Money from the attended bookings — the amount the waterfall started from. */
  attended_total: number;
  /**
   * The venue's booked slot price at completion, and whether the final bill
   * (`venue_bill`) was paid on top of it rather than instead of it. Together
   * with the bill they are how the venue's amount was arrived at — frozen,
   * because a slot's price can be edited after the pod ran. 0 / false on docs
   * written before a bill could change the venue's money.
   */
  venue_slot_price: number;
  include_slot_price: boolean;
  /** How the slot was priced and what its charge used. Absent on docs written
   * before pricing modes existed (= FLAT, no pax, no overtime). */
  venue_pricing_mode?: 'FLAT' | 'HOURLY' | 'PER_PAX';
  venue_pax?: number;
  venue_overtime_hours?: number;
  venue_overtime_amount?: number;
  /** An agreed per-guest booking's minimum and the people the roster counted. 0 on older docs. */
  venue_min_guests?: number;
  venue_people_counted?: number;
  /** Extra charges on the bill paid on top of the agreed amount. 0 on older docs. */
  venue_extra_amount?: number;
  /** The agreed offer's model and rate. Absent on older docs and bookings made before offers. */
  venue_agreed_model?: string | null;
  venue_agreed_rate?: number | null;
  /** The venue booking's pricing switches, frozen at completion. Absent on older docs = both on top. */
  venue_gst_inclusive?: boolean;
  venue_commission_inclusive?: boolean;
  /** Whether venue_bill set the venue's money (false = recorded as evidence
   * only). Absent on releases written before this was recorded. */
  venue_bill_applied?: boolean | null;
  /** Payouts beyond what the pod's takings fund (the host remainder below
   * zero), frozen at completion. 0 on older releases. */
  funding_shortfall?: number;
  /** Duncit Coins converted into this payout at ₹1 each (Duncit-funded),
   * frozen at completion. 0 on older releases. */
  coins_converted?: number;
  /** The commission offers this pod settled with, and what they took off
   * Duncit's lines. Absent on older releases and on a pod without one. */
  commission_offers?: PodCommissionOffer[];
  commission_waived?: CommissionWaived | null;
}

export interface IPaymentRelease extends Document {
  release_id: string;
  /**
   * The completion this release was created by — every payout one Complete Pod
   * submission asks for shares it, which is what lets Finance review a pod's
   * request as one row. Null on docs written before releases were grouped (and
   * on manual ones); those group by their pod instead.
   */
  batch_id?: string | null;
  kind: PaymentReleaseKind;
  status: PaymentReleaseStatus;
  pod_id: Types.ObjectId;
  pod_title: string;
  venue_id?: Types.ObjectId | null;
  /** The beneficiary USER: the host on HOST_PAYMENT, the club's admin on
   * CLUB_ADMIN releases, the product seller on ECOMM_PAYMENT (VENUE_BILLING
   * resolves through venue_id instead). */
  host_user_id?: Types.ObjectId | null;
  beneficiary_name: string;
  beneficiary_email: string;
  amount_requested: number;
  bill_url: string;
  evidence_media: IPaymentReleaseMedia[];
  notes: string;
  requested_by?: Types.ObjectId | null;
  requested_at: Date;
  reviewed_by?: Types.ObjectId | null;
  reviewed_at?: Date | null;
  approval_type?: PaymentReleaseApprovalType | null;
  approved_amount?: number | null;
  approval_reason?: string;
  /** Who funds the snapshot's funding_shortfall, as the approving reviewer
   * stated it. Empty when there was no shortfall. */
  shortfall_funding_note?: string;
  breakdown?: IPaymentReleaseBreakdown | null;
  /** On ECOMM_PAYMENT: what buyers paid for the seller's goods, before Duncit's commission. */
  sale_gross_amount?: number | null;
  /** On ECOMM_PAYMENT: Duncit's commission on that sale, as taken off at creation. */
  sale_commission_amount?: number | null;
  /** On an ECOMM_PAYMENT raised before the sale was recorded: the host was paid
   * since, without invoicing the seller, so this request's approval still must. */
  invoice_due?: boolean;
  /** Duncit's tax invoice for that commission, issued at approval. Null when none was. */
  commission_invoice?: ICommissionInvoice | null;
  /** TDS and TCS withheld, frozen at approval. Null while neither was switched on. */
  tax?: IReleaseTax | null;
  created_at: Date;
  updated_at: Date;
}

const releaseMediaSchema = new Schema<IPaymentReleaseMedia>(
  {
    url: { type: String, required: true, trim: true },
    type: { type: String, enum: ['IMAGE', 'VIDEO'], default: 'IMAGE' },
  },
  { _id: false }
);

const releaseBreakdownSchema = new Schema<IPaymentReleaseBreakdown>(
  {
    collected_total: { type: Number, default: 0 },
    venue_bill: { type: Number, default: 0 },
    gst_pct: { type: Number, default: 0 },
    gst_amount: { type: Number, default: 0 },
    duncit_pct: { type: Number, default: 0 },
    duncit_amount: { type: Number, default: 0 },
    payout_pct: { type: Number, default: 0 },
    payout_amount: { type: Number, default: 0 },
    version: { type: Number, default: 1 },
    net_amount: { type: Number, default: 0 },
    platform_fee_pct: { type: Number, default: 0 },
    platform_fee_amount: { type: Number, default: 0 },
    pool_amount: { type: Number, default: 0 },
    club_admin_pct: { type: Number, default: 0 },
    club_admin_amount: { type: Number, default: 0 },
    share_pct: { type: Number, default: 0 },
    share_amount: { type: Number, default: 0 },
    commission_pct: { type: Number, default: 0 },
    commission_amount: { type: Number, default: 0 },
    duncit_revenue: { type: Number, default: 0 },
    attended_seats: { type: Number, default: 0 },
    booked_seats: { type: Number, default: 0 },
    attended_total: { type: Number, default: 0 },
    venue_slot_price: { type: Number, default: 0 },
    include_slot_price: { type: Boolean, default: false },
    venue_pricing_mode: { type: String, enum: ['FLAT', 'HOURLY', 'PER_PAX'], default: 'FLAT' },
    venue_pax: { type: Number, default: 0 },
    venue_overtime_hours: { type: Number, default: 0 },
    venue_overtime_amount: { type: Number, default: 0 },
    venue_min_guests: { type: Number, default: 0 },
    venue_people_counted: { type: Number, default: 0 },
    venue_extra_amount: { type: Number, default: 0 },
    venue_agreed_model: { type: String, default: null },
    venue_agreed_rate: { type: Number, default: null },
    venue_gst_inclusive: { type: Boolean, default: false },
    venue_commission_inclusive: { type: Boolean, default: false },
    venue_bill_applied: { type: Boolean, default: null },
    funding_shortfall: { type: Number, default: 0, min: 0 },
    coins_converted: { type: Number, default: 0, min: 0 },
    commission_offers: { type: [podCommissionOfferSchema], default: [] },
    commission_waived: { type: commissionWaivedSchema, default: null },
  },
  { _id: false }
);

const paymentReleaseSchema = new Schema<IPaymentRelease>(
  {
    release_id: { type: String, required: true, unique: true, index: true },
    batch_id: { type: String, default: null, index: true },
    kind: {
      type: String,
      enum: ['VENUE_BILLING', 'HOST_PAYMENT', 'CLUB_ADMIN', 'ECOMM_PAYMENT', 'VENUE_RENTAL'],
      required: true,
      index: true,
    },
    status: { type: String, enum: ['PENDING', 'APPROVED', 'REJECTED'], default: 'PENDING', index: true },
    pod_id: { type: Schema.Types.ObjectId, ref: 'Pod', required: true, index: true },
    pod_title: { type: String, required: true, trim: true },
    venue_id: { type: Schema.Types.ObjectId, ref: 'Venue', default: null, index: true },
    host_user_id: { type: Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    beneficiary_name: { type: String, required: true, trim: true },
    // Where the statement is mailed, blank for an account that joined with a
    // number alone. The money follows the user id, never this address.
    beneficiary_email: { type: String, default: '', trim: true, lowercase: true },
    amount_requested: { type: Number, required: true, min: 0 },
    bill_url: { type: String, default: '', trim: true },
    evidence_media: { type: [releaseMediaSchema], default: [] },
    notes: { type: String, default: '', trim: true, maxlength: 2000 },
    requested_by: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    requested_at: { type: Date, default: () => new Date() },
    reviewed_by: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    reviewed_at: { type: Date, default: null },
    approval_type: { type: String, enum: ['FULL', 'PARTIAL'], default: null },
    approved_amount: { type: Number, default: null, min: 0 },
    approval_reason: { type: String, default: '', trim: true, maxlength: 2000 },
    shortfall_funding_note: { type: String, default: '', trim: true, maxlength: 2000 },
    breakdown: { type: releaseBreakdownSchema, default: null },
    sale_gross_amount: { type: Number, default: null, min: 0 },
    sale_commission_amount: { type: Number, default: null, min: 0 },
    invoice_due: { type: Boolean, default: false },
    commission_invoice: { type: commissionInvoiceSchema, default: null },
    tax: { type: releaseTaxSchema, default: null },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);
paymentReleaseSchema.plugin(copiedInTransaction);

paymentReleaseSchema.index({ status: 1, created_at: -1 });
paymentReleaseSchema.index({ pod_id: 1, kind: 1, status: 1 });
// A pod owes each party one payout at a time; one Finance turned down can be asked for again. Rental
// payouts are left out: a pod can owe its venue several, as damage claims arrive later.
paymentReleaseSchema.index(
  { pod_id: 1, kind: 1, venue_id: 1, host_user_id: 1 },
  {
    unique: true,
    name: 'one_live_release_per_party',
    partialFilterExpression: {
      kind: { $in: ['VENUE_BILLING', 'HOST_PAYMENT', 'CLUB_ADMIN', 'ECOMM_PAYMENT'] },
      status: { $in: ['PENDING', 'APPROVED'] },
    },
  }
);

export const PaymentReleaseModel = model<IPaymentRelease>('PaymentRelease', paymentReleaseSchema);