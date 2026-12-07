import { Schema, model, type Types } from 'mongoose';
import {
  DEFAULT_RATE_LIMIT,
  INTEGRATION_KINDS,
  LOG_RETENTION_DAYS,
  MAX_RATE_LIMIT,
  MIN_RATE_LIMIT,
  ONBOARDING_EVENTS,
  ONBOARDING_SCOPES,
  ONBOARDING_SOURCES,
  type IntegrationKind,
  type OnboardingEvent,
  type OnboardingSource,
} from './onboardingIntegration.constants';

const timestamps = { createdAt: 'created_at', updatedAt: 'updated_at' } as const;

/**
 * One integration: a built-in channel (website, OpenWA, email, MCP) or an API
 * client created in the portal. An API client's credential is an `ApiKey` row
 * (hashed, shown once) — this row only points at it, so key handling stays in
 * the one place the venue API already uses.
 */
export interface IOnboardingIntegration {
  _id: Types.ObjectId;
  key: string;
  kind: IntegrationKind;
  name: string;
  enabled: boolean;
  scopes: string[];
  rate_limit_per_minute: number;
  api_key_id: Types.ObjectId | null;
  last_success_at: Date | null;
  last_failure_at: Date | null;
  last_error: string;
  updated_by: Types.ObjectId | null;
  created_at: Date;
  updated_at: Date;
}

const integrationSchema = new Schema<IOnboardingIntegration>(
  {
    key: { type: String, required: true, unique: true, trim: true },
    kind: { type: String, enum: INTEGRATION_KINDS, required: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    enabled: { type: Boolean, default: true },
    scopes: { type: [{ type: String, enum: ONBOARDING_SCOPES }], default: [] },
    rate_limit_per_minute: { type: Number, default: DEFAULT_RATE_LIMIT, min: MIN_RATE_LIMIT, max: MAX_RATE_LIMIT },
    api_key_id: { type: Schema.Types.ObjectId, ref: 'ApiKey', default: null },
    last_success_at: { type: Date, default: null },
    last_failure_at: { type: Date, default: null },
    last_error: { type: String, default: '' },
    updated_by: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps }
);

export const OnboardingIntegrationModel = model<IOnboardingIntegration>('OnboardingIntegration', integrationSchema);

/** A partner's endpoint that receives signed onboarding events. */
export interface IOnboardingCallbackHook {
  _id: Types.ObjectId;
  name: string;
  url: string;
  events: OnboardingEvent[];
  /** HMAC secret, sealed at rest; only its last four characters are ever shown. */
  secret_sealed: string;
  secret_hint: string;
  enabled: boolean;
  last_success_at: Date | null;
  last_failure_at: Date | null;
  updated_by: Types.ObjectId | null;
  created_at: Date;
  updated_at: Date;
}

const hookSchema = new Schema<IOnboardingCallbackHook>(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    url: { type: String, required: true, trim: true, maxlength: 500 },
    events: { type: [{ type: String, enum: ONBOARDING_EVENTS }], default: [] },
    secret_sealed: { type: String, required: true },
    secret_hint: { type: String, default: '' },
    enabled: { type: Boolean, default: true, index: true },
    last_success_at: { type: Date, default: null },
    last_failure_at: { type: Date, default: null },
    updated_by: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps }
);

export const OnboardingCallbackHookModel = model<IOnboardingCallbackHook>('OnboardingCallbackHook', hookSchema);

export const DELIVERY_CHANNELS = ['WEBHOOK', 'OPENWA'] as const;
export type DeliveryChannel = (typeof DELIVERY_CHANNELS)[number];
export const DELIVERY_STATUSES = ['PENDING', 'SUCCESS', 'FAILED', 'DEAD'] as const;
export type DeliveryStatus = (typeof DELIVERY_STATUSES)[number];

export interface DeliveryAttempt {
  at: Date;
  ok: boolean;
  status_code: number | null;
  duration_ms: number;
  error: string;
}

/**
 * One event sent on one channel to one target. The idempotency key is unique,
 * so the same event for the same meeting can never be queued twice — a staff
 * double-save or a retried request is a no-op, not a second message.
 */
export interface IOnboardingDelivery {
  _id: Types.ObjectId;
  channel: DeliveryChannel;
  event: OnboardingEvent;
  idempotency_key: string;
  correlation_id: string;
  hook_id: Types.ObjectId | null;
  meeting_id: Types.ObjectId | null;
  /** Sending data: the webhook body, or the OpenWA account, phone and text. */
  payload: Record<string, unknown>;
  status: DeliveryStatus;
  attempts: number;
  next_attempt_at: Date | null;
  last_error: string;
  history: DeliveryAttempt[];
  test: boolean;
  created_at: Date;
  updated_at: Date;
}

const attemptSchema = new Schema<DeliveryAttempt>(
  {
    at: { type: Date, required: true },
    ok: { type: Boolean, required: true },
    status_code: { type: Number, default: null },
    duration_ms: { type: Number, default: 0 },
    error: { type: String, default: '' },
  },
  { _id: false }
);

const deliverySchema = new Schema<IOnboardingDelivery>(
  {
    channel: { type: String, enum: DELIVERY_CHANNELS, required: true },
    event: { type: String, enum: ONBOARDING_EVENTS, required: true },
    idempotency_key: { type: String, required: true, unique: true },
    correlation_id: { type: String, required: true, index: true },
    hook_id: { type: Schema.Types.ObjectId, ref: 'OnboardingCallbackHook', default: null, index: true },
    meeting_id: { type: Schema.Types.ObjectId, ref: 'Meeting', default: null, index: true },
    payload: { type: Schema.Types.Mixed, default: {} },
    status: { type: String, enum: DELIVERY_STATUSES, default: 'PENDING' },
    attempts: { type: Number, default: 0 },
    next_attempt_at: { type: Date, default: null },
    last_error: { type: String, default: '' },
    history: { type: [attemptSchema], default: [] },
    test: { type: Boolean, default: false },
  },
  { timestamps, minimize: false }
);
// The retry sweep's only question: which pending rows are due.
deliverySchema.index({ status: 1, next_attempt_at: 1 });
deliverySchema.index({ created_at: -1 });

export const OnboardingDeliveryModel = model<IOnboardingDelivery>('OnboardingDelivery', deliverySchema);

export const LOG_KINDS = [
  'API_REQUEST',
  'CALLBACK',
  'WHATSAPP_IN',
  'WHATSAPP_OUT',
  'EMAIL',
  'MEETING',
  'BOT_SESSION',
  'MCP_TOOL',
  'DELIVERY_RECEIPT',
] as const;
export type LogKind = (typeof LOG_KINDS)[number];
export const LOG_STATUSES = ['SUCCESS', 'FAILED', 'RETRYING', 'SKIPPED'] as const;
export type LogStatus = (typeof LOG_STATUSES)[number];

/** One line of the Integration Logs: every value in it is already masked. */
export interface IOnboardingIntegrationLog {
  _id: Types.ObjectId;
  kind: LogKind;
  status: LogStatus;
  source: OnboardingSource | null;
  integration: string;
  event_type: string;
  correlation_id: string;
  applicant_id: string;
  meeting_id: string;
  request_no: string;
  crm_lead_id: string;
  duration_ms: number;
  retry_count: number;
  error: string;
  summary: string;
  request: string;
  response: string;
  delivery_id: Types.ObjectId | null;
  created_at: Date;
}

const logSchema = new Schema<IOnboardingIntegrationLog>(
  {
    kind: { type: String, enum: LOG_KINDS, required: true },
    status: { type: String, enum: LOG_STATUSES, required: true },
    source: { type: String, enum: [...ONBOARDING_SOURCES, null], default: null },
    integration: { type: String, default: '' },
    event_type: { type: String, default: '' },
    correlation_id: { type: String, default: '', index: true },
    applicant_id: { type: String, default: '' },
    meeting_id: { type: String, default: '', index: true },
    request_no: { type: String, default: '' },
    crm_lead_id: { type: String, default: '' },
    duration_ms: { type: Number, default: 0 },
    retry_count: { type: Number, default: 0 },
    error: { type: String, default: '' },
    summary: { type: String, default: '' },
    request: { type: String, default: '' },
    response: { type: String, default: '' },
    delivery_id: { type: Schema.Types.ObjectId, default: null },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: false } }
);
logSchema.index({ created_at: 1 }, { expireAfterSeconds: LOG_RETENTION_DAYS * 24 * 60 * 60 });
logSchema.index({ kind: 1, created_at: -1 });

export const OnboardingIntegrationLogModel = model<IOnboardingIntegrationLog>('OnboardingIntegrationLog', logSchema);

/** Per event: whether OpenWA carries it too, and what the message says. */
export interface EventChannelRow {
  event: OnboardingEvent;
  openwa: boolean;
  /** `{{name}}`, `{{date}}`, `{{time}}`, `{{link}}`, `{{request_no}}`, `{{kind}}`, `{{reason}}`. */
  openwa_text: string;
}

export interface IOnboardingChannelSettings {
  _id: Types.ObjectId;
  key: string;
  /** The OpenWA account (WaConnection key) onboarding messages go out from. */
  openwa_account: string;
  events: EventChannelRow[];
  updated_by: Types.ObjectId | null;
  updated_at: Date;
}

const channelRowSchema = new Schema<EventChannelRow>(
  {
    event: { type: String, enum: ONBOARDING_EVENTS, required: true },
    openwa: { type: Boolean, default: false },
    openwa_text: { type: String, default: '', maxlength: 2000 },
  },
  { _id: false }
);

const channelSettingsSchema = new Schema<IOnboardingChannelSettings>(
  {
    key: { type: String, required: true, unique: true, default: 'onboarding_channels' },
    openwa_account: { type: String, default: '' },
    events: { type: [channelRowSchema], default: [] },
    updated_by: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps }
);

export const OnboardingChannelSettingsModel = model<IOnboardingChannelSettings>('OnboardingChannelSettings', channelSettingsSchema);

/**
 * A short-lived claim on one slot instant. Two bookings for the same instant
 * race to insert the same key; the unique index lets exactly one through, so
 * the check-then-create inside the claim can never double-book.
 */
const slotLockSchema = new Schema(
  {
    slot_ms: { type: Number, required: true, unique: true },
    expires_at: { type: Date, required: true },
  },
  { versionKey: false }
);
slotLockSchema.index({ expires_at: 1 }, { expireAfterSeconds: 0 });

export const OnboardingSlotLockModel = model('OnboardingSlotLock', slotLockSchema);

/**
 * An applicant's email proof held for a WhatsApp conversation. The grant token
 * never enters the bot's variables (they are shown in the Agents portal), so
 * it waits here, bound to the run and the sender's number, until the booking
 * spends it.
 */
const channelProofSchema = new Schema(
  {
    run_id: { type: String, required: true, unique: true },
    phone: { type: String, required: true },
    email: { type: String, required: true },
    token: { type: String, required: true },
    expires_at: { type: Date, required: true },
  },
  { versionKey: false }
);
channelProofSchema.index({ expires_at: 1 }, { expireAfterSeconds: 0 });

export const OnboardingChannelProofModel = model('OnboardingChannelProof', channelProofSchema);

/** A per-integration request counter for one minute; Mongo drops it after. */
const rateWindowSchema = new Schema(
  {
    key: { type: String, required: true, unique: true },
    count: { type: Number, default: 0 },
    expires_at: { type: Date, required: true },
  },
  { versionKey: false }
);
rateWindowSchema.index({ expires_at: 1 }, { expireAfterSeconds: 0 });

export const OnboardingRateWindowModel = model('OnboardingRateWindow', rateWindowSchema);
