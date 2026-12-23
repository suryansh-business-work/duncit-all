/**
 * The warm-up arithmetic: the daily ramp and its caps, the sending window in
 * the settings' time zone, spreading the quota across the window, and how
 * health turns into a status.
 */
import { DAY_MS } from '../../warmup.constants';
import { dailyQuota, dayNumber, failureRate, healthScore, isDue, localClock, startOfLocalDay, statusFor, windowProgress, type PlanSettings } from '../../warmup.plan';

const settings: PlanSettings = {
  start_per_day: 2,
  ramp_per_day: 1,
  max_per_day: 40,
  weekdays_only: false,
  window_start: '09:00',
  window_end: '19:00',
  timezone: 'Asia/Kolkata',
};
// 2026-12-23 is a Wednesday. 06:30 UTC is 12:00 in Kolkata.
const WED_NOON_IST = new Date('2026-12-23T06:30:00.000Z');

describe('dayNumber', () => {
  it('is day 1 before warm-up started and on the day it started', () => {
    expect(dayNumber(null, WED_NOON_IST)).toBe(1);
    expect(dayNumber(WED_NOON_IST, WED_NOON_IST)).toBe(1);
  });
  it('counts whole days since the start', () => {
    expect(dayNumber(new Date(WED_NOON_IST.getTime() - 3 * DAY_MS - 1000), WED_NOON_IST)).toBe(4);
  });
  it('never goes below day 1 for a start in the future', () => {
    expect(dayNumber(new Date(WED_NOON_IST.getTime() + 5 * DAY_MS), WED_NOON_IST)).toBe(1);
  });
});

describe('dailyQuota', () => {
  it('ramps from the start by the daily step', () => {
    expect(dailyQuota(1, settings, null)).toBe(2);
    expect(dailyQuota(5, settings, null)).toBe(6);
  });
  it('stops at the settings maximum, or at the mailbox’s own cap', () => {
    expect(dailyQuota(100, settings, null)).toBe(40);
    expect(dailyQuota(100, settings, 10)).toBe(10);
  });
  it('halves a recovering mailbox, but still sends at least one', () => {
    expect(dailyQuota(5, settings, null, true)).toBe(3);
    expect(dailyQuota(1, { ...settings, start_per_day: 1 }, null, true)).toBe(1);
  });
});

describe('the clock in the settings time zone', () => {
  it('reads weekday and minutes in that zone, not the server’s', () => {
    expect(localClock(WED_NOON_IST, 'Asia/Kolkata')).toEqual({ weekday: 3, minutes: 12 * 60 });
    expect(localClock(WED_NOON_IST, 'UTC')).toEqual({ weekday: 3, minutes: 6 * 60 + 30 });
  });
  it('finds midnight of the local day', () => {
    expect(startOfLocalDay(new Date('2026-12-23T06:30:15.250Z'), 'Asia/Kolkata').toISOString()).toBe('2026-12-22T18:30:00.000Z');
  });
});

describe('windowProgress', () => {
  it('is null before and after the window', () => {
    expect(windowProgress(new Date('2026-12-23T03:00:00.000Z'), settings)).toBeNull(); // 08:30 IST
    expect(windowProgress(new Date('2026-12-23T13:30:00.000Z'), settings)).toBeNull(); // 19:00 IST
  });
  it('is the share of the window that has passed', () => {
    expect(windowProgress(WED_NOON_IST, settings)).toBeCloseTo(181 / 600);
  });
  it('is null at weekends only when weekdays only is on', () => {
    const saturday = new Date('2026-12-26T06:30:00.000Z');
    const sunday = new Date('2026-12-27T06:30:00.000Z');
    expect(windowProgress(saturday, { ...settings, weekdays_only: true })).toBeNull();
    expect(windowProgress(sunday, { ...settings, weekdays_only: true })).toBeNull();
    expect(windowProgress(saturday, settings)).not.toBeNull();
    expect(windowProgress(WED_NOON_IST, { ...settings, weekdays_only: true })).not.toBeNull();
  });
});

describe('isDue', () => {
  it('spreads the day: sends only when behind the share of the window passed', () => {
    expect(isDue(10, 0, 0.05)).toBe(true);
    expect(isDue(10, 1, 0.05)).toBe(false);
    expect(isDue(10, 4, 0.5)).toBe(true);
  });
  it('never sends outside the window or past the quota', () => {
    expect(isDue(10, 0, null)).toBe(false);
    expect(isDue(10, 10, 1)).toBe(false);
  });
});

describe('health and status', () => {
  it('has no score until enough mail was checked', () => {
    expect(healthScore(4, 4)).toBeNull();
    expect(healthScore(9, 10)).toBe(90);
  });
  it('is warming without a score, needs recovery below 70, ready after 14 days above 90', () => {
    expect(statusFor(null, 30)).toBe('WARMING');
    expect(statusFor(69, 30)).toBe('NEEDS_RECOVERY');
    expect(statusFor(95, 14)).toBe('READY');
    expect(statusFor(95, 13)).toBe('WARMING');
    expect(statusFor(90, 30)).toBe('WARMING');
  });
  it('gives the failure rate as a whole percentage, 0 with no attempts', () => {
    expect(failureRate(0, 0)).toBe(0);
    expect(failureRate(1, 3)).toBe(33);
  });
});
