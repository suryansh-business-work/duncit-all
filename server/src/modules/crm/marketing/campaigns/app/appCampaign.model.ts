import { Schema, model, type Types } from 'mongoose';
import { OFFICIAL_STATUS_MEDIA_TYPES, type OfficialStatusMediaType } from '@modules/engagement/officialStatus/officialStatus.model';
import { campaignCommonFields, type CampaignCommon } from '../campaignCommon';
import { APP_CHANNELS, CAMPAIGN_DEVICES, type AppChannel, type CampaignDevice } from '../campaign.types';

/** Who an app campaign is for: a saved list, or every open account. */
export const APP_AUDIENCES = ['ALL_USERS', 'AUDIENCE_LIST'] as const;
export type AppAudience = (typeof APP_AUDIENCES)[number];

export const APP_STATUSES = ['DRAFT', 'SCHEDULED', 'SENDING', 'PAUSED', 'SENT', 'FAILED', 'CANCELLED', 'LIVE', 'ENDED'] as const;
export type AppStatus = (typeof APP_STATUSES)[number];

export interface NotificationContent {
  title: string;
  body: string;
  image_url: string;
  link_url: string;
  /** In the inbox only, with no push. */
  silent: boolean;
}

export interface PopupContent {
  image_url: string;
  cta_label: string;
  cta_url: string;
  close_button_enabled: boolean;
}

export interface StatusContent {
  media_url: string;
  media_type: OfficialStatusMediaType;
  caption: string;
  link_url: string;
}

/** What it says: only its own channel's is set. */
export interface AppContent {
  notification: NotificationContent | null;
  popup: PopupContent | null;
  status: StatusContent | null;
}

export interface AppLink {
  url: string;
  kind: 'LINK' | 'CTA';
}

/**
 * A notification, a popup or a status shown to the members of an audience. The
 * campaign decides who and when; what the apps read is the document it makes:
 * a Notification, an AppPopup or an OfficialStatus carrying its campaign_id.
 */
export interface AppCampaign extends CampaignCommon {
  campaign_id: string;
  channel: AppChannel;
  name: string;
  audience: AppAudience;
  audience_list_id: Types.ObjectId | null;
  devices: CampaignDevice[];
  content: AppContent;
  /** The tracked links, tags and all, as members are given them. */
  links: AppLink[];
  status: AppStatus;
  scheduled_at: Date | null;
  /** A popup or a status: when it stops being shown. Null with open_ended is until somebody ends it. */
  ends_at: Date | null;
  open_ended: boolean;
  /** When it finished. */
  sent_at: Date | null;
  error: string | null;
  created_by: string | null;
  refs: { notification_id: Types.ObjectId | null; popup_id: Types.ObjectId | null; status_id: Types.ObjectId | null };
  /** When a live one's CRM list was last looked through for new matches. */
  refreshed_at: Date | null;
  recipient_count: number;
  /** People it is known to have reached on a device: a push was taken, or their app was handed it. */
  delivered_count: number;
  /** People who opened, read or saw it, and how many times everybody did. */
  opened_count: number;
  open_count: number;
  dismissed_count: number;
  click_count: number;
  /** Devices that took the push, and that refused it. */
  push_delivered: number;
  push_failed: number;
  created_at: Date;
  updated_at: Date;
}

export type AppCampaignDoc = AppCampaign & { _id: Types.ObjectId };

const text = (max: number) => ({ type: String, default: '', trim: true, maxlength: max });
const count = { type: Number, default: 0, min: 0 };
const ref = { type: Schema.Types.ObjectId, default: null };

const notificationSchema = new Schema<NotificationContent>(
  { title: text(120), body: text(1000), image_url: text(600), link_url: text(600), silent: { type: Boolean, default: false } },
  { _id: false }
);

const popupSchema = new Schema<PopupContent>(
  { image_url: text(600), cta_label: text(60), cta_url: text(500), close_button_enabled: { type: Boolean, default: true } },
  { _id: false }
);

const statusSchema = new Schema<StatusContent>(
  { media_url: text(600), media_type: { type: String, enum: OFFICIAL_STATUS_MEDIA_TYPES, default: 'IMAGE' }, caption: text(300), link_url: text(600) },
  { _id: false }
);

const linkSchema = new Schema<AppLink>({ url: { type: String, required: true }, kind: { type: String, enum: ['LINK', 'CTA'], required: true } }, { _id: false });

const schema = new Schema<AppCampaignDoc>(
  {
    campaign_id: { type: String, required: true, unique: true },
    channel: { type: String, enum: APP_CHANNELS, required: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    audience: { type: String, enum: APP_AUDIENCES, required: true },
    audience_list_id: { type: Schema.Types.ObjectId, ref: 'AudienceList', default: null },
    devices: { type: [String], enum: CAMPAIGN_DEVICES, default: [...CAMPAIGN_DEVICES] },
    content: {
      notification: { type: notificationSchema, default: null },
      popup: { type: popupSchema, default: null },
      status: { type: statusSchema, default: null },
    },
    links: { type: [linkSchema], default: [] },
    status: { type: String, enum: APP_STATUSES, default: 'DRAFT' },
    scheduled_at: { type: Date, default: null },
    ends_at: { type: Date, default: null },
    open_ended: { type: Boolean, default: false },
    sent_at: { type: Date, default: null },
    error: { type: String, default: null },
    // A name, not a reference: a campaign outlives the account that made it.
    created_by: { type: String, default: null, trim: true },
    refs: { notification_id: ref, popup_id: ref, status_id: ref },
    refreshed_at: { type: Date, default: null },
    recipient_count: count,
    delivered_count: count,
    opened_count: count,
    open_count: count,
    dismissed_count: count,
    click_count: count,
    push_delivered: count,
    push_failed: count,
    ...campaignCommonFields,
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' }, collection: 'campaign_app_campaigns' }
);

schema.index({ status: 1, scheduled_at: 1 });
schema.index({ channel: 1, created_at: -1 });

export const AppCampaignModel = model<AppCampaignDoc>('MarketingAppCampaign', schema);
