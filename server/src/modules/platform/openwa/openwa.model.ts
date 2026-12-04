import { Schema, model, InferSchemaType, Types } from 'mongoose';

/**
 * Tech › OpenWA: what Duncit keeps about the gateway it runs.
 *  - settings: who may read, write and remove, what is switched off, which chats are off limits, the
 *    sending pace, how long events and the audit log are kept, and the sealed webhook secret;
 *  - audit: every capability run, by whom, on which account and chat, with its outcome;
 *  - events: every event the gateway delivered to Duncit's signed webhook, once each;
 *  - live checks: the last time each read capability was tried against a real account.
 */
const STAMPS = { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } } as const;

export const OPENWA_SETTINGS_KEY = 'default';

const settingsSchema = new Schema(
  {
    key: { type: String, required: true, unique: true, default: OPENWA_SETTINGS_KEY },
    read_roles: { type: [String], default: undefined },
    write_roles: { type: [String], default: undefined },
    destructive_roles: { type: [String], default: undefined },
    /** Capabilities (operationIds) no one may run until a person switches them on. */
    disabled_capabilities: { type: [String], default: undefined },
    /** Account keys whose data no OpenWA tool may touch. */
    blocked_accounts: { type: [String], default: [] },
    /** Chats (JIDs) no OpenWA tool may read or write. */
    blocked_chats: { type: [String], default: [] },
    /** When true, a write into a group or channel needs the chat in `allowed_write_chats`. */
    group_writes_need_allowlist: { type: Boolean, default: false },
    allowed_write_chats: { type: [String], default: [] },
    writes_per_minute: { type: Number, default: 10 },
    writes_per_hour: { type: Number, default: 120 },
    sends_per_day_per_account: { type: Number, default: 200 },
    event_retention_days: { type: Number, default: 30 },
    audit_retention_days: { type: Number, default: 365 },
    events_enabled: { type: Boolean, default: true },
    /** HMAC key the gateway signs deliveries with (sealed); minted by the server, never shown. */
    webhook_secret: { type: String, default: '' },
    updated_by: { type: String, default: null },
  },
  STAMPS
);
export type OpenWaSettingsDoc = InferSchemaType<typeof settingsSchema> & { _id: Types.ObjectId; updated_at?: Date };
export const OpenWaSettingsModel = model('OpenWaSettings', settingsSchema);

export const OPENWA_OUTCOMES = ['OK', 'REFUSED', 'FAILED'] as const;
export type OpenWaOutcome = (typeof OPENWA_OUTCOMES)[number];

const auditSchema = new Schema(
  {
    at: { type: Date, required: true, default: () => new Date() },
    user_id: { type: String, default: null },
    user_name: { type: String, default: '' },
    /** PORTAL (the Tech console) or MCP (an AI client acting for the person). */
    via: { type: String, enum: ['PORTAL', 'MCP', 'SYSTEM'], default: 'PORTAL' },
    op: { type: String, required: true },
    tool: { type: String, default: null },
    access: { type: String, enum: ['READ', 'WRITE', 'DESTRUCTIVE'], required: true },
    account_id: { type: String, default: null },
    chat_id: { type: String, default: null },
    outcome: { type: String, enum: OPENWA_OUTCOMES, required: true },
    code: { type: String, default: null },
    http_status: { type: Number, default: null },
    verification: { type: String, default: null },
    /** Why the person ran it (an MCP client's mcp_reason, or the portal's note). */
    reason: { type: String, default: '' },
    /** The input, credentials and long values taken out. */
    input_summary: { type: String, default: '' },
    duration_ms: { type: Number, default: 0 },
    /** True for a send of a message or a story, counted against the account's daily sends. */
    is_send: { type: Boolean, default: false },
  },
  { versionKey: false }
);
auditSchema.index({ at: -1 });
auditSchema.index({ user_id: 1, access: 1, at: -1 });
auditSchema.index({ account_id: 1, is_send: 1, at: -1 });
auditSchema.index({ op: 1, at: -1 });
export type OpenWaAuditDoc = InferSchemaType<typeof auditSchema> & { _id: Types.ObjectId };
export const OpenWaAuditModel = model('OpenWaAudit', auditSchema);

const eventSchema = new Schema(
  {
    /** The gateway's X-OpenWA-Idempotency-Key: one row per event however often it is delivered. */
    idempotency_key: { type: String, required: true, unique: true },
    delivery_id: { type: String, default: '' },
    event: { type: String, required: true },
    session_id: { type: String, required: true },
    account_id: { type: String, default: null },
    chat_id: { type: String, default: null },
    message_id: { type: String, default: null },
    occurred_at: { type: Date, required: true },
    received_at: { type: Date, required: true, default: () => new Date() },
    /** How many times the gateway delivered it (retries after a slow answer count here). */
    deliveries: { type: Number, default: 1 },
    /** The event's data, credentials and inline media taken out, at most ~16 KB. */
    data_json: { type: String, default: '{}' },
  },
  { versionKey: false }
);
eventSchema.index({ received_at: -1 });
eventSchema.index({ event: 1, received_at: -1 });
eventSchema.index({ account_id: 1, received_at: -1 });
eventSchema.index({ chat_id: 1, occurred_at: -1 });
export type OpenWaEventDoc = InferSchemaType<typeof eventSchema> & { _id: Types.ObjectId };
export const OpenWaEventModel = model('OpenWaEvent', eventSchema);

const liveCheckSchema = new Schema(
  {
    op: { type: String, required: true, unique: true },
    account_id: { type: String, default: null },
    checked_at: { type: Date, required: true },
    verification: { type: String, required: true },
    http_status: { type: Number, default: null },
    message: { type: String, default: '' },
    checked_by: { type: String, default: '' },
  },
  { versionKey: false }
);
export type OpenWaLiveCheckDoc = InferSchemaType<typeof liveCheckSchema> & { _id: Types.ObjectId };
export const OpenWaLiveCheckModel = model('OpenWaLiveCheck', liveCheckSchema);
