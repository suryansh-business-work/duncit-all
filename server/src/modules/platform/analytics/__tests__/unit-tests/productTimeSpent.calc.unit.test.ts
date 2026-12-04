import {
  DAILY_BANDS,
  DAILY_DAYS,
  MONTHLY_MONTHS,
  averageOf,
  bandOf,
  daysEndingOn,
  memberAppTime,
  monthsEndingOn,
  platformShares,
  shiftDay,
  shiftMonth,
  timeSpentOverview,
  type MemberDayRow,
} from '../../product/product.timeSpent.calc';
import type { AnalyticsWindow } from '../../entity/window';

const MIN = 60_000;
const row = (day: string, ms: number, sessions = 1, platform = 'android'): MemberDayRow => ({ day, platform, ms, sessions });

describe('calendar arithmetic', () => {
  it('steps days across month, year and leap-day boundaries', () => {
    expect(shiftDay('2026-03-01', -1)).toBe('2026-02-28');
    expect(shiftDay('2028-03-01', -1)).toBe('2028-02-29');
    expect(shiftDay('2026-12-31', 1)).toBe('2027-01-01');
    expect(shiftDay('2026-06-15', 0)).toBe('2026-06-15');
  });

  it('steps months to their first day, across years', () => {
    expect(shiftMonth('2026-01-31', -1)).toBe('2025-12-01');
    expect(shiftMonth('2026-03-31', -1)).toBe('2026-02-01');
    expect(shiftMonth('2026-12-02', 1)).toBe('2027-01-01');
  });

  it('lists the days and months ending on a day, oldest first', () => {
    expect(daysEndingOn('2026-12-02', 3)).toEqual(['2026-11-30', '2026-12-01', '2026-12-02']);
    expect(monthsEndingOn('2026-02-10', 3)).toEqual(['2025-12-01', '2026-01-01', '2026-02-01']);
  });

  it('divides only when there is something to divide by', () => {
    expect(averageOf(10, 3)).toBe(3);
    expect(averageOf(10, 0)).toBeNull();
  });
});

describe('memberAppTime', () => {
  const today = '2026-12-02';

  it('reads every figure as zero or empty for a member with no sessions', () => {
    const time = memberAppTime([], today);
    expect(time).toMatchObject({
      today_ms: 0,
      last_7_days_ms: 0,
      last_30_days_ms: 0,
      this_month_ms: 0,
      lifetime_ms: 0,
      lifetime_sessions: 0,
      lifetime_active_days: 0,
      active_days_30: 0,
      avg_per_active_day_ms: null,
      avg_session_ms: null,
      avg_per_active_day_lifetime_ms: null,
      avg_per_active_month_ms: null,
      first_day: null,
      platforms: [],
    });
    expect(time.daily).toHaveLength(DAILY_DAYS);
    expect(time.daily.every((day) => day.time_ms === 0 && day.sessions === 0)).toBe(true);
    expect(time.monthly).toHaveLength(MONTHLY_MONTHS);
    expect(time.daily.at(-1)?.date).toBe(today);
    expect(time.monthly.at(-1)?.month).toBe('2026-12-01');
  });

  it('adds platforms of a day together and windows today, 7 days, 30 days, this month and lifetime', () => {
    const time = memberAppTime(
      [
        row(today, 10 * MIN, 2, 'android'),
        row(today, 5 * MIN, 1, 'mweb'),
        row('2026-11-26', 20 * MIN), // 7th day back: inside the last 7
        row('2026-11-25', 40 * MIN), // 8th day back: outside the last 7, inside 30
        row('2026-11-02', 30 * MIN), // 31st day back: outside the last 30
        row('2025-12-15', 60 * MIN, 3), // a year ago: lifetime only
      ],
      today
    );
    expect(time.today_ms).toBe(15 * MIN);
    expect(time.last_7_days_ms).toBe(35 * MIN);
    expect(time.last_30_days_ms).toBe(75 * MIN);
    expect(time.this_month_ms).toBe(15 * MIN);
    expect(time.lifetime_ms).toBe(165 * MIN);
    expect(time.lifetime_sessions).toBe(9);
    expect(time.lifetime_active_days).toBe(5);
    expect(time.active_days_30).toBe(3);
    expect(time.avg_per_active_day_ms).toBe(25 * MIN);
    expect(time.avg_session_ms).toBe(15 * MIN); // 75 min over 5 sessions in the last 30 days
    expect(time.avg_per_active_day_lifetime_ms).toBe(33 * MIN);
    expect(time.first_day).toBe('2025-12-15');
    expect(time.platforms).toEqual([
      { key: 'android', time_ms: 160 * MIN },
      { key: 'mweb', time_ms: 5 * MIN },
    ]);
  });

  it('lays the bars on calendar days and months, and averages the months that were used', () => {
    const time = memberAppTime([row(today, 10 * MIN), row('2026-11-25', 40 * MIN), row('2026-11-02', 30 * MIN), row('2025-12-15', 60 * MIN)], today);
    expect(time.daily.find((day) => day.date === '2026-11-25')).toEqual({ date: '2026-11-25', time_ms: 40 * MIN, sessions: 1 });
    // 2026-11-02 is outside the 30 bars but inside its month.
    expect(time.daily.some((day) => day.date === '2026-11-02')).toBe(false);
    expect(time.monthly.find((month) => month.month === '2026-11-01')).toEqual({ month: '2026-11-01', time_ms: 70 * MIN, sessions: 2, active_days: 2 });
    expect(time.monthly[0]).toEqual({ month: '2026-01-01', time_ms: 0, sessions: 0, active_days: 0 });
    // December 2025 is the 13th month back, so the average reads November and December 2026 only.
    expect(time.avg_per_active_month_ms).toBe(40 * MIN);
  });

  it('counts a day with a session but no foreground time as a day the app was used', () => {
    const time = memberAppTime([row(today, 0, 1)], today);
    expect(time.active_days_30).toBe(1);
    expect(time.avg_per_active_day_ms).toBe(0);
  });

  it('leaves out days after today, from a device clock ahead of the server', () => {
    const time = memberAppTime([row('2026-12-03', 10 * MIN)], today);
    expect(time.lifetime_ms).toBe(0);
    expect(time.lifetime_active_days).toBe(0);
  });
});

describe('platformShares', () => {
  it('sums per platform, largest first, and drops platforms with no time', () => {
    expect(platformShares([{ platform: 'ios', ms: 5 }, { platform: 'web', ms: 0 }, { platform: 'ios', ms: 10 }, { platform: 'android', ms: 20 }])).toEqual([
      { key: 'android', time_ms: 20 },
      { key: 'ios', time_ms: 15 },
    ]);
  });
});

describe('bandOf', () => {
  it('puts each daily time in its band, bounds belonging to the band above', () => {
    expect(bandOf(0)).toBe('under_1m');
    expect(bandOf(MIN - 1)).toBe('under_1m');
    expect(bandOf(MIN)).toBe('from_1m_to_5m');
    expect(bandOf(15 * MIN)).toBe('from_15m_to_30m');
    expect(bandOf(59 * MIN)).toBe('from_30m_to_60m');
    expect(bandOf(60 * MIN)).toBe('over_60m');
    expect(bandOf(Number.POSITIVE_INFINITY)).toBe('over_60m');
  });
});

describe('timeSpentOverview', () => {
  const window = (granularity: AnalyticsWindow['granularity'], buckets: string[]) => ({ granularity, buckets }) as AnalyticsWindow;

  it('averages over members, member-days and member-months, and fills every band in order', () => {
    const overview = timeSpentOverview(
      {
        total_ms: 120 * MIN,
        sessions: 8,
        active_users: 2,
        user_months: 3,
        days: [
          { day: '2026-12-01', ms: 90 * MIN, user_days: 2 },
          { day: '2026-12-02', ms: 30 * MIN, user_days: 1 },
        ],
        bands: [{ key: 'over_60m', count: 1 }],
        platforms: [{ platform: 'ios', ms: 120 * MIN }],
      },
      window('DAY', ['2026-11-30', '2026-12-01', '2026-12-02'])
    );
    expect(overview).toMatchObject({
      total_time_ms: 120 * MIN,
      active_user_days: 3,
      avg_per_user_ms: 60 * MIN,
      avg_daily_per_user_ms: 40 * MIN,
      avg_monthly_per_user_ms: 40 * MIN,
      avg_session_ms: 15 * MIN,
      avg_days_active: 1.5,
      total_series: [0, 90 * MIN, 30 * MIN],
      avg_daily_series: [0, 45 * MIN, 30 * MIN],
      platforms: [{ key: 'ios', time_ms: 120 * MIN }],
    });
    expect(overview.daily_bands.map((band) => band.key)).toEqual(DAILY_BANDS.map((band) => band.key));
    expect(overview.daily_bands.find((band) => band.key === 'over_60m')?.count).toBe(1);
    expect(overview.daily_bands.find((band) => band.key === 'under_1m')?.count).toBe(0);
  });

  it('folds days into weeks for a longer period', () => {
    const overview = timeSpentOverview(
      {
        total_ms: 30 * MIN,
        sessions: 3,
        active_users: 1,
        user_months: 1,
        days: [
          { day: '2026-11-30', ms: 10 * MIN, user_days: 1 }, // a Monday
          { day: '2026-12-02', ms: 20 * MIN, user_days: 1 },
        ],
        bands: [],
        platforms: [],
      },
      window('WEEK', ['2026-11-23', '2026-11-30'])
    );
    expect(overview.total_series).toEqual([0, 30 * MIN]);
    expect(overview.avg_daily_series).toEqual([0, 15 * MIN]);
  });

  it('answers null averages, not zeros, when nobody used the app', () => {
    const overview = timeSpentOverview(
      { total_ms: 0, sessions: 0, active_users: 0, user_months: 0, days: [], bands: [], platforms: [] },
      window('DAY', ['2026-12-02'])
    );
    expect(overview).toMatchObject({
      avg_per_user_ms: null,
      avg_daily_per_user_ms: null,
      avg_monthly_per_user_ms: null,
      avg_session_ms: null,
      avg_days_active: null,
      total_series: [0],
    });
  });
});
