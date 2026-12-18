import { Schema, model, type Document, type Types } from 'mongoose';
import { VENUE_FOOD_GST_PCT_MAX, VENUE_FOOD_TAX_MODES } from '@modules/venues/venue/venue.constants';
import type { VenueFoodTaxMode } from '@modules/venues/venue/venue.model';
import {
  POS_DISCOUNT_KINDS,
  POS_LIMITS,
  POS_ORDER_SOURCES,
  POS_ORDER_STATUSES,
  POS_ORDER_TYPES,
  POS_PAYMENT_METHODS,
  POS_PAYMENT_STATUSES,
  POS_REFUND_METHODS,
  POS_REFUND_STATUSES,
  POS_STATIONS,
  type PosDiscountKind,
  type PosOrderSource,
  type PosOrderStatus,
  type PosOrderType,
  type PosPaymentMethod,
  type PosPaymentStatus,
  type PosRefundMethod,
  type PosRefundStatus,
  type PosStation,
} from './venuePos.constants';

/**
 * A bill rung on a venue's register. Its own collection: a QR food order
 * (venueFood) is never written here, and this is never a Duncit `Payment` —
 * the money is the venue's (its Razorpay account, its drawer, its card
 * terminal), so nothing here reaches a settlement, a wallet or a payout.
 *
 * Money is whole paise. Every change is ONE guarded write on this document:
 * `version` must still be the one the change was planned on, and the client's
 * operation id goes into `ops` in the same write, so a retried request replays
 * instead of applying twice and two tills can never both win.
 */

export interface IPosModifierPick {
  group: string;
  name: string;
  price_paise: number;
}

export interface IPosLine {
  _id: Types.ObjectId;
  dish_id: Types.ObjectId;
  name: string;
  size: string;
  modifiers: IPosModifierPick[];
  note: string;
  qty: number;
  unit_paise: number;
  line_paise: number;
  station: PosStation;
  /** The kitchen ticket it went out on; null until sent. A sent line is never edited, only voided. */
  kot_id: Types.ObjectId | null;
  voided: boolean;
  voided_at: Date | null;
}

export interface IPosDiscount {
  kind: PosDiscountKind;
  /** Paise for AMOUNT, percent for PERCENT and COUPON. */
  value: number;
  coupon_code: string;
  amount_paise: number;
  reason: string;
  applied_by: string;
  approved_by_staff_id: Types.ObjectId | null;
  approved_at: Date | null;
}

export interface IPosPayment {
  _id: Types.ObjectId;
  method: PosPaymentMethod;
  amount_paise: number;
  status: PosPaymentStatus;
  client_op_id: string;
  /** The items this payment was for, when the guests split by item; empty otherwise. */
  line_ids: Types.ObjectId[];
  register_id: Types.ObjectId;
  shift_id: Types.ObjectId;
  /** The venue's Razorpay connection a UPI QR was opened on — checked and refunded on the same one. */
  razorpay_integration_id: Types.ObjectId | null;
  razorpay_qr_id: string;
  razorpay_qr_image_url: string;
  razorpay_payment_id: string;
  qr_close_by: Date | null;
  checked_at: Date | null;
  tendered_paise: number | null;
  change_paise: number | null;
  card_reference: string;
  recorded_by: string;
  failed_reason: string;
  created_at: Date;
  confirmed_at: Date | null;
}

export interface IPosRefundAllocation {
  line_id: Types.ObjectId;
  qty: number;
}

export interface IPosRefund {
  _id: Types.ObjectId;
  amount_paise: number;
  reason: string;
  method: PosRefundMethod;
  /** The UPI payment an ORIGINAL_UPI refund goes back on. */
  payment_id: Types.ObjectId | null;
  allocation: IPosRefundAllocation[];
  status: PosRefundStatus;
  client_op_id: string;
  requested_by: string;
  requested_at: Date;
  decided_by: string;
  approved_by_staff_id: Types.ObjectId | null;
  decided_at: Date | null;
  reject_reason: string;
  razorpay_refund_id: string;
  /** The shift whose drawer a CASH_DRAWER refund was paid from. */
  shift_id: Types.ObjectId | null;
  processed_at: Date | null;
}

export interface IVenuePosOrder extends Document<Types.ObjectId> {
  venue_id: Types.ObjectId;
  order_no: string;
  client_op_id: string;
  source: PosOrderSource;
  /** The register's own number for an offline sale ("L01"); empty otherwise. */
  local_no: string;
  offline_created_at: Date | null;
  type: PosOrderType;
  table_id: Types.ObjectId | null;
  table_label: string;
  guests: number;
  register_id: Types.ObjectId;
  shift_id: Types.ObjectId;
  lines: IPosLine[];
  subtotal_paise: number;
  discount: IPosDiscount | null;
  discount_paise: number;
  tax_mode: VenueFoodTaxMode;
  gst_pct: number;
  taxable_paise: number;
  tax_paise: number;
  total_paise: number;
  status: PosOrderStatus;
  held_at: Date | null;
  held_by: string;
  payments: IPosPayment[];
  refunds: IPosRefund[];
  paid_at: Date | null;
  /** The shift the order became PAID in — what a shift's order count counts. */
  paid_shift_id: Types.ObjectId | null;
  voided_at: Date | null;
  void_reason: string;
  voided_by: string;
  merged_into: Types.ObjectId | null;
  note: string;
  created_by: string;
  version: number;
  ops: string[];
  created_at: Date;
  updated_at: Date;
}

const modifierSchema = new Schema<IPosModifierPick>(
  { group: { type: String, required: true }, name: { type: String, required: true }, price_paise: { type: Number, required: true, min: 0 } },
  { _id: false }
);

const lineSchema = new Schema<IPosLine>({
  dish_id: { type: Schema.Types.ObjectId, required: true },
  name: { type: String, required: true },
  size: { type: String, default: '' },
  modifiers: { type: [modifierSchema], default: [] },
  note: { type: String, default: '', maxlength: POS_LIMITS.lineNote },
  qty: { type: Number, required: true, min: 1 },
  unit_paise: { type: Number, required: true, min: 0 },
  line_paise: { type: Number, required: true, min: 0 },
  station: { type: String, enum: POS_STATIONS, default: 'KITCHEN' },
  kot_id: { type: Schema.Types.ObjectId, ref: 'VenueKot', default: null },
  voided: { type: Boolean, default: false },
  voided_at: { type: Date, default: null },
});

const discountSchema = new Schema<IPosDiscount>(
  {
    kind: { type: String, enum: POS_DISCOUNT_KINDS, required: true },
    value: { type: Number, required: true, min: 0 },
    coupon_code: { type: String, default: '' },
    amount_paise: { type: Number, required: true, min: 0 },
    reason: { type: String, default: '', maxlength: POS_LIMITS.reason },
    applied_by: { type: String, default: '' },
    approved_by_staff_id: { type: Schema.Types.ObjectId, ref: 'VenueStaff', default: null },
    approved_at: { type: Date, default: null },
  },
  { _id: false }
);

const paymentSchema = new Schema<IPosPayment>(
  {
    method: { type: String, enum: POS_PAYMENT_METHODS, required: true },
    amount_paise: { type: Number, required: true, min: 1 },
    status: { type: String, enum: POS_PAYMENT_STATUSES, required: true },
    client_op_id: { type: String, required: true },
    line_ids: { type: [Schema.Types.ObjectId], default: [] },
    register_id: { type: Schema.Types.ObjectId, ref: 'VenueRegister', required: true },
    shift_id: { type: Schema.Types.ObjectId, ref: 'VenueShift', required: true },
    razorpay_integration_id: { type: Schema.Types.ObjectId, ref: 'PartnerIntegration', default: null },
    razorpay_qr_id: { type: String, default: '' },
    razorpay_qr_image_url: { type: String, default: '' },
    razorpay_payment_id: { type: String, default: '' },
    qr_close_by: { type: Date, default: null },
    checked_at: { type: Date, default: null },
    tendered_paise: { type: Number, default: null, min: 0 },
    change_paise: { type: Number, default: null, min: 0 },
    card_reference: { type: String, default: '', maxlength: POS_LIMITS.cardReference },
    recorded_by: { type: String, default: '' },
    failed_reason: { type: String, default: '' },
    created_at: { type: Date, required: true },
    confirmed_at: { type: Date, default: null },
  }
);

const refundSchema = new Schema<IPosRefund>({
  amount_paise: { type: Number, required: true, min: 1 },
  reason: { type: String, required: true, maxlength: POS_LIMITS.reason },
  method: { type: String, enum: POS_REFUND_METHODS, required: true },
  payment_id: { type: Schema.Types.ObjectId, default: null },
  allocation: {
    type: [new Schema<IPosRefundAllocation>({ line_id: { type: Schema.Types.ObjectId, required: true }, qty: { type: Number, required: true, min: 1 } }, { _id: false })],
    default: [],
  },
  status: { type: String, enum: POS_REFUND_STATUSES, required: true },
  client_op_id: { type: String, required: true },
  requested_by: { type: String, default: '' },
  requested_at: { type: Date, required: true },
  decided_by: { type: String, default: '' },
  approved_by_staff_id: { type: Schema.Types.ObjectId, ref: 'VenueStaff', default: null },
  decided_at: { type: Date, default: null },
  reject_reason: { type: String, default: '', maxlength: POS_LIMITS.reason },
  razorpay_refund_id: { type: String, default: '' },
  shift_id: { type: Schema.Types.ObjectId, ref: 'VenueShift', default: null },
  processed_at: { type: Date, default: null },
});

const venuePosOrderSchema = new Schema<IVenuePosOrder>(
  {
    venue_id: { type: Schema.Types.ObjectId, ref: 'Venue', required: true },
    order_no: { type: String, required: true },
    client_op_id: { type: String, required: true },
    source: { type: String, enum: POS_ORDER_SOURCES, default: 'REGISTER' },
    local_no: { type: String, default: '' },
    offline_created_at: { type: Date, default: null },
    type: { type: String, enum: POS_ORDER_TYPES, required: true },
    table_id: { type: Schema.Types.ObjectId, ref: 'VenueTable', default: null },
    table_label: { type: String, default: '' },
    guests: { type: Number, default: 1, min: 0, max: POS_LIMITS.guests },
    register_id: { type: Schema.Types.ObjectId, ref: 'VenueRegister', required: true },
    shift_id: { type: Schema.Types.ObjectId, ref: 'VenueShift', required: true },
    lines: { type: [lineSchema], default: [] },
    subtotal_paise: { type: Number, required: true, min: 0 },
    discount: { type: discountSchema, default: null },
    discount_paise: { type: Number, default: 0, min: 0 },
    tax_mode: { type: String, enum: VENUE_FOOD_TAX_MODES, default: 'INCLUSIVE' },
    gst_pct: { type: Number, default: 0, min: 0, max: VENUE_FOOD_GST_PCT_MAX },
    taxable_paise: { type: Number, required: true, min: 0 },
    tax_paise: { type: Number, default: 0, min: 0 },
    total_paise: { type: Number, required: true, min: 0 },
    status: { type: String, enum: POS_ORDER_STATUSES, default: 'OPEN' },
    held_at: { type: Date, default: null },
    held_by: { type: String, default: '' },
    payments: { type: [paymentSchema], default: [] },
    refunds: { type: [refundSchema], default: [] },
    paid_at: { type: Date, default: null },
    paid_shift_id: { type: Schema.Types.ObjectId, ref: 'VenueShift', default: null },
    voided_at: { type: Date, default: null },
    void_reason: { type: String, default: '', maxlength: POS_LIMITS.reason },
    voided_by: { type: String, default: '' },
    merged_into: { type: Schema.Types.ObjectId, ref: 'VenuePosOrder', default: null },
    note: { type: String, default: '', maxlength: POS_LIMITS.note },
    created_by: { type: String, default: '' },
    version: { type: Number, default: 0, min: 0 },
    ops: { type: [String], default: [] },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' }, collection: 'venue_pos_orders' }
);

// One bill per client operation: a retried create (or a re-synced offline sale) finds the first one.
venuePosOrderSchema.index({ venue_id: 1, client_op_id: 1 }, { unique: true });
// The receipt number is the venue's own sequence: never two #033s.
venuePosOrderSchema.index({ venue_id: 1, order_no: 1 }, { unique: true });
// The register's Orders tabs (Open / Held / Paid), newest first, and their counts.
venuePosOrderSchema.index({ venue_id: 1, status: 1, created_at: -1 });
// A shift's close: the orders it rang and the ones it took money for.
venuePosOrderSchema.index({ shift_id: 1 });
venuePosOrderSchema.index({ paid_shift_id: 1 }, { partialFilterExpression: { paid_shift_id: { $type: 'objectId' } } });
venuePosOrderSchema.index({ 'payments.shift_id': 1 });
venuePosOrderSchema.index({ 'refunds.shift_id': 1 }, { partialFilterExpression: { 'refunds.shift_id': { $type: 'objectId' } } });
// The sales report and Home: money in by when it was confirmed, refunds by when they were processed.
venuePosOrderSchema.index({ venue_id: 1, 'payments.confirmed_at': 1 });
venuePosOrderSchema.index({ venue_id: 1, 'refunds.processed_at': 1 });
venuePosOrderSchema.index({ venue_id: 1, paid_at: 1 });
// The sweep: UPI payments still waiting, and UPI refunds Razorpay has not answered yet.
venuePosOrderSchema.index(
  { 'payments.status': 1, 'payments.method': 1, 'payments.checked_at': 1 },
  { partialFilterExpression: { 'payments.status': 'PENDING' }, name: 'pos_pending_payments' }
);
venuePosOrderSchema.index({ 'refunds.status': 1 }, { partialFilterExpression: { 'refunds.status': 'PROCESSING' }, name: 'pos_processing_refunds' });
// A table's open bill.
venuePosOrderSchema.index({ table_id: 1, status: 1 }, { partialFilterExpression: { table_id: { $type: 'objectId' } } });

export const VenuePosOrderModel = model<IVenuePosOrder>('VenuePosOrder', venuePosOrderSchema);
