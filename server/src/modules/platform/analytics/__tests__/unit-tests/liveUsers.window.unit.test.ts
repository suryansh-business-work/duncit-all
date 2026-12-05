import { growthPct, liveWindow } from '../../liveUsers/liveUsers.window';

/**
 * The periods the Real-Time Users dashboard reads, on a fixed clock in the
 * default admin zone (Asia/Kolkata, UTC+5:30): 2026-12-05 08:00 UTC is 13:30
 * there, so today began at 2026-12-04 18:30 UTC.
 */

const NOW = new Date('2026-12-05T08:00:00.000Z');
const ZONE = 'Asia/Kolkata';
const iso = (date: Date | null) => date?.toISOString() ?? null;

describe('liveWindow', () => {
  it('reads today from the zone midnight and compares it with yesterday up to the same time of day', () => {
    const w = liveWindow('TODAY', NOW, ZONE);
    expect(iso(w.start)).toBe('2026-12-04T18:30:00.000Z');
    expect(iso(w.previousStart)).toBe('2026-12-03T18:30:00.000Z');
    expect(iso(w.previousEnd)).toBe('2026-12-04T08:00:00.000Z');
    expect(iso(w.todayStart)).toBe('2026-12-04T18:30:00.000Z');
    expect(w.granularity).toBe('HOUR');
    expect(w.storeDays).toEqual({ from: '2026-12-05', to: '2026-12-05' });
  });

  it('reads the last 24 hours against the 24 before, hour by hour', () => {
    const w = liveWindow('LAST_24_HOURS', NOW, ZONE);
    expect(iso(w.start)).toBe('2026-12-04T08:00:00.000Z');
    expect(iso(w.previousStart)).toBe('2026-12-03T08:00:00.000Z');
    expect(iso(w.previousEnd)).toBe('2026-12-04T08:00:00.000Z');
    expect(w.granularity).toBe('HOUR');
    expect(w.storeDays).toEqual({ from: '2026-12-04', to: '2026-12-05' });
  });

  it.each([
    ['LAST_7_DAYS', 7, '2026-11-29'],
    ['LAST_30_DAYS', 30, '2026-11-06'],
  ] as const)('reads %s day by day, with %i store days', (range, length, firstDay) => {
    const w = liveWindow(range, NOW, ZONE);
    expect(NOW.getTime() - (w.start as Date).getTime()).toBe(length * 86_400_000);
    expect((w.previousEnd as Date).getTime()).toBe((w.start as Date).getTime());
    expect(w.granularity).toBe('DAY');
    expect(w.storeDays).toEqual({ from: firstDay, to: '2026-12-05' });
  });

  it('has no start and nothing before it for all time', () => {
    const w = liveWindow('ALL_TIME', NOW, ZONE);
    expect(w).toMatchObject({ start: null, previousStart: null, previousEnd: null, granularity: 'MONTH', storeDays: null });
  });

  it('takes the date of the zone, not of UTC, just after the zone midnight', () => {
    // 2026-12-04 19:00 UTC is already 5 Dec 00:30 in Kolkata.
    const w = liveWindow('TODAY', new Date('2026-12-04T19:00:00.000Z'), ZONE);
    expect(iso(w.start)).toBe('2026-12-04T18:30:00.000Z');
    expect(w.storeDays).toEqual({ from: '2026-12-05', to: '2026-12-05' });
  });
});

describe('growthPct', () => {
  it('measures the change in percent with one decimal', () => {
    expect(growthPct(150, 100)).toBe(50);
    expect(growthPct(1, 3)).toBe(-66.7);
    expect(growthPct(0, 4)).toBe(-100);
  });

  it('has no growth when there is nothing to compare with', () => {
    expect(growthPct(5, 0)).toBeNull();
    expect(growthPct(5, null)).toBeNull();
  });
});
