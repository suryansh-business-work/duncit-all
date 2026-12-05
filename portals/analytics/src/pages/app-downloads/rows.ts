import type { DuncitColumn } from '@duncit/table';
import { formatValue } from '../entity-analytics/format';
import { figureOf, figureText } from './labels';
import type { DownloadPlatform, ObservedDownloadFigures, StoreDownloadFigure } from './queries';

type Translate = (key: string, options?: { vars?: Record<string, string | number> }) => string;

/**
 * One line of the summary or the day table. Store cells are text because a
 * day a store has not published reads as its state ("Not reported yet"),
 * never as 0; Duncit's own counts are plain numbers.
 */
export interface DownloadRow {
  id: string;
  label: string;
  from: string;
  to: string;
  android_downloads: string;
  android_first_time: string;
  ios_downloads: string;
  ios_first_time: string;
  ios_redownloads: string;
  store_total: number | null;
  first_opens: number;
  registrations: number;
  phone_verified: number;
  active_users: number | null;
}

interface RowInput {
  id: string;
  label: string;
  from: string;
  to: string;
  stores: readonly StoreDownloadFigure[];
  observed: Pick<ObservedDownloadFigures, 'first_opens' | 'registrations' | 'phone_verified' | 'active_users'>;
  storeTotal?: number | null;
}

const count = (value: number) => formatValue(value, 'COUNT');

export function toRow(input: RowInput, t: Translate): DownloadRow {
  const android = figureOf(input.stores, 'ANDROID');
  const ios = figureOf(input.stores, 'IOS');
  return {
    id: input.id,
    label: input.label,
    from: input.from,
    to: input.to,
    android_downloads: figureText(android, 'downloads', t, count),
    android_first_time: figureText(android, 'first_time', t, count),
    ios_downloads: figureText(ios, 'downloads', t, count),
    ios_first_time: figureText(ios, 'first_time', t, count),
    ios_redownloads: figureText(ios, 'redownloads', t, count),
    store_total: input.storeTotal ?? null,
    first_opens: input.observed.first_opens,
    registrations: input.observed.registrations,
    phone_verified: input.observed.phone_verified,
    active_users: input.observed.active_users ?? null,
  };
}

type Column = DuncitColumn<DownloadRow>;
type StoreField = 'android_downloads' | 'android_first_time' | 'ios_downloads' | 'ios_first_time' | 'ios_redownloads';

/** Store columns, keys literal for the localization gate, with the platform each belongs to. */
const STORE_COLUMNS: ReadonlyArray<readonly [StoreField, string, DownloadPlatform]> = [
  ['android_downloads', 'analytics.appDownloads.col.androidDownloads', 'ANDROID'],
  ['android_first_time', 'analytics.appDownloads.col.androidFirstTime', 'ANDROID'],
  ['ios_downloads', 'analytics.appDownloads.col.iosDownloads', 'IOS'],
  ['ios_first_time', 'analytics.appDownloads.col.iosFirstTime', 'IOS'],
  ['ios_redownloads', 'analytics.appDownloads.col.iosRedownloads', 'IOS'],
];

/**
 * The columns after the first: each store's official figures (only the
 * platform asked for), the stores' total when both are shown, then Duncit's
 * own counts — headed so nobody reads a first open as a download.
 */
export function figureColumns(platform: DownloadPlatform | null, t: Translate, withTotal: boolean): Column[] {
  const stores: Column[] = STORE_COLUMNS.filter(([, , owner]) => !platform || owner === platform).map(([field, header]) => ({
    field,
    headerName: t(header),
    type: 'text',
    width: 150,
  }));
  const total: Column[] =
    withTotal && !platform ? [{ field: 'store_total', headerName: t('analytics.appDownloads.col.storeTotal'), type: 'number', width: 140 }] : [];
  return [
    ...stores,
    ...total,
    { field: 'first_opens', headerName: t('analytics.appDownloads.col.firstOpens'), type: 'number', width: 140 },
    { field: 'registrations', headerName: t('analytics.appDownloads.col.registrations'), type: 'number', width: 140 },
    { field: 'phone_verified', headerName: t('analytics.appDownloads.col.phoneVerified'), type: 'number', width: 140 },
    { field: 'active_users', headerName: t('analytics.appDownloads.col.activeUsers'), type: 'number', width: 140 },
  ];
}

export const rowSearchOf = (row: DownloadRow) => `${row.label} ${row.from} ${row.to}`;
export const rowIdOf = (row: DownloadRow) => row.id;
