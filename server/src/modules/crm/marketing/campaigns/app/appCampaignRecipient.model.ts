import { Schema, model, type Types } from 'mongoose';
import {
  APP_CHANNELS,
  CAMPAIGN_DEVICES,
  CAMPAIGN_PERSON_TYPES,
  RECIPIENT_STATUSES,
  SKIP_REASONS,
  type AppChannel,
  type CampaignDevice,
  type CampaignPersonType,
  type RecipientStatus,
  type SkipReason,
} from '../campaign.types';

/**
 * One row per person an app campaign is for — reached, waiting, or left out and
 * why — and what they did with it. Whoever it is shown to holds their account's
 * slot, so a person has it once however many ways the audience holds them.
 */
export interface AppCampaignRecipient {
  campaign_id: string;
  channel: AppChannel;
  slot: string;
  /** Who they are in the audience, and the account it reaches them on. */
  person_type: CampaignPersonType;
  person_id: Types.ObjectId | null;
  user_id: Types.ObjectId | null;
  name: string;
  status: RecipientStatus;
  reason_code: SkipReason | '';
  /** What went wrong, for a failed one or a push that was refused. */
  reason: string;
  attempts: number;
  claimed_at: Date | null;
  /** The batch that claimed it. */
  claim: string;
  sent_at: Date | null;
  /** The devices that took the push. */
  push_devices: CampaignDevice[];
  delivered_at: Date | null;
  opened_at: Date | null;
  last_opened_at: Date | null;
  open_count: number;
  clicked_at: Date | null;
  last_clicked_at: Date | null;
  click_count: number;
  dismissed_at: Date | null;
  converted_at: Date | null;
  conversions: number;
  revenue: number;
  created_at: Date;
  updated_at: Date;
}

export type AppRecipientDoc = AppCampaignRecipient & { _id: Types.ObjectId };

const when = { type: Date, default: null };
const count = { type: Number, default: 0 };
const text = { type: String, default: '', trim: true };

const schema = new Schema<AppCampaignRecipient>(
  {
    campaign_id: { type: String, required: true },
    channel: { type: String, enum: APP_CHANNELS, required: true },
    slot: { type: String, required: true },
    person_type: { type: String, enum: CAMPAIGN_PERSON_TYPES, required: true },
    person_id: { type: Schema.Types.ObjectId, default: null },
    // A reference, so a deleted account's rows go with it.
    user_id: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    name: text,
    status: { type: String, enum: RECIPIENT_STATUSES, required: true },
    reason_code: { type: String, enum: [...SKIP_REASONS, ''], default: '' },
    reason: text,
    attempts: count,
    claimed_at: when,
    claim: text,
    sent_at: when,
    push_devices: { type: [String], enum: CAMPAIGN_DEVICES, default: [] },
    delivered_at: when,
    opened_at: when,
    last_opened_at: when,
    open_count: count,
    clicked_at: when,
    last_clicked_at: when,
    click_count: count,
    dismissed_at: when,
    converted_at: when,
    conversions: count,
    revenue: count,
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' }, collection: 'campaign_app_recipients' }
);

schema.index({ campaign_id: 1, slot: 1 }, { unique: true });
schema.index({ campaign_id: 1, status: 1, _id: 1 });
// One person's campaigns: by their account, and as the lead they are in the audience.
schema.index({ user_id: 1, created_at: -1 });
schema.index({ person_type: 1, person_id: 1, created_at: -1 });

export const AppRecipientModel = model<AppCampaignRecipient>('MarketingAppCampaignRecipient', schema);
