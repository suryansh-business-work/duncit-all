/**
 * App Downloads › integration health: one word per store (OK, STALE, FAILING,
 * WAITING, NOT_CONFIGURED), how old its newest published day is, when the
 * schedule tries it next, Duncit's own first-open tracking, and the sync log.
 */
jest.mock('@utils/app-time', () => ({ getAppTimeZone: () => 'Asia/Kolkata' }));
jest.mock('@observability/log', () => ({ logs: { server: { info: jest.fn(), warn: jest.fn(), error: jest.fn() } } }));
jest.mock('../../appSession.model', () => ({ AppSessionModel: { findOne: jest.fn() } }));
jest.mock('../../appDownloads/appInstall.model', () => ({
  OBSERVED_PLATFORMS: ['ios', 'android'],
  AppInstallModel: { estimatedDocumentCount: jest.fn(), findOne: jest.fn() },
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

import { AppSessionModel } from '../../appSession.model';
import { AppInstallModel } from '../../appDownloads/appInstall.model';
import { AppInsightSyncLogModel } from '../../appInsights/appInsights.model';
import { appInsightsStatus } from '../../appInsights/appInsights.status';
import { RETRY_AFTER_FAILURE_MS, SYNC_INTERVAL_MS } from '../../appInsights/appInsights.sync';
import { loadCoverage, type DownloadPlatform, type StoreCoverage } from '../../appDownloads/appDownloads.coverage';
import {
  dataAgeDays,
  downloadSyncLogs,
  healthOf,
  integrationStatus,
  nextSyncAt,
  STALE_AFTER_DAYS,
} from '../../appDownloads/appDownloads.health';

const m = (fn: unknown) => fn as jest.Mock;
const NOW = new Date('2026-12-05T10:00:00.000Z');
const HOUR = 3_600_000;
const ago = (ms: number) => new Date(NOW.getTime() - ms);
const later = (ms: number) => new Date(NOW.getTime() + ms).toISOString();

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

interface ReadChain {
  sort: jest.Mock;
  select: jest.Mock;
  lean: jest.Mock;
}
/** findOne().sort().select().lean() resolving to `value`. */
const readChain = (value: unknown): ReadChain => {
  const chain: ReadChain = { sort: jest.fn(), select: jest.fn(), lean: jest.fn().mockResolvedValue(value) };
  chain.sort.mockReturnValue(chain);
  chain.select.mockReturnValue(chain);
  return chain;
};

interface PageChain {
  sort: jest.Mock;
  skip: jest.Mock;
  limit: jest.Mock;
  lean: jest.Mock;
}
/** find().sort().skip().limit().lean() resolving to `value`. */
const pageChain = (value: unknown): PageChain => {
  const chain: PageChain = { sort: jest.fn(), skip: jest.fn(), limit: jest.fn(), lean: jest.fn().mockResolvedValue(value) };
  chain.sort.mockReturnValue(chain);
  chain.skip.mockReturnValue(chain);
  chain.limit.mockReturnValue(chain);
  return chain;
};

beforeEach(() => {
  jest.clearAllMocks();
});

afterEach(() => {
  jest.useRealTimers();
});

describe('dataAgeDays', () => {
  it('is null before the store has published any day', () => {
    expect(dataAgeDays({ reportedThrough: null, zone: 'UTC' }, NOW)).toBeNull();
  });

  it('counts whole days from the newest published day to today in the store zone', () => {
    expect(dataAgeDays({ reportedThrough: '2026-12-01', zone: 'UTC' }, NOW)).toBe(4);
    expect(dataAgeDays({ reportedThrough: '2026-12-05', zone: 'UTC' }, NOW)).toBe(0);
    // 03:00 UTC on the 5th is still the 4th in California.
    const early = new Date('2026-12-05T03:00:00.000Z');
    expect(dataAgeDays({ reportedThrough: '2026-12-01', zone: 'America/Los_Angeles' }, early)).toBe(3);
    expect(dataAgeDays({ reportedThrough: '2026-12-01', zone: 'UTC' }, early)).toBe(4);
  });

  it('never goes below 0 for a day ahead of today', () => {
    expect(dataAgeDays({ reportedThrough: '2026-12-07', zone: 'UTC' }, NOW)).toBe(0);
  });

  it('reads the clock when no time is given', () => {
    jest.useFakeTimers({ now: NOW });
    expect(dataAgeDays({ reportedThrough: '2026-12-02', zone: 'UTC' })).toBe(3);
  });
});

describe('healthOf', () => {
  it('is NOT_CONFIGURED without credentials, even after a failure', () => {
    expect(healthOf(cov('ANDROID', { configured: false, status: 'ERROR' }), NOW)).toBe('NOT_CONFIGURED');
  });

  it('is FAILING when the last sync failed, whatever has been published', () => {
    expect(healthOf(cov('IOS', { status: 'ERROR', reportedThrough: '2026-12-05' }), NOW)).toBe('FAILING');
  });

  it('is WAITING while a configured store has published nothing', () => {
    expect(healthOf(cov('IOS', { reportedThrough: null }), NOW)).toBe('WAITING');
  });

  it('lets Google Play lag 4 days and the App Store 5 before calling it STALE', () => {
    expect(STALE_AFTER_DAYS).toEqual({ GOOGLE_PLAY: 4, APP_STORE: 5 });
    expect(healthOf(cov('ANDROID', { reportedThrough: '2026-12-01' }), NOW)).toBe('OK');
    expect(healthOf(cov('ANDROID', { reportedThrough: '2026-11-30' }), NOW)).toBe('STALE');
    expect(healthOf(cov('IOS', { reportedThrough: '2026-11-30' }), NOW)).toBe('OK');
    expect(healthOf(cov('IOS', { reportedThrough: '2026-11-29' }), NOW)).toBe('STALE');
  });

  it('reads the clock when no time is given', () => {
    jest.useFakeTimers({ now: NOW });
    expect(healthOf(cov('ANDROID', { reportedThrough: '2026-11-30' }))).toBe('STALE');
  });
});

describe('nextSyncAt', () => {
  it('is null for a store that is not configured', () => {
    expect(nextSyncAt(cov('ANDROID', { configured: false }), NOW)).toBeNull();
  });

  it('is now for a configured store never synced', () => {
    expect(nextSyncAt(cov('ANDROID'), NOW)).toBe(NOW.toISOString());
  });

  it('is one sync interval after the last success, or now once that has passed', () => {
    expect(nextSyncAt(cov('ANDROID', { lastSuccessAt: ago(HOUR) }), NOW)).toBe(later(SYNC_INTERVAL_MS - HOUR));
    expect(nextSyncAt(cov('ANDROID', { lastSuccessAt: ago(SYNC_INTERVAL_MS + HOUR) }), NOW)).toBe(NOW.toISOString());
  });

  it('after a failure, is the retry wait after the last attempt, not the last success', () => {
    const failed = cov('IOS', { status: 'ERROR', lastAttemptAt: ago(10 * 60_000), lastSuccessAt: ago(HOUR) });
    expect(nextSyncAt(failed, NOW)).toBe(later(RETRY_AFTER_FAILURE_MS - 10 * 60_000));
    expect(nextSyncAt(cov('IOS', { status: 'ERROR', lastAttemptAt: null, lastSuccessAt: ago(HOUR) }), NOW)).toBe(NOW.toISOString());
  });

  it('reads the clock when no time is given', () => {
    jest.useFakeTimers({ now: NOW });
    expect(nextSyncAt(cov('ANDROID'))).toBe(NOW.toISOString());
  });
});

describe('integrationStatus', () => {
  const lastOpen = new Date('2026-12-05T08:00:00.000Z');
  const lastSession = new Date('2026-12-05T09:30:00.000Z');

  beforeEach(() => {
    jest.mocked(loadCoverage).mockResolvedValue([
      cov('ANDROID', { lastSuccessAt: ago(HOUR), lastAttemptAt: ago(HOUR) }),
      cov('IOS', {
        status: 'ERROR',
        firstDay: null,
        reportedThrough: null,
        lastAttemptAt: ago(10 * 60_000),
        lastError: 'Apple refused the key',
        missing: [],
      }),
    ]);
    m(appInsightsStatus).mockResolvedValue([{ store: 'GOOGLE_PLAY', setup_url: 'https://tech.example.test/env/play' }]);
    m(AppInstallModel.estimatedDocumentCount).mockResolvedValue(42);
  });

  it('describes each store and Duncit own tracking for the caller environment', async () => {
    const installChain = readChain({ first_seen_at: lastOpen });
    const sessionChain = readChain(null);
    m(AppInstallModel.findOne).mockReturnValue(installChain);
    m(AppSessionModel.findOne).mockReturnValue(sessionChain);

    const result = await integrationStatus('STAGING', NOW);

    expect(appInsightsStatus).toHaveBeenCalledWith('STAGING');
    expect(result).toEqual({
      checked_at: NOW.toISOString(),
      stores: [
        {
          platform: 'ANDROID',
          store: 'GOOGLE_PLAY',
          configured: true,
          missing: [],
          status: 'CONNECTED',
          health: 'OK',
          last_success_at: ago(HOUR).toISOString(),
          last_attempt_at: ago(HOUR).toISOString(),
          last_error: null,
          first_day: '2026-01-01',
          reported_through: '2026-12-03',
          report_zone: 'America/Los_Angeles',
          data_age_days: 2,
          next_sync_at: later(SYNC_INTERVAL_MS - HOUR),
          setup_url: 'https://tech.example.test/env/play',
        },
        {
          platform: 'IOS',
          store: 'APP_STORE',
          configured: true,
          missing: [],
          status: 'ERROR',
          health: 'FAILING',
          last_success_at: null,
          last_attempt_at: ago(10 * 60_000).toISOString(),
          last_error: 'Apple refused the key',
          first_day: null,
          reported_through: null,
          report_zone: 'UTC',
          data_age_days: null,
          next_sync_at: later(RETRY_AFTER_FAILURE_MS - 10 * 60_000),
          setup_url: null,
        },
      ],
      observed: { installs_tracked: 42, last_first_open_at: lastOpen.toISOString(), last_app_session_at: null },
    });
    expect(installChain.sort).toHaveBeenCalledWith({ first_seen_at: -1 });
    expect(installChain.select).toHaveBeenCalledWith('first_seen_at');
    expect(AppSessionModel.findOne).toHaveBeenCalledWith({ platform: { $in: ['ios', 'android'] } });
    expect(sessionChain.sort).toHaveBeenCalledWith({ started_at: -1 });
    expect(sessionChain.select).toHaveBeenCalledWith('started_at');
  });

  it('reports no first open before any install is known, the last app session, and reads the clock by default', async () => {
    jest.useFakeTimers({ now: NOW });
    m(AppInstallModel.findOne).mockReturnValue(readChain(null));
    m(AppSessionModel.findOne).mockReturnValue(readChain({ started_at: lastSession }));

    const result = await integrationStatus('PRODUCTION');

    expect(result.checked_at).toBe(NOW.toISOString());
    expect(result.observed).toEqual({ installs_tracked: 42, last_first_open_at: null, last_app_session_at: lastSession.toISOString() });
    expect(appInsightsStatus).toHaveBeenCalledWith('PRODUCTION');
  });

  it('names the missing credentials of a store never set up, with no times and no next sync', async () => {
    jest.mocked(loadCoverage).mockResolvedValue([
      cov('ANDROID', { configured: false, status: 'DISCONNECTED', firstDay: null, reportedThrough: null, missing: ['service_account'] }),
    ]);
    m(AppInstallModel.findOne).mockReturnValue(readChain(null));
    m(AppSessionModel.findOne).mockReturnValue(readChain(null));

    const result = await integrationStatus('STAGING', NOW);

    expect(result.stores).toEqual([
      expect.objectContaining({
        platform: 'ANDROID',
        configured: false,
        missing: ['service_account'],
        status: 'DISCONNECTED',
        health: 'NOT_CONFIGURED',
        last_success_at: null,
        last_attempt_at: null,
        last_error: null,
        data_age_days: null,
        next_sync_at: null,
        setup_url: 'https://tech.example.test/env/play',
      }),
    ]);
    expect(result.observed).toEqual({ installs_tracked: 42, last_first_open_at: null, last_app_session_at: null });
  });
});

describe('downloadSyncLogs', () => {
  const failed = {
    _id: 'log-1',
    store: 'APP_STORE',
    trigger: 'MANUAL',
    outcome: 'FAILED',
    by: 'staff-1',
    started_at: new Date('2026-12-05T09:00:00.000Z'),
    finished_at: new Date('2026-12-05T09:00:30.000Z'),
    sources_read: 2,
    sources_skipped: 1,
    rows_written: 0,
    api_calls: 3,
    retries: 1,
    message: 'Apple refused the key',
  };
  const running = { ...failed, _id: 'log-2', outcome: 'RUNNING', finished_at: null, message: '' };

  it('pages every log, newest first, as rows', async () => {
    const chain = pageChain([failed, running]);
    m(AppInsightSyncLogModel.find).mockReturnValue(chain);
    m(AppInsightSyncLogModel.countDocuments).mockResolvedValue(12);

    const result = await downloadSyncLogs({}, { page: 2, page_size: 10 });

    expect(AppInsightSyncLogModel.countDocuments).toHaveBeenCalledWith({});
    expect(AppInsightSyncLogModel.find).toHaveBeenCalledWith({});
    expect(chain.sort).toHaveBeenCalledWith({ started_at: -1 });
    expect(chain.skip).toHaveBeenCalledWith(10);
    expect(chain.limit).toHaveBeenCalledWith(10);
    expect(result).toEqual({
      total: 12,
      page: 2,
      page_size: 10,
      rows: [
        {
          id: 'log-1',
          store: 'APP_STORE',
          trigger: 'MANUAL',
          outcome: 'FAILED',
          started_at: '2026-12-05T09:00:00.000Z',
          finished_at: '2026-12-05T09:00:30.000Z',
          duration_ms: 30_000,
          sources_read: 2,
          sources_skipped: 1,
          rows_written: 0,
          api_calls: 3,
          retries: 1,
          message: 'Apple refused the key',
        },
        expect.objectContaining({ id: 'log-2', outcome: 'RUNNING', finished_at: null, duration_ms: null }),
      ],
    });
  });

  it('narrows by store and outcome, and leaves out a filter that is null', async () => {
    m(AppInsightSyncLogModel.find).mockReturnValue(pageChain([]));
    m(AppInsightSyncLogModel.countDocuments).mockResolvedValue(0);

    await downloadSyncLogs({ store: 'GOOGLE_PLAY', outcome: 'FAILED' }, { page: 1, page_size: 31 });
    expect(AppInsightSyncLogModel.find).toHaveBeenLastCalledWith({ store: 'GOOGLE_PLAY', outcome: 'FAILED' });
    expect(AppInsightSyncLogModel.countDocuments).toHaveBeenLastCalledWith({ store: 'GOOGLE_PLAY', outcome: 'FAILED' });

    const empty = await downloadSyncLogs({ store: null, outcome: 'SUCCESS' }, { page: 1, page_size: 31 });
    expect(AppInsightSyncLogModel.find).toHaveBeenLastCalledWith({ outcome: 'SUCCESS' });
    expect(empty).toEqual({ total: 0, page: 1, page_size: 31, rows: [] });
  });
});
