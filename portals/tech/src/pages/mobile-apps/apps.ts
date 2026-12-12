import type { AppBuildApp, AppBuildPlatform } from '../app-builds/queries';

/** Where the Mobile Applications workspace lives, and how its addresses are built. */
export const MOBILE_APPS_PATH = '/mobile-apps';

export type MobileAppAudience = 'PUBLIC' | 'ORGANIZATION';

/** One application this repository builds, as the portal names and addresses it. */
export interface MobileAppEntry {
  app: AppBuildApp;
  /** Its address under /mobile-apps; never changes once shipped, so old links keep working. */
  slug: string;
  /** The English name the sidebar falls back to, beside its key. */
  label: string;
  labelKey: string;
  audience: MobileAppAudience;
  /** The sidebar icon (a @duncit/shell AppIcon name). */
  icon: string;
  /**
   * A studio app (one Expo project built per studio): its copy is the shared studio copy with its
   * name in it, and its Slack channels are one pair in the settings' `app_channels`.
   */
  studio: boolean;
}

/** Every application, in the order the portal lists them — the one place an application is added. */
export const MOBILE_APP_LIST = [
  { app: 'DUNCIT', slug: 'duncit', label: 'Duncit', labelKey: 'techMobile.appDuncit', audience: 'PUBLIC', icon: 'installMobile', studio: false },
  { app: 'CRM', slug: 'duncit-crm', label: 'Duncit CRM', labelKey: 'techMobile.appDuncitCrm', audience: 'ORGANIZATION', icon: 'shield', studio: false },
  { app: 'VENUE', slug: 'venue-studio', label: 'Venue Studio', labelKey: 'techMobile.appVenueStudio', audience: 'PUBLIC', icon: 'storefront', studio: true },
  { app: 'HOST', slug: 'host-studio', label: 'Host Studio', labelKey: 'techMobile.appHostStudio', audience: 'PUBLIC', icon: 'celebration', studio: true },
  { app: 'CLUB', slug: 'club-studio', label: 'Club Admin Studio', labelKey: 'techMobile.appClubStudio', audience: 'PUBLIC', icon: 'groups', studio: true },
  { app: 'BRAND', slug: 'brand-studio', label: 'Brand Studio', labelKey: 'techMobile.appBrandStudio', audience: 'PUBLIC', icon: 'marketplace', studio: true },
  { app: 'GIG', slug: 'gig-jobs', label: 'Gig Jobs', labelKey: 'techMobile.appGigJobs', audience: 'PUBLIC', icon: 'handshake', studio: true },
] as const satisfies readonly MobileAppEntry[];

export type AppSlug = (typeof MOBILE_APP_LIST)[number]['slug'];
export type AppTab = 'overview' | 'android' | 'ios' | 'installs' | 'settings';
export type PlatformSection = 'builds' | 'testing' | 'testflight' | 'releases' | 'store-listing';
export type SettingsSection =
  | 'general'
  | 'environment'
  | 'credentials'
  | 'signing'
  | 'distribution'
  | 'notifications'
  | 'audit';

export const APP_OF_SLUG = Object.fromEntries(MOBILE_APP_LIST.map((entry) => [entry.slug, entry.app])) as Record<AppSlug, AppBuildApp>;
export const SLUG_OF_APP = Object.fromEntries(MOBILE_APP_LIST.map((entry) => [entry.app, entry.slug])) as Record<AppBuildApp, AppSlug>;
const ENTRY_OF_APP = Object.fromEntries(MOBILE_APP_LIST.map((entry) => [entry.app, entry])) as Record<AppBuildApp, MobileAppEntry>;

/** The portal's entry for an application. */
export const appEntry = (app: AppBuildApp): MobileAppEntry => ENTRY_OF_APP[app];

export const APP_TABS: readonly AppTab[] = ['overview', 'android', 'ios', 'installs', 'settings'];

/** The same four steps on both platforms; only the testing one is named after its store. */
export const PLATFORM_SECTIONS: Record<'android' | 'ios', readonly PlatformSection[]> = {
  android: ['builds', 'testing', 'releases', 'store-listing'],
  ios: ['builds', 'testflight', 'releases', 'store-listing'],
};

export const SETTINGS_SECTIONS: readonly SettingsSection[] = [
  'general',
  'environment',
  'credentials',
  'signing',
  'distribution',
  'notifications',
  'audit',
];

export const PLATFORM_OF_TAB: Record<'android' | 'ios', AppBuildPlatform> = { android: 'ANDROID', ios: 'IOS' };

/** The sections under a tab; the overview and Installed versions have none. */
export const sectionsOf = (tab: AppTab): readonly string[] => {
  if (tab === 'overview' || tab === 'installs') return [];
  return tab === 'settings' ? SETTINGS_SECTIONS : PLATFORM_SECTIONS[tab];
};

export const appPath = (slug: AppSlug, tab: AppTab = 'overview', section = ''): string =>
  [MOBILE_APPS_PATH, slug, tab, section].filter(Boolean).join('/');

/** The same page of the other application: switching apps never loses the place. */
export const switchAppPath = (pathname: string, to: AppSlug): string =>
  pathname.replace(/^\/mobile-apps\/[^/]+/, `${MOBILE_APPS_PATH}/${to}`);
