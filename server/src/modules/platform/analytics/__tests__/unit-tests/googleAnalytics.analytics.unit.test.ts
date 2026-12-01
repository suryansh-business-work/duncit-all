/**
 * Analytics > Google Analytics > Insights: what is asked of Google for each
 * period, and what its rows become. Google is mocked; every number asserted is
 * worked out by hand from the rows below.
 */
jest.mock('@utils/app-time', () => ({ getAppTimeZone: () => 'Asia/Kolkata' }));
jest.mock('@modules/platform/googleAnalytics/googleAnalytics.source', () => ({
  gaPropertyOf: jest.fn(),
  gaReports: jest.fn(),
  gaActiveNow: jest.fn(),
}));
jest.mock('../../appInsights/appInsights.model', () => ({ AppInsightDayModel: {} }));

import { gaActiveNow, gaPropertyOf, gaReports } from '@modules/platform/googleAnalytics/googleAnalytics.source';
import { googleAnalyticsAnalytics } from '../../entity/googleAnalytics.analytics';
import { resolvePeriod } from '../../entity/window';

const NOW = new Date('2026-05-07T18:30:00Z');
const row = (keys: string[], values: number[]) => ({ keys, values });

// activeUsers, newUsers, sessions, views, views/session, avg seconds, engagement, bounce, events, key events
const TOTALS = [
  row(['current'], [120, 45, 160, 480, 3, 84.26, 0.6123, 0.3877, 2100, 9]),
  row(['previous'], [100, 50, 150, 300, 2, 60, 0.5, 0.5, 1800, 0]),
];
const PAGES = [row(['/'], [300, 100, 1500]), row(['/pods'], [20, 0, 0])];
/** In the order the page splits its numbers: channels, sources, countries, cities, devices, browsers, visitors. */
const SPLITS = [
  [row(['Organic Search'], [90]), row(['Direct'], [70])],
  [row(['google / organic'], [90])],
  [row(['IN'], [100]), row(['(not set)'], [3]), row([''], [2])],
  [row(['Lucknow'], [60])],
  [row(['mobile'], [80]), row(['smart tv'], [1])],
  [row(['Chrome'], [110])],
  [row(['new'], [45]), row(['returning'], [75])],
];
const rowsWith = (trends: ReturnType<typeof row>[], totals = TOTALS) => [totals, trends, PAGES, ...SPLITS];

beforeEach(() => {
  (gaPropertyOf as jest.Mock).mockResolvedValue({ token: 'tok', property: 'properties/42' });
  (gaActiveNow as jest.Mock).mockResolvedValue(6);
});

const load = async (period: Parameters<typeof resolvePeriod>[0], trends: ReturnType<typeof row>[] = [], totals = TOTALS) => {
  (gaReports as jest.Mock).mockResolvedValue(rowsWith(trends, totals));
  return googleAnalyticsAnalytics(resolvePeriod(period, NOW));
};
const asked = () => (gaReports as jest.Mock).mock.calls[0][1];

describe('the website', () => {
  it('is the one asked for, and duncit.com when none is', async () => {
    await load({ days: 7, site: 'ECOMM' });
    expect(gaPropertyOf).toHaveBeenLastCalledWith('ECOMM');
    await load({ days: 7 });
    expect(gaPropertyOf).toHaveBeenLastCalledWith('MAIN');
  });

  it('passes on what is left to set up instead of showing zeros', async () => {
    (gaPropertyOf as jest.Mock).mockRejectedValue(new Error('Google Analytics is not connected.'));
    await expect(load({ days: 7 })).rejects.toThrow('not connected');
    expect(gaReports).not.toHaveBeenCalled();
  });
});

describe('what is asked of Google', () => {
  it('compares the period with the one before it, in the admin’s calendar days', async () => {
    await load({ days: 7 });
    expect(asked()[0]).toMatchObject({
      ranges: [
        { name: 'current', from: '2026-05-01', to: '2026-05-07' },
        { name: 'previous', from: '2026-04-24', to: '2026-04-30' },
      ],
    });
    expect(asked()[0].metrics).toHaveLength(10);
  });

  it.each([
    [7, 'date'],
    [90, 'isoYearIsoWeek'],
    [365, 'yearMonth'],
  ])('groups %i days by Google’s own %s, so a person counts once in it', async (days, dimension) => {
    await load({ days });
    expect(asked()[1].dimensions).toEqual([dimension]);
  });

  it('ranks the pages and every split, ten of each', async () => {
    await load({ days: 7 });
    expect(asked().slice(2).map((report: { dimensions: string[] }) => report.dimensions[0])).toEqual([
      'pagePath', 'sessionDefaultChannelGroup', 'sessionSourceMedium', 'countryId', 'city', 'deviceCategory', 'browser', 'newVsReturning',
    ]);
    for (const report of asked().slice(2)) expect(report).toMatchObject({ limit: 10, orderBy: report.metrics[0] });
  });
});

describe('the tiles', () => {
  const tile = async (key: string, totals = TOTALS) => (await load({ days: 7 }, [], totals)).kpis.find((kpi) => kpi.key === key);

  it('start with who is there now, which has nothing to compare with', async () => {
    expect((await load({ days: 7 })).kpis[0]).toMatchObject({ key: 'ga_active_now', value: 6, previous: null });
  });

  it.each([
    ['ga_users', { value: 120, previous: 100, format: 'COUNT' }],
    ['ga_new_users', { value: 45, previous: 50 }],
    ['ga_sessions', { value: 160, previous: 150 }],
    ['ga_page_views', { value: 480, previous: 300 }],
    ['ga_pages_per_session', { value: 3, previous: 2, format: 'DECIMAL' }],
    // Seconds become milliseconds, shares become percentages.
    ['ga_session_duration', { value: 84260, previous: 60000, format: 'DURATION' }],
    ['ga_engagement_rate', { value: 61.2, previous: 50, format: 'PERCENT', higher_is_better: true }],
    ['ga_bounce_rate', { value: 38.8, previous: 50, format: 'PERCENT', higher_is_better: false }],
    ['ga_events', { value: 2100, previous: 1800 }],
    ['ga_key_events', { value: 9, previous: 0 }],
  ])('read %s in our units', async (key, expected) => {
    expect(await tile(key)).toMatchObject(expected);
  });

  it('compare with nothing when Google has nothing for the period before', async () => {
    expect(await tile('ga_users', [TOTALS[0]])).toMatchObject({ value: 120, previous: null });
  });

  it('read zero for a period with no visits', async () => {
    expect(await tile('ga_users', [])).toMatchObject({ value: 0, previous: null });
  });

  it('open the website’s own property in Google Analytics', async () => {
    expect(await tile('ga_users')).toMatchObject({ link: { href: 'https://analytics.google.com/analytics/web/#/p42/reports/intelligenthome' } });
  });
});

describe('the trends', () => {
  const TREND = [10, 4, 12, 30, 0.5, 45.5];
  const series = (board: Awaited<ReturnType<typeof load>>, key: string) => board.trends.find((trend) => trend.key === key);

  it('lay a day’s numbers on its day, with zeroes for the days Google left out', async () => {
    const board = await load({ days: 7 }, [row(['20260503'], TREND)]);
    const audience = series(board, 'ga_audience');
    const at = audience?.buckets.indexOf('2026-05-03') ?? -1;
    expect(at).toBeGreaterThan(-1);
    expect(audience?.series.map((line) => line.values[at])).toEqual([10, 4]);
    expect(audience?.series[0].values.filter((value) => value !== 0)).toEqual([10]);
    expect(series(board, 'ga_traffic')?.series.map((line) => line.values[at])).toEqual([12, 30]);
    expect(series(board, 'ga_engagement')).toMatchObject({ format: 'PERCENT' });
    expect(series(board, 'ga_engagement')?.series[0].values[at]).toBe(50);
    expect(series(board, 'ga_duration')?.series[0].values[at]).toBe(45500);
  });

  it.each([
    // 4 May 2026 is the Monday of ISO week 19; 1 January 2026 falls in ISO week 1, which starts on 29 December 2025.
    ['a week', { days: 90 }, '202619', '2026-05-04'],
    ['a month', { days: 365 }, '202604', '2026-04-01'],
    ['the week around new year', { from: '2025-12-20', to: '2026-02-10' }, '202601', '2025-12-29'],
  ])('lay %s on the bucket it starts', async (_what, period, googleKey, bucket) => {
    const board = await load(period, [row([googleKey], TREND)]);
    const audience = series(board, 'ga_audience');
    expect(audience?.buckets).toContain(bucket);
    expect(audience?.series[0].values[audience.buckets.indexOf(bucket)]).toBe(10);
  });
});

describe('the splits and the pages', () => {
  it('name what Google names, and leave codes to the console', async () => {
    const { breakdowns } = await load({ days: 7 });
    const slices = (key: string) => breakdowns.find((each) => each.key === key)?.slices;
    expect(slices('ga_channels')).toEqual([
      { key: 'Organic Search', label: 'Organic Search', value: 90 },
      { key: 'Direct', label: 'Direct', value: 70 },
    ]);
    expect(slices('ga_devices')).toEqual([
      { key: 'mobile', label: null, value: 80 },
      { key: 'smart tv', label: null, value: 1 },
    ]);
    expect(slices('ga_visitors')?.map((slice) => slice.key)).toEqual(['new', 'returning']);
    expect(slices('ga_cities')).toEqual([{ key: 'Lucknow', label: 'Lucknow', value: 60 }]);
  });

  it('add up everything Google could not tell as one "not set" slice', async () => {
    const { breakdowns } = await load({ days: 7 });
    expect(breakdowns.find((each) => each.key === 'ga_countries')?.slices).toEqual([
      { key: 'IN', label: null, value: 100 },
      { key: 'none', label: null, value: 5 },
    ]);
  });

  it('give each page its views, its people and the time a person was engaged', async () => {
    const { leaderboard } = await load({ days: 7 });
    expect(leaderboard?.rows).toEqual([
      expect.objectContaining({ id: '/', name: '/', values: [300, 100, 15000] }),
      // Nobody counted on it, so there is no time per person to give.
      expect.objectContaining({ id: '/pods', name: '/pods', values: [20, 0, null] }),
    ]);
  });
});
