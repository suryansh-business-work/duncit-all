/**
 * Analytics > App Downloads as an entity dashboard: store downloads over the
 * published days only, Duncit's first opens and registrations, the download →
 * registration rate, and the two health tiles alerts watch. Coverage, stored
 * rows and Duncit's per-day figures are hand-built; every figure is the
 * module's own arithmetic.
 */
jest.mock('@utils/app-time', () => ({ getAppTimeZone: () => 'Asia/Kolkata' }));
jest.mock('@observability/log', () => ({ logs: { server: { info: jest.fn(), warn: jest.fn(), error: jest.fn() } } }));
jest.mock('@modules/access/user/user.model', () => ({ UserModel: { aggregate: jest.fn() } }));
jest.mock('../../appSession.model', () => ({ AppSessionModel: { aggregate: jest.fn(), findOne: jest.fn() } }));
jest.mock('../../appDownloads/appInstall.model', () => ({
  OBSERVED_PLATFORMS: ['ios', 'android'],
  AppInstallModel: { aggregate: jest.fn(), countDocuments: jest.fn(), estimatedDocumentCount: jest.fn(), findOne: jest.fn() },
}));
jest.mock('../../appInsights/appInsights.model', () => ({
  AppInsightDayModel: { find: jest.fn(), findOne: jest.fn() },
  AppInsightStateModel: { findOne: jest.fn() },
  AppInsightSyncLogModel: { find: jest.fn(), countDocuments: jest.fn() },
}));
jest.mock('../../appInsights/appInsights.config', () => ({ readPlayInsightsConfig: jest.fn(), readAppleInsightsConfig: jest.fn() }));
jest.mock('../../appInsights/googlePlay.sync', () => ({ syncGooglePlay: jest.fn() }));
jest.mock('../../appInsights/appStore.sync', () => ({ syncAppStore: jest.fn() }));
jest.mock('../../appInsights/appInsights.status', () => ({
  reportedThroughOf: jest.fn(),
  statusOf: jest.fn(),
  appInsightsStatus: jest.fn(),
}));
jest.mock('../../appDownloads/appDownloads.coverage', () => ({
  ...jest.requireActual('../../appDownloads/appDownloads.coverage'),
  loadCoverage: jest.fn(),
}));
jest.mock('../../appDownloads/appDownloads.store', () => ({
  ...jest.requireActual('../../appDownloads/appDownloads.store'),
  loadStoreDays: jest.fn(),
}));
jest.mock('../../appDownloads/appDownloads.observed', () => ({
  ...jest.requireActual('../../appDownloads/appDownloads.observed'),
  observedFigures: jest.fn(),
}));

import { loadCoverage, type DownloadPlatform, type StoreCoverage } from '../../appDownloads/appDownloads.coverage';
import { loadStoreDays } from '../../appDownloads/appDownloads.store';
import { emptyObserved, observedFigures, OBSERVED_TOTAL, type ObservedFigures } from '../../appDownloads/appDownloads.observed';
import { appDownloadsAnalytics } from '../../entity/appDownloads.analytics';
import type { AnalyticsKpi } from '../../entity/shapes';
import type { AnalyticsWindow } from '../../entity/window';

type StoreRows = Awaited<ReturnType<typeof loadStoreDays>>;

const NOW = new Date('2026-12-05T10:00:00.000Z');
const CURRENT = { from: '2026-11-29', to: '2026-11-30' };
const PREVIOUS = { from: '2026-11-27', to: '2026-11-28' };

const win = (over: Partial<AnalyticsWindow> = {}): AnalyticsWindow => ({
  days: 2,
  from: new Date('2026-11-29T00:00:00.000Z'),
  to: new Date('2026-12-01T00:00:00.000Z'),
  prevFrom: new Date('2026-11-27T00:00:00.000Z'),
  prevTo: new Date('2026-11-29T00:00:00.000Z'),
  compare: 'PREVIOUS',
  city: null,
  granularity: 'DAY',
  zone: 'UTC',
  buckets: ['2026-11-29', '2026-11-30'],
  ...over,
});

const cov = (platform: DownloadPlatform, over: Partial<StoreCoverage> = {}): StoreCoverage => ({
  platform,
  store: platform === 'IOS' ? 'APP_STORE' : 'GOOGLE_PLAY',
  configured: true,
  status: 'CONNECTED',
  firstDay: '2026-01-01',
  reportedThrough: '2026-12-03',
  zone: platform === 'IOS' ? 'UTC' : 'America/Los_Angeles',
  lastSuccessAt: null,
  lastAttemptAt: null,
  lastError: '',
  missing: [],
  ...over,
});

const row = (day: string, downloads: number, firstTime: number, redownloads: number | null) => ({
  day,
  key: '',
  counts: { downloads, first_time: firstTime, redownloads },
});

const fig = (over: Partial<ObservedFigures> = {}): ObservedFigures => ({ ...emptyObserved(), ...over });

/** Store rows and Duncit figures per period, told apart by the range's first day. */
function periods(store: { now: StoreRows; before: StoreRows }, seen: { now: Map<string, ObservedFigures>; before: Map<string, ObservedFigures> }) {
  jest.mocked(loadStoreDays).mockImplementation(async (_platforms, range) => (range.from === CURRENT.from ? store.now : store.before));
  jest.mocked(observedFigures).mockImplementation(async (range) => (range.from === CURRENT.from ? seen.now : seen.before));
}

const tiles = (kpis: readonly AnalyticsKpi[]) => Object.fromEntries(kpis.map((k) => [k.key, { value: k.value, previous: k.previous }]));

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers({ now: NOW });
});

afterEach(() => {
  jest.useRealTimers();
});

describe('appDownloadsAnalytics', () => {
  it('adds store downloads over published days only, compares with the period before and flags a stale store', async () => {
    jest.mocked(loadCoverage).mockResolvedValue([
      // Google has published only the first day of the window, six days ago in California: stale.
      cov('ANDROID', { reportedThrough: '2026-11-29' }),
      cov('IOS'),
    ]);
    periods(
      {
        now: new Map([
          ['ANDROID', [row('2026-11-29', 10, 7, null), row('2026-11-30', 99, 99, null)]],
          ['IOS', [row('2026-11-29', 4, 3, 1), row('2026-11-30', 6, 5, 1)]],
        ]),
        // No Apple rows before: a published day with no row is a real 0.
        before: new Map([['ANDROID', [row('2026-11-27', 5, 4, null), row('2026-11-28', 3, 2, null)]]]),
      },
      {
        now: new Map([
          ['2026-11-29', fig({ first_opens: 5, first_opens_android: 3, first_opens_ios: 2, registrations: 4, registrations_app: 3, phone_verified: 2 })],
          ['2026-11-30', fig({ first_opens: 1, first_opens_android: 1, registrations: 2, registrations_app: 1, phone_verified: 1 })],
        ]),
        before: new Map([['2026-11-27', fig({ first_opens: 2, first_opens_android: 2, registrations: 3, registrations_app: 2, phone_verified: 1 })]]),
      }
    );

    const result = await appDownloadsAnalytics(win());

    expect(tiles(result.kpis)).toEqual({
      ad_store_downloads: { value: 20, previous: 8 },
      ad_store_downloads_android: { value: 10, previous: 8 },
      ad_store_downloads_ios: { value: 10, previous: 0 },
      ad_first_opens: { value: 6, previous: 2 },
      ad_registrations: { value: 6, previous: 3 },
      ad_phone_verified: { value: 3, previous: 1 },
      ad_store_data_age: { value: 6, previous: null },
      ad_stores_not_ok: { value: 1, previous: null },
    });
    // Now Google is only partly published, so there is no rate: the tile is left out rather than reading 0% (a false alert).
    expect(result.kpis.some((k) => k.key === 'ad_download_to_registration')).toBe(false);
    expect(result.kpis.find((k) => k.key === 'ad_store_data_age')).toMatchObject({ format: 'DAYS', higher_is_better: false });
    expect(result.kpis.find((k) => k.key === 'ad_stores_not_ok')).toMatchObject({ format: 'COUNT', higher_is_better: false });

    expect(result.trends).toEqual([
      {
        key: 'ad_store_downloads_by_platform',
        format: 'COUNT',
        granularity: 'DAY',
        buckets: ['2026-11-29', '2026-11-30'],
        series: [
          // Google's unpublished 2026-11-30 is plotted as 0, its stored row ignored.
          { key: 'ad_store_android', values: [10, 0] },
          { key: 'ad_store_ios', values: [4, 6] },
        ],
        link: null,
      },
      {
        key: 'ad_first_opens_by_platform',
        format: 'COUNT',
        granularity: 'DAY',
        buckets: ['2026-11-29', '2026-11-30'],
        series: [
          { key: 'ad_store_android', values: [3, 1] },
          { key: 'ad_store_ios', values: [2, 0] },
        ],
        link: null,
      },
      {
        key: 'ad_registrations',
        format: 'COUNT',
        granularity: 'DAY',
        buckets: ['2026-11-29', '2026-11-30'],
        series: [{ key: 'ad_registrations', values: [4, 2] }],
        link: null,
      },
    ]);
    expect(result.breakdowns).toEqual([
      {
        key: 'ad_store_downloads_by_platform',
        format: 'COUNT',
        scope: 'WINDOW',
        ordered: false,
        slices: [
          { key: 'ANDROID', label: null, value: 10 },
          { key: 'IOS', label: null, value: 10 },
        ],
        link: null,
      },
      {
        key: 'ad_first_opens_by_platform',
        format: 'COUNT',
        scope: 'WINDOW',
        ordered: false,
        slices: [
          { key: 'ANDROID', label: null, value: 4 },
          { key: 'IOS', label: null, value: 2 },
        ],
        link: null,
      },
    ]);
    expect(result.leaderboard).toBeNull();
  });

  it('reads both periods for both platforms on the window zone days, per day', async () => {
    jest.mocked(loadCoverage).mockResolvedValue([cov('ANDROID'), cov('IOS')]);
    periods({ now: new Map(), before: new Map() }, { now: new Map(), before: new Map() });

    await appDownloadsAnalytics(win());

    expect(loadStoreDays).toHaveBeenCalledWith(['ANDROID', 'IOS'], CURRENT);
    expect(loadStoreDays).toHaveBeenCalledWith(['ANDROID', 'IOS'], PREVIOUS);
    expect(observedFigures).toHaveBeenCalledWith(CURRENT, ['ANDROID', 'IOS'], 'UTC', true);
    expect(observedFigures).toHaveBeenCalledWith(PREVIOUS, ['ANDROID', 'IOS'], 'UTC', true);
    expect(loadCoverage).toHaveBeenCalledTimes(1);
  });

  it('gives the rate when every store published the window, buckets by week, and ignores a whole-range row', async () => {
    // 2026-11-29 is a Sunday (week of the 23rd); 2026-11-30 starts the next week.
    const weekly = win({ granularity: 'WEEK', buckets: ['2026-11-23', '2026-11-30'] });
    jest.mocked(loadCoverage).mockResolvedValue([cov('ANDROID', { reportedThrough: '2026-12-04' }), cov('IOS')]);
    periods(
      {
        now: new Map([
          ['ANDROID', [row('2026-11-29', 10, 7, null), row('2026-11-30', 5, 4, null)]],
          ['IOS', [row('2026-11-30', 6, 5, 1)]],
        ]),
        before: new Map(),
      },
      {
        now: new Map([
          [OBSERVED_TOTAL, fig()],
          ['2026-11-29', fig({ first_opens: 3, first_opens_android: 2, first_opens_ios: 1, registrations: 5, registrations_app: 4 })],
          ['2026-11-30', fig({ first_opens: 2, first_opens_android: 1, first_opens_ios: 1, registrations: 3, registrations_app: 4 })],
        ]),
        before: new Map(),
      }
    );

    const result = await appDownloadsAnalytics(weekly);

    expect(tiles(result.kpis)).toEqual({
      ad_store_downloads: { value: 21, previous: 0 },
      ad_store_downloads_android: { value: 15, previous: 0 },
      ad_store_downloads_ios: { value: 6, previous: 0 },
      ad_first_opens: { value: 5, previous: 0 },
      ad_registrations: { value: 8, previous: 0 },
      ad_phone_verified: { value: 0, previous: 0 },
      // 8 app registrations over 16 first-time downloads; before, no first-time downloads, so no rate.
      ad_download_to_registration: { value: 50, previous: null },
      ad_store_data_age: { value: 2, previous: null },
      ad_stores_not_ok: { value: 0, previous: null },
    });
    expect(result.trends.map((t) => [t.key, t.granularity, t.buckets, t.series.map((s) => s.values)])).toEqual([
      ['ad_store_downloads_by_platform', 'WEEK', ['2026-11-23', '2026-11-30'], [[10, 5], [0, 6]]],
      ['ad_first_opens_by_platform', 'WEEK', ['2026-11-23', '2026-11-30'], [[2, 1], [1, 1]]],
      ['ad_registrations', 'WEEK', ['2026-11-23', '2026-11-30'], [[5, 3]]],
    ]);
  });

  it('sums the days of one month into a single bucket', async () => {
    const monthly = win({ granularity: 'MONTH', buckets: ['2026-11-01'] });
    jest.mocked(loadCoverage).mockResolvedValue([cov('ANDROID'), cov('IOS')]);
    periods(
      {
        now: new Map([
          ['ANDROID', [row('2026-11-29', 10, 7, null), row('2026-11-30', 5, 4, null)]],
          ['IOS', [row('2026-11-29', 2, 2, 0)]],
        ]),
        before: new Map(),
      },
      {
        now: new Map([
          ['2026-11-29', fig({ first_opens_android: 2, first_opens_ios: 1, registrations: 5 })],
          ['2026-11-30', fig({ first_opens_android: 1, first_opens_ios: 3, registrations: 3 })],
        ]),
        before: new Map(),
      }
    );

    const result = await appDownloadsAnalytics(monthly);

    expect(result.trends.map((t) => t.series)).toEqual([
      [
        { key: 'ad_store_android', values: [15] },
        { key: 'ad_store_ios', values: [2] },
      ],
      [
        { key: 'ad_store_android', values: [3] },
        { key: 'ad_store_ios', values: [4] },
      ],
      [{ key: 'ad_registrations', values: [8] }],
    ]);
    expect(result.trends.every((t) => t.granularity === 'MONTH')).toBe(true);
  });

  it('counts a store waiting for its first day as 0 days old and not OK, beside an unconfigured one', async () => {
    jest.mocked(loadCoverage).mockResolvedValue([
      cov('ANDROID', { configured: false, status: 'DISCONNECTED', firstDay: null, reportedThrough: null }),
      cov('IOS', { firstDay: null, reportedThrough: null }),
    ]);
    periods({ now: new Map(), before: new Map() }, { now: new Map(), before: new Map() });

    const result = await appDownloadsAnalytics(win());

    const t = tiles(result.kpis);
    expect(t.ad_store_downloads).toEqual({ value: 0, previous: 0 });
    expect(t.ad_store_data_age).toEqual({ value: 0, previous: null });
    expect(t.ad_stores_not_ok).toEqual({ value: 2, previous: null });
    expect(t.ad_download_to_registration).toBeUndefined();
    expect(result.trends[0]?.series).toEqual([
      { key: 'ad_store_android', values: [0, 0] },
      { key: 'ad_store_ios', values: [0, 0] },
    ]);
    expect(result.breakdowns[0]?.slices).toEqual([
      { key: 'ANDROID', label: null, value: 0 },
      { key: 'IOS', label: null, value: 0 },
    ]);
  });

  it('shows a data age of 0 when no store is configured at all', async () => {
    jest.mocked(loadCoverage).mockResolvedValue([
      cov('ANDROID', { configured: false, status: 'DISCONNECTED', reportedThrough: '2026-10-01' }),
      cov('IOS', { configured: false, status: 'DISCONNECTED', reportedThrough: '2026-10-01' }),
    ]);
    periods({ now: new Map(), before: new Map() }, { now: new Map(), before: new Map() });

    const result = await appDownloadsAnalytics(win());

    const t = tiles(result.kpis);
    expect(t.ad_store_data_age).toEqual({ value: 0, previous: null });
    expect(t.ad_stores_not_ok).toEqual({ value: 2, previous: null });
  });
});
