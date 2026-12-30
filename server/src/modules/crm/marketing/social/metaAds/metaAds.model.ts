import { Schema, model, type Types } from 'mongoose';
import type { MetaCampaignSnapshot } from './metaAds.types';

const timestamps = { createdAt: 'created_at', updatedAt: 'updated_at' } as const;
const count = { type: Number, default: 0 };
const money = { type: Number, default: null };

const platformSchema = new Schema(
  { platform: { type: String, default: '' }, spend: count, impressions: count, clicks: count, link_clicks: count },
  { _id: false }
);

const adSchema = new Schema(
  {
    ad_id: { type: String, required: true },
    adset_id: { type: String, default: '' },
    name: { type: String, default: '' },
    adset_name: { type: String, default: '' },
    link_urls: { type: [String], default: [] },
    platforms: { type: [platformSchema], default: [] },
  },
  { _id: false }
);

export type MetaAdCampaignDoc = MetaCampaignSnapshot & {
  _id: Types.ObjectId;
  ad_account_id: string;
  currency: string;
  synced_at: Date;
};

/**
 * A campaign of an ad account, as last read from Meta. Kept when Meta stops
 * answering for it, so history outlives Meta's 37 months.
 */
const campaignSchema = new Schema(
  {
    ad_account_id: { type: String, required: true },
    campaign_id: { type: String, required: true },
    currency: { type: String, default: '' },
    name: { type: String, default: '' },
    objective: { type: String, default: '' },
    status: { type: String, default: '' },
    daily_budget: money,
    lifetime_budget: money,
    budget_level: { type: String, enum: ['CAMPAIGN', 'AD_SET', null], default: null },
    created_time: { type: Date, default: null },
    start_time: { type: Date, default: null },
    stop_time: { type: Date, default: null },
    spend: count,
    impressions: count,
    reach: count,
    clicks: count,
    link_clicks: count,
    results: money,
    result_type: { type: String, default: '' },
    cost_per_result: money,
    instagram_spend: count,
    facebook_spend: count,
    other_spend: count,
    targeted_places: { type: [String], default: [] },
    ads: { type: [adSchema], default: [] },
    synced_at: { type: Date, required: true },
  },
  { timestamps }
);
campaignSchema.index({ ad_account_id: 1, campaign_id: 1 }, { unique: true });
campaignSchema.index({ created_time: -1 });

export const MetaAdCampaignModel = model<MetaAdCampaignDoc>('MetaAdCampaign', campaignSchema);

/** How the last read of each ad account went; `running` keeps two reads from overlapping. */
const syncSchema = new Schema(
  {
    ad_account_id: { type: String, required: true, unique: true },
    name: { type: String, default: '' },
    currency: { type: String, default: '' },
    running: { type: Boolean, default: false },
    started_at: { type: Date, default: null },
    last_synced_at: { type: Date, default: null },
    campaigns: count,
    error: { type: String, default: '' },
  },
  { timestamps }
);

export const MetaAdSyncModel = model('MetaAdSync', syncSchema);
