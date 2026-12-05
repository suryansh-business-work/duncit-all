/**
 * App Downloads › conversion: plain ratios with their parts. Download →
 * registration is given only when every asked store has published every day;
 * the other two come from Duncit's own counts.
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
import { loadStoreDays, type StoreFigure } from '../../appDownloads/appDownloads.store';
import { emptyObserved, observedFigures, OBSERVED_TOTAL, type ObservedFigures } from '../../appDownloads/appDownloads.observed';
import { downloadConversion, ratio, reportedFirstTime } from '../../appDownloads/appDownloads.conversion';

const m = (fn: unknown) => fn as jest.Mock;
const RANGE = { from: '2026-11-01', to: '2026-11-03' };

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

const row = (day: string, downloads: number, firstTime: number, redownloads: number | null) => ({
  day,
  key: '',
  counts: { downloads, first_time: firstTime, redownloads },
});

const figure = (over: Partial<StoreFigure> = {}): StoreFigure => ({
  platform: 'ANDROID',
  store: 'GOOGLE_PLAY',
  downloads: 10,
  first_time: 4,
  redownloads: null,
  state: 'REPORTED',
  days_requested: 3,
  days_reported: 3,
  from: '2026-11-01',
  to: '2026-11-03',
  report_zone: 'America/Los_Angeles',
  ...over,
});

const seen = (over: Partial<ObservedFigures> = {}): Map<string, ObservedFigures> =>
  new Map([[OBSERVED_TOTAL, { ...emptyObserved(), ...over }]]);

beforeEach(() => {
  jest.clearAllMocks();
  m(AppInstallModel.countDocuments).mockResolvedValue(0);
  jest.mocked(loadStoreDays).mockResolvedValue(new Map());
  jest.mocked(observedFigures).mockResolvedValue(new Map());
});

describe('ratio', () => {
  it('is the part as a percentage of the whole, to one decimal', () => {
    expect(ratio(1, 3)).toBe(33.3);
    expect(ratio(2, 3)).toBe(66.7);
    expect(ratio(5, 4)).toBe(125);
    expect(ratio(0, 10)).toBe(0);
  });

  it('is null when there is no whole to divide by', () => {
    expect(ratio(5, 0)).toBeNull();
    expect(ratio(5, null)).toBeNull();
    expect(ratio(5, -2)).toBeNull();
  });
});

describe('reportedFirstTime', () => {
  it('adds first-time downloads only when every figure is fully reported', () => {
    expect(reportedFirstTime([figure({ first_time: 4 }), figure({ platform: 'IOS', first_time: 6 })])).toBe(10);
  });

  it('counts a reported figure without a first-time number as 0', () => {
    expect(reportedFirstTime([figure({ first_time: null }), figure({ first_time: 3 })])).toBe(3);
  });

  it('is null for no figures or for any figure that is not fully reported', () => {
    expect(reportedFirstTime([])).toBeNull();
    expect(reportedFirstTime([figure(), figure({ state: 'PARTIAL' })])).toBeNull();
    expect(reportedFirstTime([figure({ state: 'NOT_CONFIGURED', first_time: null })])).toBeNull();
  });
});

describe('downloadConversion', () => {
  it('gives every ratio with its parts when both stores have published the whole range', async () => {
    jest.mocked(loadCoverage).mockResolvedValue([cov('ANDROID'), cov('IOS')]);
    jest.mocked(loadStoreDays).mockResolvedValue(
      new Map([
        ['ANDROID', [row('2026-11-01', 10, 8, null)]],
        ['IOS', [row('2026-11-02', 6, 4, 2)]],
      ])
    );
    jest.mocked(observedFigures).mockResolvedValue(
      seen({ registrations_app: 6, registrations: 9, first_opens: 20, phone_verified: 3, registrations_android: 4, registrations_ios: 2 })
    );
    m(AppInstallModel.countDocuments).mockResolvedValue(5);

    const result = await downloadConversion(RANGE, ['ANDROID', 'IOS']);

    expect(result).toEqual({
      from: '2026-11-01',
      to: '2026-11-03',
      zone: 'Asia/Kolkata',
      stores: [
        expect.objectContaining({ platform: 'ANDROID', state: 'REPORTED', first_time: 8 }),
        expect.objectContaining({ platform: 'IOS', state: 'REPORTED', first_time: 4 }),
      ],
      store_first_time: 12,
      app_registrations: 6,
      registrations: 9,
      first_opens: 20,
      signed_in_installs: 5,
      phone_verified: 3,
      download_to_registration_pct: 50,
      first_open_to_sign_in_pct: 25,
      registration_to_phone_verified_pct: 33.3,
    });
  });

  it('counts signed-in installs first seen inside the admin days of the range, for the asked platforms', async () => {
    jest.mocked(loadCoverage).mockResolvedValue([cov('ANDROID'), cov('IOS')]);

    await downloadConversion(RANGE, ['ANDROID', 'IOS']);

    expect(AppInstallModel.countDocuments).toHaveBeenCalledWith({
      first_seen_at: { $gte: new Date('2026-10-31T18:30:00.000Z'), $lt: new Date('2026-11-03T18:30:00.000Z') },
      platform: { $in: ['android', 'ios'] },
      user_id: { $ne: null },
    });
    expect(loadStoreDays).toHaveBeenCalledWith(['ANDROID', 'IOS'], RANGE);
    expect(observedFigures).toHaveBeenCalledWith(RANGE, ['ANDROID', 'IOS'], 'Asia/Kolkata');
  });

  it('gives no download ratio while the asked store is only partly published, and uses that platform registrations', async () => {
    jest.mocked(loadCoverage).mockResolvedValue([cov('ANDROID'), cov('IOS', { reportedThrough: '2026-11-02' })]);
    jest.mocked(observedFigures).mockResolvedValue(seen({ registrations_app: 9, registrations_ios: 2, registrations_android: 4 }));

    const result = await downloadConversion(RANGE, ['IOS']);

    expect(result.stores).toEqual([
      expect.objectContaining({ platform: 'IOS', state: 'PARTIAL', days_reported: 2, first_time: 0 }),
    ]);
    expect(result.store_first_time).toBeNull();
    expect(result.app_registrations).toBe(2);
    expect(result.download_to_registration_pct).toBeNull();
    expect(AppInstallModel.countDocuments).toHaveBeenCalledWith(expect.objectContaining({ platform: { $in: ['ios'] } }));
  });

  it('uses Android registrations for Android alone, and every ratio is null when nothing was observed', async () => {
    jest.mocked(loadCoverage).mockResolvedValue([cov('ANDROID'), cov('IOS')]);
    jest.mocked(loadStoreDays).mockResolvedValue(new Map([['ANDROID', [row('2026-11-01', 3, 0, null)]]]));

    const result = await downloadConversion(RANGE, ['ANDROID']);

    expect(result.stores).toHaveLength(1);
    expect(result.store_first_time).toBe(0);
    expect(result.app_registrations).toBe(0);
    expect(result.registrations).toBe(0);
    expect(result.first_opens).toBe(0);
    expect(result.download_to_registration_pct).toBeNull();
    expect(result.first_open_to_sign_in_pct).toBeNull();
    expect(result.registration_to_phone_verified_pct).toBeNull();
  });

  it('picks the Android registrations, not the app-wide count, when only Android is asked', async () => {
    jest.mocked(loadCoverage).mockResolvedValue([cov('ANDROID'), cov('IOS')]);
    jest.mocked(loadStoreDays).mockResolvedValue(new Map([['ANDROID', [row('2026-11-01', 10, 8, null)]]]));
    jest.mocked(observedFigures).mockResolvedValue(seen({ registrations_app: 9, registrations_android: 4, registrations_ios: 7 }));

    const result = await downloadConversion(RANGE, ['ANDROID']);

    expect(result.app_registrations).toBe(4);
    expect(result.download_to_registration_pct).toBe(50);
  });
});
