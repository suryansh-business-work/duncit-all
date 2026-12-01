import { Schema, model, type Types } from 'mongoose';
import {
  AI_LIMIT_PERIODS,
  AI_LIMIT_SCOPES,
  AI_REQUEST_STATUSES,
  DEFAULT_CHANNEL_LIMIT_USD,
  DEFAULT_USER_LIMIT_USD,
  type AiGrantMode,
  type AiLimitPeriod,
  type AiLimitScope,
  type AiRequestStatus,
} from './aiLimits.types';

/* ------------------------------- settings ------------------------------- */

/** The one settings document of AI usage limits. */
export interface IAiLimitSettings {
  _id: Types.ObjectId;
  key: string;
  /** Off: usage is still counted and shown, nothing is blocked. */
  enabled: boolean;
  period: AiLimitPeriod;
  /** What a person may spend per period when nobody set their own limit. */
  default_user_usd: number;
  /** The same in tokens; null = no token ceiling. */
  default_user_limit_tokens: number | null;
  /** What mWeb, native and the portals may each spend per period by default. */
  default_channel_usd: number;
  /** AI features that keep running past every limit (safety checks). Still counted. */
  exempt_tasks: string[];
  email_admins: boolean;
  email_users: boolean;
  /** Extra addresses that get every admin alert. */
  alert_emails: string[];
  updated_by_id: string;
  updated_by_name: string;
  created_at: Date;
  updated_at: Date;
}

const settingsSchema = new Schema<IAiLimitSettings>(
  {
    key: { type: String, required: true, unique: true },
    enabled: { type: Boolean, default: true },
    period: { type: String, enum: AI_LIMIT_PERIODS, default: 'MONTH' },
    default_user_usd: { type: Number, default: DEFAULT_USER_LIMIT_USD, min: 0 },
    default_user_limit_tokens: { type: Number, default: null },
    default_channel_usd: { type: Number, default: DEFAULT_CHANNEL_LIMIT_USD, min: 0 },
    exempt_tasks: { type: [String], default: [] },
    email_admins: { type: Boolean, default: true },
    email_users: { type: Boolean, default: true },
    alert_emails: { type: [String], default: [] },
    updated_by_id: { type: String, default: '' },
    updated_by_name: { type: String, default: '' },
  },
  { collection: 'ai_limit_settings', timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } },
);

export const AiLimitSettingsModel = model<IAiLimitSettings>('AiLimitSettings', settingsSchema);

/* --------------------------------- rules -------------------------------- */

/**
 * The limit of one person, channel or app. Sparse on purpose: no row means the
 * default applies, so nothing is written for the thousands of people nobody
 * ever set a limit for.
 */
export interface IAiLimitRule {
  _id: Types.ObjectId;
  scope: AiLimitScope;
  /** A user id, a channel (`MWEB`) or an app key (`crm`). */
  key: string;
  /** null = follow the default. */
  limit_usd: number | null;
  limit_tokens: number | null;
  /** No ceiling at all, whatever the default says. */
  unlimited: boolean;
  /** Switched off: every AI call is refused whatever is left. */
  blocked: boolean;
  /** USD granted on top, for one period only. */
  bonus_usd: number;
  bonus_period: string;
  note: string;
  updated_by_id: string;
  updated_by_name: string;
  created_at: Date;
  updated_at: Date;
}

const ruleSchema = new Schema<IAiLimitRule>(
  {
    scope: { type: String, enum: AI_LIMIT_SCOPES, required: true },
    key: { type: String, required: true },
    limit_usd: { type: Number, default: null, min: 0 },
    limit_tokens: { type: Number, default: null, min: 0 },
    unlimited: { type: Boolean, default: false },
    blocked: { type: Boolean, default: false },
    bonus_usd: { type: Number, default: 0 },
    bonus_period: { type: String, default: '' },
    note: { type: String, default: '' },
    updated_by_id: { type: String, default: '' },
    updated_by_name: { type: String, default: '' },
  },
  { collection: 'ai_limit_rules', timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } },
);
ruleSchema.index({ scope: 1, key: 1 }, { unique: true });

export const AiLimitRuleModel = model<IAiLimitRule>('AiLimitRule', ruleSchema);

/* ------------------------------- counters ------------------------------- */

/**
 * What one person, channel or app has used in one period.
 *
 * Bumped with an atomic $inc as each call is recorded, so the check in front of
 * the next call is one indexed read instead of a month of log rows, and two
 * calls finishing together cannot undercount.
 */
export interface IAiUsageCounter {
  _id: Types.ObjectId;
  scope: AiLimitScope;
  key: string;
  /** `2026-12`, `2026-W49` or `2026-12-01` in the admin time zone. */
  period: string;
  cost_usd: number;
  tokens: number;
  calls: number;
  /** Calls refused because this allowance was used up. */
  blocked_calls: number;
  /** When the allowance was found used up; set once per period, with the emails. */
  reached_at: Date | null;
  last_at: Date | null;
  updated_at: Date;
}

const counterSchema = new Schema<IAiUsageCounter>(
  {
    scope: { type: String, enum: AI_LIMIT_SCOPES, required: true },
    key: { type: String, required: true },
    period: { type: String, required: true },
    cost_usd: { type: Number, default: 0 },
    tokens: { type: Number, default: 0 },
    calls: { type: Number, default: 0 },
    blocked_calls: { type: Number, default: 0 },
    reached_at: { type: Date, default: null },
    last_at: { type: Date, default: null },
  },
  { collection: 'ai_usage_counters', timestamps: { createdAt: false, updatedAt: 'updated_at' } },
);
counterSchema.index({ scope: 1, key: 1, period: 1 }, { unique: true });
// The People table reads one period's people, most expensive first.
counterSchema.index({ scope: 1, period: 1, cost_usd: -1 });
// A counter is only read during its own period and on the screens right after it.
counterSchema.index({ updated_at: 1 }, { expireAfterSeconds: 400 * 24 * 60 * 60 });

export const AiUsageCounterModel = model<IAiUsageCounter>('AiUsageCounter', counterSchema);

/* ------------------------------- requests ------------------------------- */

/** A person asking for more AI usage, and what an admin decided. */
export interface IAiLimitRequest {
  _id: Types.ObjectId;
  user_id: string;
  /** The allowance that stopped them, so approving raises the right one. */
  scope: AiLimitScope;
  key: string;
  requested_usd: number;
  reason: string;
  /** Where they asked from. */
  channel: string;
  app: string;
  /** The allowance as it stood when they asked. */
  limit_usd: number | null;
  used_usd: number;
  status: AiRequestStatus;
  granted_usd: number | null;
  grant_mode: AiGrantMode | null;
  decision_note: string;
  decided_by_id: string;
  decided_by_name: string;
  decided_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

const requestSchema = new Schema<IAiLimitRequest>(
  {
    user_id: { type: String, required: true },
    scope: { type: String, enum: AI_LIMIT_SCOPES, required: true },
    key: { type: String, required: true },
    requested_usd: { type: Number, required: true, min: 0 },
    reason: { type: String, required: true },
    channel: { type: String, default: '' },
    app: { type: String, default: '' },
    limit_usd: { type: Number, default: null },
    used_usd: { type: Number, default: 0 },
    status: { type: String, enum: AI_REQUEST_STATUSES, default: 'PENDING' },
    granted_usd: { type: Number, default: null },
    grant_mode: { type: String, default: null },
    decision_note: { type: String, default: '' },
    decided_by_id: { type: String, default: '' },
    decided_by_name: { type: String, default: '' },
    decided_at: { type: Date, default: null },
  },
  { collection: 'ai_limit_requests', timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } },
);
requestSchema.index({ status: 1, created_at: -1 });
requestSchema.index({ user_id: 1, created_at: -1 });
// One open request per person: pressing the button twice cannot file two.
requestSchema.index(
  { user_id: 1 },
  { unique: true, name: 'one_pending_per_user', partialFilterExpression: { status: 'PENDING' } },
);

export const AiLimitRequestModel = model<IAiLimitRequest>('AiLimitRequest', requestSchema);
