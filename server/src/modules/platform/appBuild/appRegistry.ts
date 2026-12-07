import { getRuntimeEnvValue } from '@config/runtimeEnv';
import { appOf } from './appBuild.apps';
import type {
  AppBuildApp,
  AppBuildPlatform,
  AppStoreTrack,
  PlayStoreTrack,
} from './appBuild.model';

/**
 * The application registry: what each mobile app IS, in one place.
 *
 * Duncit builds three independent apps from one repository. Everything that must
 * differ between them — who may install it, how each store distributes it,
 * which identifier it ships under, which credential releases it — is declared
 * here, and every release path reads it from here. The values themselves
 * (package names, bundle IDs, keys) stay in the Tech portal's environment
 * store; this file only names the keys.
 */

/** How a store hands the app out. A production build does not mean a public one. */
export type MobileDistributionMode = 'PUBLIC' | 'MANAGED_GOOGLE_PLAY_PRIVATE' | 'APPLE_CUSTOM_APP';

export type MobileAppAudience = 'PUBLIC' | 'ORGANIZATION';

/** Where a stored artifact can be sent, across both stores. Open testing is deliberately not one of them. */
export type MobileReleaseTarget = 'PLAY_INTERNAL' | 'PLAY_CLOSED' | 'PLAY_PRODUCTION' | 'TESTFLIGHT' | 'APP_REVIEW';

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
}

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
  },
  VENUE: {
    app: 'VENUE',
    name: 'Venue Studio',
    audience: 'PUBLIC',
    slug: 'venue-studio',
    distribution: { ANDROID: 'PUBLIC', IOS: 'PUBLIC' },
    identifierKey: { ANDROID: 'GOOGLE_PLAY_VENUE_PACKAGE_NAME', IOS: 'APP_STORE_CONNECT_VENUE_BUNDLE_ID' },
    playAccountKeys: ['GOOGLE_PLAY_VENUE_SERVICE_ACCOUNT_JSON', 'GOOGLE_PLAY_SERVICE_ACCOUNT_JSON'],
    supportsTablet: false,
    stagedRollout: true,
    externalTesting: true,
    iosCapabilities: true,
  },
};

export const MOBILE_APP_LIST: readonly MobileAppDefinition[] = Object.values(MOBILE_APPS);

/** Every app, in the registry's order. */
export const MOBILE_APP_IDS: readonly AppBuildApp[] = MOBILE_APP_LIST.map((definition) => definition.app);

/** One app's definition. A row from before the field existed is the member app's. */
export const appDefinition = (app?: AppBuildApp | null): MobileAppDefinition => MOBILE_APPS[appOf(app)];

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
