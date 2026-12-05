import type { PageCopy } from './types';

const PLATFORMS = { ANDROID: 'analytics.slice.appAndroid', IOS: 'analytics.slice.appIos' };

/** Analytics > App Downloads. Server keys are prefixed `ad_`. */
export const APP_DOWNLOADS_COPY: PageCopy = {
  kpis: {
    ad_store_downloads: { title: 'analytics.appDownloads.kpi.storeDownloads', hint: 'analytics.appDownloads.kpi.storeDownloadsHint' },
    ad_store_downloads_android: {
      title: 'analytics.appDownloads.kpi.storeDownloadsAndroid',
      hint: 'analytics.appDownloads.kpi.storeDownloadsAndroidHint',
    },
    ad_store_downloads_ios: { title: 'analytics.appDownloads.kpi.storeDownloadsIos', hint: 'analytics.appDownloads.kpi.storeDownloadsIosHint' },
    ad_first_opens: { title: 'analytics.appDownloads.kpi.firstOpens', hint: 'analytics.appDownloads.kpi.firstOpensHint' },
    ad_registrations: { title: 'analytics.appDownloads.kpi.registrations', hint: 'analytics.appDownloads.kpi.registrationsHint' },
    ad_phone_verified: { title: 'analytics.appDownloads.kpi.phoneVerified', hint: 'analytics.appDownloads.kpi.phoneVerifiedHint' },
    ad_download_to_registration: {
      title: 'analytics.appDownloads.kpi.downloadToRegistration',
      hint: 'analytics.appDownloads.kpi.downloadToRegistrationHint',
    },
    ad_store_data_age: { title: 'analytics.appDownloads.kpi.storeDataAge', hint: 'analytics.appDownloads.kpi.storeDataAgeHint' },
    ad_stores_not_ok: { title: 'analytics.appDownloads.kpi.storesNotOk', hint: 'analytics.appDownloads.kpi.storesNotOkHint' },
  },
  trends: {
    ad_store_downloads_by_platform: {
      title: 'analytics.appDownloads.trend.storeDownloadsByPlatform',
      hint: 'analytics.appDownloads.trend.storeDownloadsByPlatformHint',
    },
    ad_first_opens_by_platform: {
      title: 'analytics.appDownloads.trend.firstOpensByPlatform',
      hint: 'analytics.appDownloads.trend.firstOpensByPlatformHint',
    },
    ad_registrations: { title: 'analytics.appDownloads.trend.registrations', hint: 'analytics.appDownloads.trend.registrationsHint' },
  },
  series: {
    ad_store_android: 'analytics.slice.appAndroid',
    ad_store_ios: 'analytics.slice.appIos',
    ad_registrations: 'analytics.appDownloads.kpi.registrations',
  },
  breakdowns: {
    ad_store_downloads_by_platform: 'analytics.appDownloads.trend.storeDownloadsByPlatform',
    ad_first_opens_by_platform: 'analytics.appDownloads.trend.firstOpensByPlatform',
  },
  slices: {
    ad_store_downloads_by_platform: PLATFORMS,
    ad_first_opens_by_platform: PLATFORMS,
  },
  leaderboards: {},
  columns: {},
};
