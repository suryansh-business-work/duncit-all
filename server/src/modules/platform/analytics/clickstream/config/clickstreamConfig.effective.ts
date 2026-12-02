import type { AuthUser } from '@context';
import { CLICKSTREAM_FEATURES, CLICKSTREAM_PLATFORMS, type ClickstreamPlatform } from '../clickstream.features';
import { environmentDefaults, getConfigState, type ConfigState } from './clickstreamConfig.store';
import { resolveClickstreamConfig, type EffectiveConfig, type ResolveContext } from './clickstreamConfig.resolve';

/**
 * The effective configuration for a caller, and the slice of it an app needs.
 * The app gets only answers — which events are off, which screens are excluded
 * — never the rules or who they name, so no app learns which people are
 * watched more closely.
 */

/** Roles a member or partner holds; any other role is staff. */
const MEMBER_ROLES = new Set(['USER', 'HOST', 'VENUE_OWNER', 'ECOMM_MANAGER']);

/** The segments a caller belongs to: signed in or not, staff or not, and each of their roles. */
export function segmentsOf(user: Pick<AuthUser, 'roles'> | null): string[] {
  if (!user) return ['anonymous'];
  const staff = user.roles.some((role) => !MEMBER_ROLES.has(role));
  return ['signed_in', ...(staff ? ['staff'] : []), ...user.roles.map((role) => `role:${role}`)];
}

export const isClickstreamPlatform = (value: string): value is ClickstreamPlatform =>
  (CLICKSTREAM_PLATFORMS as readonly string[]).includes(value);

export function effectiveFromState(state: ConfigState, context: ResolveContext, now = new Date()): EffectiveConfig {
  return resolveClickstreamConfig({
    version: state.version,
    environment: state.environment,
    defaults: environmentDefaults(),
    globalFeatures: state.features,
    killed: state.killed,
    limits: state.limits,
    recording: state.recording,
    excludedScreens: state.privacy.excluded_screens,
    excludedComponents: state.privacy.excluded_components,
    rules: state.rules,
    context,
    now,
    throttle: state.throttle,
  });
}

export async function effectiveConfigFor(context: ResolveContext): Promise<EffectiveConfig> {
  return effectiveFromState(await getConfigState(), context);
}

const COLLECTION_KEYS = new Set(CLICKSTREAM_FEATURES.filter((entry) => entry.collection || entry.group === 'SESSION').map((entry) => entry.key));
const SENSITIVE_KEYS = CLICKSTREAM_FEATURES.filter((entry) => entry.sensitive).map((entry) => entry.key);

/** What an app receives: only the collection side, as plain answers. */
export function clientSliceOf(effective: EffectiveConfig, now = new Date()) {
  const features = Object.entries(effective.features)
    .filter(([key, on]) => on && COLLECTION_KEYS.has(key))
    .map(([key]) => key)
    .sort();
  return {
    version: effective.version,
    enabled: effective.enabled,
    features,
    sensitive_features: SENSITIVE_KEYS,
    disabled_events: effective.disabled_events,
    unsampled_events: effective.unsampled_events,
    excluded_screens: effective.excluded_screens,
    excluded_components: effective.excluded_components,
    screen_rules: effective.screen_rules,
    component_rules: effective.component_rules,
    sample_rate: effective.sample_rate,
    replay_sample_rate: effective.replay_sample_rate,
    batch_size: effective.limits.batch_size,
    flush_interval_ms: effective.limits.flush_interval_ms,
    max_queue: effective.limits.max_queue,
    max_events_per_session: effective.limits.max_events_per_session,
    max_payload_bytes: effective.limits.max_payload_bytes,
    slow_api_ms: effective.limits.slow_api_ms,
    refresh_seconds: effective.limits.config_refresh_seconds,
    expires_at: new Date(now.getTime() + effective.limits.config_ttl_seconds * 1000).toISOString(),
    recording: {
      fps: effective.recording.fps,
      resolution_scale: effective.recording.resolution_scale,
      max_duration_seconds: effective.recording.max_duration_seconds,
      max_bytes: effective.recording.max_bytes,
      upload_max_bytes: effective.recording.upload_max_bytes,
      wifi_only: effective.recording.wifi_only,
      min_battery_pct: effective.recording.min_battery_pct,
      error_triggered: effective.recording.error_triggered,
    },
  };
}

export type ClientSlice = ReturnType<typeof clientSliceOf>;
