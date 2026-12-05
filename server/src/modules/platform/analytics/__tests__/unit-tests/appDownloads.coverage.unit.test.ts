jest.mock('@utils/app-time', () => ({ getAppTimeZone: () => 'Asia/Kolkata' }));
jest.mock('../../appInsights/appInsights.model', () => ({
  AppInsightDayModel: { findOne: jest.fn() },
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

import { AppInsightDayModel, AppInsightStateModel } from '../../appInsights/appInsights.model';
import { readAppleInsightsConfig, readPlayInsightsConfig } from '../../appInsights/appInsights.config';
import { reportedThroughOf, statusOf } from '../../appInsights/appInsights.status';
import {
  DOWNLOAD_PLATFORMS,
  loadCoverage,
  rangeState,
  STORE_OF,
  type StoreCoverage,
} from '../../appDownloads/appDownloads.coverage';

const m = (fn: unknown) => fn as jest.Mock;
const lean = (value: unknown) => ({ lean: jest.fn().mockResolvedValue(value) });
const SUCCESS = new Date('2026-12-04T03:00:00Z');
const ATTEMPT = new Date('2026-12-04T09:00:00Z');

const coverage = (over: Partial<StoreCoverage> = {}): StoreCoverage => ({
  platform: 'ANDROID',
  store: 'GOOGLE_PLAY',
  configured: true,
  status: 'CONNECTED',
  firstDay: '2026-01-01',
  reportedThrough: '2026-12-02',
  zone: 'America/Los_Angeles',
  lastSuccessAt: SUCCESS,
  lastAttemptAt: SUCCESS,
  lastError: '',
  missing: [],
  ...over,
});

describe('platform constants', () => {
  it('lists Android first and maps each platform to its store', () => {
    expect(DOWNLOAD_PLATFORMS).toEqual(['ANDROID', 'IOS']);
    expect(STORE_OF).toEqual({ ANDROID: 'GOOGLE_PLAY', IOS: 'APP_STORE' });
  });
});

describe('loadCoverage', () => {
  const sort = jest.fn();
  const select = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    m(readPlayInsightsConfig).mockResolvedValue({ config: { packageName: 'com.duncit' }, missing: [], problem: '' });
    m(readAppleInsightsConfig).mockResolvedValue({ config: null, missing: ['APP_STORE_CONNECT_KEY_ID', 'APP_STORE_CONNECT_ISSUER_ID'], problem: '' });
    const playState = { last_success_at: SUCCESS, last_attempt_at: ATTEMPT, last_error: 'quota exceeded', reported_through: '2026-12-02' };
    m(AppInsightStateModel.findOne).mockImplementation(({ store }: { store: string }) => lean(store === 'GOOGLE_PLAY' ? playState : null));
    m(AppInsightDayModel.findOne).mockImplementation(({ store }: { store: string }) => {
      sort.mockReturnValue({ select });
      select.mockReturnValue(lean(store === 'GOOGLE_PLAY' ? { day: '2025-03-10' } : null));
      return { sort };
    });
    m(statusOf).mockImplementation((configured: boolean) => (configured ? 'ERROR' : 'DISCONNECTED'));
    m(reportedThroughOf).mockImplementation((store: string) => (store === 'GOOGLE_PLAY' ? '2026-12-02' : null));
  });

  it('reads both stores, Android first, with their credentials, state, history and report zone', async () => {
    const [android, ios] = await loadCoverage();

    expect(android).toEqual({
      platform: 'ANDROID',
      store: 'GOOGLE_PLAY',
      configured: true,
      status: 'ERROR',
      firstDay: '2025-03-10',
      reportedThrough: '2026-12-02',
      zone: 'America/Los_Angeles',
      lastSuccessAt: SUCCESS,
      lastAttemptAt: ATTEMPT,
      lastError: 'quota exceeded',
      missing: [],
    });
    expect(ios).toEqual({
      platform: 'IOS',
      store: 'APP_STORE',
      configured: false,
      status: 'DISCONNECTED',
      firstDay: null,
      reportedThrough: null,
      zone: 'UTC',
      lastSuccessAt: null,
      lastAttemptAt: null,
      lastError: '',
      missing: ['APP_STORE_CONNECT_KEY_ID', 'APP_STORE_CONNECT_ISSUER_ID'],
    });
  });

  it('asks for each store state and the oldest TOTAL day, and derives status from the stored state', async () => {
    await loadCoverage();

    expect(m(AppInsightStateModel.findOne).mock.calls).toEqual([[{ store: 'GOOGLE_PLAY' }], [{ store: 'APP_STORE' }]]);
    expect(m(AppInsightDayModel.findOne).mock.calls).toEqual([
      [{ store: 'GOOGLE_PLAY', dimension: 'TOTAL' }],
      [{ store: 'APP_STORE', dimension: 'TOTAL' }],
    ]);
    expect(sort).toHaveBeenCalledWith({ day: 1 });
    expect(select).toHaveBeenCalledWith('day');
    expect(m(statusOf).mock.calls[0][0]).toBe(true);
    expect(m(statusOf).mock.calls[0][1]).toEqual(expect.objectContaining({ last_error: 'quota exceeded' }));
    expect(m(statusOf).mock.calls[1]).toEqual([false, null]);
    expect(m(reportedThroughOf).mock.calls[1]).toEqual(['APP_STORE', null]);
  });

  it('keeps an absent last error and dates from a stored state that lacks them', async () => {
    m(AppInsightStateModel.findOne).mockImplementation(() => lean({ reported_through: '2026-12-01' }));
    const [android] = await loadCoverage();
    expect(android.lastSuccessAt).toBeNull();
    expect(android.lastAttemptAt).toBeNull();
    expect(android.lastError).toBe('');
  });
});

describe('rangeState', () => {
  const range = { from: '2026-11-25', to: '2026-12-01' };

  it('is NOT_CONFIGURED without credentials, whatever has been published', () => {
    expect(rangeState(coverage({ configured: false }), range)).toEqual({
      state: 'NOT_CONFIGURED',
      covered: null,
      daysRequested: 7,
      daysReported: 0,
    });
  });

  it('is NOT_YET_REPORTED when nothing is published, or the range starts after the newest published day', () => {
    expect(rangeState(coverage({ reportedThrough: null }), range).state).toBe('NOT_YET_REPORTED');
    expect(rangeState(coverage({ reportedThrough: '2026-11-24' }), range)).toEqual({
      state: 'NOT_YET_REPORTED',
      covered: null,
      daysRequested: 7,
      daysReported: 0,
    });
  });

  it('is INTEGRATION_ERROR instead when the last sync failed', () => {
    expect(rangeState(coverage({ status: 'ERROR', reportedThrough: null }), range).state).toBe('INTEGRATION_ERROR');
    expect(rangeState(coverage({ status: 'ERROR', reportedThrough: '2026-11-24' }), range).state).toBe('INTEGRATION_ERROR');
  });

  it('is NO_HISTORY when the range ends before the first stored day, or nothing is stored', () => {
    expect(rangeState(coverage({ firstDay: '2026-12-02', reportedThrough: '2026-12-03' }), range)).toEqual({
      state: 'NO_HISTORY',
      covered: null,
      daysRequested: 7,
      daysReported: 0,
    });
    expect(rangeState(coverage({ firstDay: null }), range).state).toBe('NO_HISTORY');
  });

  it('is REPORTED when every day is published, up to and including the newest published day', () => {
    expect(rangeState(coverage(), range)).toEqual({ state: 'REPORTED', covered: range, daysRequested: 7, daysReported: 7 });
    expect(rangeState(coverage({ reportedThrough: '2026-12-01' }), range).state).toBe('REPORTED');
    const firstDay = { from: '2026-01-01', to: '2026-01-01' };
    expect(rangeState(coverage(), firstDay)).toEqual({ state: 'REPORTED', covered: firstDay, daysRequested: 1, daysReported: 1 });
  });

  it('is PARTIAL when the range runs past the newest published day, covering only the published part', () => {
    expect(rangeState(coverage({ reportedThrough: '2026-11-28' }), range)).toEqual({
      state: 'PARTIAL',
      covered: { from: '2026-11-25', to: '2026-11-28' },
      daysRequested: 7,
      daysReported: 4,
    });
  });

  it('is PARTIAL when the range starts before the history does', () => {
    expect(rangeState(coverage({ firstDay: '2026-11-30' }), range)).toEqual({
      state: 'PARTIAL',
      covered: { from: '2026-11-30', to: '2026-12-01' },
      daysRequested: 7,
      daysReported: 2,
    });
  });

  it('reports a single published day when the range starts on the newest published day', () => {
    expect(rangeState(coverage({ reportedThrough: '2026-11-25' }), range)).toEqual({
      state: 'PARTIAL',
      covered: { from: '2026-11-25', to: '2026-11-25' },
      daysRequested: 7,
      daysReported: 1,
    });
  });
});
