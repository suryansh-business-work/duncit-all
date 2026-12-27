import { Schema, model, type InferSchemaType, type Types } from 'mongoose';
import { BOOST_GOALS, BOOST_STATUSES, SEGMENT_KINDS } from './boost.types';

const timestamps = { createdAt: 'created_at', updatedAt: 'updated_at' } as const;

const citySchema = new Schema(
  { key: { type: String, required: true }, name: { type: String, default: '' }, region: { type: String, default: '' } },
  { _id: false }
);

const figures = {
  spend: { type: Number, default: 0 },
  impressions: { type: Number, default: 0 },
  reach: { type: Number, default: 0 },
  link_clicks: { type: Number, default: 0 },
};

const segmentSchema = new Schema(
  { kind: { type: String, enum: SEGMENT_KINDS, required: true }, label: { type: String, required: true }, ...figures },
  { _id: false }
);

/**
 * One Instagram post boosted as a Meta ad. Money is kept in the ad account's
 * own currency, in whole units (rupees), never in Meta's minor units.
 */
const boostSchema = new Schema(
  {
    /** The browser's key for one press of Create, so a double click makes one ad. */
    request_id: { type: String, required: true, unique: true },
    account_id: { type: String, required: true, index: true },
    account_name: { type: String, default: '' },
    media_id: { type: String, required: true },
    permalink: { type: String, default: '' },
    caption: { type: String, default: '' },
    goal: { type: String, enum: BOOST_GOALS, required: true },
    link_url: { type: String, default: '' },
    daily_budget: { type: Number, required: true },
    days: { type: Number, required: true },
    /** What all its days may spend together, when that was set; Meta itself stops there. */
    total_budget: { type: Number, default: null },
    /** Boosts with the same key share one limit: a workflow's budget. */
    budget_key: { type: String, default: null, index: true },
    currency: { type: String, required: true },
    cities: { type: [citySchema], default: [] },
    age_min: { type: Number, required: true },
    age_max: { type: Number, required: true },
    status: { type: String, enum: BOOST_STATUSES, default: 'CREATING', index: true },
    error: { type: String, default: '' },
    campaign_id: { type: String, default: '' },
    adset_id: { type: String, default: '' },
    ad_id: { type: String, default: '' },
    created_by: { type: String, default: '' },
    activated_by: { type: String, default: '' },
    activated_at: { type: Date, default: null },
    end_at: { type: Date, default: null },
    /** Meta's last word on the ad: its delivery state, why review refused it, and its figures. */
    delivery_status: { type: String, default: '' },
    review_feedback: { type: String, default: '' },
    metrics: { type: new Schema({ ...figures, frequency: { type: Number, default: 0 } }, { _id: false }), default: null },
    segments: { type: [segmentSchema], default: [] },
    read_at: { type: Date, default: null },
    read_error: { type: String, default: '' },
  },
  { timestamps }
);
boostSchema.index({ created_at: -1 });

export type SocialBoostDoc = InferSchemaType<typeof boostSchema> & { _id: Types.ObjectId; created_at: Date };
export const SocialBoostModel = model('SocialBoost', boostSchema);
