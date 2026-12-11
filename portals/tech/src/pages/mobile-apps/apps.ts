import type { AppBuildApp, AppBuildPlatform } from '../app-builds/queries';

/** Where the Mobile Applications workspace lives, and how its addresses are built. */
export const MOBILE_APPS_PATH = '/mobile-apps';

export type AppSlug = 'duncit' | 'duncit-crm' | 'venue-studio';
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

export const APP_OF_SLUG: Record<AppSlug, AppBuildApp> = { duncit: 'DUNCIT', 'duncit-crm': 'CRM', 'venue-studio': 'VENUE' };
export const SLUG_OF_APP: Record<AppBuildApp, AppSlug> = { DUNCIT: 'duncit', CRM: 'duncit-crm', VENUE: 'venue-studio' };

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
