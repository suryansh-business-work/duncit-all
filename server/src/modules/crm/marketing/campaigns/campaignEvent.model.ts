import { Schema, model, type Types } from 'mongoose';
import { CAMPAIGN_CHANNELS, CAMPAIGN_EVENT_KINDS, CAMPAIGN_PERSON_TYPES, type CampaignChannel, type CampaignEventKind, type CampaignPersonType } from './campaign.types';

/** Where we learned of it: the open pixel, a picture, a link, the app itself, AiSensy, or the mail app's unsubscribe button. */
export const EVENT_SOURCES = ['PIXEL', 'IMAGE', 'LINK', 'APP', 'AISENSY', 'MAIL_APP', 'PAGE'] as const;
export type EventSource = (typeof EVENT_SOURCES)[number];

/**
 * One thing one person did with one campaign, when and on what. The recipient
 * row keeps the first and last of each; this keeps all of them.
 *
 * The collection's name ends in "events" so the table change log leaves it out:
 * a reader opening an email is not an edit somebody made.
 */
export interface CampaignEvent {
  channel: CampaignChannel;
  campaign_id: string;
  /** The recipient row it belongs to; null when the link was followed without one. */
  recipient_id: Types.ObjectId | null;
  person_type: CampaignPersonType | null;
  person_id: Types.ObjectId | null;
  kind: CampaignEventKind;
  /** Which of the campaign's links, for a click. */
  link_index: number | null;
  url: string;
  source: EventSource;
  at: Date;
  platform: string;
  device_type: string;
  os: string;
  browser: string;
  country: string;
  region: string;
  city: string;
  /** Opened or followed by a mail server or scanner: kept, and never counted. */
  machine: boolean;
}

export type CampaignEventDoc = CampaignEvent & { _id: Types.ObjectId };

const schema = new Schema<CampaignEvent>(
  {
    channel: { type: String, enum: CAMPAIGN_CHANNELS, required: true },
    campaign_id: { type: String, required: true },
    recipient_id: { type: Schema.Types.ObjectId, default: null },
    person_type: { type: String, enum: [...CAMPAIGN_PERSON_TYPES, null], default: null },
    // A reference when they are an account, so a deleted account's go with it.
    person_id: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    kind: { type: String, enum: CAMPAIGN_EVENT_KINDS, required: true },
    link_index: { type: Number, default: null },
    url: { type: String, default: '' },
    source: { type: String, enum: EVENT_SOURCES, required: true },
    at: { type: Date, required: true },
    platform: { type: String, default: '' },
    device_type: { type: String, default: '' },
    os: { type: String, default: '' },
    browser: { type: String, default: '' },
    country: { type: String, default: '' },
    region: { type: String, default: '' },
    city: { type: String, default: '' },
    machine: { type: Boolean, default: false },
  },
  { collection: 'campaign_events' }
);

const KEEP_SECONDS = 400 * 24 * 60 * 60;

schema.index({ campaign_id: 1, kind: 1, at: -1 });
schema.index({ recipient_id: 1, at: 1 });
// How long what people did is kept: thirteen months, so a year can be compared with the one before.
schema.index({ at: 1 }, { expireAfterSeconds: KEEP_SECONDS });

export const CampaignEventModel = model<CampaignEvent>('CampaignEvent', schema);
