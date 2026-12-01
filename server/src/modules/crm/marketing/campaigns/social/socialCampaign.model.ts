import { Schema, model, type Types } from 'mongoose';
import { SOCIAL_MEDIA_TYPES, SOCIAL_POST_TYPES, type SocialMediaType, type SocialPostType } from '../../social/social.types';
import { campaignCommonFields, type CampaignCommon } from '../campaignCommon';
import { SOCIAL_CHANNELS, type SocialChannel } from '../campaign.types';
import type { Figures, Gaps } from './insights/insight.types';

/**
 * A campaign of posts on one network. Its posts are ordinary posts of the
 * Publishing queue, each carrying the campaign's id; this document holds what
 * the campaign is for, when it goes out, its tracked links, and the figures its
 * posts brought in — kept here, because a post can be deleted and an account
 * disconnected.
 */

/** Where it is, read off its posts after it is launched. */
export const SOCIAL_CAMPAIGN_STATUSES = ['DRAFT', 'SCHEDULED', 'SENDING', 'SENT', 'PARTIAL', 'FAILED', 'CANCELLED'] as const;
export type SocialCampaignStatus = (typeof SOCIAL_CAMPAIGN_STATUSES)[number];

/** One of its posts, in the order they were written, with a time of its own when it has one. */
export interface PlannedPost {
  post_id: string;
  at: Date | null;
}

/** An account it goes out on, as it was when the campaign was launched. */
export interface CampaignAccount {
  account_id: string;
  name: string;
  followers: number;
}

/** A tracked link of its own, what it stands for, and what it brought. */
export interface CampaignLinkDoc {
  short_link_id: string;
  url: string;
  short_url: string;
  label: string;
  clicks: number;
  people: number;
  signups: number;
  pod_views: number;
  checkouts: number;
  bookings: number;
  payments: number;
  revenue: number;
  last_at: Date | null;
}

/** One of its posts on one account, once it is out. */
export interface PublishedPost {
  post_id: string;
  account_id: string;
  /** The network's id of the post; empty when the network never said. */
  external_id: string;
  permalink: string;
  text: string;
  media_url: string;
  media_type: SocialMediaType | null;
  post_type: SocialPostType;
  published_at: Date;
  figures: Figures;
  gaps: Gaps;
  read_at: Date | null;
  /** When the network was last asked and still had it. */
  seen_at: Date | null;
  /** When it was noticed that the network no longer has it; null while it does, or while nobody could ask. */
  gone_at: Date | null;
  /** When somebody said they had seen that, and who. */
  acknowledged_at: Date | null;
  acknowledged_by: string | null;
}

type Common = Pick<
  CampaignCommon,
  'description' | 'utm' | 'started_at' | 'hold_until' | 'hold_reason' | 'sent_count' | 'failed_count' | 'unique_click_count' | 'conversions' | 'revenue' | 'conversions_at'
>;

export interface SocialCampaign extends Common {
  campaign_id: string;
  channel: SocialChannel;
  name: string;
  /** What it is meant to bring in, in a few words. */
  goal: string;
  account_ids: string[];
  accounts: CampaignAccount[];
  audience_name: string;
  /** A reviewer must say yes to each of its posts. */
  needs_approval: boolean;
  plan: PlannedPost[];
  status: SocialCampaignStatus;
  /** Its own planned time: a retry moves the time of a post, never this. */
  scheduled_at: Date | null;
  sent_at: Date | null;
  error: string | null;
  links: CampaignLinkDoc[];
  click_count: number;
  published: PublishedPost[];
  figures: Figures;
  gaps: Gaps;
  figures_at: Date | null;
  /** Set while its figures are being read, so two reads never cross. */
  reading_at: Date | null;
  /** When the network was last asked whether it still has the posts. */
  checked_at: Date | null;
  /** A plain string: an account that goes must not take the campaign with it. */
  created_by: string | null;
  created_at: Date;
  updated_at: Date;
}

export type SocialCampaignDoc = SocialCampaign & { _id: Types.ObjectId };

const when = { type: Date, default: null };
const count = { type: Number, default: 0 };
const text = { type: String, default: '' };
const figures = { type: Schema.Types.Mixed, default: {} };

const planSchema = new Schema<PlannedPost>({ post_id: { type: String, required: true }, at: when }, { _id: false });

const accountSchema = new Schema<CampaignAccount>({ account_id: { type: String, required: true }, name: text, followers: count }, { _id: false });

const linkSchema = new Schema<CampaignLinkDoc>(
  {
    short_link_id: { type: String, required: true },
    url: { type: String, required: true },
    short_url: { type: String, required: true },
    label: text,
    clicks: count,
    people: count,
    signups: count,
    pod_views: count,
    checkouts: count,
    bookings: count,
    payments: count,
    revenue: count,
    last_at: when,
  },
  { _id: false }
);

const publishedSchema = new Schema<PublishedPost>(
  {
    post_id: { type: String, required: true },
    account_id: { type: String, required: true },
    external_id: text,
    permalink: text,
    text,
    media_url: text,
    media_type: { type: String, enum: [...SOCIAL_MEDIA_TYPES, null], default: null },
    post_type: { type: String, enum: SOCIAL_POST_TYPES, default: 'FEED' },
    published_at: { type: Date, required: true },
    figures,
    gaps: figures,
    read_at: when,
    seen_at: when,
    gone_at: when,
    acknowledged_at: when,
    acknowledged_by: { type: String, default: null },
  },
  { _id: false, minimize: false }
);

const { description, utm, started_at, hold_until, hold_reason, sent_count, failed_count, unique_click_count, conversions, revenue, conversions_at } = campaignCommonFields;

const schema = new Schema<SocialCampaign>(
  {
    description,
    utm,
    started_at,
    hold_until,
    hold_reason,
    sent_count,
    failed_count,
    unique_click_count,
    conversions,
    revenue,
    conversions_at,
    campaign_id: { type: String, required: true, unique: true },
    channel: { type: String, enum: SOCIAL_CHANNELS, required: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    goal: { type: String, default: '', trim: true, maxlength: 200 },
    account_ids: { type: [String], default: [] },
    accounts: { type: [accountSchema], default: [] },
    audience_name: text,
    needs_approval: { type: Boolean, default: false },
    plan: { type: [planSchema], default: [] },
    status: { type: String, enum: SOCIAL_CAMPAIGN_STATUSES, default: 'DRAFT' },
    scheduled_at: when,
    sent_at: when,
    error: { type: String, default: null },
    links: { type: [linkSchema], default: [] },
    click_count: count,
    published: { type: [publishedSchema], default: [] },
    figures,
    gaps: figures,
    figures_at: when,
    reading_at: when,
    checked_at: when,
    created_by: { type: String, default: null },
  },
  // Figures nobody has read yet are an empty object, not a missing one, here and on each post.
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' }, collection: 'campaign_social_campaigns', minimize: false }
);

schema.index({ channel: 1, created_at: -1 });
// The tick: what is on its way, and what went out lately.
schema.index({ status: 1, started_at: -1 });

export const MarketingSocialCampaignModel = model<SocialCampaign>('MarketingSocialCampaign', schema);
