import type { MockedResponse } from '@apollo/client/testing';
import { ANALYTICS_APP_DOWNLOADS_BUNDLE, flattenCatalogue } from '@duncit/app-settings';
import {
  DOWNLOAD_STATUS,
  type DownloadConversion,
  type DownloadIntegrationStatus,
  type DownloadSlice,
  type DownloadStoreIntegration,
  type ObservedDownloadFigures,
  type StoreDownloadFigure,
} from '../../src/pages/app-downloads/queries';

/** The App Downloads page's shipped copy, to read the words a key should render as. */
export const AD = flattenCatalogue(ANALYTICS_APP_DOWNLOADS_BUNDLE);

/** A shipped sentence with its `{placeholders}` filled in, as the translator writes it. */
export function fill(key: string, vars: Readonly<Record<string, string | number>>): string {
  const template = AD[key];
  if (template === undefined) throw new Error(`no shipped copy for "${key}"`);
  return Object.entries(vars).reduce((text, [name, value]) => text.replaceAll(`{${name}}`, String(value)), template);
}

/**
 * The longest run of fixed words in a sentence — for sentences that carry a formatted date or count.
 * Never empty for a known key, so `not.toContain(lead(...))` cannot pass or fail on an empty string.
 */
export const lead = (key: string): string =>
  (AD[key] ?? '')
    .split(/\{[^}]*\}/)
    .reduce((longest, part) => (part.trim().length > longest.trim().length ? part : longest), '');

/** One store's official figure, every field the page selects. */
export const storeFigure = (over: Partial<StoreDownloadFigure> = {}): StoreDownloadFigure => ({
  __typename: 'StoreDownloadFigure',
  platform: 'ANDROID',
  store: 'GOOGLE_PLAY',
  downloads: 42,
  first_time: 30,
  redownloads: null,
  state: 'REPORTED',
  days_requested: 7,
  days_reported: 7,
  from: '2026-11-14',
  to: '2026-11-20',
  report_zone: 'America/Los_Angeles',
  ...over,
});

export const iosFigure = (over: Partial<StoreDownloadFigure> = {}): StoreDownloadFigure =>
  storeFigure({ platform: 'IOS', store: 'APP_STORE', downloads: 18, first_time: 11, redownloads: 7, report_zone: 'UTC', ...over });

export type Observed = Pick<ObservedDownloadFigures, '__typename' | 'first_opens' | 'registrations' | 'phone_verified' | 'active_users'>;

/** What Duncit saw itself, the fields the page selects. */
export const observed = (over: Partial<Observed> = {}): Observed => ({
  __typename: 'ObservedDownloadFigures',
  first_opens: 25,
  registrations: 9,
  phone_verified: 6,
  active_users: 310,
  ...over,
});

/** Google Play's integration, healthy and synced. */
export const storeIntegration = (over: Partial<DownloadStoreIntegration> = {}): DownloadStoreIntegration => ({
  __typename: 'DownloadStoreIntegration',
  platform: 'ANDROID',
  store: 'GOOGLE_PLAY',
  configured: true,
  missing: [],
  status: 'CONNECTED',
  health: 'OK',
  last_success_at: '2026-12-04T06:00:00.000Z',
  last_error: null,
  reported_through: '2026-12-02',
  report_zone: 'America/Los_Angeles',
  data_age_days: 2,
  next_sync_at: '2026-12-04T12:00:00.000Z',
  setup_url: 'https://tech.example.test/?selectedtab_category=GOOGLE_PLAY',
  ...over,
});

/** The App Store, not connected yet. */
export const unconfiguredIos = (over: Partial<DownloadStoreIntegration> = {}): DownloadStoreIntegration =>
  storeIntegration({
    platform: 'IOS',
    store: 'APP_STORE',
    configured: false,
    missing: ['key_id', 'private_key'],
    status: 'DISCONNECTED',
    health: 'NOT_CONFIGURED',
    last_success_at: null,
    reported_through: null,
    report_zone: 'UTC',
    data_age_days: null,
    next_sync_at: null,
    setup_url: 'https://tech.example.test/?selectedtab_category=APP_STORE_CONNECT',
    ...over,
  });

export const integrationStatus = (
  stores: DownloadStoreIntegration[] = [storeIntegration(), unconfiguredIos()],
  tracking: Partial<DownloadIntegrationStatus['observed']> = {}
): DownloadIntegrationStatus => ({
  __typename: 'DownloadIntegrationStatus',
  checked_at: '2026-12-04T07:00:00.000Z',
  stores,
  observed: {
    __typename: 'ObservedTrackingStatus',
    installs_tracked: 1250,
    last_first_open_at: '2026-12-04T05:30:00.000Z',
    ...tracking,
  },
});

export const downloadStatusMock = (status: DownloadIntegrationStatus): MockedResponse => ({
  request: { query: DOWNLOAD_STATUS },
  result: { data: { getAppStoreIntegrationStatus: status } },
});

export interface PeriodFixture {
  __typename: 'DownloadPeriod';
  key: string;
  from: string;
  to: string;
  store_total: number | null;
  stores: StoreDownloadFigure[];
  observed: Observed;
}

export const period = (over: Partial<PeriodFixture> = {}): PeriodFixture => ({
  __typename: 'DownloadPeriod',
  key: 'LAST_7_DAYS',
  from: '2026-11-28',
  to: '2026-12-04',
  store_total: 60,
  stores: [storeFigure(), iosFigure()],
  observed: observed(),
  ...over,
});

export interface DayFixture {
  __typename: 'DownloadDay';
  day: string;
  stores: StoreDownloadFigure[];
  observed: Observed;
}

export const day = (over: Partial<DayFixture> = {}): DayFixture => ({
  __typename: 'DownloadDay',
  day: '2026-12-02',
  stores: [storeFigure({ days_requested: 1, days_reported: 1 }), iosFigure({ days_requested: 1, days_reported: 1 })],
  observed: observed(),
  ...over,
});

export const slice = (over: Partial<DownloadSlice> = {}): DownloadSlice => ({
  __typename: 'DownloadSlice',
  platform: 'ANDROID',
  source: 'STORE',
  key: 'IN',
  value: 120,
  ...over,
});

export type ConversionFixture = Pick<
  DownloadConversion,
  | '__typename'
  | 'store_first_time'
  | 'app_registrations'
  | 'first_opens'
  | 'signed_in_installs'
  | 'registrations'
  | 'phone_verified'
  | 'download_to_registration_pct'
  | 'first_open_to_sign_in_pct'
  | 'registration_to_phone_verified_pct'
>;

export const conversion = (over: Partial<ConversionFixture> = {}): ConversionFixture => ({
  __typename: 'DownloadConversion',
  store_first_time: 200,
  app_registrations: 50,
  first_opens: 180,
  signed_in_installs: 90,
  registrations: 60,
  phone_verified: 45,
  download_to_registration_pct: 25,
  first_open_to_sign_in_pct: 50,
  registration_to_phone_verified_pct: 75,
  ...over,
});
