/**
 * App Downloads › day by day: a page of days, newest first, each with every
 * asked store's figure for that one day and Duncit's own figures. Paging is
 * refused outright when it is not a whole page from 1 and a size of 1-100.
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

import { GraphQLError } from 'graphql';
import { loadCoverage, type DownloadPlatform, type StoreCoverage } from '../../appDownloads/appDownloads.coverage';
import { loadStoreDays } from '../../appDownloads/appDownloads.store';
import { emptyObserved, observedFigures, type ObservedFigures } from '../../appDownloads/appDownloads.observed';
import { downloadDays, MAX_PAGE_SIZE, paging } from '../../appDownloads/appDownloads.daily';

const RANGE = { from: '2026-11-01', to: '2026-11-05' };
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

/** The GraphQLError a call throws; fails the test when it does not throw one. */
function refusal(run: () => unknown): GraphQLError {
  try {
    run();
  } catch (err) {
    if (err instanceof GraphQLError) return err;
    throw err;
  }
  throw new Error('expected a GraphQLError');
}

beforeEach(() => {
  jest.clearAllMocks();
  // Android has published through 2026-11-04; Apple's last sync failed before it published anything.
  jest.mocked(loadCoverage).mockResolvedValue([
    cov('ANDROID', { reportedThrough: '2026-11-04' }),
    cov('IOS', { status: 'ERROR', firstDay: null, reportedThrough: null }),
  ]);
  jest.mocked(loadStoreDays).mockResolvedValue(
    new Map([['ANDROID', [{ day: '2026-11-04', key: '', counts: { downloads: 3, first_time: 2, redownloads: null } }]]])
  );
  jest.mocked(observedFigures).mockResolvedValue(new Map());
});

describe('paging', () => {
  it('defaults to the first page of 31 days', () => {
    expect(paging()).toEqual({ page: 1, page_size: 31 });
    expect(paging(null, null)).toEqual({ page: 1, page_size: 31 });
  });

  it('accepts a whole page from 1 and a size up to the 100 maximum', () => {
    expect(MAX_PAGE_SIZE).toBe(100);
    expect(paging(3, 1)).toEqual({ page: 3, page_size: 1 });
    expect(paging(1, 100)).toEqual({ page: 1, page_size: 100 });
  });

  it.each([0, -1, 1.5])('refuses page %p', (page) => {
    expect(refusal(() => paging(page, 10))).toMatchObject({
      message: 'page must be a whole number from 1.',
      extensions: { code: 'BAD_USER_INPUT' },
    });
  });

  it.each([0, 101, 2.5])('refuses page_size %p', (size) => {
    expect(refusal(() => paging(1, size))).toMatchObject({
      message: 'page_size must be a whole number from 1 to 100.',
      extensions: { code: 'BAD_USER_INPUT' },
    });
  });
});

describe('downloadDays', () => {
  it('answers the newest days first, each store figure for its one day, and Duncit figures with zeros for a quiet day', async () => {
    const busy: ObservedFigures = { ...emptyObserved(), first_opens: 4, registrations: 2 };
    jest.mocked(observedFigures).mockResolvedValue(new Map([['2026-11-05', busy]]));

    const result = await downloadDays(RANGE, BOTH, { page: 1, page_size: 2 });

    expect(result).toEqual({
      from: '2026-11-01',
      to: '2026-11-05',
      zone: 'Asia/Kolkata',
      total: 5,
      page: 1,
      page_size: 2,
      rows: [
        {
          day: '2026-11-05',
          stores: [
            {
              platform: 'ANDROID',
              store: 'GOOGLE_PLAY',
              state: 'NOT_YET_REPORTED',
              days_requested: 1,
              days_reported: 0,
              from: null,
              to: null,
              report_zone: 'America/Los_Angeles',
              downloads: null,
              first_time: null,
              redownloads: null,
            },
            expect.objectContaining({ platform: 'IOS', state: 'INTEGRATION_ERROR', downloads: null }),
          ],
          observed: busy,
        },
        {
          day: '2026-11-04',
          stores: [
            {
              platform: 'ANDROID',
              store: 'GOOGLE_PLAY',
              state: 'REPORTED',
              days_requested: 1,
              days_reported: 1,
              from: '2026-11-04',
              to: '2026-11-04',
              report_zone: 'America/Los_Angeles',
              downloads: 3,
              first_time: 2,
              redownloads: null,
            },
            expect.objectContaining({ platform: 'IOS', state: 'INTEGRATION_ERROR', downloads: null }),
          ],
          observed: emptyObserved(),
        },
      ],
    });
  });

  it('reads only the days of the page, per day for Duncit figures', async () => {
    await downloadDays(RANGE, BOTH, { page: 1, page_size: 2 });

    const span = { from: '2026-11-04', to: '2026-11-05' };
    expect(loadStoreDays).toHaveBeenCalledWith(BOTH, span);
    expect(observedFigures).toHaveBeenCalledWith(span, BOTH, 'Asia/Kolkata', true);
  });

  it('gives a short last page', async () => {
    const result = await downloadDays(RANGE, BOTH, { page: 3, page_size: 2 });

    expect(result.total).toBe(5);
    expect(result.rows).toEqual([expect.objectContaining({ day: '2026-11-01' })]);
    expect(loadStoreDays).toHaveBeenCalledWith(BOTH, { from: '2026-11-01', to: '2026-11-01' });
  });

  it('answers an empty page past the end without reading anything', async () => {
    const result = await downloadDays(RANGE, BOTH, { page: 4, page_size: 2 });

    expect(result).toEqual({ from: '2026-11-01', to: '2026-11-05', zone: 'Asia/Kolkata', total: 5, page: 4, page_size: 2, rows: [] });
    expect(loadCoverage).not.toHaveBeenCalled();
    expect(loadStoreDays).not.toHaveBeenCalled();
    expect(observedFigures).not.toHaveBeenCalled();
  });

  it('lists only the asked platform store, and a store without rows on a published day as a real 0', async () => {
    jest.mocked(loadCoverage).mockResolvedValue([cov('ANDROID'), cov('IOS')]);

    const result = await downloadDays({ from: '2026-11-02', to: '2026-11-02' }, ['IOS'], { page: 1, page_size: 31 });

    expect(result.rows).toHaveLength(1);
    expect(result.rows[0]?.stores).toEqual([
      expect.objectContaining({ platform: 'IOS', state: 'REPORTED', downloads: 0, first_time: 0, redownloads: 0 }),
    ]);
    expect(loadStoreDays).toHaveBeenCalledWith(['IOS'], { from: '2026-11-02', to: '2026-11-02' });
  });
});
