jest.mock('@utils/app-time', () => ({ getAppTimeZone: () => 'Asia/Kolkata' }));
jest.mock('../../appInsights/appInsights.model', () => ({
  AppInsightDayModel: { find: jest.fn(), findOne: jest.fn() },
  AppInsightStateModel: { findOne: jest.fn() },
}));
jest.mock('../../appInsights/appInsights.config', () => ({
  readPlayInsightsConfig: jest.fn(),
  readAppleInsightsConfig: jest.fn(),
}));
jest.mock('../../appInsights/appInsights.status', () => ({
  statusOf: jest.fn(),
  reportedThroughOf: jest.fn(),
}));
jest.mock('@modules/access/user/user.model', () => ({ UserModel: { aggregate: jest.fn() } }));
jest.mock('../../appSession.model', () => ({ AppSessionModel: { aggregate: jest.fn() } }));
jest.mock('../../appDownloads/appInstall.model', () => ({ AppInstallModel: { aggregate: jest.fn() } }));
jest.mock('../../appDownloads/appDownloads.coverage', () => ({
  ...jest.requireActual<typeof import('../../appDownloads/appDownloads.coverage')>('../../appDownloads/appDownloads.coverage'),
  loadCoverage: jest.fn(),
}));
jest.mock('../../appDownloads/appDownloads.observed', () => ({
  ...jest.requireActual<typeof import('../../appDownloads/appDownloads.observed')>('../../appDownloads/appDownloads.observed'),
  observedFigures: jest.fn(),
}));
jest.mock('../../appDownloads/appDownloads.store', () => ({
  ...jest.requireActual<typeof import('../../appDownloads/appDownloads.store')>('../../appDownloads/appDownloads.store'),
  loadStoreDays: jest.fn(),
}));

import { loadCoverage, type DownloadPlatform, type StoreCoverage } from '../../appDownloads/appDownloads.coverage';
import type { DayRange } from '../../appDownloads/appDownloads.days';
import { emptyObserved, observedFigures, type ObservedFigures } from '../../appDownloads/appDownloads.observed';
import { loadStoreDays, type DownloadCounts } from '../../appDownloads/appDownloads.store';
import { downloadTrends, storeBuckets } from '../../appDownloads/appDownloads.trends';

const m = (fn: unknown) => fn as jest.Mock;
const ZONE = 'Asia/Kolkata';

type Rows = Map<DownloadPlatform, Array<{ day: string; key: string; counts: DownloadCounts }>>;

const counts = (downloads: number, firstTime: number): DownloadCounts => ({ downloads, first_time: firstTime, redownloads: null });
const row = (day: string, downloads: number, firstTime: number) => ({ day, key: '', counts: counts(downloads, firstTime) });
const seen = (over: Partial<ObservedFigures>): ObservedFigures => ({ ...emptyObserved(), ...over });

const cov = (platform: DownloadPlatform, over: Partial<StoreCoverage> = {}): StoreCoverage => ({
  platform,
  store: platform === 'ANDROID' ? 'GOOGLE_PLAY' : 'APP_STORE',
  configured: true,
  status: 'CONNECTED',
  firstDay: '2025-01-01',
  reportedThrough: '2026-12-02',
  zone: platform === 'ANDROID' ? 'America/Los_Angeles' : 'UTC',
  lastSuccessAt: null,
  lastAttemptAt: null,
  lastError: '',
  missing: [],
  ...over,
});

beforeEach(() => {
  jest.clearAllMocks();
});

describe('storeBuckets', () => {
  it('is all gaps when no day is published', () => {
    expect(storeBuckets([row('2026-12-01', 5, 2)], null, ['2026-12-01', '2026-12-02'], 'DAY')).toEqual({
      downloads: [null, null],
      first_time: [null, null],
    });
  });

  it('sums published days per day, a published day without a row is 0, and unpublished days are gaps', () => {
    const rows = [row('2026-11-30', 90, 90), row('2026-12-01', 5, 2), row('2026-12-04', 70, 70)];
    expect(
      storeBuckets(rows, { from: '2026-12-01', to: '2026-12-02' }, ['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03'], 'DAY')
    ).toEqual({ downloads: [null, 5, 0, null], first_time: [null, 2, 0, null] });
  });

  it('sums the published days of each Monday-started week', () => {
    const rows = [row('2026-11-30', 1, 1), row('2026-12-01', 2, 0), row('2026-12-08', 4, 4), row('2026-12-09', 50, 50)];
    expect(storeBuckets(rows, { from: '2026-11-30', to: '2026-12-08' }, ['2026-11-30', '2026-12-07', '2026-12-14'], 'WEEK')).toEqual({
      downloads: [3, 4, null],
      first_time: [1, 4, null],
    });
  });

  it('leaves out a day of a published week that is before the published days', () => {
    // History starts on Wednesday 2 Dec: Monday's stray row belongs to the week but not to what the store published.
    const rows = [row('2026-11-30', 40, 40), row('2026-12-02', 6, 1)];
    expect(storeBuckets(rows, { from: '2026-12-02', to: '2026-12-04' }, ['2026-11-30'], 'WEEK')).toEqual({ downloads: [6], first_time: [1] });
  });

  it('sums the published days of each month', () => {
    const rows = [row('2026-11-15', 2, 1), row('2026-12-02', 3, 3)];
    expect(storeBuckets(rows, { from: '2026-11-15', to: '2026-12-02' }, ['2026-11-01', '2026-12-01'], 'MONTH')).toEqual({
      downloads: [2, 3],
      first_time: [1, 3],
    });
  });
});

describe('downloadTrends', () => {
  it('draws each store’s official lines and Duncit’s own per day, with gaps where a store has not published', async () => {
    const range = { from: '2026-12-01', to: '2026-12-03' };
    m(loadCoverage).mockResolvedValue([cov('ANDROID'), cov('IOS', { configured: false })]);
    const rows: Rows = new Map([['ANDROID', [row('2026-12-01', 5, 2), row('2026-12-02', 3, 1), row('2026-12-03', 100, 100)]]]);
    m(loadStoreDays).mockResolvedValue(rows);
    m(observedFigures).mockResolvedValue(
      new Map([
        ['2026-12-01', seen({ first_opens_android: 2, first_opens_ios: 1, registrations: 4 })],
        ['2026-12-03', seen({ first_opens_android: 3, registrations: 1 })],
      ])
    );

    const trends = await downloadTrends(range, 'DAY', ['ANDROID', 'IOS'], false);

    expect(m(loadStoreDays)).toHaveBeenCalledWith(['ANDROID', 'IOS'], range);
    expect(m(observedFigures)).toHaveBeenCalledWith(range, ['ANDROID', 'IOS'], ZONE, true);
    expect(m(loadCoverage)).toHaveBeenCalledTimes(1);
    expect(trends).toEqual({
      from: '2026-12-01',
      to: '2026-12-03',
      granularity: 'DAY',
      zone: ZONE,
      buckets: ['2026-12-01', '2026-12-02', '2026-12-03'],
      series: [
        { metric: 'store_downloads', platform: 'ANDROID', values: [5, 3, null], previous: null },
        { metric: 'store_first_time', platform: 'ANDROID', values: [2, 1, null], previous: null },
        { metric: 'store_downloads', platform: 'IOS', values: [null, null, null], previous: null },
        { metric: 'store_first_time', platform: 'IOS', values: [null, null, null], previous: null },
        { metric: 'first_opens', platform: 'ANDROID', values: [2, 0, 3], previous: null },
        { metric: 'first_opens', platform: 'IOS', values: [1, 0, 0], previous: null },
        { metric: 'registrations', platform: null, values: [4, 0, 1], previous: null },
      ],
    });
  });

  it('with compare, lays the period just before onto the same buckets, a gap where it has fewer', async () => {
    // Sunday 6th and Monday 7th fall in two weeks; the two days before (Fri 4th, Sat 5th) in one.
    const range = { from: '2026-12-06', to: '2026-12-07' };
    const previous = { from: '2026-12-04', to: '2026-12-05' };
    m(loadCoverage).mockResolvedValue([cov('ANDROID', { reportedThrough: '2026-12-07' }), cov('IOS')]);
    const currentRows: Rows = new Map([['ANDROID', [row('2026-12-06', 4, 1), row('2026-12-07', 6, 2)]]]);
    const previousRows: Rows = new Map([['ANDROID', [row('2026-12-04', 2, 1), row('2026-12-05', 3, 0)]]]);
    const currentSeen = new Map([
      ['2026-12-06', seen({ first_opens_android: 1, registrations: 2 })],
      ['2026-12-07', seen({ first_opens_android: 2, registrations: 3 })],
    ]);
    const previousSeen = new Map([
      ['2026-12-04', seen({ first_opens_android: 4, registrations: 1 })],
      ['2026-12-05', seen({ first_opens_android: 1, registrations: 1 })],
    ]);
    m(loadStoreDays).mockImplementation((_platforms: readonly DownloadPlatform[], asked: DayRange) =>
      Promise.resolve(asked.from === range.from ? currentRows : previousRows)
    );
    m(observedFigures).mockImplementation((asked: DayRange) => Promise.resolve(asked.from === range.from ? currentSeen : previousSeen));

    const trends = await downloadTrends(range, 'WEEK', ['ANDROID'], true);

    expect(m(loadCoverage)).toHaveBeenCalledTimes(2);
    expect(m(loadStoreDays)).toHaveBeenLastCalledWith(['ANDROID'], previous);
    expect(m(observedFigures)).toHaveBeenLastCalledWith(previous, ['ANDROID'], ZONE, true);
    expect(trends.buckets).toEqual(['2026-11-30', '2026-12-07']);
    expect(trends.granularity).toBe('WEEK');
    expect(trends.series).toEqual([
      { metric: 'store_downloads', platform: 'ANDROID', values: [4, 6], previous: [5, null] },
      { metric: 'store_first_time', platform: 'ANDROID', values: [1, 2], previous: [1, null] },
      { metric: 'first_opens', platform: 'ANDROID', values: [1, 2], previous: [5, null] },
      { metric: 'registrations', platform: null, values: [2, 3], previous: [2, null] },
    ]);
  });

  it('for iOS alone draws only iOS lines, compared day by day with the fully published days before', async () => {
    const range = { from: '2026-12-02', to: '2026-12-03' };
    m(loadCoverage).mockResolvedValue([cov('ANDROID'), cov('IOS', { reportedThrough: '2026-12-02' })]);
    const currentRows: Rows = new Map([['IOS', [row('2026-12-02', 7, 5)]]]);
    const previousRows: Rows = new Map([['IOS', [row('2026-11-30', 1, 1)]]]);
    m(loadStoreDays).mockImplementation((_platforms: readonly DownloadPlatform[], asked: DayRange) =>
      Promise.resolve(asked.from === range.from ? currentRows : previousRows)
    );
    m(observedFigures).mockResolvedValue(new Map([['2026-12-02', seen({ first_opens_ios: 3, registrations: 2 })]]));

    const trends = await downloadTrends(range, 'DAY', ['IOS'], true);

    expect(trends.series).toEqual([
      { metric: 'store_downloads', platform: 'IOS', values: [7, null], previous: [1, 0] },
      { metric: 'store_first_time', platform: 'IOS', values: [5, null], previous: [1, 0] },
      { metric: 'first_opens', platform: 'IOS', values: [3, 0], previous: [0, 0] },
      { metric: 'registrations', platform: null, values: [2, 0], previous: [0, 0] },
    ]);
  });
});
