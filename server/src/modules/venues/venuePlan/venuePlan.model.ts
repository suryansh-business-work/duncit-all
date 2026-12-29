import { Schema, model, type Types } from 'mongoose';
import {
  OFFLINE_PLAN_METHODS,
  PAID_VENUE_PLANS,
  VENUE_PLANS,
  VENUE_PLAN_PAYMENT_METHODS,
  VENUE_PLAN_PURCHASE_STATUSES,
  type PaidVenuePlanKey,
  type VenuePlanKey,
  type VenuePlanPaymentMethod,
  type VenuePlanPurchaseStatus,
} from './venuePlan.constants';
import { copiedInTransaction } from '@utils/copiedInTransaction';

const stamps = { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } };

/** A price a Super Admin saved over the default. No row = the default price. Paise, before GST. */
export interface IVenuePlanPrice {
  _id: Types.ObjectId;
  plan: PaidVenuePlanKey;
  annual_price_paise: number;
  updated_by_id: string;
  updated_at: Date;
}

const priceSchema = new Schema<IVenuePlanPrice>(
  {
    plan: { type: String, enum: PAID_VENUE_PLANS, required: true, unique: true },
    annual_price_paise: { type: Number, required: true, min: 0 },
    updated_by_id: { type: String, default: '' },
  },
  stamps
);
export const VenuePlanPriceModel = model<IVenuePlanPrice>('VenuePlanPrice', priceSchema);

/**
 * The plan one venue holds. One row a venue, changed only by a payment that
 * was received. `version` guards each change, and `applied_purchase_ids` makes
 * applying the same payment twice do nothing.
 */
export interface IVenuePlanHolding {
  _id: Types.ObjectId;
  venue_id: Types.ObjectId;
  plan: VenuePlanKey;
  starts_at: Date | null;
  ends_at: Date | null;
  /** What the whole running term is worth before GST: the unused part is credited on an upgrade. */
  value_paise: number;
  /** The plan picked at onboarding or by the owner, before it is paid for. */
  requested_plan: VenuePlanKey | null;
  applied_purchase_ids: Types.ObjectId[];
  version: number;
  created_at: Date;
  updated_at: Date;
}

const holdingSchema = new Schema<IVenuePlanHolding>(
  {
    venue_id: { type: Schema.Types.ObjectId, ref: 'Venue', required: true, unique: true },
    plan: { type: String, enum: VENUE_PLANS, default: 'FREE' },
    starts_at: { type: Date, default: null },
    ends_at: { type: Date, default: null },
    value_paise: { type: Number, default: 0, min: 0 },
    requested_plan: { type: String, enum: [...VENUE_PLANS, null], default: null },
    applied_purchase_ids: { type: [Schema.Types.ObjectId], default: [] },
    version: { type: Number, default: 0 },
  },
  stamps
);
holdingSchema.plugin(copiedInTransaction);
export const VenuePlanHoldingModel = model<IVenuePlanHolding>('VenuePlanHolding', holdingSchema);

/** One payment for a plan, its amounts frozen when it was made. Rows are never deleted. */
export interface IVenuePlanPurchase {
  _id: Types.ObjectId;
  venue_id: Types.ObjectId;
  plan: PaidVenuePlanKey;
  price_paise: number;
  credit_paise: number;
  gst_pct: number;
  gst_paise: number;
  total_paise: number;
  method: VenuePlanPaymentMethod;
  status: VenuePlanPurchaseStatus;
  razorpay_order_id: string;
  razorpay_payment_id: string;
  /** The bank, UPI, cheque or receipt number of money an admin recorded. */
  reference: string;
  note: string;
  bought_by_id: string;
  /** The admin who recorded the money; '' for an online payment. */
  recorded_by_id: string;
  paid_at: Date | null;
  /** Set once the venue's plan was changed by this payment, with the term it ended up with. */
  applied_at: Date | null;
  starts_at: Date | null;
  ends_at: Date | null;
  checked_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

const money = { type: Number, required: true, min: 0 };
const purchaseSchema = new Schema<IVenuePlanPurchase>(
  {
    venue_id: { type: Schema.Types.ObjectId, ref: 'Venue', required: true },
    plan: { type: String, enum: PAID_VENUE_PLANS, required: true },
    price_paise: money,
    credit_paise: money,
    gst_pct: money,
    gst_paise: money,
    total_paise: money,
    method: { type: String, enum: VENUE_PLAN_PAYMENT_METHODS, required: true },
    status: { type: String, enum: VENUE_PLAN_PURCHASE_STATUSES, default: 'PENDING' },
    razorpay_order_id: { type: String, default: '' },
    razorpay_payment_id: { type: String, default: '' },
    reference: { type: String, default: '', trim: true },
    note: { type: String, default: '', trim: true },
    bought_by_id: { type: String, default: '' },
    recorded_by_id: { type: String, default: '' },
    paid_at: { type: Date, default: null },
    applied_at: { type: Date, default: null },
    starts_at: { type: Date, default: null },
    ends_at: { type: Date, default: null },
    checked_at: { type: Date, default: null },
  },
  stamps
);
purchaseSchema.plugin(copiedInTransaction);
purchaseSchema.index({ venue_id: 1, created_at: -1 }, { name: 'venue_plan_history' });
purchaseSchema.index({ status: 1, created_at: 1 }, { name: 'venue_plan_sweep' });
// The same bank slip or receipt cannot start two plans.
purchaseSchema.index(
  { method: 1, reference: 1 },
  { unique: true, partialFilterExpression: { method: { $in: [...OFFLINE_PLAN_METHODS] } }, name: 'venue_plan_reference_once' }
);
purchaseSchema.index(
  { razorpay_order_id: 1 },
  { unique: true, partialFilterExpression: { razorpay_order_id: { $gt: '' } }, name: 'venue_plan_razorpay_order' }
);
export const VenuePlanPurchaseModel = model<IVenuePlanPurchase>('VenuePlanPurchase', purchaseSchema);
