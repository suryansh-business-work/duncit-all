import { Schema, model, InferSchemaType, Types } from 'mongoose';

/**
 * CRM WhatsApp — the collections behind messaging and bulk sends: every message seen or sent on the
 * linked account, lead lists (manual or saved filters), bulk sends with one row per recipient, the
 * sending limits that protect the number, the AI tagging jobs and the gateway log.
 * All are namespaced by `connection_key`, like the caches in whatsapp.model.ts.
 */
const KEY_FIELD = { type: String, required: true, default: 'default' } as const;
const STAMPS = { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } } as const;

export const WA_MESSAGE_STATUSES = ['RECEIVED', 'SENDING', 'SENT', 'DELIVERED', 'READ', 'FAILED'] as const;
export const WA_MESSAGE_KINDS = ['TEXT', 'IMAGE', 'VIDEO', 'AUDIO', 'DOCUMENT', 'OTHER'] as const;
export type WaMessageKind = (typeof WA_MESSAGE_KINDS)[number];
/** Kinds a person can send from the CRM; OTHER only labels what came in (stickers, polls, calls…). */
export const WA_SEND_KINDS = ['TEXT', 'IMAGE', 'VIDEO', 'AUDIO', 'DOCUMENT'] as const;
export type WaSendKind = (typeof WA_SEND_KINDS)[number];

const messageSchema = new Schema(
  {
    connection_key: KEY_FIELD,
    /** The other person's number (group messages: the author's). */
    phone: { type: String, required: true },
    /** The number of the linked account the message is on; null before accounts were kept. */
    account_phone: { type: String, default: null },
    chat_jid: { type: String, required: true },
    /** Set when the message was posted in a group. */
    group_jid: { type: String, default: null },
    group_name: { type: String, default: '' },
    direction: { type: String, enum: ['IN', 'OUT'], required: true },
    kind: { type: String, enum: WA_MESSAGE_KINDS, default: 'TEXT' },
    text: { type: String, default: '' },
    media_url: { type: String, default: null },
    file_name: { type: String, default: null },
    mime_type: { type: String, default: null },
    /** True when the gateway may still hold the media of a received message. */
    has_media: { type: Boolean, default: false },
    gateway_message_id: { type: String, default: null },
    status: { type: String, enum: WA_MESSAGE_STATUSES, required: true },
    error: { type: String, default: null },
    sent_by: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    sent_by_name: { type: String, default: '' },
    broadcast_id: { type: Schema.Types.ObjectId, default: null },
    /** The first message this account ever sent the person, which is what WhatsApp watches. */
    is_first_contact: { type: Boolean, default: false },
    sent_at: { type: Date, required: true },
  },
  STAMPS
);
messageSchema.index({ connection_key: 1, phone: 1, sent_at: -1 });
messageSchema.index({ connection_key: 1, direction: 1, status: 1, sent_at: -1 });
messageSchema.index({ connection_key: 1, account_phone: 1, sent_at: -1 });
messageSchema.index(
  { connection_key: 1, gateway_message_id: 1 },
  { unique: true, partialFilterExpression: { gateway_message_id: { $type: 'string' } } }
);
export type WaLeadMessageDoc = InferSchemaType<typeof messageSchema> & { _id: Types.ObjectId };
export const WaLeadMessageModel = model('WaLeadMessage', messageSchema);

export const WA_LIST_KINDS = ['MANUAL', 'SMART', 'AI'] as const;
export type WaListKind = (typeof WA_LIST_KINDS)[number];

const leadListSchema = new Schema(
  {
    connection_key: KEY_FIELD,
    name: { type: String, required: true },
    description: { type: String, default: '' },
    kind: { type: String, enum: WA_LIST_KINDS, default: 'MANUAL' },
    /** SMART lists: the saved filter, re-run every time the list is read. */
    filter: { type: Schema.Types.Mixed, default: null },
    created_by: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  STAMPS
);
leadListSchema.index({ connection_key: 1, name: 1 }, { unique: true });
export type WaLeadListDoc = InferSchemaType<typeof leadListSchema> & { _id: Types.ObjectId; updated_at: Date };
export const WaLeadListModel = model('WaLeadList', leadListSchema);

export const WA_BROADCAST_STATUSES = ['DRAFT', 'RUNNING', 'PAUSED', 'DONE', 'CANCELLED'] as const;
export type WaBroadcastStatus = (typeof WA_BROADCAST_STATUSES)[number];
export const WA_RECIPIENT_STATUSES = ['PENDING', 'SENDING', 'SENT', 'FAILED', 'SKIPPED'] as const;
export type WaRecipientStatus = (typeof WA_RECIPIENT_STATUSES)[number];

const broadcastSchema = new Schema(
  {
    connection_key: KEY_FIELD,
    name: { type: String, required: true },
    status: { type: String, enum: WA_BROADCAST_STATUSES, default: 'DRAFT' },
    /** The account it is sent from; null for the first connected one. */
    account_key: { type: String, default: null },
    /** Why a running send stopped by itself; null when a person paused it. */
    pause_reason: { type: String, default: null },
    kind: { type: String, enum: WA_SEND_KINDS, default: 'TEXT' },
    text: { type: String, default: '' },
    media_url: { type: String, default: null },
    file_name: { type: String, default: null },
    mime_type: { type: String, default: null },
    total: { type: Number, default: 0 },
    sent: { type: Number, default: 0 },
    failed: { type: Number, default: 0 },
    skipped: { type: Number, default: 0 },
    created_by: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    created_by_name: { type: String, default: '' },
    started_at: { type: Date, default: null },
    finished_at: { type: Date, default: null },
  },
  STAMPS
);
broadcastSchema.index({ connection_key: 1, status: 1, created_at: 1 });
export type WaBroadcastDoc = InferSchemaType<typeof broadcastSchema> & { _id: Types.ObjectId };
export const WaBroadcastModel = model('WaLeadBroadcast', broadcastSchema);

const recipientSchema = new Schema(
  {
    connection_key: KEY_FIELD,
    broadcast_id: { type: Schema.Types.ObjectId, required: true },
    lead_id: { type: Schema.Types.ObjectId, required: true },
    phone: { type: String, required: true },
    name: { type: String, default: '' },
    status: { type: String, enum: WA_RECIPIENT_STATUSES, default: 'PENDING' },
    /** Skip code (DO_NOT_CAMPAIGN, OPTED_OUT, COOLDOWN, NOT_ON_WHATSAPP…) or the send error. */
    reason: { type: String, default: null },
    sent_at: { type: Date, default: null },
    replied_at: { type: Date, default: null },
  },
  STAMPS
);
recipientSchema.index({ broadcast_id: 1, phone: 1 }, { unique: true });
recipientSchema.index({ broadcast_id: 1, status: 1, _id: 1 });
recipientSchema.index({ phone: 1, status: 1 });
export type WaRecipientDoc = InferSchemaType<typeof recipientSchema> & { _id: Types.ObjectId };
export const WaRecipientModel = model('WaLeadBroadcastRecipient', recipientSchema);

/** One document: the sending limits a person sets, plus the sender's own running state. */
const safetySchema = new Schema(
  {
    connection_key: { type: String, required: true, unique: true, default: 'default' },
    daily_limit: { type: Number, default: 60 },
    hourly_limit: { type: Number, default: 15 },
    new_contacts_daily_limit: { type: Number, default: 30 },
    min_gap_seconds: { type: Number, default: 45 },
    max_gap_seconds: { type: Number, default: 120 },
    /** Bulk sends run only between these app-time-zone hours. */
    send_from: { type: String, default: '09:00' },
    send_until: { type: String, default: '21:00' },
    cooldown_days: { type: Number, default: 7 },
    max_consecutive_failures: { type: Number, default: 3 },
    check_numbers: { type: Boolean, default: true },
    opt_out_keywords: { type: [String], default: () => ['stop', 'unsubscribe', 'opt out', 'mat bhejo', 'band karo'] },
    opt_out_footer: { type: String, default: 'Reply STOP to not get these messages.' },
    auto_pause: { type: Boolean, default: true },
    sync_messages: { type: Boolean, default: true },
    // Running state, never set by the form. The limits above are one row (connection_key 'default') and
    // count for each account by itself, so every further account has a row of its own for this state.
    next_send_at: { type: Date, default: null },
    consecutive_failures: { type: Number, default: 0 },
    /** Epoch ms of the newest gateway message already read. */
    message_cursor: { type: Number, default: 0 },
    last_status: { type: String, default: null },
  },
  STAMPS
);
export type WaSafetyDoc = InferSchemaType<typeof safetySchema> & { _id: Types.ObjectId };
export const WaSafetyModel = model('WaSafetySetting', safetySchema);

const aiJobSchema = new Schema(
  {
    connection_key: KEY_FIELD,
    mode: { type: String, enum: ['GROUPS', 'LEADS'], required: true },
    status: { type: String, enum: ['RUNNING', 'DONE', 'FAILED', 'CANCELLED'], default: 'RUNNING' },
    total: { type: Number, default: 0 },
    processed: { type: Number, default: 0 },
    tagged: { type: Number, default: 0 },
    error: { type: String, default: null },
    started_by: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    started_at: { type: Date, default: Date.now },
    finished_at: { type: Date, default: null },
  },
  STAMPS
);
aiJobSchema.index({ connection_key: 1, started_at: -1 });
export type WaAiJobDoc = InferSchemaType<typeof aiJobSchema> & { _id: Types.ObjectId };
export const WaAiJobModel = model('WaAiTagJob', aiJobSchema);

export const WA_LOG_LEVELS = ['INFO', 'WARNING', 'ERROR'] as const;
export type WaLogLevel = (typeof WA_LOG_LEVELS)[number];
/** What a person can do about a log, offered as a button beside it. */
export const WA_LOG_ACTIONS = [
  'RECONNECT',
  'RELINK',
  'PAUSE_SENDING',
  'WAIT',
  'CHECK_NUMBER',
  'CHECK_GATEWAY',
  'NONE',
] as const;
export type WaLogAction = (typeof WA_LOG_ACTIONS)[number];

const LOG_RETENTION_SECONDS = 90 * 24 * 60 * 60;

const gatewayLogSchema = new Schema(
  {
    connection_key: KEY_FIELD,
    level: { type: String, enum: WA_LOG_LEVELS, required: true },
    /** session | send | extraction | messages | broadcast | gateway */
    source: { type: String, required: true },
    /** The account the problem is about; null for the first one, or for the gateway itself. */
    account_key: { type: String, default: null },
    code: { type: String, required: true },
    message: { type: String, required: true },
    detail: { type: String, default: '' },
    action: { type: String, enum: WA_LOG_ACTIONS, default: 'NONE' },
    /** Repeats of the same open problem are counted on one row. */
    fingerprint: { type: String, required: true },
    count: { type: Number, default: 1 },
    first_at: { type: Date, default: Date.now },
    last_at: { type: Date, default: Date.now },
    ai_advice: { type: String, default: null },
    resolved_at: { type: Date, default: null },
    resolved_by: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    resolved_by_name: { type: String, default: '' },
    resolved_note: { type: String, default: '' },
  },
  STAMPS
);
gatewayLogSchema.index({ connection_key: 1, resolved_at: 1, last_at: -1 });
gatewayLogSchema.index({ connection_key: 1, fingerprint: 1, resolved_at: 1 });
// Logs are a working list, not an archive: they go 90 days after the last repeat.
gatewayLogSchema.index({ last_at: 1 }, { expireAfterSeconds: LOG_RETENTION_SECONDS });
export type WaGatewayLogDoc = InferSchemaType<typeof gatewayLogSchema> & { _id: Types.ObjectId };
export const WaGatewayLogModel = model('WaGatewayLog', gatewayLogSchema);
