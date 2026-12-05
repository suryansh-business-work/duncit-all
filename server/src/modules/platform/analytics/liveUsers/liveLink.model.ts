import { Schema, model, type Document, type Types } from 'mongoose';
import { LIVE_RANGES, type LiveRange } from './liveUsers.window';
import { LIVE_PLATFORM_FILTERS, type LivePlatformFilter } from './liveUsers.place';

/**
 * A share link to the Real-Time Users dashboard (Admin > User Management).
 *
 * The token is the only key a PUBLIC link has, so it is 192 random bits and
 * never listed back after creation except to its maker's console. A PASSWORD
 * link also needs the password (stored as a bcrypt hash, never returned); a
 * SIGNED_IN link needs a console session with a dashboard role.
 *
 * Whatever the access, a link only ever opens the dashboard's TOTALS — counts
 * per platform and place, never a person — and it ends at `expires_at` or the
 * moment it is revoked. Who made and who revoked it stay on the record.
 */

export const LIVE_LINK_ACCESS = ['PUBLIC', 'PASSWORD', 'SIGNED_IN'] as const;
export type LiveLinkAccess = (typeof LIVE_LINK_ACCESS)[number];

export interface LiveLinkFilter {
  range: LiveRange;
  country: string | null;
  state: string | null;
  location_id: string | null;
  platform: LivePlatformFilter | null;
}

export interface ILiveLink extends Document {
  token: string;
  label: string;
  access: LiveLinkAccess;
  password_hash: string | null;
  /** Bumped when the password changes, so an unlocked screen must be unlocked again. */
  password_version: number;
  filter: LiveLinkFilter;
  short_code: string | null;
  short_url: string | null;
  expires_at: Date;
  revoked_at: Date | null;
  revoked_by: Types.ObjectId | null;
  created_by: Types.ObjectId;
  view_count: number;
  last_viewed_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

const filterSchema = new Schema<LiveLinkFilter>(
  {
    range: { type: String, enum: LIVE_RANGES, default: 'TODAY' },
    country: { type: String, default: null, trim: true },
    state: { type: String, default: null, trim: true },
    location_id: { type: String, default: null, trim: true },
    platform: { type: String, enum: [...LIVE_PLATFORM_FILTERS, null], default: null },
  },
  { _id: false }
);

const liveLinkSchema = new Schema<ILiveLink>(
  {
    token: { type: String, required: true, unique: true },
    label: { type: String, required: true, trim: true },
    access: { type: String, enum: LIVE_LINK_ACCESS, required: true },
    password_hash: { type: String, default: null, select: false },
    password_version: { type: Number, default: 1 },
    filter: { type: filterSchema, default: () => ({}) },
    short_code: { type: String, default: null },
    short_url: { type: String, default: null },
    expires_at: { type: Date, required: true },
    revoked_at: { type: Date, default: null },
    revoked_by: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    created_by: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    view_count: { type: Number, default: 0, min: 0 },
    last_viewed_at: { type: Date, default: null },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' }, collection: 'live_dashboard_links' }
);

liveLinkSchema.index({ created_at: -1 });

export const LiveLinkModel = model<ILiveLink>('LiveDashboardLink', liveLinkSchema);
