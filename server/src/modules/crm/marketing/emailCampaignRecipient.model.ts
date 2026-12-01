import { Schema, model, type Types } from 'mongoose';
import { FOUND_SOURCES, FOUND_VIA } from './contactMap/contactMap.types';
import type { FoundOnRow } from './contactMap/contactMap.people';
import { AUDIENCE_LEAD_TYPES, type AudienceLeadType } from './crmAudience/crmAudience.types';
import {
  CAMPAIGN_PERSON_TYPES,
  RECIPIENT_STATUSES,
  SKIP_REASONS,
  type CampaignPersonType,
  type RecipientStatus,
  type SkipReason,
} from './campaigns/campaign.types';

/**
 * One row per person an email campaign is for — sent, waiting, or left out and
 * why. Written before the first message goes out, so the send can stop and
 * start again without writing to anybody twice, and updated as each person
 * opens, clicks, leaves or books.
 */
export interface EmailCampaignRecipient extends FoundOnRow {
  campaign_id: string;
  /** What this person's links carry instead of a guessable id. */
  key: string;
  /** One row per person; the row that is written to holds its address's slot. */
  slot: string;
  email: string;
  name: string;
  first_name: string;
  last_name: string;
  city: string;
  state: string;
  person_type: CampaignPersonType;
  person_id: Types.ObjectId | null;
  /** The same lead again, when it is one: what the CRM's own filters look it up by. */
  lead_type: AudienceLeadType | null;
  lead_id: Types.ObjectId | null;
  status: RecipientStatus;
  reason_code: SkipReason | '';
  /** What the mail server said, for a failed message. */
  reason: string;
  attempts: number;
  claimed_at: Date | null;
  sent_at: Date | null;
  message_id: string;
  opened_at: Date | null;
  last_opened_at: Date | null;
  open_count: number;
  /** A mail server fetched it before anybody read it. */
  machine_opened_at: Date | null;
  clicked_at: Date | null;
  last_clicked_at: Date | null;
  click_count: number;
  unsubscribed_at: Date | null;
  converted_at: Date | null;
  conversions: number;
  revenue: number;
  created_at: Date;
  updated_at: Date;
}

const when = { type: Date, default: null };
const count = { type: Number, default: 0 };
const text = { type: String, default: '', trim: true };

const schema = new Schema<EmailCampaignRecipient>(
  {
    campaign_id: { type: String, required: true },
    key: { type: String, required: true, unique: true },
    slot: { type: String, required: true },
    email: { type: String, default: '', lowercase: true, trim: true },
    name: text,
    first_name: text,
    last_name: text,
    city: text,
    state: text,
    person_type: { type: String, enum: CAMPAIGN_PERSON_TYPES, required: true },
    // A reference when they are an account, so a deleted account's rows go with it.
    person_id: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    lead_type: { type: String, enum: [...AUDIENCE_LEAD_TYPES, null], default: null },
    lead_id: { type: Schema.Types.ObjectId, default: null },
    // Set when the address is one the contact mapping found: how, where, and on which record.
    found_via: { type: String, enum: [...FOUND_VIA, null], default: null },
    found_source: { type: String, enum: [...FOUND_SOURCES, null], default: null },
    found_id: { type: String, default: '' },
    status: { type: String, enum: RECIPIENT_STATUSES, required: true },
    reason_code: { type: String, enum: [...SKIP_REASONS, ''], default: '' },
    reason: text,
    attempts: count,
    claimed_at: when,
    sent_at: when,
    message_id: text,
    opened_at: when,
    last_opened_at: when,
    open_count: count,
    machine_opened_at: when,
    clicked_at: when,
    last_clicked_at: when,
    click_count: count,
    unsubscribed_at: when,
    converted_at: when,
    conversions: count,
    revenue: count,
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' }, collection: 'campaign_email_recipients' }
);

schema.index({ campaign_id: 1, slot: 1 }, { unique: true });
schema.index({ campaign_id: 1, status: 1, _id: 1 });
// One person's campaigns: theirs as an account or a lead, and by the address they were written to on.
schema.index({ person_type: 1, person_id: 1, created_at: -1 });
schema.index({ email: 1, status: 1, sent_at: -1 });
// "Was this lead ever sent a campaign, opened one, clicked one?"
schema.index({ lead_type: 1, lead_id: 1, status: 1, created_at: -1 });

export type EmailCampaignRecipientDoc = EmailCampaignRecipient & { _id: Types.ObjectId };
export const EmailCampaignRecipientModel = model<EmailCampaignRecipient>('MarketingEmailCampaignRecipient', schema);
