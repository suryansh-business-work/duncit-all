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
  observedLifetime: jest.fn(),
}));
jest.mock('../../appDownloads/appDownloads.store', () => ({
  ...jest.requireActual<typeof import('../../appDownloads/appDownloads.store')>('../../appDownloads/appDownloads.store'),
  loadStoreDays: jest.fn(),
}));

import { AppInsightDayModel } from '../../appInsights/appInsights.model';
import { loadCoverage, type DownloadPlatform, type StoreCoverage } from '../../appDownloads/appDownloads.coverage';
import { emptyObserved, observedFigures, observedLifetime, OBSERVED_TOTAL } from '../../appDownloads/appDownloads.observed';
import { loadStoreDays, type DownloadCounts } from '../../appDownloads/appDownloads.store';
import { downloadSummary, periodOf, todayDownloads } from '../../appDownloads/appDownloads.summary';

const m = (fn: unknown) => fn as jest.Mock;
const ZONE = 'Asia/Kolkata';
/** 19:00 UTC on the 4th is the 5th in Kolkata. */
const NOW = new Date('2026-12-04T19:00:00Z');
const TODAY = '2026-12-05';

type Rows = Map<DownloadPlatform, Array<{ day: string; key: string; counts: DownloadCounts }>>;

const android = (devices: number, users: number): DownloadCounts => ({ downloads: devices, first_time: users, redownloads: null });
const ios = (first: number, again: number): DownloadCounts => ({ downloads: first + again, first_time: first, redownloads: again });

const cov = (platform: DownloadPlatform, over: Partial<StoreCoverage> = {}): StoreCoverage => ({
  platform,
  store: platform === 'ANDROID' ? 'GOOGLE_PLAY' : 'APP_STORE',
  configured: true,
  status: 'CONNECTED',
  firstDay: platform === 'ANDROID' ? '2025-01-01' : '2025-06-01',
  reportedThrough: platform === 'ANDROID' ? '2026-12-02' : '2026-12-01',
  zone: platform === 'ANDROID' ? 'America/Los_Angeles' : 'UTC',
  lastSuccessAt: null,
  lastAttemptAt: null,
  lastError: '',
  missing: [],
  ...over,
});

const ROWS: Rows = new Map([
  [
    'ANDROID',
    [
      { day: '2026-12-02', key: '', counts: android(10, 4) },
      { day: '2026-12-04', key: '', counts: android(99, 99) },
    ],
  ],
  [
    'IOS',
    [
      { day: '2026-11-01', key: '', counts: ios(5, 0) },
      { day: '2026-12-01', key: '', counts: ios(3, 1) },
    ],
  ],
]);

const observed = { ...emptyObserved(), first_opens: 12, registrations: 7 };
const lifetimeObserved = { ...emptyObserved(true), first_opens: 400, registrations: 250 };

/** findOne(...).sort(...).select(...).lean() resolving to `doc`. */
function playDoc(doc: unknown) {
  const lean = jest.fn().mockResolvedValue(doc);
  const select = jest.fn().mockReturnValue({ lean });
  const sort = jest.fn().mockReturnValue({ select });
  m(AppInsightDayModel.findOne).mockReturnValue({ sort });
  return { sort, select };
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers({ now: NOW, doNotFake: ['nextTick', 'queueMicrotask'] });
  m(loadCoverage).mockResolvedValue([cov('ANDROID'), cov('IOS')]);
  m(loadStoreDays).mockResolvedValue(ROWS);
  m(observedFigures).mockResolvedValue(new Map([[OBSERVED_TOTAL, observed]]));
  m(observedLifetime).mockResolvedValue(lifetimeObserved);
  playDoc({ m: { total_installs: 1234 } });
});

afterEach(() => jest.useRealTimers());

describe('periodOf', () => {
  const range = { from: '2026-11-25', to: '2026-12-01' };
  const context = (coverage: StoreCoverage[], rows: Rows = ROWS) => ({ coverage, rows, zone: ZONE });

  it('puts each store figure beside Duncit’s own, adding the stores when both are fully reported', async () => {
    const period = await periodOf('CUSTOM', range, ['ANDROID', 'IOS'], context([cov('ANDROID'), cov('IOS')]));

    expect(m(observedFigures)).toHaveBeenCalledWith(range, ['ANDROID', 'IOS'], ZONE);
    expect(period.key).toBe('CUSTOM');
    expect(period.from).toBe('2026-11-25');
    expect(period.to).toBe('2026-12-01');
    expect(period.stores.map((s) => [s.platform, s.state, s.downloads])).toEqual([
      ['ANDROID', 'REPORTED', 0],
      ['IOS', 'REPORTED', 4],
    ]);
    expect(period.store_total).toBe(4);
    expect(period.observed).toBe(observed);
  });

  it('reads only the asked platform', async () => {
    const period = await periodOf('CUSTOM', range, ['IOS'], context([cov('ANDROID'), cov('IOS')]));
    expect(period.stores.map((s) => s.platform)).toEqual(['IOS']);
    expect(period.store_total).toBe(4);
  });

  it('gives no combined total when a store is only partly reported', async () => {
    const period = await periodOf('CUSTOM', range, ['ANDROID', 'IOS'], context([cov('ANDROID', { reportedThrough: '2026-11-28' }), cov('IOS')]));
    expect(period.stores[0].state).toBe('PARTIAL');
    expect(period.store_total).toBeNull();
  });

  it('is zeros where nothing was observed or stored for a published range', async () => {
    m(observedFigures).mockResolvedValue(new Map());
    const period = await periodOf('CUSTOM', range, ['ANDROID', 'IOS'], context([cov('ANDROID'), cov('IOS')], new Map()));
    expect(period.observed).toEqual(emptyObserved());
    expect(period.stores.map((s) => [s.downloads, s.first_time, s.redownloads])).toEqual([
      [0, 0, null],
      [0, 0, 0],
    ]);
    expect(period.store_total).toBe(0);
  });
});

describe('downloadSummary', () => {
  it('reports every preset on the Kolkata days, with the stores’ state, beside Duncit’s own figures', async () => {
    const summary = await downloadSummary(['ANDROID', 'IOS'], NOW);

    expect(summary.zone).toBe(ZONE);
    expect(summary.generated_at).toBe(NOW.toISOString());
    expect(summary.periods.map((p) => [p.key, p.from, p.to])).toEqual([
      ['TODAY', TODAY, TODAY],
      ['YESTERDAY', '2026-12-04', '2026-12-04'],
      ['LAST_7_DAYS', '2026-11-29', TODAY],
      ['LAST_30_DAYS', '2026-11-06', TODAY],
      ['LAST_90_DAYS', '2026-09-07', TODAY],
    ]);
    expect(m(loadStoreDays).mock.calls[0]).toEqual([['ANDROID', 'IOS'], { from: '2026-09-07', to: TODAY }]);
    expect(m(loadCoverage)).toHaveBeenCalledTimes(1);

    const [today, yesterday, last7, , last90] = summary.periods;
    expect(today.stores.map((s) => [s.state, s.downloads])).toEqual([
      ['NOT_YET_REPORTED', null],
      ['NOT_YET_REPORTED', null],
    ]);
    expect(today.store_total).toBeNull();
    expect(yesterday.stores.map((s) => s.state)).toEqual(['NOT_YET_REPORTED', 'NOT_YET_REPORTED']);
    expect(last7.stores.map((s) => [s.state, s.downloads, s.from, s.to])).toEqual([
      ['PARTIAL', 10, '2026-11-29', '2026-12-02'],
      ['PARTIAL', 4, '2026-11-29', '2026-12-01'],
    ]);
    expect(last7.store_total).toBeNull();
    expect(last90.stores.map((s) => s.downloads)).toEqual([10, 9]);
    expect(today.observed).toBe(observed);
  });

  it('adds lifetime from the earliest stored day to today, with Duncit’s lifetime figures', async () => {
    const { lifetime } = await downloadSummary(['ANDROID', 'IOS'], NOW);

    expect(m(loadStoreDays).mock.calls[1]).toEqual([['ANDROID', 'IOS'], { from: '2025-01-01', to: TODAY }]);
    expect(lifetime.key).toBe('LIFETIME');
    expect([lifetime.from, lifetime.to]).toEqual(['2025-01-01', TODAY]);
    expect(lifetime.stores.map((s) => [s.platform, s.state, s.downloads, s.from, s.to])).toEqual([
      ['ANDROID', 'PARTIAL', 10, '2025-01-01', '2026-12-02'],
      ['IOS', 'PARTIAL', 9, '2025-06-01', '2026-12-01'],
    ]);
    expect(lifetime.store_total).toBeNull();
    expect(lifetime.observed).toBe(lifetimeObserved);
    expect(m(observedLifetime)).toHaveBeenCalledWith(['ANDROID', 'IOS'], ZONE);
  });

  it('starts lifetime on whichever store’s history begins first', async () => {
    m(loadCoverage).mockResolvedValue([cov('ANDROID', { firstDay: '2025-06-01' }), cov('IOS', { firstDay: '2025-03-01' })]);
    const { lifetime } = await downloadSummary(['ANDROID', 'IOS'], NOW);
    expect(lifetime.from).toBe('2025-03-01');
  });

  it('starts lifetime today before any history is stored', async () => {
    m(loadCoverage).mockResolvedValue([cov('ANDROID', { firstDay: null }), cov('IOS', { firstDay: null })]);
    const { lifetime } = await downloadSummary(['ANDROID', 'IOS'], NOW);
    expect([lifetime.from, lifetime.to]).toEqual([TODAY, TODAY]);
    expect(m(loadStoreDays).mock.calls[1]).toEqual([['ANDROID', 'IOS'], { from: TODAY, to: TODAY }]);
    // Today is after each store's newest published day, so nothing is published yet.
    expect(lifetime.stores.map((s) => [s.state, s.downloads])).toEqual([
      ['NOT_YET_REPORTED', null],
      ['NOT_YET_REPORTED', null],
    ]);
  });

  it('reads Google’s own lifetime user installs from the newest day that has them', async () => {
    const { sort, select } = playDoc({ m: { total_installs: 1234 } });
    const summary = await downloadSummary(['ANDROID', 'IOS'], NOW);

    expect(summary.play_total_user_installs).toBe(1234);
    expect(m(AppInsightDayModel.findOne)).toHaveBeenCalledWith({
      store: 'GOOGLE_PLAY',
      dimension: 'TOTAL',
      'm.total_installs': { $exists: true },
    });
    expect(sort).toHaveBeenCalledWith({ day: -1 });
    expect(select).toHaveBeenCalledWith('m');
  });

  it('has no Google lifetime count before any day carries one', async () => {
    playDoc(null);
    expect((await downloadSummary(['ANDROID'], NOW)).play_total_user_installs).toBeNull();
    playDoc({ m: { device_installs: 3 } });
    expect((await downloadSummary(['ANDROID'], NOW)).play_total_user_installs).toBeNull();
    playDoc({});
    expect((await downloadSummary(['ANDROID'], NOW)).play_total_user_installs).toBeNull();
  });

  it('for iOS alone leaves Google out, lifetime included', async () => {
    const summary = await downloadSummary(['IOS'], NOW);

    expect(m(AppInsightDayModel.findOne)).not.toHaveBeenCalled();
    expect(summary.play_total_user_installs).toBeNull();
    expect(summary.periods[0].stores.map((s) => s.platform)).toEqual(['IOS']);
    expect(summary.lifetime.from).toBe('2025-06-01');
    expect(summary.lifetime.stores.map((s) => s.platform)).toEqual(['IOS']);
  });

  it('defaults to the current instant', async () => {
    const summary = await downloadSummary(['ANDROID']);
    expect(summary.generated_at).toBe(NOW.toISOString());
    expect(summary.periods[0].from).toBe(TODAY);
  });
});

describe('todayDownloads', () => {
  it('reports today (not yet published) and each store’s newest published day', async () => {
    const result = await todayDownloads(['ANDROID', 'IOS'], NOW);

    expect(result.zone).toBe(ZONE);
    expect(m(loadStoreDays)).toHaveBeenCalledWith(['ANDROID', 'IOS'], { from: '2026-12-01', to: TODAY });
    expect(result.today.key).toBe('TODAY');
    expect([result.today.from, result.today.to]).toEqual([TODAY, TODAY]);
    expect(result.today.stores.map((s) => [s.state, s.downloads])).toEqual([
      ['NOT_YET_REPORTED', null],
      ['NOT_YET_REPORTED', null],
    ]);
    expect(result.today.store_total).toBeNull();
    expect(result.today.observed).toBe(observed);
    expect(result.latest_reported.map((s) => [s.platform, s.state, s.from, s.to, s.downloads, s.first_time, s.redownloads])).toEqual([
      ['ANDROID', 'REPORTED', '2026-12-02', '2026-12-02', 10, 4, null],
      ['IOS', 'REPORTED', '2026-12-01', '2026-12-01', 4, 3, 1],
    ]);
  });

  it('reads back to the older of the stores’ newest published days', async () => {
    m(loadCoverage).mockResolvedValue([cov('ANDROID', { reportedThrough: '2026-12-01' }), cov('IOS', { reportedThrough: '2026-12-03' })]);
    await todayDownloads(['ANDROID', 'IOS'], NOW);
    expect(m(loadStoreDays)).toHaveBeenCalledWith(['ANDROID', 'IOS'], { from: '2026-12-01', to: TODAY });
  });

  it('leaves out a store that has published nothing, and a published day without a row is 0', async () => {
    m(loadCoverage).mockResolvedValue([cov('ANDROID'), cov('IOS', { reportedThrough: null })]);
    m(loadStoreDays).mockResolvedValue(new Map());

    const result = await todayDownloads(['ANDROID', 'IOS'], NOW);

    expect(m(loadStoreDays)).toHaveBeenCalledWith(['ANDROID', 'IOS'], { from: '2026-12-02', to: TODAY });
    expect(result.latest_reported.map((s) => [s.platform, s.state, s.downloads])).toEqual([['ANDROID', 'REPORTED', 0]]);
  });

  it('reads only today when no store has published anything', async () => {
    m(loadCoverage).mockResolvedValue([cov('ANDROID', { reportedThrough: null }), cov('IOS', { reportedThrough: null })]);

    const result = await todayDownloads(['ANDROID', 'IOS'], NOW);

    expect(m(loadStoreDays)).toHaveBeenCalledWith(['ANDROID', 'IOS'], { from: TODAY, to: TODAY });
    expect(result.latest_reported).toEqual([]);
  });

  it('reads only the asked platform', async () => {
    const result = await todayDownloads(['IOS'], NOW);
    expect(m(loadStoreDays)).toHaveBeenCalledWith(['IOS'], { from: '2026-12-01', to: TODAY });
    expect(result.today.stores.map((s) => s.platform)).toEqual(['IOS']);
    expect(result.latest_reported.map((s) => s.platform)).toEqual(['IOS']);
  });

  it('defaults to the current instant', async () => {
    const result = await todayDownloads(['ANDROID']);
    expect(result.today.from).toBe(TODAY);
  });
});
