/**
 * App Downloads › where downloads came from: each platform's store figure and
 * Duncit's first opens, the stores' country and device splits on their
 * published days only, and Duncit's own device split. The stored rows and the
 * coverage are hand-built; the summing, filtering, sorting and capping are the
 * module's own.
 */
jest.mock('@utils/app-time', () => ({ getAppTimeZone: () => 'Asia/Kolkata' }));
jest.mock('@modules/access/user/user.model', () => ({ UserModel: { aggregate: jest.fn() } }));
jest.mock('../../appSession.model', () => ({ AppSessionModel: { aggregate: jest.fn(), findOne: jest.fn() } }));
jest.mock('../../appDownloads/appInstall.model', () => ({
  OBSERVED_PLATFORMS: ['ios', 'android'],
  AppInstallModel: { aggregate: jest.fn(), countDocuments: jest.fn() },
}));
jest.mock('../../appInsights/appInsights.model', () => ({
  AppInsightDayModel: { find: jest.fn(), findOne: jest.fn() },
  AppInsightStateModel: { findOne: jest.fn() },
  AppInsightSyncLogModel: { find: jest.fn(), countDocuments: jest.fn() },
}));
jest.mock('../../appInsights/appInsights.config', () => ({ readPlayInsightsConfig: jest.fn(), readAppleInsightsConfig: jest.fn() }));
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

import { AppInstallModel } from '../../appDownloads/appInstall.model';
import { loadCoverage, type DownloadPlatform, type StoreCoverage } from '../../appDownloads/appDownloads.coverage';
import { loadStoreDays } from '../../appDownloads/appDownloads.store';
import { emptyObserved, observedFigures, OBSERVED_TOTAL, type ObservedFigures } from '../../appDownloads/appDownloads.observed';
import { platformBreakdown } from '../../appDownloads/appDownloads.breakdown';
import type { AppInsightDimension } from '../../appInsights/appInsights.metrics';

type StoreRows = Awaited<ReturnType<typeof loadStoreDays>>;

const m = (fn: unknown) => fn as jest.Mock;
const RANGE = { from: '2026-11-01', to: '2026-11-03' };
const BOTH: readonly DownloadPlatform[] = ['ANDROID', 'IOS'];

const cov = (platform: DownloadPlatform, over: Partial<StoreCoverage> = {}): StoreCoverage => ({
  platform,
  store: platform === 'IOS' ? 'APP_STORE' : 'GOOGLE_PLAY',
  configured: true,
  status: 'CONNECTED',
  firstDay: '2026-01-01',
  reportedThrough: '2026-12-01',
  zone: platform === 'IOS' ? 'UTC' : 'America/Los_Angeles',
  lastSuccessAt: null,
  lastAttemptAt: null,
  lastError: '',
  missing: [],
  ...over,
});

const row = (day: string, downloads: number, firstTime = 0, redownloads: number | null = null, key = '') => ({
  day,
  key,
  counts: { downloads, first_time: firstTime, redownloads },
});

const fig = (over: Partial<ObservedFigures> = {}): ObservedFigures => ({ ...emptyObserved(), ...over });

/** loadStoreDays answers per slice dimension; a dimension not given has no rows. */
const storeRows = (maps: Partial<Record<AppInsightDimension, StoreRows>>) =>
  jest.mocked(loadStoreDays).mockImplementation(async (_platforms, _range, dimension = 'TOTAL') => maps[dimension] ?? new Map());

beforeEach(() => {
  jest.clearAllMocks();
  m(AppInstallModel.aggregate).mockResolvedValue([]);
  jest.mocked(observedFigures).mockResolvedValue(new Map());
});

describe('platformBreakdown', () => {
  it('sums each store only over its published days and lists Duncit first opens beside it', async () => {
    jest.mocked(loadCoverage).mockResolvedValue([
      // Android has published only 2026-11-02 of the range: before its first day and after its newest are out.
      cov('ANDROID', { firstDay: '2026-11-02', reportedThrough: '2026-11-02' }),
      cov('IOS'),
    ]);
    storeRows({
      TOTAL: new Map([
        ['ANDROID', [row('2026-11-01', 50, 40), row('2026-11-02', 10, 6)]],
        ['IOS', [row('2026-11-02', 7, 5, 2)]],
      ]),
      COUNTRY: new Map([
        [
          'ANDROID',
          [
            row('2026-11-01', 5, 0, null, 'IN'),
            row('2026-11-02', 3, 0, null, 'IN'),
            row('2026-11-02', 5, 0, null, 'IN'),
            row('2026-11-03', 100, 0, null, 'IN'),
            row('2026-11-02', 9, 0, null, ''),
            row('2026-11-02', 0, 0, null, 'US'),
          ],
        ],
        ['IOS', [row('2026-11-01', 6, 0, 0, 'US'), row('2026-11-03', 6, 0, 0, 'IN')]],
      ]),
      DEVICE: new Map([
        ['ANDROID', [row('2026-11-02', 4, 0, null, 'phone')]],
        ['IOS', [row('2026-11-01', 9, 0, 0, 'tablet')]],
      ]),
    });
    jest.mocked(observedFigures).mockResolvedValue(
      new Map([[OBSERVED_TOTAL, fig({ first_opens_android: 22, first_opens_ios: 11, registrations_android: 5, registrations_ios: 3 })]])
    );
    m(AppInstallModel.aggregate).mockResolvedValue([
      { _id: { p: 'ios', d: 'phone' }, n: 4 },
      { _id: { p: 'android', d: '' }, n: 7 },
      { _id: { p: 'android', d: 'tablet' }, n: 4 },
    ]);

    const result = await platformBreakdown(RANGE, BOTH);

    expect(result.from).toBe('2026-11-01');
    expect(result.to).toBe('2026-11-03');
    expect(result.zone).toBe('Asia/Kolkata');
    expect(result.platforms).toEqual([
      {
        platform: 'ANDROID',
        store: {
          platform: 'ANDROID',
          store: 'GOOGLE_PLAY',
          state: 'PARTIAL',
          days_requested: 3,
          days_reported: 1,
          from: '2026-11-02',
          to: '2026-11-02',
          report_zone: 'America/Los_Angeles',
          downloads: 10,
          first_time: 6,
          redownloads: null,
        },
        first_opens: 22,
        registrations: 5,
      },
      {
        platform: 'IOS',
        store: {
          platform: 'IOS',
          store: 'APP_STORE',
          state: 'REPORTED',
          days_requested: 3,
          days_reported: 3,
          from: '2026-11-01',
          to: '2026-11-03',
          report_zone: 'UTC',
          downloads: 7,
          first_time: 5,
          redownloads: 2,
        },
        first_opens: 11,
        registrations: 3,
      },
    ]);
    // Blank keys and zero totals are left out; equal values fall back to the key's order.
    expect(result.countries).toEqual([
      { platform: 'ANDROID', source: 'STORE', key: 'IN', value: 8 },
      { platform: 'IOS', source: 'STORE', key: 'IN', value: 6 },
      { platform: 'IOS', source: 'STORE', key: 'US', value: 6 },
    ]);
    // Store devices first, then Duncit's own (a blank device type reads "unknown").
    expect(result.devices).toEqual([
      { platform: 'IOS', source: 'STORE', key: 'tablet', value: 9 },
      { platform: 'ANDROID', source: 'STORE', key: 'phone', value: 4 },
      { platform: 'ANDROID', source: 'OBSERVED', key: 'unknown', value: 7 },
      { platform: 'IOS', source: 'OBSERVED', key: 'phone', value: 4 },
      { platform: 'ANDROID', source: 'OBSERVED', key: 'tablet', value: 4 },
    ]);
  });

  it('reads the totals, slices and first opens for the asked platforms on the admin day bounds', async () => {
    jest.mocked(loadCoverage).mockResolvedValue([cov('ANDROID'), cov('IOS')]);
    storeRows({});

    await platformBreakdown(RANGE, BOTH);

    expect(loadStoreDays).toHaveBeenCalledWith(BOTH, RANGE);
    expect(loadStoreDays).toHaveBeenCalledWith(['ANDROID', 'IOS'], RANGE, 'COUNTRY');
    expect(loadStoreDays).toHaveBeenCalledWith(['ANDROID', 'IOS'], RANGE, 'DEVICE');
    expect(observedFigures).toHaveBeenCalledWith(RANGE, BOTH, 'Asia/Kolkata');
    expect(m(AppInstallModel.aggregate).mock.calls[0][0]).toEqual([
      {
        $match: {
          first_seen_at: { $gte: new Date('2026-10-31T18:30:00.000Z'), $lt: new Date('2026-11-03T18:30:00.000Z') },
          platform: { $in: ['android', 'ios'] },
        },
      },
      { $group: { _id: { p: '$platform', d: { $ifNull: ['$device_type', ''] } }, n: { $sum: 1 } } },
    ]);
  });

  it('keeps only the asked platform, shows an unconfigured store as such, and caps Duncit devices at 25 per platform', async () => {
    jest.mocked(loadCoverage).mockResolvedValue([cov('ANDROID'), cov('IOS', { configured: false, status: 'DISCONNECTED' })]);
    storeRows({
      COUNTRY: new Map([['IOS', [row('2026-11-01', 6, 0, 0, 'US')]]]),
    });
    m(AppInstallModel.aggregate).mockResolvedValue(
      Array.from({ length: 30 }, (_, i) => ({ _id: { p: 'ios', d: `d${String(i).padStart(2, '0')}` }, n: i + 1 }))
    );

    const result = await platformBreakdown(RANGE, ['IOS']);

    expect(result.platforms).toEqual([
      {
        platform: 'IOS',
        store: {
          platform: 'IOS',
          store: 'APP_STORE',
          state: 'NOT_CONFIGURED',
          days_requested: 3,
          days_reported: 0,
          from: null,
          to: null,
          report_zone: 'UTC',
          downloads: null,
          first_time: null,
          redownloads: null,
        },
        first_opens: 0,
        registrations: 0,
      },
    ]);
    // An unconfigured store publishes no slices, even when rows exist.
    expect(result.countries).toEqual([]);
    expect(loadStoreDays).toHaveBeenCalledWith(['IOS'], RANGE, 'COUNTRY');
    expect(m(AppInstallModel.aggregate).mock.calls[0][0][0].$match.platform).toEqual({ $in: ['ios'] });
    expect(result.devices).toHaveLength(25);
    expect(result.devices[0]).toEqual({ platform: 'IOS', source: 'OBSERVED', key: 'd29', value: 30 });
    expect(result.devices.at(-1)).toEqual({ platform: 'IOS', source: 'OBSERVED', key: 'd05', value: 6 });
  });

  it('caps each platform on its own, so one platform’s many keys never push the other out', async () => {
    jest.mocked(loadCoverage).mockResolvedValue([cov('ANDROID'), cov('IOS')]);
    storeRows({
      COUNTRY: new Map([
        ['ANDROID', Array.from({ length: 30 }, (_, i) => row('2026-11-02', 100 + i, 0, null, `A${String(i).padStart(2, '0')}`))],
        ['IOS', [row('2026-11-02', 2, 0, 0, 'IN'), row('2026-11-02', 1, 0, 0, 'US')]],
      ]),
    });

    const result = await platformBreakdown(RANGE, ['ANDROID', 'IOS']);

    expect(result.countries.filter((s) => s.platform === 'ANDROID')).toHaveLength(25);
    expect(result.countries.filter((s) => s.platform === 'IOS').map((s) => [s.key, s.value])).toEqual([
      ['IN', 2],
      ['US', 1],
    ]);
    expect(result.countries.at(-1)).toEqual({ platform: 'IOS', source: 'STORE', key: 'US', value: 1 });
  });

  it('caps a store slice at the 25 largest keys per platform', async () => {
    jest.mocked(loadCoverage).mockResolvedValue([cov('ANDROID'), cov('IOS')]);
    storeRows({
      COUNTRY: new Map([
        ['ANDROID', Array.from({ length: 30 }, (_, i) => row('2026-11-02', i + 1, 0, null, `K${String(i + 1).padStart(2, '0')}`))],
      ]),
    });

    const result = await platformBreakdown(RANGE, ['ANDROID']);

    expect(result.countries).toHaveLength(25);
    expect(result.countries[0]).toEqual({ platform: 'ANDROID', source: 'STORE', key: 'K30', value: 30 });
    expect(result.countries.at(-1)).toEqual({ platform: 'ANDROID', source: 'STORE', key: 'K06', value: 6 });
    expect(result.platforms.map((p) => p.platform)).toEqual(['ANDROID']);
    expect(result.platforms[0]?.store.downloads).toBe(0);
  });
});
