import { Schema, model, type Document } from 'mongoose';

/**
 * The Clickstream configuration of one environment, in three collections:
 *
 * - `clickstream_settings`: one document per environment — the switches set at
 *   the global level, the emergency kill switch, limits, recording rules, the
 *   privacy exclusions that always win, storage quotas and retention.
 * - `clickstream_rules`: switches set for a narrower scope (a platform, an app
 *   version, a segment, one authorized person, a screen, a component, an event),
 *   each optionally scheduled (`starts_at`) or temporary (`expires_at`).
 * - `clickstream_config_versions`: a snapshot after every change, for the
 *   history, the diff and the rollback.
 *
 * Every change bumps `version`; the apps send the version they run with on each
 * event, so a reading can always be tied to the configuration that produced it.
 */

export const RULE_SCOPES = ['GLOBAL', 'PLATFORM', 'APP_VERSION', 'SEGMENT', 'USER', 'SCREEN', 'COMPONENT', 'EVENT'] as const;
export type RuleScope = (typeof RULE_SCOPES)[number];

/** Scopes that narrow who collects (resolved once per app); the rest narrow what (applied to each event). */
export const AUDIENCE_SCOPES: readonly RuleScope[] = ['GLOBAL', 'PLATFORM', 'APP_VERSION', 'SEGMENT', 'USER'];

export interface ClickstreamLimits {
  batch_size: number;
  flush_interval_ms: number;
  max_queue: number;
  max_events_per_session: number;
  max_events_per_user_day: number;
  max_payload_bytes: number;
  /** Share of sessions that send non-essential events, 0–1. */
  sample_rate: number;
  /** Share of sessions recorded for replay when replay is on, 0–1. */
  replay_sample_rate: number;
  config_refresh_seconds: number;
  /** After this long without a refresh, sensitive switches read as off on the device. */
  config_ttl_seconds: number;
  slow_api_ms: number;
}

export interface ClickstreamRecordingRules {
  fps: number;
  /** Fraction of the device's resolution, 0.25–1. */
  resolution_scale: number;
  max_duration_seconds: number;
  max_bytes: number;
  max_per_user_day: number;
  max_per_day: number;
  upload_max_bytes: number;
  wifi_only: boolean;
  min_battery_pct: number;
  /** Start a recording when an error happens (still only with consent, on an allowed screen). */
  error_triggered: boolean;
}

export interface ClickstreamQuotas {
  max_storage_mb: number;
  max_daily_events: number;
  max_replay_mb: number;
  max_recording_mb: number;
  max_queue: number;
  max_cpu_pct: number;
  max_memory_pct: number;
  max_bandwidth_mb_day: number;
  warning_pct: number;
  critical_pct: number;
}

export interface ClickstreamPrivacy {
  /** Screens never collected on, whatever any rule says (auth, payment, chat, …). */
  excluded_screens: string[];
  /** Components never collected on. */
  excluded_components: string[];
}

export interface ClickstreamKillSwitch {
  active: boolean;
  reason: string;
  by_id: string;
  at: Date | null;
}

export interface IClickstreamSettings extends Document {
  environment: string;
  version: number;
  features: Map<string, boolean>;
  kill_switch: ClickstreamKillSwitch;
  limits: ClickstreamLimits;
  recording: ClickstreamRecordingRules;
  quotas: ClickstreamQuotas;
  privacy: ClickstreamPrivacy;
  /** Days kept per data type (retention.ts lists them). */
  retention: Map<string, number>;
  updated_by_id: string;
  created_at: Date;
  updated_at: Date;
}

const settingsSchema = new Schema<IClickstreamSettings>(
  {
    environment: { type: String, required: true, unique: true },
    version: { type: Number, default: 1, min: 1 },
    features: { type: Map, of: Boolean, default: {} },
    kill_switch: {
      active: { type: Boolean, default: false },
      reason: { type: String, default: '', maxlength: 500 },
      by_id: { type: String, default: '' },
      at: { type: Date, default: null },
    },
    limits: { type: Schema.Types.Mixed, default: {} },
    recording: { type: Schema.Types.Mixed, default: {} },
    quotas: { type: Schema.Types.Mixed, default: {} },
    privacy: {
      excluded_screens: { type: [String], default: [] },
      excluded_components: { type: [String], default: [] },
    },
    retention: { type: Map, of: Number, default: {} },
    updated_by_id: { type: String, default: '' },
  },
  { collection: 'clickstream_settings', timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' }, minimize: false }
);

export const ClickstreamSettingsModel = model<IClickstreamSettings>('ClickstreamSettings', settingsSchema);

export interface IClickstreamRule extends Document {
  scope: RuleScope;
  /** A platform key, a version pattern, a segment key, a user id, a screen name, a component id or an event name. */
  match: string;
  /** Narrows a SCREEN, COMPONENT, APP_VERSION or EVENT rule to one platform; '' for all. */
  platform: string;
  features: Map<string, boolean>;
  /** Overrides the sample rate for this scope; null keeps the inherited one. */
  sample_rate: number | null;
  enabled: boolean;
  starts_at: Date | null;
  expires_at: Date | null;
  /** Why this rule exists — required for a USER rule (a legitimate purpose). */
  reason: string;
  created_by_id: string;
  updated_by_id: string;
  created_at: Date;
  updated_at: Date;
}

const ruleSchema = new Schema<IClickstreamRule>(
  {
    scope: { type: String, enum: RULE_SCOPES, required: true },
    match: { type: String, required: true, trim: true, maxlength: 160 },
    platform: { type: String, default: '', trim: true },
    features: { type: Map, of: Boolean, default: {} },
    sample_rate: { type: Number, default: null, min: 0, max: 1 },
    enabled: { type: Boolean, default: true },
    starts_at: { type: Date, default: null },
    expires_at: { type: Date, default: null },
    reason: { type: String, default: '', trim: true, maxlength: 500 },
    created_by_id: { type: String, default: '' },
    updated_by_id: { type: String, default: '' },
  },
  { collection: 'clickstream_rules', timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

ruleSchema.index({ scope: 1, match: 1, platform: 1 });
ruleSchema.index({ expires_at: 1 });

export const ClickstreamRuleModel = model<IClickstreamRule>('ClickstreamRule', ruleSchema);

export interface IClickstreamConfigVersion extends Document {
  environment: string;
  version: number;
  /** The settings and every rule as they stood after the change. */
  snapshot: Record<string, unknown>;
  action: string;
  reason: string;
  /** Which switches or values the change touched, for the history list. */
  summary: string;
  changed_by_id: string;
  created_at: Date;
}

const versionSchema = new Schema<IClickstreamConfigVersion>(
  {
    environment: { type: String, required: true },
    version: { type: Number, required: true },
    snapshot: { type: Schema.Types.Mixed, required: true },
    action: { type: String, required: true },
    reason: { type: String, default: '', maxlength: 500 },
    summary: { type: String, default: '', maxlength: 2000 },
    changed_by_id: { type: String, default: '' },
  },
  // minimize off: an empty switch map is part of the snapshot, and a rollback reads it back.
  { collection: 'clickstream_config_versions', timestamps: { createdAt: 'created_at', updatedAt: false }, minimize: false }
);

versionSchema.index({ environment: 1, version: -1 }, { unique: true });

export const ClickstreamConfigVersionModel = model<IClickstreamConfigVersion>('ClickstreamConfigVersion', versionSchema);
