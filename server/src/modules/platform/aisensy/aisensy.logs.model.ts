import { Schema, model, models, type InferSchemaType, type Model, type Types } from 'mongoose';

/**
 * The record of every conversation the server has with AiSensy, both ways.
 *
 * An API LOG is one HTTP call the server made to AiSensy (a campaign send, a
 * template created, a campaign list read). A WEBHOOK LOG is one post AiSensy
 * made to the server (an incoming message, a delivery receipt), accepted or
 * refused. Bodies are stored redacted by `aisensy.redact.ts` — no key, secret
 * or token, phone numbers masked, cut to 8 KB — and every row expires after
 * {@link AISENSY_LOG_RETENTION_DAYS} days through a TTL index on `at`.
 */

export const AISENSY_LOG_RETENTION_DAYS = 180;
const RETENTION_SECONDS = AISENSY_LOG_RETENTION_DAYS * 24 * 60 * 60;

export const AISENSY_WEBHOOK_RESULTS = ['ACCEPTED', 'REJECTED'] as const;
export type AisensyWebhookResult = (typeof AISENSY_WEBHOOK_RESULTS)[number];

/**
 * What became of an accepted delivery receipt once it was processed
 * (`platform/whatsapp/delivery/delivery.webhook.ts`). Empty on rows that were
 * never a receipt.
 *  - RECEIVED   stored, not processed yet (or the server stopped mid-way)
 *  - PROCESSED  it moved a message forward
 *  - DUPLICATE  the message already knew this (a re-post, or an out-of-order receipt)
 *  - UNMATCHED  no send of ours carries its id
 *  - FAILED     processing threw; `error` says why, and it can be replayed
 */
export const WEBHOOK_PROCESSING_STATUSES = ['RECEIVED', 'PROCESSED', 'DUPLICATE', 'UNMATCHED', 'FAILED'] as const;
export type WebhookProcessingStatus = (typeof WEBHOOK_PROCESSING_STATUSES)[number];

const apiLogSchema = new Schema(
  {
    at: { type: Date, required: true, default: Date.now },
    /** A stable name for what was asked: `campaign.send`, `template.create`, … */
    operation: { type: String, required: true },
    method: { type: String, default: '' },
    /** The URL path only: no host, no query string. */
    path: { type: String, default: '' },
    /** Null when no answer came back at all (a refused socket, a timeout). */
    status_code: { type: Number, default: null },
    duration_ms: { type: Number, default: 0 },
    ok: { type: Boolean, required: true },
    error: { type: String, default: '' },
    request_body: { type: String, default: '' },
    response_body: { type: String, default: '' },
    /** The signed-in person who caused the call; empty for the server's own sends. */
    actor_id: { type: String, default: '' },
    /** The AiSensy number the call was made as; empty is the Tech-portal number. */
    account: { type: String, default: '' },
    campaign_id: { type: String, default: '' },
    campaign_name: { type: String, default: '' },
    template_id: { type: String, default: '' },
    template_name: { type: String, default: '' },
    message_id: { type: String, default: '' },
  },
  { collection: 'aisensy_api_logs', versionKey: false }
);
apiLogSchema.index({ at: 1 }, { expireAfterSeconds: RETENTION_SECONDS });
apiLogSchema.index({ operation: 1, at: -1 });
apiLogSchema.index({ ok: 1, at: -1 });
// One per id the search box matches, so its $or never falls back to a collection scan.
apiLogSchema.index({ message_id: 1 });
apiLogSchema.index({ campaign_id: 1 });
apiLogSchema.index({ campaign_name: 1 });
apiLogSchema.index({ template_id: 1 });
apiLogSchema.index({ template_name: 1 });

export type AisensyApiLogDoc = InferSchemaType<typeof apiLogSchema> & { _id: Types.ObjectId };
export const AisensyApiLogModel: Model<AisensyApiLogDoc> =
  (models.AisensyApiLog as Model<AisensyApiLogDoc> | undefined) ?? model<AisensyApiLogDoc>('AisensyApiLog', apiLogSchema);

const webhookLogSchema = new Schema(
  {
    at: { type: Date, required: true, default: Date.now },
    /** `message`, `receipt.delivered` / `.read` / `.failed`, `ignored`, or `unknown` when refused unread. */
    event: { type: String, required: true },
    result: { type: String, enum: AISENSY_WEBHOOK_RESULTS, required: true },
    /** Why it was refused or ignored; never the secret that was sent. */
    reason: { type: String, default: '' },
    account: { type: String, default: '' },
    payload: { type: String, default: '' },
    message_id: { type: String, default: '' },
    campaign_id: { type: String, default: '' },
    // ── Processing (delivery receipts only) ──
    processing_status: { type: String, enum: [...WEBHOOK_PROCESSING_STATUSES, ''], default: '' },
    processed_at: { type: Date, default: null },
    processing_ms: { type: Number, default: 0 },
    /** How many times it was processed again by hand. */
    replay_count: { type: Number, default: 0 },
    error: { type: String, default: '' },
    /** MESSAGE (the WhatsApp log) or RECIPIENT (a campaign recipient), and that row's id. */
    matched_kind: { type: String, default: '' },
    matched_id: { type: String, default: '' },
    /** The message's state after this receipt. */
    delivery_state: { type: String, default: '' },
    // The receipt as it was read, so a replay never depends on the redacted, size-capped payload.
    receipt_status: { type: String, default: '' },
    receipt_at: { type: Date, default: null },
    wamid: { type: String, default: '' },
    failure_code: { type: String, default: '' },
    failure_reason: { type: String, default: '' },
    /** The provider's id for the post itself, when it gave one. */
    event_id: { type: String, default: '' },
  },
  { collection: 'aisensy_webhook_logs', versionKey: false }
);
webhookLogSchema.index({ at: 1 }, { expireAfterSeconds: RETENTION_SECONDS });
webhookLogSchema.index({ event: 1, at: -1 });
webhookLogSchema.index({ result: 1, at: -1 });
webhookLogSchema.index({ message_id: 1 });
webhookLogSchema.index({ processing_status: 1, at: -1 });
webhookLogSchema.index({ campaign_id: 1 });

export type AisensyWebhookLogDoc = InferSchemaType<typeof webhookLogSchema> & { _id: Types.ObjectId };
export const AisensyWebhookLogModel: Model<AisensyWebhookLogDoc> =
  (models.AisensyWebhookLog as Model<AisensyWebhookLogDoc> | undefined) ??
  model<AisensyWebhookLogDoc>('AisensyWebhookLog', webhookLogSchema);
