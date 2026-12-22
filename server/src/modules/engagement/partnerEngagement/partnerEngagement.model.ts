import mongoose, { Schema, type Document, type Types } from 'mongoose';

/** Who an Engagement row is about: one onboarded partner record of each kind. */
export const ENGAGEMENT_PARTNER_KINDS = ['HOST', 'VENUE', 'CLUB_ADMIN', 'BRAND'] as const;
export type EngagementPartnerKind = (typeof ENGAGEMENT_PARTNER_KINDS)[number];

/**
 * One onboarded partner's engagement numbers, one row each, refreshed by the
 * engagement sweep (partnerEngagement.refresh.ts).
 *
 * The numbers come out of pods, brand orders, the clickstream, logs, tickets and
 * calls. Keeping them on one row is what lets the Engagement table filter and
 * sort on any of them across every partner, which a join per page could not.
 * Nothing here is a source of truth: a refresh rewrites every row from the
 * records it was read from.
 */
export interface IEngagementPartner extends Document {
  _id: Types.ObjectId;
  /** `KIND:ref_id`, unique, so a refresh upserts the same row. */
  key: string;
  kind: EngagementPartnerKind;
  /** The Host / Venue / ClubAdminProfile / EcommBrand document. */
  ref_id: Types.ObjectId;
  ref_no: string;
  /** The partner's own account, the one that signs in (null if none is linked). */
  user_id: Types.ObjectId | null;
  name: string;
  phone: string;
  email: string;
  city: string;
  is_active: boolean;
  onboarded_at: Date | null;
  pods_total: number;
  pods_conducted: number;
  pods_upcoming: number;
  pods_last_30d: number;
  last_pod_at: Date | null;
  next_pod_at: Date | null;
  clubs_count: number;
  units_sold: number;
  orders_count: number;
  revenue: number;
  last_sale_at: Date | null;
  last_seen_at: Date | null;
  platforms: string[];
  events_30d: number;
  sessions_30d: number;
  last_event_at: Date | null;
  errors_30d: number;
  open_tickets: number;
  tickets_total: number;
  reports_total: number;
  calls_count: number;
  last_contacted_at: Date | null;
  /** The latest of account activity, a clickstream event, a pod held and a sale. */
  last_activity_at: Date | null;
  refreshed_at: Date;
}

const num = { type: Number, default: 0 };
const date = { type: Date, default: null };

const partnerSchema = new Schema<IEngagementPartner>(
  {
    key: { type: String, required: true, unique: true },
    kind: { type: String, enum: ENGAGEMENT_PARTNER_KINDS, required: true, index: true },
    ref_id: { type: Schema.Types.ObjectId, required: true },
    ref_no: { type: String, default: '' },
    user_id: { type: Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    name: { type: String, default: '' },
    phone: { type: String, default: '' },
    email: { type: String, default: '' },
    city: { type: String, default: '' },
    is_active: { type: Boolean, default: true },
    onboarded_at: date,
    pods_total: num,
    pods_conducted: num,
    pods_upcoming: num,
    pods_last_30d: num,
    last_pod_at: date,
    next_pod_at: date,
    clubs_count: num,
    units_sold: num,
    orders_count: num,
    revenue: num,
    last_sale_at: date,
    last_seen_at: date,
    platforms: { type: [String], default: [] },
    events_30d: num,
    sessions_30d: num,
    last_event_at: date,
    errors_30d: num,
    open_tickets: num,
    tickets_total: num,
    reports_total: num,
    calls_count: num,
    last_contacted_at: date,
    last_activity_at: date,
    refreshed_at: { type: Date, required: true },
  },
  { collection: 'engagement_partners' }
);

partnerSchema.index({ kind: 1, last_activity_at: -1 });
partnerSchema.index({ last_activity_at: -1 });
partnerSchema.index({ pods_total: -1 });

export const EngagementPartnerModel =
  (mongoose.models.EngagementPartner as mongoose.Model<IEngagementPartner>) ||
  mongoose.model<IEngagementPartner>('EngagementPartner', partnerSchema);

/** Engagement > Settings: when a partner counts as inactive, and whether their row turns red. */
export interface IEngagementSettings extends Document {
  singleton_key: string;
  inactive_after_days: number;
  highlight_inactive: boolean;
  updated_by: string;
  updated_at: Date;
}

const settingsSchema = new Schema<IEngagementSettings>(
  {
    singleton_key: { type: String, required: true, unique: true },
    inactive_after_days: { type: Number, default: 30 },
    highlight_inactive: { type: Boolean, default: true },
    updated_by: { type: String, default: '' },
  },
  { collection: 'engagement_settings', timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

export const EngagementSettingsModel =
  (mongoose.models.EngagementSettings as mongoose.Model<IEngagementSettings>) ||
  mongoose.model<IEngagementSettings>('EngagementSettings', settingsSchema);
