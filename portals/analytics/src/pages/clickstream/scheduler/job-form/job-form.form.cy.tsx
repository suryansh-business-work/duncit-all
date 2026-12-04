import { describe, expect, it } from 'vitest';
import { jobSchema, toJobInput, type JobValues } from './job-form.types';

const schema = jobSchema({
  range: (min, max) => `range:${min}-${max}`,
  time: 'time',
  cronRequired: 'cronRequired',
  timezoneRequired: 'timezoneRequired',
  reasonRequired: 'reasonRequired',
  reasonTooLong: 'reasonTooLong',
});

const job = (over: Partial<JobValues>): JobValues => ({
  kind: 'DAILY',
  every_minutes: 15,
  minute: 0,
  time_of_day: '02:30',
  weekday: 1,
  day_of_month: 1,
  cron: '',
  timezone: 'Asia/Kolkata',
  window_start: '',
  window_end: '',
  max_duration_minutes: 30,
  batch_size: 1000,
  retry_count: 2,
  retry_interval_minutes: 10,
  max_cpu_pct: 60,
  reason: 'night window',
  ...over,
});
const issues = (values: JobValues) => {
  const result = schema.safeParse(values);
  return result.success ? [] : result.error.issues.map((issue) => `${issue.path.join('.')}:${issue.message}`);
};

describe('a Clickstream job schedule', () => {
  it('accepts each kind with the fields it reads', () => {
    expect(issues(job({}))).toEqual([]);
    expect(issues(job({ kind: 'EVERY_MINUTES', every_minutes: 5 }))).toEqual([]);
    expect(issues(job({ kind: 'CRON', cron: '0 3 * * *' }))).toEqual([]);
  });

  it('checks only the fields the kind reads', () => {
    expect(issues(job({ kind: 'EVERY_MINUTES', every_minutes: 4 }))).toEqual(['every_minutes:range:5-59']);
    // A daily job ignores a bad every-minutes value it never reads.
    expect(issues(job({ kind: 'DAILY', every_minutes: 4 }))).toEqual([]);
    expect(issues(job({ kind: 'MONTHLY', day_of_month: 31 }))).toEqual(['day_of_month:range:1-28']);
    expect(issues(job({ kind: 'WEEKLY', time_of_day: '25:00' }))).toEqual(['time_of_day:time']);
    expect(issues(job({ kind: 'CRON', cron: '' }))).toEqual(['cron:cronRequired']);
  });

  it('bounds the work a run may do and needs a reason', () => {
    expect(issues(job({ batch_size: 50 }))).toEqual(['batch_size:range:100-50000']);
    expect(issues(job({ max_cpu_pct: 101 }))).toEqual(['max_cpu_pct:range:10-100']);
    expect(issues(job({ window_start: '9:00' }))).toEqual(['window_start:time']);
    expect(issues(job({ reason: '' }))).toEqual(['reason:reasonRequired']);
  });

  it('sends only the schedule fields its kind reads', () => {
    expect(toJobInput('cleanup', job({ kind: 'WEEKLY', weekday: 0, time_of_day: '03:00' })).schedule).toEqual({
      kind: 'WEEKLY',
      every_minutes: null,
      minute: null,
      time_of_day: '03:00',
      weekday: 0,
      day_of_month: null,
      cron: null,
    });
  });
});
