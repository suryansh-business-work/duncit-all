import { inWindow, nextRunAfter, scheduleToCron } from '../../scheduler/clickstreamSchedule';
import type { JobSchedule } from '../../scheduler/clickstreamScheduler.model';
import { levelOf } from '../../scheduler/clickstreamJobs.monitor';
import { weekOf } from '../../scheduler/clickstreamJobs.aggregate';

const schedule = (over: Partial<JobSchedule>): JobSchedule => ({
  kind: 'DAILY',
  every_minutes: 60,
  minute: 0,
  time_of_day: '03:00',
  weekday: 0,
  day_of_month: 1,
  cron: '',
  ...over,
});

describe('scheduleToCron', () => {
  it.each([
    [{ kind: 'EVERY_MINUTES', every_minutes: 30 }, '*/30 * * * *'],
    [{ kind: 'EVERY_MINUTES', every_minutes: 2 }, '*/5 * * * *'],
    [{ kind: 'EVERY_MINUTES', every_minutes: 90 }, '*/59 * * * *'],
    [{ kind: 'HOURLY', minute: 45 }, '45 * * * *'],
    [{ kind: 'HOURLY', minute: 70 }, '59 * * * *'],
    [{ kind: 'HOURLY', minute: -3 }, '0 * * * *'],
    [{ kind: 'DAILY', time_of_day: '02:30' }, '30 2 * * *'],
    [{ kind: 'DAILY', time_of_day: '25:99' }, '59 23 * * *'],
    [{ kind: 'DAILY', time_of_day: 'soon' }, '0 3 * * *'],
    [{ kind: 'WEEKLY', weekday: 1, time_of_day: '05:45' }, '45 5 * * 1'],
    [{ kind: 'WEEKLY', weekday: 9 }, '0 3 * * 6'],
    [{ kind: 'MONTHLY', day_of_month: 31, time_of_day: '04:00' }, '0 4 28 * *'],
    [{ kind: 'MONTHLY', day_of_month: 0 }, '0 3 1 * *'],
    [{ kind: 'CRON', cron: '  0 4 * * 1  ' }, '0 4 * * 1'],
  ] as const)('compiles %j to %s', (over, cron) => {
    expect(scheduleToCron(schedule(over))).toBe(cron);
  });
});

describe('nextRunAfter', () => {
  it('finds the next run in the job’s own time zone', () => {
    // 05:30 in Kolkata: today’s 03:00 has passed, so the next one is tomorrow’s (21:30 UTC today).
    expect(nextRunAfter(schedule({}), 'Asia/Kolkata', new Date('2026-03-15T00:00:00Z'))).toEqual(new Date('2026-03-15T21:30:00Z'));
    expect(nextRunAfter(schedule({ kind: 'HOURLY', minute: 10 }), 'UTC', new Date('2026-03-15T00:30:00Z'))).toEqual(new Date('2026-03-15T01:10:00Z'));
  });

  it('refuses a cron that is not one', () => {
    expect(() => nextRunAfter(schedule({ kind: 'CRON', cron: 'every day' }), 'UTC', new Date())).toThrow();
  });
});

describe('inWindow', () => {
  it('is always open without a window', () => {
    expect(inWindow('', '', 'UTC', new Date('2026-03-15T12:00:00Z'))).toBe(true);
    expect(inWindow('02:00', '', 'UTC', new Date('2026-03-15T12:00:00Z'))).toBe(true);
  });

  it('opens at its start and closes at its end, in the zone', () => {
    // 02:00–06:00 in Kolkata is 20:30–00:30 UTC.
    expect(inWindow('02:00', '06:00', 'Asia/Kolkata', new Date('2026-03-15T20:30:00Z'))).toBe(true);
    expect(inWindow('02:00', '06:00', 'Asia/Kolkata', new Date('2026-03-15T21:30:00Z'))).toBe(true);
    expect(inWindow('02:00', '06:00', 'Asia/Kolkata', new Date('2026-03-16T00:30:00Z'))).toBe(false);
    expect(inWindow('02:00', '06:00', 'Asia/Kolkata', new Date('2026-03-15T20:29:00Z'))).toBe(false);
  });

  it('wraps past midnight', () => {
    const at = (time: string) => inWindow('22:00', '05:00', 'UTC', new Date(`2026-03-15T${time}:00Z`));
    expect(at('22:00')).toBe(true);
    expect(at('23:59')).toBe(true);
    expect(at('04:59')).toBe(true);
    expect(at('05:00')).toBe(false);
    expect(at('12:00')).toBe(false);
    expect(at('21:59')).toBe(false);
  });
});

describe('levelOf (storage threshold monitoring)', () => {
  const reading = (key: string, share: number) => ({ key, share });

  it('stays NONE while every reading is under the warning level', () => {
    expect(levelOf([reading('storage', 0.5), reading('cpu', 0.25)], 75, 90)).toEqual({ level: 'NONE', over: [] });
  });

  it('turns WARNING at the warning level exactly, naming only the readings over it', () => {
    expect(levelOf([reading('storage', 0.75), reading('cpu', 0.25)], 75, 90)).toEqual({ level: 'WARNING', over: [reading('storage', 0.75)] });
  });

  it('turns CRITICAL at the critical level, naming only the critical readings', () => {
    expect(levelOf([reading('storage', 0.5), reading('memory', 0.75), reading('cpu', 1.5)], 25, 50)).toEqual({
      level: 'CRITICAL',
      over: [reading('storage', 0.5), reading('memory', 0.75), reading('cpu', 1.5)],
    });
    expect(levelOf([reading('storage', 0.5), reading('memory', 0.25)], 25, 50)).toEqual({ level: 'CRITICAL', over: [reading('storage', 0.5)] });
  });
});

describe('weekOf (data compression)', () => {
  it.each([
    ['2026-12-02', '2026-11-30'],
    ['2026-11-30', '2026-11-30'],
    ['2026-12-06', '2026-11-30'],
    ['2026-01-01', '2025-12-29'],
  ])('dates %s on the Monday of its week, %s', (date, monday) => {
    expect(weekOf(date)).toBe(monday);
  });
});
