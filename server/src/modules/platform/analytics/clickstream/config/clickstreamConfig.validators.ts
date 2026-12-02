import { z } from 'zod';
import { OBJECT_ID_HEX } from '@utils/regex';
import { CLICKSTREAM_PLATFORMS, isFeatureKey } from '../clickstream.features';
import { RETENTION_BOUNDS, RETENTION_TYPES } from './clickstreamConfig.defaults';
import { RULE_SCOPES } from './clickstreamConfig.model';
import { isVersionPattern } from './versionMatch';

/**
 * The shapes a configuration change may take — the same schemas for the
 * Analytics console, the MCP tools and an imported file, so none of them can
 * save what another would refuse.
 */

const OBJECT_ID = OBJECT_ID_HEX;
const IDENTIFIER_MAX = 160;
const MAX_DAYS_FOR_PERSON = 30;
const DAY_MS = 24 * 60 * 60_000;

const reason = z.string().trim().min(3, 'Say why (at least 3 characters)').max(500);
const featureMap = z
  .record(z.string(), z.boolean())
  .refine((map) => Object.keys(map).every(isFeatureKey), { message: 'Unknown switch' })
  .refine((map) => Object.keys(map).length <= 60, { message: 'Too many switches' });

const rate = z.number().min(0).max(1);
const count = (min: number, max: number) => z.number().int().min(min).max(max);

export const limitsSchema = z
  .object({
    batch_size: count(1, 50),
    flush_interval_ms: count(1_000, 300_000),
    max_queue: count(20, 2_000),
    max_events_per_session: count(50, 50_000),
    max_events_per_user_day: count(100, 200_000),
    max_payload_bytes: count(4_000, 512_000),
    sample_rate: rate,
    replay_sample_rate: rate,
    config_refresh_seconds: count(30, 86_400),
    config_ttl_seconds: count(60, 604_800),
    slow_api_ms: count(200, 60_000),
  })
  .partial()
  .strict();

export const recordingSchema = z
  .object({
    fps: count(1, 5),
    resolution_scale: z.number().min(0.25).max(1),
    max_duration_seconds: count(5, 600),
    max_bytes: count(100_000, 50_000_000),
    max_per_user_day: count(1, 20),
    max_per_day: count(1, 10_000),
    upload_max_bytes: count(50_000, 5_000_000),
    wifi_only: z.boolean(),
    min_battery_pct: count(0, 100),
    error_triggered: z.boolean(),
  })
  .partial()
  .strict();

export const quotasSchema = z
  .object({
    max_storage_mb: count(100, 2_000_000),
    max_daily_events: count(1_000, 100_000_000),
    max_replay_mb: count(10, 1_000_000),
    max_recording_mb: count(10, 1_000_000),
    max_queue: count(100, 10_000_000),
    max_cpu_pct: count(10, 100),
    max_memory_pct: count(10, 100),
    max_bandwidth_mb_day: count(10, 1_000_000),
    warning_pct: count(10, 99),
    critical_pct: count(20, 100),
  })
  .partial()
  .strict()
  .refine((quotas) => quotas.warning_pct === undefined || quotas.critical_pct === undefined || quotas.warning_pct < quotas.critical_pct, {
    path: ['warning_pct'],
    message: 'The warning level must be below the critical level',
  });

const identifierList = z.array(z.string().trim().min(1).max(IDENTIFIER_MAX)).max(500);

export const privacySchema = z.object({ excluded_screens: identifierList, excluded_components: identifierList }).partial().strict();

export const retentionSchema = z
  .record(z.string(), count(RETENTION_BOUNDS.min, RETENTION_BOUNDS.max))
  .refine((map) => Object.keys(map).every((key) => RETENTION_TYPES.includes(key)), { message: 'Unknown data type' });

export const settingsPatchSchema = z
  .object({
    features: featureMap.optional(),
    limits: limitsSchema.optional(),
    recording: recordingSchema.optional(),
    quotas: quotasSchema.optional(),
    privacy: privacySchema.optional(),
    retention: retentionSchema.optional(),
    /** The version the person was looking at: a newer one in between refuses the save. */
    expected_version: z.number().int().min(1).optional(),
    reason,
  })
  .strict();

export type SettingsPatch = z.infer<typeof settingsPatchSchema>;

const optionalDate = z
  .string()
  .datetime({ offset: true })
  .nullable()
  .optional()
  .transform((value) => (value ? new Date(value) : null));

const SESSION_KEYS = ['session_replay', 'ui_snapshots', 'ui_state_delta', 'screen_recording'];

const ruleShape = z
  .object({
    id: z.string().regex(OBJECT_ID).optional(),
    scope: z.enum(RULE_SCOPES),
    match: z.string().trim().min(1).max(IDENTIFIER_MAX),
    platform: z.enum(['', ...CLICKSTREAM_PLATFORMS]).default(''),
    features: featureMap,
    sample_rate: rate.nullable().default(null),
    enabled: z.boolean().default(true),
    starts_at: optionalDate,
    expires_at: optionalDate,
    reason,
  })
  .strict();

type RuleShape = z.infer<typeof ruleShape>;

/** What `match` must look like for each scope that constrains it. */
const MATCH_CHECKS: Partial<Record<RuleShape['scope'], { test: (match: string) => boolean; message: string }>> = {
  GLOBAL: { test: (match) => match === '*', message: 'A global rule matches *' },
  PLATFORM: { test: (match) => (CLICKSTREAM_PLATFORMS as readonly string[]).includes(match), message: 'Pick a platform from the list' },
  APP_VERSION: { test: isVersionPattern, message: 'Use a version like 1.87.1264, 1.87.* or >=1.87.0' },
  USER: { test: (match) => OBJECT_ID.test(match), message: 'Pick a person' },
};

/** Watching one person needs a limit in time (spec §18): a USER rule turning capture on must end within 30 days. */
function personCaptureEndsInTime(rule: RuleShape): boolean {
  const capturesPerson = rule.scope === 'USER' && SESSION_KEYS.some((key) => rule.features[key] === true);
  if (!capturesPerson) return true;
  const latest = (rule.starts_at ?? new Date()).getTime() + MAX_DAYS_FOR_PERSON * DAY_MS;
  return rule.expires_at !== null && rule.expires_at.getTime() <= latest;
}

const RULE_CHECKS: ReadonlyArray<{ path: string; message: string; holds: (rule: RuleShape) => boolean }> = [
  { path: 'match', message: '', holds: (rule) => MATCH_CHECKS[rule.scope]?.test(rule.match) ?? true },
  { path: 'expires_at', message: 'The end must be after the start', holds: (rule) => !rule.starts_at || !rule.expires_at || rule.starts_at < rule.expires_at },
  { path: 'features', message: 'Set at least one switch or a sample rate', holds: (rule) => Object.keys(rule.features).length > 0 || rule.sample_rate !== null },
  { path: 'expires_at', message: `Capture for one person must end within ${MAX_DAYS_FOR_PERSON} days`, holds: personCaptureEndsInTime },
];

export const ruleSchema = ruleShape.superRefine((rule, ctx) => {
  for (const check of RULE_CHECKS) {
    if (check.holds(rule)) continue;
    ctx.addIssue({ code: 'custom', path: [check.path], message: check.message || (MATCH_CHECKS[rule.scope]?.message ?? '') });
  }
});

export type RuleInput = z.infer<typeof ruleSchema>;

export const toggleSchema = z
  .object({
    key: z.string().refine(isFeatureKey, 'Unknown switch'),
    enabled: z.boolean(),
    /** Turns the switch back after this long (temporary activation); null keeps it. */
    expires_at: optionalDate,
    reason,
  })
  .strict();

export const reasonOnly = z.object({ reason }).strict();

export const importSchema = z
  .object({
    config_json: z.string().min(2).max(500_000),
    reason,
  })
  .strict();
