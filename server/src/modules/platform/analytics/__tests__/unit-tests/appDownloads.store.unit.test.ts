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

import { AppInsightDayModel } from '../../appInsights/appInsights.model';
import type { StoreCoverage } from '../../appDownloads/appDownloads.coverage';
import {
  combinedDownloads,
  countsOf,
  loadStoreDays,
  plus,
  storeFigure,
  ZERO,
  type DownloadCounts,
  type StoreFigure,
} from '../../appDownloads/appDownloads.store';

const m = (fn: unknown) => fn as jest.Mock;

const play = (over: Partial<StoreCoverage> = {}): StoreCoverage => ({
  platform: 'ANDROID',
  store: 'GOOGLE_PLAY',
  configured: true,
  status: 'CONNECTED',
  firstDay: '2026-01-01',
  reportedThrough: '2026-12-02',
  zone: 'America/Los_Angeles',
  lastSuccessAt: null,
  lastAttemptAt: null,
  lastError: '',
  missing: [],
  ...over,
});
const apple = (over: Partial<StoreCoverage> = {}): StoreCoverage =>
  play({ platform: 'IOS', store: 'APP_STORE', zone: 'UTC', ...over });

const ios = (first: number, again: number): DownloadCounts => ({ downloads: first + again, first_time: first, redownloads: again });
const android = (devices: number, users: number): DownloadCounts => ({ downloads: devices, first_time: users, redownloads: null });

describe('countsOf', () => {
  it('reads Google Play device installs as downloads and user installs as first-time, with no redownload count', () => {
    expect(countsOf('ANDROID', { device_installs: 12, new_installs: 7, redownloads: 99, updates: 40 })).toEqual({
      downloads: 12,
      first_time: 7,
      redownloads: null,
    });
  });

  it('adds App Store first-time downloads and redownloads, leaving updates out', () => {
    expect(countsOf('IOS', { first_downloads: 5, redownloads: 3, updates: 40, device_installs: 9 })).toEqual({
      downloads: 8,
      first_time: 5,
      redownloads: 3,
    });
  });

  it('reads a missing or non-finite metric as 0', () => {
    expect(countsOf('ANDROID', {})).toEqual({ downloads: 0, first_time: 0, redownloads: null });
    expect(countsOf('ANDROID', { device_installs: Number.NaN, new_installs: Number.POSITIVE_INFINITY })).toEqual({
      downloads: 0,
      first_time: 0,
      redownloads: null,
    });
    expect(countsOf('IOS', {})).toEqual({ downloads: 0, first_time: 0, redownloads: 0 });
    expect(countsOf('IOS', { first_downloads: 4, redownloads: undefined })).toEqual({ downloads: 4, first_time: 4, redownloads: 0 });
  });
});

describe('ZERO and plus', () => {
  it('starts Android with a null redownload and iOS with 0', () => {
    expect(ZERO.ANDROID).toEqual({ downloads: 0, first_time: 0, redownloads: null });
    expect(ZERO.IOS).toEqual({ downloads: 0, first_time: 0, redownloads: 0 });
  });

  it('adds every count', () => {
    expect(plus(ios(5, 3), ios(2, 1))).toEqual({ downloads: 11, first_time: 7, redownloads: 4 });
  });

  it('keeps a null redownload null on either side', () => {
    expect(plus(android(4, 2), ios(1, 1))).toEqual({ downloads: 6, first_time: 3, redownloads: null });
    expect(plus(ios(1, 1), android(4, 2))).toEqual({ downloads: 6, first_time: 3, redownloads: null });
  });
});

describe('loadStoreDays', () => {
  const chains: Array<{ select: jest.Mock; sort: jest.Mock }> = [];
  const docsFor = new Map<string, unknown>();

  beforeEach(() => {
    jest.clearAllMocks();
    chains.length = 0;
    docsFor.clear();
    m(AppInsightDayModel.find).mockImplementation(({ store }: { store: string }) => {
      const lean = jest.fn().mockResolvedValue(docsFor.get(store) ?? []);
      const sort = jest.fn().mockReturnValue({ lean });
      const select = jest.fn().mockReturnValue({ sort });
      chains.push({ select, sort });
      return { select };
    });
  });

  it('reads each platform from its own store over the store days, oldest first, as counts', async () => {
    docsFor.set('GOOGLE_PLAY', [{ day: '2026-12-01', key: '', m: { device_installs: 10, new_installs: 6 } }]);
    docsFor.set('APP_STORE', [
      { day: '2026-12-01', key: '', m: { first_downloads: 3, redownloads: 2 } },
      { day: '2026-12-02', key: '', m: { first_downloads: 1, redownloads: 0 } },
    ]);

    const out = await loadStoreDays(['ANDROID', 'IOS'], { from: '2026-12-01', to: '2026-12-03' });

    expect(m(AppInsightDayModel.find).mock.calls).toEqual([
      [{ store: 'GOOGLE_PLAY', dimension: 'TOTAL', day: { $gte: '2026-12-01', $lte: '2026-12-03' } }],
      [{ store: 'APP_STORE', dimension: 'TOTAL', day: { $gte: '2026-12-01', $lte: '2026-12-03' } }],
    ]);
    for (const chain of chains) {
      expect(chain.select).toHaveBeenCalledWith('day key m');
      expect(chain.sort).toHaveBeenCalledWith({ day: 1 });
    }
    expect(out.get('ANDROID')).toEqual([{ day: '2026-12-01', key: '', counts: { downloads: 10, first_time: 6, redownloads: null } }]);
    expect(out.get('IOS')).toEqual([
      { day: '2026-12-01', key: '', counts: { downloads: 5, first_time: 3, redownloads: 2 } },
      { day: '2026-12-02', key: '', counts: { downloads: 1, first_time: 1, redownloads: 0 } },
    ]);
  });

  it('reads a slice by its key, and treats a missing key or metrics as blank', async () => {
    docsFor.set('GOOGLE_PLAY', [
      { day: '2026-12-01', key: 'IN', m: { device_installs: 4, new_installs: 3 } },
      { day: '2026-12-01' },
    ]);

    const out = await loadStoreDays(['ANDROID'], { from: '2026-12-01', to: '2026-12-01' }, 'COUNTRY');

    expect(m(AppInsightDayModel.find)).toHaveBeenCalledWith({ store: 'GOOGLE_PLAY', dimension: 'COUNTRY', day: { $gte: '2026-12-01', $lte: '2026-12-01' } });
    expect(out.get('ANDROID')).toEqual([
      { day: '2026-12-01', key: 'IN', counts: { downloads: 4, first_time: 3, redownloads: null } },
      { day: '2026-12-01', key: '', counts: { downloads: 0, first_time: 0, redownloads: null } },
    ]);
    expect(out.has('IOS')).toBe(false);
  });

  it('reads nothing for no platforms', async () => {
    const out = await loadStoreDays([], { from: '2026-12-01', to: '2026-12-01' });
    expect(out.size).toBe(0);
    expect(m(AppInsightDayModel.find)).not.toHaveBeenCalled();
  });
});

describe('storeFigure', () => {
  const range = { from: '2026-11-28', to: '2026-12-01' };

  it('sums every published day of a fully reported range, with its state and store zone', () => {
    const rows = [
      { day: '2026-11-28', counts: ios(2, 1) },
      { day: '2026-12-01', counts: ios(4, 0) },
      { day: '2026-12-02', counts: ios(50, 50) },
    ];
    expect(storeFigure(apple(), rows, range)).toEqual({
      platform: 'IOS',
      store: 'APP_STORE',
      downloads: 7,
      first_time: 6,
      redownloads: 1,
      state: 'REPORTED',
      days_requested: 4,
      days_reported: 4,
      from: '2026-11-28',
      to: '2026-12-01',
      report_zone: 'UTC',
    });
  });

  it('sums only the published part of a partial range, and keeps Android redownloads null', () => {
    const rows = [
      { day: '2026-11-27', counts: android(100, 100) },
      { day: '2026-11-28', counts: android(5, 2) },
      { day: '2026-11-29', counts: android(3, 1) },
      { day: '2026-11-30', counts: android(100, 100) },
    ];
    expect(storeFigure(play({ reportedThrough: '2026-11-29' }), rows, range)).toEqual({
      platform: 'ANDROID',
      store: 'GOOGLE_PLAY',
      downloads: 8,
      first_time: 3,
      redownloads: null,
      state: 'PARTIAL',
      days_requested: 4,
      days_reported: 2,
      from: '2026-11-28',
      to: '2026-11-29',
      report_zone: 'America/Los_Angeles',
    });
  });

  it('is a real 0 for published days without rows', () => {
    const figure = storeFigure(apple(), [], range);
    expect(figure).toEqual(expect.objectContaining({ state: 'REPORTED', downloads: 0, first_time: 0, redownloads: 0 }));
  });

  it('is null, never 0, when none of the days is published', () => {
    const rows = [{ day: '2026-11-28', counts: android(5, 2) }];
    expect(storeFigure(play({ reportedThrough: '2026-11-20' }), rows, range)).toEqual({
      platform: 'ANDROID',
      store: 'GOOGLE_PLAY',
      downloads: null,
      first_time: null,
      redownloads: null,
      state: 'NOT_YET_REPORTED',
      days_requested: 4,
      days_reported: 0,
      from: null,
      to: null,
      report_zone: 'America/Los_Angeles',
    });
    expect(storeFigure(apple({ configured: false }), [], range)).toEqual(
      expect.objectContaining({ state: 'NOT_CONFIGURED', downloads: null, from: null, to: null })
    );
    expect(storeFigure(apple({ status: 'ERROR', reportedThrough: null }), [], range).state).toBe('INTEGRATION_ERROR');
  });
});

describe('combinedDownloads', () => {
  const figure = (over: Partial<StoreFigure>): StoreFigure => ({
    platform: 'ANDROID',
    store: 'GOOGLE_PLAY',
    downloads: 10,
    first_time: 4,
    redownloads: null,
    state: 'REPORTED',
    days_requested: 7,
    days_reported: 7,
    from: '2026-11-25',
    to: '2026-12-01',
    report_zone: 'America/Los_Angeles',
    ...over,
  });

  it('adds both stores when each is fully reported', () => {
    expect(combinedDownloads([figure({}), figure({ platform: 'IOS', store: 'APP_STORE', downloads: 6 })])).toBe(16);
    expect(combinedDownloads([figure({ downloads: 3 })])).toBe(3);
  });

  it('is null, never a half-total, when any store is not fully reported', () => {
    expect(combinedDownloads([figure({}), figure({ platform: 'IOS', state: 'PARTIAL', downloads: 2 })])).toBeNull();
    expect(combinedDownloads([figure({ state: 'NOT_YET_REPORTED', downloads: null }), figure({ platform: 'IOS' })])).toBeNull();
  });

  it('is null with no stores', () => {
    expect(combinedDownloads([])).toBeNull();
  });

  it('counts a reported store without a figure as 0', () => {
    expect(combinedDownloads([figure({ downloads: null }), figure({ platform: 'IOS', downloads: 5 })])).toBe(5);
  });
});
