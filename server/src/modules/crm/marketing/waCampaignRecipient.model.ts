import { Schema, model, type Types } from 'mongoose';
import { FOUND_SOURCES, FOUND_VIA } from './contactMap/contactMap.types';
import type { FoundOnRow } from './contactMap/contactMap.people';
import { deliveryReceiptFieldsSchema, type DeliveryReceiptFields } from '@modules/platform/whatsapp/delivery/delivery.fields';
import { AUDIENCE_LEAD_TYPES, type AudienceLeadType } from './crmAudience/crmAudience.types';
import { CAMPAIGN_PERSON_TYPES, RECIPIENT_STATUSES, SKIP_REASONS, type CampaignPersonType, type RecipientStatus, type SkipReason } from './campaigns/campaign.types';

/** What happened to one person in a finished send, as the older API says it. SKIPPED means nothing was
 * attempted (no usable number, or a template variable was empty for them) — nobody was
 * messaged and nothing was billed; FAILED means AiSensy refused the message. */
export type WaRecipientStatus = 'SENT' | 'SKIPPED' | 'FAILED';

/**
 * One row per person a WhatsApp campaign is for — written before the first
 * message leaves, and updated as each is sent, delivered, read, answered and
 * followed.
 *
 * The campaign document keeps the counts; this keeps the answer to "who did it
 * reach, who did it not, and why" — which counts can never give. Kept in its
 * own collection because a send is one row per recipient and a campaign
 * document must not grow with the audience.
 */
export interface WaCampaignRecipient extends FoundOnRow, DeliveryReceiptFields {
  campaign_id: string;
  /** One row per person; the row that is written to holds its number's slot. '' on rows an older send wrote. */
  slot: string;
  user_id: Types.ObjectId | null;
  /** The CRM lead it went to, for a send to a CRM audience. */
  lead_type: AudienceLeadType | null;
  lead_id: Types.ObjectId | null;
  person_type: CampaignPersonType | null;
  person_id: Types.ObjectId | null;
  name: string;
  first_name: string;
  last_name: string;
  city: string;
  state: string;
  area: string;
  /** What the record itself is called: a venue's or a brand's name, or the person's. */
  record_name: string;
  /** Country code + number, exactly as AiSensy was given it. */
  destination: string;
  status: RecipientStatus;
  reason_code: SkipReason | '';
  /** Why it was skipped or refused. Empty for a sent message. */
  reason: string;
  /** AiSensy's own id for the queued message — the trace back to their side. */
  submitted_message_id: string;
  /** The template variables as they were filled for THIS person. */
  template_params: string[];
  /** How many times the send has been attempted for this person — a retry
   * updates the row rather than adding a second one, so this is the only
   * place the second attempt is visible. */
  attempts: number;
  claimed_at: Date | null;
  sent_at: Date | null;
  delivered_at: Date | null;
  read_at: Date | null;
  replied_at: Date | null;
  clicked_at: Date | null;
  last_clicked_at: Date | null;
  click_count: number;
  unsubscribed_at: Date | null;
  converted_at: Date | null;
  conversions: number;
  revenue: number;
  cost: number;
  created_at: Date;
  updated_at: Date;
}

const when = { type: Date, default: null };
const count = { type: Number, default: 0, min: 0 };
const text = { type: String, default: '', trim: true };

const waCampaignRecipientSchema = new Schema<WaCampaignRecipient>(
  {
    campaign_id: { type: String, required: true, index: true },
    slot: { type: String, default: '' },
    user_id: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    lead_type: { type: String, enum: [...AUDIENCE_LEAD_TYPES, null], default: null },
    lead_id: { type: Schema.Types.ObjectId, default: null },
    person_type: { type: String, enum: [...CAMPAIGN_PERSON_TYPES, null], default: null },
    person_id: { type: Schema.Types.ObjectId, default: null },
    // Set when the address is one the contact mapping found: how, where, and on which record.
    found_via: { type: String, enum: [...FOUND_VIA, null], default: null },
    found_source: { type: String, enum: [...FOUND_SOURCES, null], default: null },
    found_id: { type: String, default: '' },
    name: text,
    first_name: text,
    last_name: text,
    city: text,
    state: text,
    area: text,
    record_name: text,
    destination: text,
    status: { type: String, enum: RECIPIENT_STATUSES, required: true, index: true },
    reason_code: { type: String, enum: [...SKIP_REASONS, ''], default: '' },
    reason: text,
    submitted_message_id: text,
    template_params: { type: [String], default: [] },
    attempts: { type: Number, default: 1, min: 0 },
    claimed_at: when,
    sent_at: when,
    delivered_at: when,
    read_at: when,
    replied_at: when,
    clicked_at: when,
    last_clicked_at: when,
    click_count: count,
    unsubscribed_at: when,
    converted_at: when,
    conversions: count,
    revenue: count,
    cost: count,
    ...deliveryReceiptFieldsSchema,
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

waCampaignRecipientSchema.index({ campaign_id: 1, status: 1 });
waCampaignRecipientSchema.index({ campaign_id: 1, created_at: 1 });
// One row per person per campaign. Rows from before the engine carry no slot.
waCampaignRecipientSchema.index({ campaign_id: 1, slot: 1 }, { unique: true, partialFilterExpression: { slot: { $gt: '' } } });
// "Was this lead ever sent a WhatsApp campaign?" Sparse: only lead sends carry one.
waCampaignRecipientSchema.index({ lead_id: 1, status: 1, created_at: -1 }, { sparse: true });
// The weekly marketing cap counts a number's recent sends across campaigns.
waCampaignRecipientSchema.index({ destination: 1, status: 1, created_at: -1 });
// A receipt names the message by AiSensy's id, or by Meta's.
waCampaignRecipientSchema.index({ submitted_message_id: 1 }, { partialFilterExpression: { submitted_message_id: { $gt: '' } } });
waCampaignRecipientSchema.index({ wamid: 1 }, { partialFilterExpression: { wamid: { $gt: '' } } });
// One person's campaigns.
waCampaignRecipientSchema.index({ user_id: 1, created_at: -1 }, { sparse: true });
waCampaignRecipientSchema.index({ person_type: 1, person_id: 1, created_at: -1 }, { sparse: true });

export type WaCampaignRecipientDoc = WaCampaignRecipient & { _id: Types.ObjectId };
export const WaCampaignRecipientModel = model<WaCampaignRecipient>('MarketingWaCampaignRecipient', waCampaignRecipientSchema);
