import { ENV_KEY_MAP } from '@modules/platform/envEntry/envEntry.fields';
import type { AppBuildApp, AppBuildEnv, AppBuildPlatform } from './appBuild.model';
import {
  CRM_CHANNEL_ENV_KEYS,
  CRM_WORKFLOW_FILES,
  MEMBER_WORKFLOW_FILES,
  MOBILE_APP_IDS,
  MOBILE_APP_LIST,
  MOBILE_APPS,
  STUDIO_WORKFLOW_FILES,
  VENUE_CHANNEL_ENV_KEYS,
} from './appRegistry';

/**
 * The app dimension of a build. One repository builds seven apps, each for
 * Android and iOS — the member app (app/mobile-app), the internal Duncit CRM
 * app (app/crm-app) and the five public studio apps (app/studio-app) — and every
 * list, changelog base and Slack post has to keep them apart. What differs
 * between them is declared once, in the application registry (appRegistry.ts);
 * this file reads it.
 *
 * Rows written before the field existed carry no `app`, and every one of them
 * is the member app, so "the member app" is matched as "anything that is not
 * one of the other apps" rather than as an exact value.
 */

export { CRM_CHANNEL_ENV_KEYS, CRM_WORKFLOW_FILES, MEMBER_WORKFLOW_FILES, STUDIO_WORKFLOW_FILES, VENUE_CHANNEL_ENV_KEYS };

/** The apps stored under their own exact value. Everything else is the member app. */
export const NAMED_APPS: readonly AppBuildApp[] = MOBILE_APP_IDS.filter((app) => app !== 'DUNCIT');

const isNamedApp = (value: string): value is AppBuildApp => NAMED_APPS.includes(value as AppBuildApp);

/** What a report said, as an app. Anything unrecognised (an older reporter) is the member app. */
export function appOf(raw: unknown): AppBuildApp {
  const value = String(raw ?? '').trim().toUpperCase();
  return isNamedApp(value) ? value : 'DUNCIT';
}

/** The Mongo filter for one app's rows. Left out, the member app — which is what every caller meant before. */
export function appFilter(app?: AppBuildApp | null): Record<string, unknown> {
  return app && isNamedApp(app) ? { app } : { app: { $nin: NAMED_APPS } };
}

/** Prefix for headlines and "no channel" notices: the member app reads exactly as it always has. */
export function appLabel(app?: AppBuildApp | null): string {
  const named = appOf(app);
  return named === 'DUNCIT' ? '' : `${MOBILE_APPS[named].name} `;
}

/**
 * The SLACK env entry config field an env key is stored in, as a `$set` path.
 * Read from the env registry, so a channel key and its field can never drift.
 */
export function channelConfigField(envKey: string): string {
  const entry = ENV_KEY_MAP[envKey];
  if (!entry) throw new Error(`${envKey} is not in the env registry (env-registry.json).`);
  return `config.${entry.field}`;
}

const configFieldsOf = (keys: Record<AppBuildEnv, string>): Record<AppBuildEnv, string> => ({
  PRODUCTION: channelConfigField(keys.PRODUCTION),
  STAGING: channelConfigField(keys.STAGING),
});

/** The env entry config fields behind the CRM channel keys (SLACK category). */
export const CRM_CHANNEL_CONFIG_FIELDS: Record<AppBuildEnv, string> = configFieldsOf(CRM_CHANNEL_ENV_KEYS);

/** The env entry config fields behind the Venue Studio keys (SLACK category). */
export const VENUE_CHANNEL_CONFIG_FIELDS: Record<AppBuildEnv, string> = configFieldsOf(VENUE_CHANNEL_ENV_KEYS);

/** One app with Slack channels of its own: the env keys it is read from and the fields it is saved in. */
export interface AppChannelConfig {
  app: AppBuildApp;
  keys: Record<AppBuildEnv, string>;
  fields: Record<AppBuildEnv, string>;
}

/** Every app with channels of its own, in the registry's order: all but the member app, which has one per platform. */
export const APP_CHANNEL_CONFIGS: readonly AppChannelConfig[] = MOBILE_APP_LIST.flatMap(({ app, channelKeys }) =>
  channelKeys ? [{ app, keys: channelKeys, fields: configFieldsOf(channelKeys) }] : []
);

/** Where the member app's production builds and releases are announced, per platform. */
export const MEMBER_CHANNEL_ENV_KEYS: Record<AppBuildPlatform, string> = {
  ANDROID: 'SLACK_ANDROID_BUILDS_CHANNEL',
  IOS: 'SLACK_IOS_BUILDS_CHANNEL',
};

/** The channels a store release may be announced in, best first: the app's own, then the member app's. */
export const releaseChannelKeys = (app: AppBuildApp, platform: AppBuildPlatform): string | string[] => {
  const own = MOBILE_APPS[app].channelKeys;
  return own ? [own.PRODUCTION, MEMBER_CHANNEL_ENV_KEYS[platform]] : MEMBER_CHANNEL_ENV_KEYS[platform];
};

/** The workflow that builds the Venue Studio app, per platform: the one every studio app builds with. */
export const VENUE_WORKFLOW_FILES: Record<AppBuildPlatform, string> = STUDIO_WORKFLOW_FILES;

/** The workflow file that builds one app on one platform. */
export const workflowFileFor = (app: AppBuildApp, platform: AppBuildPlatform): string => MOBILE_APPS[app].workflowFiles[platform];

/**
 * Whether the app's Android workflow can hand its AAB to Google Play itself.
 * Only the member app's declares that input; the others are released to Play
 * from the portal after they are recorded.
 */
export const workflowSubmitsToPlay = (app: AppBuildApp): boolean => app === 'DUNCIT';

/**
 * The runtime env keys a build's announcement may go to, best first. Each
 * blank one falls through to the next, so choosing nothing loses no post:
 *   app staging → app production → member staging → member production.
 */
export function channelKeysFor(
  build: { platform: AppBuildPlatform; app_env: AppBuildEnv; app?: AppBuildApp | null },
  member: { production: Record<AppBuildPlatform, string>; staging: Record<AppBuildPlatform, string> }
): string[] {
  const staging = build.app_env === 'STAGING';
  const keys: string[] = [];
  const own = MOBILE_APPS[appOf(build.app)].channelKeys;
  if (own) {
    if (staging) keys.push(own.STAGING);
    keys.push(own.PRODUCTION);
  }
  if (staging) keys.push(member.staging[build.platform]);
  keys.push(member.production[build.platform]);
  return keys;
}
