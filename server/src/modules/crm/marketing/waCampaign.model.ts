import { Schema, model, type Document, type Types } from 'mongoose';
import { campaignCommonFields, type CampaignCommon } from './campaigns/campaignCommon';

/** Newsletter subscribers are deliberately absent: a WhatsApp send needs a
 * phone number, and a subscriber row only ever carries an email address.
 *
 * SPECIFIC_USERS and MANUAL_NUMBERS are the two "just these people" sends:
 * the first picks accounts (their saved number is used), the second carries
 * numbers that may belong to nobody with an account at all. */
export type WaCampaignAudience =
  | 'ALL_USERS'
  | 'AUDIENCE_LIST'
  | 'SPECIFIC_USERS'
  | 'MANUAL_NUMBERS';

export const WA_CAMPAIGN_AUDIENCES: WaCampaignAudience[] = [
  'ALL_USERS',
  'AUDIENCE_LIST',
  'SPECIFIC_USERS',
  'MANUAL_NUMBERS',
];
/** SCHEDULED is waiting for its hour and can still be cancelled; CANCELLED is
 * one that never ran, which is a different fact from one that ran and failed.
 * DRAFT and PAUSED are the campaign screens' own. */
export type WaCampaignStatus = 'DRAFT' | 'SCHEDULED' | 'SENDING' | 'PAUSED' | 'SENT' | 'FAILED' | 'CANCELLED';

/** A link a message carries: one in its text, on a button of ours, or a fixed button AiSensy counts. */
export type WaLinkKind = 'TEXT' | 'BUTTON' | 'CTA';

export interface WaTrackedLink {
  url: string;
  kind: WaLinkKind;
  click_count: number;
}

export interface WaCampaignButton {
  index: number;
  value: string;
  /** Where a button of ours opens; its `value` is then each person's own code. */
  url: string;
}

export interface WaCampaignDoc extends Document<Types.ObjectId>, CampaignCommon {
  campaign_id: string;
  name: string;
  wa_campaign_name: string;
  /** AiSensy's id for that campaign, which its delivery figures are read by. */
  aisensy_campaign_id: string;
  audience: WaCampaignAudience;
  audience_list_id: Types.ObjectId | null;
  user_ids: Types.ObjectId[];
  contacts: { name: string; extension: string; number: string }[];
  template_name: string;
  template_category: string;
  msg_rate: number;
  template_params: string[];
  /** People with no name on record get it too. */
  include_unnamed: boolean;
  media: { url: string; filename: string } | null;
  buttons: WaCampaignButton[];
  tracked_links: WaTrackedLink[];
  status: WaCampaignStatus;
  scheduled_at: Date | null;
  repeat_every_days: number;
  series_id: string;
  recipient_count: number;
  delivered_count: number;
  read_count: number;
  replied_count: number;
  click_count: number;
  /** When AiSensy's delivery figures were last read. */
  synced_at: Date | null;
  sync_error: string;
  /** What the wallet held when it started. */
  wallet_before: number | null;
  /** What AiSensy billed for its delivered messages; null until it has said. */
  billed_cost: number | null;
  billed_messages: number;
  /** When AiSensy last answered what it billed, whether or not there was anything yet. */
  billed_at: Date | null;
  error: string | null;
  sent_at: Date | null;
  created_by: Types.ObjectId | null;
  created_at: Date;
  updated_at: Date;
}

/** One typed-in recipient: the name AiSensy records and the number to reach,
 * kept apart so the country code is never guessed. */
const waManualContactSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    extension: { type: String, required: true, trim: true, maxlength: 5 },
    number: { type: String, required: true, trim: true, maxlength: 15 },
  },
  { _id: false }
);

/** The header asset a media template sends. AiSensy fetches the URL itself, so
 * it is stored exactly as it was given — a link, never a file. */
const waMediaSchema = new Schema(
  {
    url: { type: String, required: true, trim: true, maxlength: 2048 },
    filename: { type: String, default: '', trim: true, maxlength: 255 },
  },
  { _id: false }
);

/** What filled one CTA button's dynamic link. The index is the button's
 * position on the template, which is how AiSensy addresses it. */
const waCampaignButtonSchema = new Schema(
  {
    index: { type: Number, required: true, min: 0 },
    value: { type: String, default: '', trim: true, maxlength: 2048 },
    url: { type: String, default: '', trim: true, maxlength: 2048 },
  },
  { _id: false }
);

const waTrackedLinkSchema = new Schema<WaTrackedLink>(
  {
    url: { type: String, required: true },
    kind: { type: String, enum: ['TEXT', 'BUTTON', 'CTA'], default: 'TEXT' },
    click_count: { type: Number, default: 0, min: 0 },
  },
  { _id: false }
);

/**
 * One WhatsApp send to a Target Audience, through AiSensy.
 *
 * Unlike an email campaign there is no body stored here: the message text lives
 * in the approved WhatsApp template on AiSensy's side, and this document only
 * decides which template, who receives it, and what fills its variables.
 * Recipients are resolved at send time from the audience, never frozen.
 */
const waCampaignSchema = new Schema<WaCampaignDoc>(
  {
    campaign_id: { type: String, required: true, unique: true, index: true },
    /** Internal name for this send — how marketing recognises it in the table. */
    name: { type: String, required: true, trim: true, maxlength: 120 },
    /** The AiSensy campaign/template this send uses. */
    wa_campaign_name: { type: String, default: '', trim: true, maxlength: 120 },
    aisensy_campaign_id: { type: String, default: '', trim: true },
    audience: { type: String, enum: WA_CAMPAIGN_AUDIENCES, required: true },
    audience_list_id: { type: Schema.Types.ObjectId, ref: 'AudienceList', default: null },
    /** SPECIFIC_USERS only — the accounts that were picked. */
    user_ids: { type: [Schema.Types.ObjectId], ref: 'User', default: [] },
    /** MANUAL_NUMBERS only — numbers typed in, which may belong to no account. */
    contacts: { type: [waManualContactSchema], default: [] },
    /** The template behind wa_campaign_name, as AiSensy had it when this send
     * was created. Frozen because a template can be renamed, re-categorised or
     * deleted, and a past send must keep saying what it actually sent. */
    template_name: { type: String, default: '', trim: true, maxlength: 160 },
    template_category: { type: String, default: '', trim: true, maxlength: 40 },
    /** The per-message rate in force when this send was created. Frozen for the
     * same reason an approved ad freezes its cost: a later price change must
     * not rewrite what a past send cost. */
    msg_rate: { type: Number, default: 0, min: 0 },
    /** Ordered template variables. Each is literal text or carries {{tokens}}
     * resolved per recipient (see waCampaign.service). */
    template_params: { type: [String], default: [] },
    include_unnamed: { type: Boolean, default: false },
    /** The header asset every message in this send carried, resolved once at
     * send time. Frozen for the same reason msg_rate is: the asset attached to
     * the campaign can be swapped in the AiSensy console, and a past send must
     * keep saying what it actually carried. */
    media: { type: waMediaSchema, default: null },
    /** What filled the CTA link, frozen with the send for the same reason. */
    buttons: { type: [waCampaignButtonSchema], default: [] },
    tracked_links: { type: [waTrackedLinkSchema], default: [] },
    status: {
      type: String,
      enum: ['DRAFT', 'SCHEDULED', 'SENDING', 'PAUSED', 'SENT', 'FAILED', 'CANCELLED'],
      default: 'SENDING',
      index: true,
    },
    /** When a scheduled send is due. Null for one that went out immediately. */
    scheduled_at: { type: Date, default: null, index: true },
    /** Days between runs of a recurring (lifecycle) campaign; 0 sends once. */
    repeat_every_days: { type: Number, default: 0, min: 0, max: 90 },
    /** Shared by every run of one recurring campaign; empty for a one-off. */
    series_id: { type: String, default: '', index: true },
    recipient_count: { type: Number, default: 0, min: 0 },
    delivered_count: { type: Number, default: 0, min: 0 },
    read_count: { type: Number, default: 0, min: 0 },
    replied_count: { type: Number, default: 0, min: 0 },
    click_count: { type: Number, default: 0, min: 0 },
    synced_at: { type: Date, default: null },
    sync_error: { type: String, default: '' },
    wallet_before: { type: Number, default: null },
    billed_cost: { type: Number, default: null, min: 0 },
    billed_messages: { type: Number, default: 0, min: 0 },
    billed_at: { type: Date, default: null },
    error: { type: String, default: null },
    sent_at: { type: Date, default: null },
    created_by: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    ...campaignCommonFields,
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

waCampaignSchema.index({ created_at: -1 });

export const WaCampaignModel = model<WaCampaignDoc>('MarketingWaCampaign', waCampaignSchema);
