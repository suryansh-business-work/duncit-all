import { Schema, model, Types, type Document } from 'mongoose';

export type CouponScope = 'GLOBAL' | 'POD' | 'STORE';

/** One open checkout's claim on a limited coupon. */
export interface ICouponHold {
  payment_id: string;
  redeemer: string;
  expires_at: Date;
}

export const OFFER_AUDIENCES = ['ALL', 'CITY', 'MEMBERS'] as const;
export type OfferAudience = (typeof OFFER_AUDIENCES)[number];

/** What a timed offer notification said and who it went to. The code, discount
 * and expiry are the coupon's own. */
export interface ITimedOffer {
  title: string;
  message: string;
  audience: OfferAudience;
  /** One per send, so pressing Send twice sends once. */
  request_key: string;
  sent_by: Types.ObjectId;
  sent_at: Date;
  recipient_count: number;
  delivered_count: number;
}

/**
 * Discount coupon. `scope = POD` binds it to a single pod (per-pod offer codes);
 * `GLOBAL` applies to any paid pod; `STORE` only to a pet-store checkout
 * (ecomm.duncit.com). Discount is a percentage set in the backend.
 * Redemptions are tracked via `used_count` (total) + per-payment `coupon_code`
 * (for per-user limits).
 */
export interface ICoupon extends Document {
  code: string;
  description: string;
  discount_pct: number;
  scope: CouponScope;
  pod_id: Types.ObjectId | null;
  valid_from: Date | null;
  valid_until: Date | null;
  max_uses: number | null;
  per_user_limit: number | null;
  min_order_amount: number;
  used_count: number;
  is_active: boolean;
  /** STORE coupons only: the products the code applies to. Empty = the whole store. */
  product_ids: Types.ObjectId[];
  /** STORE coupons only: list the code on the store's offers page. Off keeps it private. */
  show_on_store: boolean;
  /** STORE coupons only: refused to anyone who has already ordered from the store. */
  new_customers_only: boolean;
  /** Uses taken by checkouts still open (coupon.holds.ts). Never read with the coupon. */
  holds?: ICouponHold[];
  /** Only the accounts in `member_ids` may see or use the code. */
  member_only: boolean;
  /** Never read with the coupon: a city's offer names thousands. */
  member_ids?: Types.ObjectId[];
  /** Set on a code that was sent as a timed offer notification. */
  timed_offer?: ITimedOffer | null;
  created_at: Date;
  updated_at: Date;
}

const couponSchema = new Schema<ICoupon>(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true, index: true },
    description: { type: String, default: '' },
    discount_pct: { type: Number, required: true, min: 1, max: 100 },
    scope: { type: String, enum: ['GLOBAL', 'POD', 'STORE'], default: 'GLOBAL', index: true },
    pod_id: { type: Schema.Types.ObjectId, ref: 'Pod', default: null, index: true },
    valid_from: { type: Date, default: null },
    valid_until: { type: Date, default: null },
    max_uses: { type: Number, default: null, min: 1 },
    per_user_limit: { type: Number, default: null, min: 1 },
    min_order_amount: { type: Number, default: 0, min: 0 },
    used_count: { type: Number, default: 0, min: 0 },
    is_active: { type: Boolean, default: true, index: true },
    product_ids: { type: [Schema.Types.ObjectId], ref: 'StoreProduct', default: [] },
    show_on_store: { type: Boolean, default: false },
    new_customers_only: { type: Boolean, default: false },
    holds: {
      type: [{ _id: false, payment_id: String, redeemer: String, expires_at: Date }],
      default: undefined,
      select: false,
    },
    member_only: { type: Boolean, default: false },
    member_ids: { type: [Schema.Types.ObjectId], ref: 'User', default: undefined, select: false },
    timed_offer: {
      type: new Schema<ITimedOffer>(
        {
          title: { type: String, required: true },
          message: { type: String, required: true },
          audience: { type: String, enum: OFFER_AUDIENCES, required: true },
          request_key: { type: String, required: true },
          sent_by: { type: Schema.Types.ObjectId, ref: 'User', required: true },
          sent_at: { type: Date, required: true },
          recipient_count: { type: Number, default: 0 },
          delivered_count: { type: Number, default: 0 },
        },
        { _id: false }
      ),
      default: undefined,
    },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

couponSchema.index(
  { 'timed_offer.request_key': 1 },
  { unique: true, partialFilterExpression: { 'timed_offer.request_key': { $type: 'string' } } }
);

export const CouponModel = model<ICoupon>('Coupon', couponSchema);
