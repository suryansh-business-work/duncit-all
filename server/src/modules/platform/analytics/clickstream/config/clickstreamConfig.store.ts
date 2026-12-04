import { clickstreamEnvironment, defaultFeatures, FEATURE_BY_KEY, type ClickstreamEnvironment } from '../clickstream.features';
import { DEFAULT_LIMITS, DEFAULT_PRIVACY, DEFAULT_QUOTAS, DEFAULT_RECORDING, DEFAULT_RETENTION } from './clickstreamConfig.defaults';
import {
  ClickstreamRuleModel,
  ClickstreamSettingsModel,
  type ClickstreamLimits,
  type ClickstreamPrivacy,
  type ClickstreamQuotas,
  type ClickstreamRecordingRules,
  type IClickstreamRule,
  type IClickstreamSettings,
  type RuleScope,
} from './clickstreamConfig.model';
import type { RuleLike } from './clickstreamConfig.resolve';
import { ClickstreamRuntimeModel, type ThrottleLevel } from '../runtime/clickstreamRuntime.model';

/**
 * The configuration as plain values, read once and kept for a few seconds:
 * every app's config request and every ingested batch asks for it, and it
 * changes a few times a week. A write here forgets it at once; another server
 * process picks the change up within CACHE_MS.
 */

const CACHE_MS = 15_000;

export interface PlainRule extends RuleLike {
  id: string;
  reason: string;
  created_by_id: string;
  updated_by_id: string;
  created_at: string;
  updated_at: string;
}

export interface ConfigState {
  environment: ClickstreamEnvironment;
  version: number;
  features: Record<string, boolean>;
  killed: boolean;
  throttle: ThrottleLevel;
  throttle_reason: string;
  kill_reason: string;
  kill_by_id: string;
  kill_at: string | null;
  limits: ClickstreamLimits;
  recording: ClickstreamRecordingRules;
  quotas: ClickstreamQuotas;
  privacy: ClickstreamPrivacy;
  retention: Record<string, number>;
  rules: PlainRule[];
  updated_at: string;
  updated_by_id: string;
}

let cached: { at: number; state: Promise<ConfigState> } | null = null;

const mapToObject = <T>(value: Map<string, T> | Record<string, T> | undefined | null): Record<string, T> =>
  value instanceof Map ? Object.fromEntries(value) : { ...value };

export function plainRule(rule: IClickstreamRule): PlainRule {
  return {
    id: String(rule._id),
    scope: rule.scope as RuleScope,
    match: rule.match,
    platform: rule.platform,
    features: mapToObject(rule.features),
    sample_rate: rule.sample_rate,
    enabled: rule.enabled,
    starts_at: rule.starts_at,
    expires_at: rule.expires_at,
    reason: rule.reason,
    created_by_id: rule.created_by_id,
    updated_by_id: rule.updated_by_id,
    created_at: rule.created_at?.toISOString() ?? '',
    updated_at: rule.updated_at?.toISOString() ?? '',
  };
}

/** Only switches that exist; a switch removed from the code is ignored rather than breaking the resolve. */
const knownFeatures = (features: Record<string, boolean>) =>
  Object.fromEntries(Object.entries(features).filter(([key]) => FEATURE_BY_KEY.has(key)));

export function stateOf(
  settings: IClickstreamSettings,
  rules: readonly IClickstreamRule[],
  runtime: { throttle_level?: ThrottleLevel; throttle_reason?: string } | null = null
): ConfigState {
  return {
    environment: settings.environment as ClickstreamEnvironment,
    version: settings.version,
    features: knownFeatures(mapToObject(settings.features)),
    killed: settings.kill_switch?.active === true,
    throttle: runtime?.throttle_level ?? 'NONE',
    throttle_reason: runtime?.throttle_reason ?? '',
    kill_reason: settings.kill_switch?.reason ?? '',
    kill_by_id: settings.kill_switch?.by_id ?? '',
    kill_at: settings.kill_switch?.at?.toISOString() ?? null,
    limits: { ...DEFAULT_LIMITS, ...settings.limits },
    recording: { ...DEFAULT_RECORDING, ...settings.recording },
    quotas: { ...DEFAULT_QUOTAS, ...settings.quotas },
    privacy: {
      excluded_screens: settings.privacy?.excluded_screens ?? DEFAULT_PRIVACY.excluded_screens,
      excluded_components: settings.privacy?.excluded_components ?? [],
    },
    retention: { ...DEFAULT_RETENTION, ...mapToObject(settings.retention) },
    rules: rules.map(plainRule),
    updated_at: settings.updated_at?.toISOString() ?? '',
    updated_by_id: settings.updated_by_id,
  };
}

/** The environment's settings document, made with the defaults the first time anybody asks. */
export async function loadSettingsDocument(): Promise<IClickstreamSettings> {
  const environment = clickstreamEnvironment();
  return ClickstreamSettingsModel.findOneAndUpdate(
    { environment },
    {
      $setOnInsert: {
        environment,
        version: 1,
        features: {},
        limits: DEFAULT_LIMITS,
        recording: DEFAULT_RECORDING,
        quotas: DEFAULT_QUOTAS,
        privacy: DEFAULT_PRIVACY,
        retention: DEFAULT_RETENTION,
      },
    },
    { new: true, upsert: true }
  ).orFail();
}

async function loadState(): Promise<ConfigState> {
  const [settings, rules, runtime] = await Promise.all([
    loadSettingsDocument(),
    ClickstreamRuleModel.find().sort({ scope: 1, match: 1 }),
    ClickstreamRuntimeModel.findOne({ environment: clickstreamEnvironment() }).lean(),
  ]);
  return stateOf(settings, rules, runtime);
}

export function getConfigState(): Promise<ConfigState> {
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.state;
  const state = loadState();
  cached = { at: Date.now(), state };
  // A failed read is never kept: the next caller asks again.
  state.catch(() => {
    if (cached?.state === state) cached = null;
  });
  return state;
}

export function forgetConfigState(): void {
  cached = null;
}

export const environmentDefaults = (): Record<string, boolean> => defaultFeatures(clickstreamEnvironment());
