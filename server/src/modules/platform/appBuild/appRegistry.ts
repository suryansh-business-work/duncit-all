import { getRuntimeEnvValue } from '@config/runtimeEnv';
import type {
  AppBuildApp,
  AppBuildEnv,
  AppBuildPlatform,
  AppStoreTrack,
  PlayStoreTrack,
} from './appBuild.model';

/**
 * The application registry: what each mobile app IS, in one place.
 *
 * Duncit builds seven independent apps from one repository: the member app,
 * the internal Duncit CRM app, and five studio apps that one Expo project
 * (app/studio-app) is built as — Venue Studio, Host Studio, Club Admin Studio,
 * Brand Studio and Gig Jobs. Everything that must differ between them — who may
 * install it, how each store distributes it, which identifier it ships under,
 * which credential releases it, where its builds are announced and which
 * workflow builds it — is declared here, and every release path reads it from
 * here. The values themselves (package names, bundle IDs, keys) stay in the
 * Tech portal's environment store; this file only names the keys.
 */

/** How a store hands the app out. A production build does not mean a public one. */
export type MobileDistributionMode = 'PUBLIC' | 'MANAGED_GOOGLE_PLAY_PRIVATE' | 'APPLE_CUSTOM_APP';

export type MobileAppAudience = 'PUBLIC' | 'ORGANIZATION';

/** Where a stored artifact can be sent, across both stores. Open testing is deliberately not one of them. */
export type MobileReleaseTarget = 'PLAY_INTERNAL' | 'PLAY_CLOSED' | 'PLAY_PRODUCTION' | 'TESTFLIGHT' | 'APP_REVIEW';

/** The studio app/studio-app is built as: the studio workflows' `studio` input. */
export type StudioId = 'venue' | 'host' | 'club' | 'brand' | 'gig';

/** The studio screen a studio app opens on. */
export type StudioAppMode = 'VENUE' | 'HOST' | 'CLUB' | 'ECOMM';

/**
 * Where Duncit CRM builds are announced, one channel per environment, both
 * platforms. The keys keep their original ANDROID names because deployed env
 * entries are stored under them, and every app with channels of its own is
 * named the same way.
 */
export const CRM_CHANNEL_ENV_KEYS: Record<AppBuildEnv, string> = {
  PRODUCTION: 'SLACK_CRM_ANDROID_BUILDS_CHANNEL',
  STAGING: 'SLACK_CRM_ANDROID_STAGING_BUILDS_CHANNEL',
};

/** Where Venue Studio builds are announced, one channel per environment, both platforms. */
export const VENUE_CHANNEL_ENV_KEYS: Record<AppBuildEnv, string> = {
  PRODUCTION: 'SLACK_VENUE_ANDROID_BUILDS_CHANNEL',
  STAGING: 'SLACK_VENUE_ANDROID_STAGING_BUILDS_CHANNEL',
};

/** The workflow that builds the member app, per platform. */
export const MEMBER_WORKFLOW_FILES: Record<AppBuildPlatform, string> = {
  ANDROID: 'android-build.yml',
  IOS: 'ios-build.yml',
};

/** The workflow that builds the CRM app, per platform. */
export const CRM_WORKFLOW_FILES: Record<AppBuildPlatform, string> = {
  ANDROID: 'crm-android-build.yml',
  IOS: 'crm-ios-build.yml',
};

/** The workflow that builds every studio app, per platform. Its `studio` input says which one. */
export const STUDIO_WORKFLOW_FILES: Record<AppBuildPlatform, string> = {
  ANDROID: 'studio-android-build.yml',
  IOS: 'studio-ios-build.yml',
};

export interface MobileAppDefinition {
  app: AppBuildApp;
  name: string;
  audience: MobileAppAudience;
  /** The portal's address for it: /mobile-apps/<slug>/… */
  slug: string;
  distribution: Record<AppBuildPlatform, MobileDistributionMode>;
  /** Env keys of the store identifier: the Android package and the iOS bundle ID. */
  identifierKey: Record<AppBuildPlatform, string>;
  /** Env keys of the Google Play service account, first one set wins. */
  playAccountKeys: readonly string[];
  /** Whether the iOS app runs on iPad, and so needs iPad screenshots. */
  supportsTablet: boolean;
  /** Whether a Google Play production release may be rolled out to a share of users. */
  stagedRollout: boolean;
  /** Whether testers outside the organization (external TestFlight groups) may get it. */
  externalTesting: boolean;
  /**
   * Whether its App ID gets the member app's capabilities (push, Sign in with
   * Apple, associated domains) when its signing profile is made. An app that
   * ships the member app's screens needs them; the CRM app uses none.
   */
  iosCapabilities: boolean;
  /** Env keys of the Slack channels its builds are announced in, per environment. Null for the member app, which has one per platform. */
  channelKeys: Record<AppBuildEnv, string> | null;
  /** The workflow that builds it, per platform. */
  workflowFiles: Record<AppBuildPlatform, string>;
  /** The studio app/studio-app is built as for it. Null for an app with a project of its own. */
  studio: StudioId | null;
  /** The studio screen it opens on. Null when it opens on none (Gig Jobs) or is no studio app. */
  studioMode: StudioAppMode | null;
}

/** What every studio app shares: public on both stores, phones only, staged rollouts, outside testers, one workflow. */
const STUDIO_APP = {
  audience: 'PUBLIC',
  distribution: { ANDROID: 'PUBLIC', IOS: 'PUBLIC' },
  supportsTablet: false,
  stagedRollout: true,
  externalTesting: true,
  iosCapabilities: true,
  workflowFiles: STUDIO_WORKFLOW_FILES,
} as const;

export const MOBILE_APPS: Record<AppBuildApp, MobileAppDefinition> = {
  DUNCIT: {
    app: 'DUNCIT',
    name: 'Duncit',
    audience: 'PUBLIC',
    slug: 'duncit',
    distribution: { ANDROID: 'PUBLIC', IOS: 'PUBLIC' },
    identifierKey: { ANDROID: 'GOOGLE_PLAY_PACKAGE_NAME', IOS: 'APP_STORE_CONNECT_BUNDLE_ID' },
    playAccountKeys: ['GOOGLE_PLAY_SERVICE_ACCOUNT_JSON'],
    supportsTablet: true,
    stagedRollout: true,
    externalTesting: true,
    iosCapabilities: true,
    channelKeys: null,
    workflowFiles: MEMBER_WORKFLOW_FILES,
    studio: null,
    studioMode: null,
  },
  CRM: {
    app: 'CRM',
    name: 'Duncit CRM',
    audience: 'ORGANIZATION',
    slug: 'duncit-crm',
    distribution: { ANDROID: 'MANAGED_GOOGLE_PLAY_PRIVATE', IOS: 'APPLE_CUSTOM_APP' },
    identifierKey: { ANDROID: 'GOOGLE_PLAY_CRM_PACKAGE_NAME', IOS: 'APP_STORE_CONNECT_CRM_BUNDLE_ID' },
    playAccountKeys: ['GOOGLE_PLAY_CRM_SERVICE_ACCOUNT_JSON', 'GOOGLE_PLAY_SERVICE_ACCOUNT_JSON'],
    supportsTablet: false,
    stagedRollout: false,
    externalTesting: false,
    iosCapabilities: false,
    channelKeys: CRM_CHANNEL_ENV_KEYS,
    workflowFiles: CRM_WORKFLOW_FILES,
    studio: null,
    studioMode: null,
  },
  VENUE: {
    ...STUDIO_APP,
    app: 'VENUE',
    name: 'Venue Studio',
    slug: 'venue-studio',
    identifierKey: { ANDROID: 'GOOGLE_PLAY_VENUE_PACKAGE_NAME', IOS: 'APP_STORE_CONNECT_VENUE_BUNDLE_ID' },
    playAccountKeys: ['GOOGLE_PLAY_VENUE_SERVICE_ACCOUNT_JSON', 'GOOGLE_PLAY_SERVICE_ACCOUNT_JSON'],
    channelKeys: VENUE_CHANNEL_ENV_KEYS,
    studio: 'venue',
    studioMode: 'VENUE',
  },
  HOST: {
    ...STUDIO_APP,
    app: 'HOST',
    name: 'Host Studio',
    slug: 'host-studio',
    identifierKey: { ANDROID: 'GOOGLE_PLAY_HOST_PACKAGE_NAME', IOS: 'APP_STORE_CONNECT_HOST_BUNDLE_ID' },
    playAccountKeys: ['GOOGLE_PLAY_HOST_SERVICE_ACCOUNT_JSON', 'GOOGLE_PLAY_SERVICE_ACCOUNT_JSON'],
    channelKeys: { PRODUCTION: 'SLACK_HOST_ANDROID_BUILDS_CHANNEL', STAGING: 'SLACK_HOST_ANDROID_STAGING_BUILDS_CHANNEL' },
    studio: 'host',
    studioMode: 'HOST',
  },
  CLUB: {
    ...STUDIO_APP,
    app: 'CLUB',
    name: 'Club Admin Studio',
    slug: 'club-studio',
    identifierKey: { ANDROID: 'GOOGLE_PLAY_CLUB_PACKAGE_NAME', IOS: 'APP_STORE_CONNECT_CLUB_BUNDLE_ID' },
    playAccountKeys: ['GOOGLE_PLAY_CLUB_SERVICE_ACCOUNT_JSON', 'GOOGLE_PLAY_SERVICE_ACCOUNT_JSON'],
    channelKeys: { PRODUCTION: 'SLACK_CLUB_ANDROID_BUILDS_CHANNEL', STAGING: 'SLACK_CLUB_ANDROID_STAGING_BUILDS_CHANNEL' },
    studio: 'club',
    studioMode: 'CLUB',
  },
  BRAND: {
    ...STUDIO_APP,
    app: 'BRAND',
    name: 'Brand Studio',
    slug: 'brand-studio',
    identifierKey: { ANDROID: 'GOOGLE_PLAY_BRAND_PACKAGE_NAME', IOS: 'APP_STORE_CONNECT_BRAND_BUNDLE_ID' },
    playAccountKeys: ['GOOGLE_PLAY_BRAND_SERVICE_ACCOUNT_JSON', 'GOOGLE_PLAY_SERVICE_ACCOUNT_JSON'],
    channelKeys: { PRODUCTION: 'SLACK_BRAND_ANDROID_BUILDS_CHANNEL', STAGING: 'SLACK_BRAND_ANDROID_STAGING_BUILDS_CHANNEL' },
    studio: 'brand',
    studioMode: 'ECOMM',
  },
  GIG: {
    ...STUDIO_APP,
    app: 'GIG',
    name: 'Gig Jobs',
    slug: 'gig-jobs',
    identifierKey: { ANDROID: 'GOOGLE_PLAY_GIG_PACKAGE_NAME', IOS: 'APP_STORE_CONNECT_GIG_BUNDLE_ID' },
    playAccountKeys: ['GOOGLE_PLAY_GIG_SERVICE_ACCOUNT_JSON', 'GOOGLE_PLAY_SERVICE_ACCOUNT_JSON'],
    channelKeys: { PRODUCTION: 'SLACK_GIG_ANDROID_BUILDS_CHANNEL', STAGING: 'SLACK_GIG_ANDROID_STAGING_BUILDS_CHANNEL' },
    studio: 'gig',
    studioMode: null,
  },
};

export const MOBILE_APP_LIST: readonly MobileAppDefinition[] = Object.values(MOBILE_APPS);

/** Every app, in the registry's order. */
export const MOBILE_APP_IDS: readonly AppBuildApp[] = MOBILE_APP_LIST.map((definition) => definition.app);

/** A studio app's definition: one built from app/studio-app. */
export type StudioAppDefinition = MobileAppDefinition & { studio: StudioId };

/** The apps built from app/studio-app, in the registry's order. */
export const STUDIO_APP_LIST: readonly StudioAppDefinition[] = MOBILE_APP_LIST.filter(
  (definition): definition is StudioAppDefinition => definition.studio !== null
);

/** One app's definition. A row from before the field existed, or one naming an app this server does not know, is the member app's. */
export const appDefinition = (app?: AppBuildApp | null): MobileAppDefinition => (app && MOBILE_APPS[app]) || MOBILE_APPS.DUNCIT;

/** The apps this one must never be mistaken for. */
export const otherApps = (app: AppBuildApp): AppBuildApp[] => MOBILE_APP_IDS.filter((other) => other !== app);

/**
 * The first other app whose identifier on this platform is `identifier`, or
 * null. An empty identifier is nobody's.
 */
export async function appOwningIdentifier(
  app: AppBuildApp,
  platform: AppBuildPlatform,
  identifier: string
): Promise<AppBuildApp | null> {
  if (!identifier) return null;
  for (const other of otherApps(app)) {
    if ((await configuredIdentifier(other, platform)) === identifier) return other;
  }
  return null;
}

/** Whether only named organizations may ever get this app on this platform. */
export const isPrivateApp = (app: AppBuildApp, platform: AppBuildPlatform): boolean =>
  MOBILE_APPS[app].distribution[platform] !== 'PUBLIC';

/** The store identifier set for one app on one platform. Empty when it is not set. */
export async function configuredIdentifier(app: AppBuildApp, platform: AppBuildPlatform): Promise<string> {
  return (await getRuntimeEnvValue(MOBILE_APPS[app].identifierKey[platform])).trim();
}

/** The service account JSON that releases one app, and whether it is the other app's too. */
export async function playAccountJson(app: AppBuildApp): Promise<{ json: string; shared: boolean }> {
  const keys = MOBILE_APPS[app].playAccountKeys;
  for (const [index, key] of keys.entries()) {
    const json = (await getRuntimeEnvValue(key)).trim();
    if (json) return { json, shared: index > 0 };
  }
  return { json: '', shared: false };
}

const PLAY_TARGET: Record<PlayStoreTrack, MobileReleaseTarget> = {
  INTERNAL: 'PLAY_INTERNAL',
  CLOSED: 'PLAY_CLOSED',
  PRODUCTION: 'PLAY_PRODUCTION',
};

const APPLE_TARGET: Record<AppStoreTrack, MobileReleaseTarget> = { TESTFLIGHT: 'TESTFLIGHT', APP_STORE: 'APP_REVIEW' };

export const playTarget = (track: PlayStoreTrack): MobileReleaseTarget => PLAY_TARGET[track];
export const appleTarget = (track: AppStoreTrack): MobileReleaseTarget => APPLE_TARGET[track];

/** The targets that put the app in front of everyone its distribution reaches. */
export const isProductionTarget = (target: MobileReleaseTarget): boolean =>
  target === 'PLAY_PRODUCTION' || target === 'APP_REVIEW';

export const targetPlatform = (target: MobileReleaseTarget): AppBuildPlatform =>
  target === 'TESTFLIGHT' || target === 'APP_REVIEW' ? 'IOS' : 'ANDROID';
