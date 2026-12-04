import { Schema, model, type Document, type Types } from 'mongoose';

/**
 * Every WhatsApp message Duncit sends or skips, whichever provider carried it
 * and whatever asked for it: the one place a person (or an AI) reads "what did
 * we send, to whom, and what happened". Older logs (WaLeadMessage for CRM
 * chats, WaMessageLog for automatic scenarios, campaign recipients) stay as
 * they are; new senders write here.
 *
 * A group message is never recorded as delivered to a person: a group has no
 * per-member receipt we can trust, so its status stops at what the provider
 * reported for the group message itself.
 */

export const WA_COMM_PROVIDERS = ['OPENWA', 'AISENSY'] as const;
export const WA_COMM_STATUSES = ['QUEUED', 'BATCHED', 'SUPPRESSED', 'SENDING', 'SENT', 'DELIVERED', 'READ', 'FAILED', 'SKIPPED'] as const;
export const WA_COMM_SOURCES = ['MANUAL', 'AUTOMATION', 'BOT', 'MCP'] as const;
export const WA_COMM_RECIPIENTS = ['INDIVIDUAL', 'GROUP'] as const;

export type WaCommProvider = (typeof WA_COMM_PROVIDERS)[number];
export type WaCommStatus = (typeof WA_COMM_STATUSES)[number];
export type WaCommSource = (typeof WA_COMM_SOURCES)[number];
export type WaCommRecipient = (typeof WA_COMM_RECIPIENTS)[number];

export interface WaCommAttempt {
  at: Date;
  status: WaCommStatus;
  error: string;
}

export interface IWaCommunication extends Document {
  provider: WaCommProvider;
  /** WaConnection.key for OpenWA; the AiSensy project for AiSensy. */
  account_key: string;
  account_phone: string;
  recipient_kind: WaCommRecipient;
  /** Digits for a person, the group JID for a group. */
  destination: string;
  destination_name: string;
  user_id: Types.ObjectId | null;
  lead_id: Types.ObjectId | null;
  club_id: Types.ObjectId | null;
  pod_id: Types.ObjectId | null;
  text: string;
  media_url: string;
  template_name: string;
  campaign_name: string;
  source: WaCommSource;
  /** What asked for it: a trigger such as POD_ANNOUNCEMENT, a console page, an MCP tool. */
  trigger: string;
  initiated_by_id: string;
  initiated_by_name: string;
  provider_message_id: string;
  status: WaCommStatus;
  error: string;
  attempts: WaCommAttempt[];
  /** How many events this one message answered (a batch). */
  event_count: number;
  estimated_cost: number | null;
  actual_cost: number | null;
  sent_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

const attemptSchema = new Schema<WaCommAttempt>({ at: { type: Date, required: true }, status: { type: String, enum: WA_COMM_STATUSES, required: true }, error: { type: String, default: '' } }, { _id: false });

const text = { type: String, default: '' };
const ref = { type: Schema.Types.ObjectId, default: null };

const waCommunicationSchema = new Schema<IWaCommunication>(
  {
    provider: { type: String, enum: WA_COMM_PROVIDERS, required: true },
    account_key: text,
    account_phone: text,
    recipient_kind: { type: String, enum: WA_COMM_RECIPIENTS, required: true },
    destination: { type: String, required: true },
    destination_name: text,
    user_id: ref,
    lead_id: ref,
    club_id: ref,
    pod_id: ref,
    text,
    media_url: text,
    template_name: text,
    campaign_name: text,
    source: { type: String, enum: WA_COMM_SOURCES, required: true },
    trigger: text,
    initiated_by_id: text,
    initiated_by_name: text,
    provider_message_id: text,
    status: { type: String, enum: WA_COMM_STATUSES, required: true },
    error: text,
    attempts: { type: [attemptSchema], default: [] },
    event_count: { type: Number, default: 1 },
    estimated_cost: { type: Number, default: null },
    actual_cost: { type: Number, default: null },
    sent_at: { type: Date, default: null },
  },
  { collection: 'wa_communications', timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

waCommunicationSchema.index({ created_at: -1 });
waCommunicationSchema.index({ club_id: 1, created_at: -1 });
waCommunicationSchema.index({ user_id: 1, created_at: -1 });
waCommunicationSchema.index({ lead_id: 1, created_at: -1 });
waCommunicationSchema.index({ destination: 1, created_at: -1 });
waCommunicationSchema.index({ status: 1, created_at: -1 });

export const WaCommunicationModel = model<IWaCommunication>('WaCommunication', waCommunicationSchema);
