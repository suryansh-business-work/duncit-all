import { describe, expect, it } from 'vitest';
import { createTranslator } from '@duncit/app-settings';
import { HEALTH_LOOK, PERIOD_LABEL, PLATFORM_LABEL, STATE_LABEL, figureOf, figureText } from '../../../src/pages/app-downloads/labels';
import { figureColumns, rowIdOf, rowSearchOf, toRow } from '../../../src/pages/app-downloads/rows';
import { anySyncing } from '../../../src/pages/app-downloads/useDownloadStatus';
import { PLATFORM_PARAM, parsePlatform } from '../../../src/pages/app-downloads/usePlatformParam';
import { AD, fill, iosFigure, observed, storeFigure, storeIntegration, unconfiguredIos } from '../../mocks/app-downloads';

const { t } = createTranslator({ locale: 'en-IN', fallback: AD });
const asIs = (value: number) => `#${value}`;

describe('labels', () => {
  it('words every enum the server sends in shipped copy', () => {
    const keys = [
      ...Object.values(PLATFORM_LABEL),
      ...Object.values(STATE_LABEL),
      ...Object.values(HEALTH_LOOK).map((look) => look.label),
      ...Object.values(PERIOD_LABEL),
    ];
    expect(keys.filter((key) => key === undefined || AD[key] === undefined)).toEqual([]);
  });

  it('colours each health so a failing store never looks healthy', () => {
    expect(Object.fromEntries(Object.entries(HEALTH_LOOK).map(([health, look]) => [health, look.color]))).toEqual({
      OK: 'success',
      STALE: 'warning',
      FAILING: 'error',
      WAITING: 'info',
      NOT_CONFIGURED: 'default',
    });
  });
});

describe('figureText', () => {
  it('is blank when the store is not in the answer at all', () => {
    expect(figureText(undefined, 'downloads', t, asIs)).toBe('');
  });

  it('writes a reported figure as the formatted number, a zero included', () => {
    expect(figureText(storeFigure({ downloads: 1234 }), 'downloads', t, asIs)).toBe('#1234');
    expect(figureText(storeFigure({ first_time: 0 }), 'first_time', t, asIs)).toBe('#0');
  });

  it('says how many days a partly reported figure covers', () => {
    const figure = storeFigure({ state: 'PARTIAL', downloads: 12, days_reported: 3, days_requested: 7 });
    expect(figureText(figure, 'downloads', t, asIs)).toBe(fill('analytics.appDownloads.state.partialValue', { value: '#12', reported: 3, requested: 7 }));
  });

  it.each(['REPORTED', 'PARTIAL'] as const)('leaves a missing field of a %s figure blank instead of naming a state', (state) => {
    expect(figureText(storeFigure({ state, redownloads: null }), 'redownloads', t, asIs)).toBe('');
  });

  it.each([
    ['NOT_YET_REPORTED', 'analytics.appDownloads.state.notYetReported'],
    ['NO_HISTORY', 'analytics.appDownloads.state.noHistory'],
    ['NOT_CONFIGURED', 'analytics.appDownloads.state.notConfigured'],
    ['INTEGRATION_ERROR', 'analytics.appDownloads.state.integrationError'],
  ] as const)('names why an unpublished %s figure has no number, never 0', (state, key) => {
    expect(figureText(storeFigure({ state, downloads: null }), 'downloads', t, asIs)).toBe(AD[key]);
  });

  it('finds the figure of one platform, or nothing', () => {
    const ios = iosFigure();
    expect(figureOf([storeFigure(), ios], 'IOS')).toBe(ios);
    expect(figureOf([storeFigure()], 'IOS')).toBeUndefined();
  });
});

describe('toRow', () => {
  it('puts each store’s figures in its own cells beside Duncit’s own counts', () => {
    const row = toRow(
      {
        id: 'LAST_7_DAYS',
        label: 'Last 7 days',
        from: '2026-11-28',
        to: '2026-12-04',
        stores: [storeFigure({ downloads: 1500, first_time: 30 }), iosFigure({ state: 'NOT_YET_REPORTED', downloads: null, first_time: null, redownloads: null })],
        observed: observed({ active_users: null }),
        storeTotal: 1518,
      },
      t
    );
    expect(row).toEqual({
      id: 'LAST_7_DAYS',
      label: 'Last 7 days',
      from: '2026-11-28',
      to: '2026-12-04',
      android_downloads: '1,500',
      android_first_time: '30',
      ios_downloads: AD['analytics.appDownloads.state.notYetReported'],
      ios_first_time: AD['analytics.appDownloads.state.notYetReported'],
      ios_redownloads: AD['analytics.appDownloads.state.notYetReported'],
      store_total: 1518,
      first_opens: 25,
      registrations: 9,
      phone_verified: 6,
      active_users: null,
    });
  });

  it('has no store total when none is given, and blank cells for a store left out', () => {
    const row = toRow({ id: 'd', label: 'd', from: 'd', to: 'd', stores: [iosFigure()], observed: observed() }, t);
    expect(row.store_total).toBeNull();
    expect(row.android_downloads).toBe('');
    expect(row.ios_redownloads).toBe('7');
    expect(row.active_users).toBe(310);
  });

  it('is searched by its label and days, and known by its id', () => {
    const row = toRow({ id: 'TODAY', label: 'Today', from: '2026-12-04', to: '2026-12-05', stores: [], observed: observed() }, t);
    expect(rowSearchOf(row)).toBe('Today 2026-12-04 2026-12-05');
    expect(rowIdOf(row)).toBe('TODAY');
  });
});

describe('figureColumns', () => {
  const fields = (columns: ReturnType<typeof figureColumns>) => columns.map((column) => column.field);
  const DUNCIT = ['first_opens', 'registrations', 'phone_verified', 'active_users'];

  it('shows both stores, their total when asked for, then Duncit’s counts', () => {
    const columns = figureColumns(null, t, true);
    expect(fields(columns)).toEqual([
      'android_downloads',
      'android_first_time',
      'ios_downloads',
      'ios_first_time',
      'ios_redownloads',
      'store_total',
      ...DUNCIT,
    ]);
    expect(columns.find((column) => column.field === 'store_total')?.headerName).toBe(AD['analytics.appDownloads.col.storeTotal']);
    expect(columns.find((column) => column.field === 'first_opens')?.headerName).toBe(AD['analytics.appDownloads.col.firstOpens']);
  });

  it('leaves the total out when the table does not ask for it', () => {
    expect(fields(figureColumns(null, t, false))).not.toContain('store_total');
  });

  it('narrowed to one platform, shows only that store and never a total', () => {
    expect(fields(figureColumns('IOS', t, true))).toEqual(['ios_downloads', 'ios_first_time', 'ios_redownloads', ...DUNCIT]);
    expect(fields(figureColumns('ANDROID', t, true))).toEqual(['android_downloads', 'android_first_time', ...DUNCIT]);
  });
});

describe('anySyncing', () => {
  it('is true while any store syncs', () => {
    expect(anySyncing([storeIntegration(), unconfiguredIos({ status: 'SYNCING' })])).toBe(true);
    expect(anySyncing([storeIntegration(), unconfiguredIos()])).toBe(false);
    expect(anySyncing([])).toBe(false);
  });
});

describe('parsePlatform', () => {
  it('accepts only the two platforms, anything else meaning both', () => {
    expect(PLATFORM_PARAM).toBe('platform');
    expect(parsePlatform('ANDROID')).toBe('ANDROID');
    expect(parsePlatform('IOS')).toBe('IOS');
    expect(parsePlatform('ios')).toBeNull();
    expect(parsePlatform('BOTH')).toBeNull();
    expect(parsePlatform(null)).toBeNull();
  });
});
