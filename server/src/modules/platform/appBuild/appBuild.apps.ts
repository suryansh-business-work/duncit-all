import type { AppBuildApp, AppBuildEnv, AppBuildPlatform } from './appBuild.model';

/**
 * The app dimension of a build. One repository builds three apps, each for
 * Android and iOS — the member app (app/mobile-app), the internal Duncit CRM
 * app (app/crm-app) and the public Venue Studio app (app/venue-app) — and every
 * list, changelog base and Slack post has to keep them apart.
 *
 * Rows written before the field existed carry no `app`, and every one of them
 * is the member app, so "the member app" is matched as "anything that is not
 * one of the other apps" rather than as an exact value.
 */

/** The apps stored under their own exact value. Everything else is the member app. */
export const NAMED_APPS: readonly AppBuildApp[] = ['CRM', 'VENUE'];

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

const APP_LABEL: Record<AppBuildApp, string> = { DUNCIT: '', CRM: 'Duncit CRM ', VENUE: 'Venue Studio ' };

/** Prefix for headlines and "no channel" notices: the member app reads exactly as it always has. */
export function appLabel(app?: AppBuildApp | null): string {
  return APP_LABEL[appOf(app)];
}

/**
 * Where CRM builds are announced, one channel per environment (chosen in the
 * CRM portal's Download CRM App → Settings, or Tech → App Builds → Settings).
 * The channel carries both platforms' CRM builds; the keys keep their original
 * ANDROID names because deployed env entries are stored under them.
 */
export const CRM_CHANNEL_ENV_KEYS: Record<AppBuildEnv, string> = {
  PRODUCTION: 'SLACK_CRM_ANDROID_BUILDS_CHANNEL',
  STAGING: 'SLACK_CRM_ANDROID_STAGING_BUILDS_CHANNEL',
};

/** The env entry config fields behind those two keys (SLACK category). */
export const CRM_CHANNEL_CONFIG_FIELDS: Record<AppBuildEnv, string> = {
  PRODUCTION: 'config.crm_android_builds_channel',
  STAGING: 'config.crm_android_staging_builds_channel',
};

/** Where Venue Studio builds are announced, one channel per environment, both platforms — named like the CRM keys. */
export const VENUE_CHANNEL_ENV_KEYS: Record<AppBuildEnv, string> = {
  PRODUCTION: 'SLACK_VENUE_ANDROID_BUILDS_CHANNEL',
  STAGING: 'SLACK_VENUE_ANDROID_STAGING_BUILDS_CHANNEL',
};

/** The env entry config fields behind the Venue Studio keys (SLACK category). */
export const VENUE_CHANNEL_CONFIG_FIELDS: Record<AppBuildEnv, string> = {
  PRODUCTION: 'config.venue_android_builds_channel',
  STAGING: 'config.venue_android_staging_builds_channel',
};

/** Each named app's own channels. The member app has none beyond its per-platform ones. */
const OWN_CHANNEL_ENV_KEYS: Partial<Record<AppBuildApp, Record<AppBuildEnv, string>>> = {
  CRM: CRM_CHANNEL_ENV_KEYS,
  VENUE: VENUE_CHANNEL_ENV_KEYS,
};

/** Where the member app's production builds and releases are announced, per platform. */
export const MEMBER_CHANNEL_ENV_KEYS: Record<AppBuildPlatform, string> = {
  ANDROID: 'SLACK_ANDROID_BUILDS_CHANNEL',
  IOS: 'SLACK_IOS_BUILDS_CHANNEL',
};

/** The channels a store release may be announced in, best first: the app's own, then the member app's. */
export const releaseChannelKeys = (app: AppBuildApp, platform: AppBuildPlatform): string | string[] => {
  const own = OWN_CHANNEL_ENV_KEYS[app];
  return own ? [own.PRODUCTION, MEMBER_CHANNEL_ENV_KEYS[platform]] : MEMBER_CHANNEL_ENV_KEYS[platform];
};

/** The workflow that builds the CRM app, per platform. */
export const CRM_WORKFLOW_FILES: Record<AppBuildPlatform, string> = {
  ANDROID: 'crm-android-build.yml',
  IOS: 'crm-ios-build.yml',
};

/** The workflow that builds the Venue Studio app, per platform. */
export const VENUE_WORKFLOW_FILES: Record<AppBuildPlatform, string> = {
  ANDROID: 'venue-android-build.yml',
  IOS: 'venue-ios-build.yml',
};

/** The workflow that builds the member app, per platform. */
export const MEMBER_WORKFLOW_FILES: Record<AppBuildPlatform, string> = {
  ANDROID: 'android-build.yml',
  IOS: 'ios-build.yml',
};

const WORKFLOW_FILES: Record<AppBuildApp, Record<AppBuildPlatform, string>> = {
  DUNCIT: MEMBER_WORKFLOW_FILES,
  CRM: CRM_WORKFLOW_FILES,
  VENUE: VENUE_WORKFLOW_FILES,
};

/** The workflow file that builds one app on one platform. */
export const workflowFileFor = (app: AppBuildApp, platform: AppBuildPlatform): string => WORKFLOW_FILES[app][platform];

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
  const own = OWN_CHANNEL_ENV_KEYS[appOf(build.app)];
  if (own) {
    if (staging) keys.push(own.STAGING);
    keys.push(own.PRODUCTION);
  }
  if (staging) keys.push(member.staging[build.platform]);
  keys.push(member.production[build.platform]);
  return keys;
}
