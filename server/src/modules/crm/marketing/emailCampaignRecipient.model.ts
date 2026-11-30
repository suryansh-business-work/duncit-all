import { Schema, model, type InferSchemaType, type Types } from 'mongoose';
import { CRM_LEAD_ENTITY_TYPES } from '@modules/crm/crm/crm.constants';

/** SENDING is a claim: written before the send, so a restarted server never writes to one person twice. */
export const EMAIL_RECIPIENT_STATUSES = ['SENDING', 'SENT', 'SKIPPED', 'FAILED'] as const;
export type EmailRecipientStatus = (typeof EMAIL_RECIPIENT_STATUSES)[number];

/**
 * One row per lead an email campaign walked over.
 *
 * A campaign to members goes out bcc'd in batches and keeps totals only. A
 * campaign to CRM leads is one message per lead — a lead has no account, so the
 * unsubscribe link has to be theirs — and this keeps what happened to each.
 */
const emailCampaignRecipientSchema = new Schema(
  {
    campaign_id: { type: String, required: true, index: true },
    /** What this recipient's links carry instead of a guessable id. */
    key: { type: String, required: true, unique: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    name: { type: String, default: '', trim: true },
    lead_type: { type: String, enum: CRM_LEAD_ENTITY_TYPES, required: true },
    lead_id: { type: Schema.Types.ObjectId, required: true },
    status: { type: String, enum: EMAIL_RECIPIENT_STATUSES, required: true, index: true },
    /** Why it was skipped or refused. Empty for a sent message. */
    reason: { type: String, default: '', trim: true },
    opened_at: { type: Date, default: null },
    clicked_at: { type: Date, default: null },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

// One message per address per campaign.
emailCampaignRecipientSchema.index({ campaign_id: 1, email: 1 }, { unique: true });
// "Was this lead ever sent a campaign, opened one, clicked one?"
emailCampaignRecipientSchema.index({ lead_type: 1, lead_id: 1, status: 1, created_at: -1 });

export type EmailCampaignRecipientDoc = InferSchemaType<typeof emailCampaignRecipientSchema> & {
  _id: Types.ObjectId;
  created_at: Date;
};
export const EmailCampaignRecipientModel = model('MarketingEmailCampaignRecipient', emailCampaignRecipientSchema);
