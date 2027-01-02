import { Schema } from 'mongoose';
import type { BrandPodShopPolicy } from './podShopPolicy.rules';

/** The brand record's `pod_shop_policy` sub-document. */
export const podShopPolicySchema = new Schema<BrandPodShopPolicy>(
  {
    returns_allowed: { type: Boolean, default: null },
    return_window_days: { type: Number, default: null, min: 1 },
    delivery_fee: { type: Number, default: null, min: 0 },
    free_delivery_min: { type: Number, default: null, min: 0 },
    commission_returned_on_refund: { type: Boolean, default: null },
    customer_care_phone: { type: String, default: '', trim: true, maxlength: 30 },
    customer_care_email: { type: String, default: '', trim: true, lowercase: true, maxlength: 254 },
  },
  { _id: false }
);
