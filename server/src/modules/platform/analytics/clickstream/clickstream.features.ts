/**
 * Clickstream & Behaviour: every switch the system has, in one list.
 *
 * Each capability — collecting a kind of event, processing it, keeping it,
 * showing it — has its own switch, so turning one off stops exactly that and
 * nothing else. A COLLECTION switch is sent to the apps and stops the event on
 * the device (the server drops it too, for old builds); a PROCESSING switch
 * stops server work (aggregation, intelligence, exports, MCP).
 *
 * Defaults differ per environment on purpose. Staging starts with the spec's
 * recommended states so the system can be validated there. Production starts
 * with exactly what was already collected before this module existed (screen
 * views, clicks, search and app lifecycle on the member app and mWeb), so a
 * deploy changes nothing for members until a person switches more on.
 *
 * SENSITIVE switches fail closed: when an app cannot refresh its config before
 * the cached copy expires, they read as OFF.
 */

export const CLICKSTREAM_FEATURE_GROUPS = ['PLATFORM', 'COLLECTION', 'SESSION', 'INTELLIGENCE', 'OPERATIONS'] as const;
export type ClickstreamFeatureGroup = (typeof CLICKSTREAM_FEATURE_GROUPS)[number];

export interface ClickstreamFeature {
  key: string;
  group: ClickstreamFeatureGroup;
  /** Sent to the apps: the switch stops collection on the device. */
  collection: boolean;
  /** Fails closed when the app's config is stale; never on without a fresh config. */
  sensitive: boolean;
  defaults: { staging: boolean; production: boolean };
}

const feature = (
  key: string,
  group: ClickstreamFeatureGroup,
  staging: boolean,
  options: { production?: boolean; collection?: boolean; sensitive?: boolean } = {}
): ClickstreamFeature => ({
  key,
  group,
  collection: options.collection ?? (group !== 'INTELLIGENCE' && group !== 'OPERATIONS'),
  sensitive: options.sensitive ?? false,
  defaults: { staging, production: options.production ?? false },
});

/** What production already collected before this module: these stay on there, nothing else does. */
const LEGACY = { production: true } as const;

export const CLICKSTREAM_FEATURES: readonly ClickstreamFeature[] = [
  feature('master', 'PLATFORM', true, LEGACY),
  feature('platform_android', 'PLATFORM', true, LEGACY),
  feature('platform_ios', 'PLATFORM', true, LEGACY),
  feature('platform_mweb', 'PLATFORM', true, LEGACY),
  feature('platform_crm_android', 'PLATFORM', true),
  feature('platform_crm_ios', 'PLATFORM', true),

  feature('essential', 'COLLECTION', true, LEGACY),
  feature('presented', 'COLLECTION', true),
  feature('impression', 'COLLECTION', true),
  feature('viewed', 'COLLECTION', true),
  feature('click_touch', 'COLLECTION', true, LEGACY),
  feature('scroll', 'COLLECTION', true),
  feature('gesture', 'COLLECTION', false),
  feature('visibility', 'COLLECTION', true),
  feature('form_metadata', 'COLLECTION', false),
  feature('search', 'COLLECTION', true, LEGACY),
  feature('navigation', 'COLLECTION', true, LEGACY),
  feature('business', 'COLLECTION', true),
  feature('heatmap_collection', 'COLLECTION', true),
  feature('journey', 'COLLECTION', true),
  feature('cross_platform', 'COLLECTION', false),
  feature('rage_click', 'COLLECTION', true),
  feature('dead_click', 'COLLECTION', true),
  feature('error_tracking', 'COLLECTION', true),
  feature('network_metadata', 'COLLECTION', false),
  feature('performance', 'COLLECTION', true),
  feature('campaign_attribution', 'COLLECTION', true),

  feature('session_replay', 'SESSION', false, { sensitive: true }),
  feature('ui_snapshots', 'SESSION', false, { sensitive: true }),
  feature('ui_state_delta', 'SESSION', false, { sensitive: true }),
  feature('screen_recording', 'SESSION', false, { sensitive: true }),
  feature('simulator_reconstruction', 'SESSION', false, { collection: false }),

  feature('heatmap_processing', 'INTELLIGENCE', true),
  feature('live_activity', 'INTELLIGENCE', false),
  feature('behaviour_intelligence', 'INTELLIGENCE', false),
  feature('predictive_analytics', 'INTELLIGENCE', false),
  feature('ai_root_cause', 'INTELLIGENCE', false),
  feature('test_generation', 'INTELLIGENCE', false),

  feature('data_export', 'OPERATIONS', false),
  feature('mcp_access', 'OPERATIONS', false),
  feature('auto_aggregation', 'OPERATIONS', true),
  feature('auto_compression', 'OPERATIONS', true),
  feature('auto_retention_cleanup', 'OPERATIONS', true, LEGACY),
  feature('threshold_cleanup', 'OPERATIONS', false),
];

export type ClickstreamFeatureKey = string;

export const FEATURE_BY_KEY: ReadonlyMap<string, ClickstreamFeature> = new Map(CLICKSTREAM_FEATURES.map((entry) => [entry.key, entry]));

export const FEATURE_KEYS: readonly string[] = CLICKSTREAM_FEATURES.map((entry) => entry.key);

export const isFeatureKey = (key: string): boolean => FEATURE_BY_KEY.has(key);

/** The app platforms the clickstream knows, each with its own platform switch. */
export const CLICKSTREAM_PLATFORMS = ['android', 'ios', 'web', 'mweb', 'crm_android', 'crm_ios'] as const;
export type ClickstreamPlatform = (typeof CLICKSTREAM_PLATFORMS)[number];

/** The native app's own web build is the member app in a browser: it follows the mWeb switch. */
export const PLATFORM_SWITCH: Readonly<Record<ClickstreamPlatform, string>> = {
  android: 'platform_android',
  ios: 'platform_ios',
  web: 'platform_mweb',
  mweb: 'platform_mweb',
  crm_android: 'platform_crm_android',
  crm_ios: 'platform_crm_ios',
};

export type ClickstreamEnvironment = 'staging' | 'production';

/** The environment whose data this server holds. A local server counts as staging. */
export function clickstreamEnvironment(): ClickstreamEnvironment {
  return process.env.NODE_ENV === 'production' && process.env.APP_ENV !== 'staging' ? 'production' : 'staging';
}

/** Every switch at its default for the environment. */
export function defaultFeatures(environment: ClickstreamEnvironment): Record<string, boolean> {
  return Object.fromEntries(CLICKSTREAM_FEATURES.map((entry) => [entry.key, entry.defaults[environment]]));
}
