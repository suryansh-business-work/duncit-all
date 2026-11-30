import { Schema, model, type Types } from 'mongoose';
import { SOCIAL_CHANNELS, type SocialChannel } from '../campaign.types';
import type { Figures, Gaps } from './insights/insight.types';

/**
 * What a network said on one day: of a post, its figures as they stood by the
 * end of it; of an account, what that day alone brought. A synced post is
 * overwritten on every read, so how it grew is only here.
 */
export interface SocialPostInsight {
  account_id: string;
  platform: SocialChannel;
  /** The network's id of the post; empty for the account itself. */
  external_id: string;
  /** Empty for the account itself, which may be in several campaigns. */
  campaign_id: string;
  /** yyyy-MM-dd in the admin's time zone. */
  day: string;
  figures: Figures;
  gaps: Gaps;
  read_at: Date;
}

export type SocialPostInsightDoc = SocialPostInsight & { _id: Types.ObjectId };

const figures = { type: Schema.Types.Mixed, default: {} };

const schema = new Schema<SocialPostInsight>(
  {
    account_id: { type: String, required: true },
    platform: { type: String, enum: SOCIAL_CHANNELS, required: true },
    external_id: { type: String, default: '' },
    campaign_id: { type: String, default: '' },
    day: { type: String, required: true },
    figures,
    gaps: figures,
    read_at: { type: Date, required: true },
  },
  { collection: 'campaign_social_insights', minimize: false }
);

// One per post, or account, per day: the last read of the day is the day's.
schema.index({ account_id: 1, external_id: 1, day: 1 }, { unique: true });
schema.index({ campaign_id: 1, day: 1 });

export const SocialPostInsightModel = model<SocialPostInsight>('SocialPostInsight', schema);
