import { auditActorName } from '@utils/audit-actor';
import { CLICKSTREAM_FEATURES } from '../clickstream.features';
import { DEFAULT_RETENTION } from './clickstreamConfig.defaults';
import { isRuleLive, liveGlobalSetting, type EffectiveConfig } from './clickstreamConfig.resolve';
import { environmentDefaults, type ConfigState, type PlainRule } from './clickstreamConfig.store';

/** The configuration as the GraphQL types read it. */

const toValues = (features: Readonly<Record<string, boolean>>) => Object.entries(features).map(([key, enabled]) => ({ key, enabled }));

export async function presentRule(rule: PlainRule, now = new Date()) {
  return {
    id: rule.id,
    scope: rule.scope,
    match: rule.match,
    match_label: rule.scope === 'USER' ? await auditActorName(rule.match) : rule.match,
    platform: rule.platform,
    features: toValues(rule.features),
    sample_rate: rule.sample_rate,
    enabled: rule.enabled,
    starts_at: rule.starts_at ? new Date(rule.starts_at).toISOString() : null,
    expires_at: rule.expires_at ? new Date(rule.expires_at).toISOString() : null,
    live: isRuleLive(rule, now),
    reason: rule.reason,
    updated_at: rule.updated_at,
  };
}

export function presentSwitches(effectiveFeatures: Readonly<Record<string, boolean>>, sources: Readonly<Record<string, string>>) {
  const defaults = environmentDefaults();
  return CLICKSTREAM_FEATURES.map((entry) => ({
    key: entry.key,
    group: entry.group,
    enabled: effectiveFeatures[entry.key] === true,
    default_enabled: defaults[entry.key] === true,
    sensitive: entry.sensitive,
    collection: entry.collection,
    source: sources[entry.key] ?? 'default',
  }));
}

function globalSource(live: { match: string } | undefined, saved: boolean | undefined): string {
  if (live) return `GLOBAL:${live.match}`;
  return saved === undefined ? 'default' : 'global';
}

/**
 * The global switches (not any one app's resolve), with where each came from:
 * a live GLOBAL rule (temporary or scheduled) over the saved switch over the
 * environment default — the same order the server-side gates read.
 */
function globalSwitches(state: ConfigState, now: Date) {
  const defaults = environmentDefaults();
  const values: Record<string, boolean> = {};
  const sources: Record<string, string> = {};
  for (const entry of CLICKSTREAM_FEATURES) {
    const live = liveGlobalSetting(state.rules, entry.key, now);
    const saved = state.features[entry.key];
    values[entry.key] = live?.enabled ?? saved ?? defaults[entry.key] ?? false;
    sources[entry.key] = globalSource(live, saved);
  }
  return presentSwitches(values, sources);
}

export async function presentConfig(state: ConfigState, now = new Date()) {
  return {
    environment: state.environment,
    version: state.version,
    killed: state.killed,
    kill_reason: state.kill_reason,
    kill_at: state.kill_at,
    throttle: state.throttle,
    throttle_reason: state.throttle_reason,
    switches: globalSwitches(state, now),
    limits: state.limits,
    recording: state.recording,
    quotas: state.quotas,
    privacy: state.privacy,
    retention: Object.keys(DEFAULT_RETENTION).map((data_type) => ({
      data_type,
      days: state.retention[data_type] ?? DEFAULT_RETENTION[data_type],
      default_days: DEFAULT_RETENTION[data_type],
    })),
    rules: await Promise.all(state.rules.map((rule) => presentRule(rule))),
    updated_at: state.updated_at,
  };
}

export function presentEffective(effective: EffectiveConfig) {
  return {
    version: effective.version,
    enabled: effective.enabled,
    killed: effective.killed,
    throttle: effective.throttle,
    switches: presentSwitches(effective.features, effective.sources),
    sample_rate: effective.sample_rate,
    replay_sample_rate: effective.replay_sample_rate,
    disabled_events: effective.disabled_events,
    screen_rules: effective.screen_rules,
    component_rules: effective.component_rules,
    excluded_screens: effective.excluded_screens,
  };
}

