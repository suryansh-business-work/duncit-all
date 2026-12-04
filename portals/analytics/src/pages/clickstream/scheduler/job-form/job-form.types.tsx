import { z } from 'zod';
import type { ClickstreamJobInput } from '@duncit/gql-types';
import { TIME_OF_DAY_PATTERN } from '@duncit/forms';
import { MAX_REASON, MIN_REASON } from '../../common/reason-form';
import { numberOrBlank } from '../../common/zod';
import type { ClickstreamJob } from '../queries';

export const SCHEDULE_KINDS = ['EVERY_MINUTES', 'HOURLY', 'DAILY', 'WEEKLY', 'MONTHLY', 'CRON'] as const;
export type ScheduleKind = (typeof SCHEDULE_KINDS)[number];

export const SCHEDULE_LABEL: Record<ScheduleKind, string> = {
  EVERY_MINUTES: 'analytics.clickstream.jobs.kindEveryMinutes',
  HOURLY: 'analytics.clickstream.jobs.kindHourly',
  DAILY: 'analytics.clickstream.jobs.kindDaily',
  WEEKLY: 'analytics.clickstream.jobs.kindWeekly',
  MONTHLY: 'analytics.clickstream.jobs.kindMonthly',
  CRON: 'analytics.clickstream.jobs.kindCron',
};

/** The server's bounds for each number (clickstreamScheduler.admin.ts). */
export const JOB_BOUNDS = {
  every_minutes: { min: 5, max: 59 },
  minute: { min: 0, max: 59 },
  weekday: { min: 0, max: 6 },
  day_of_month: { min: 1, max: 28 },
  max_duration_minutes: { min: 1, max: 240 },
  batch_size: { min: 100, max: 50_000 },
  retry_count: { min: 0, max: 5 },
  retry_interval_minutes: { min: 1, max: 1440 },
  max_cpu_pct: { min: 10, max: 100 },
} as const;

type Bounded = keyof typeof JOB_BOUNDS;

export interface JobMessages {
  range: (min: number, max: number) => string;
  time: string;
  cronRequired: string;
  timezoneRequired: string;
  reasonRequired: string;
  reasonTooLong: string;
}

const bounded = (key: Bounded, messages: JobMessages) => {
  const { min, max } = JOB_BOUNDS[key];
  return z.number({ error: messages.range(min, max) }).int(messages.range(min, max)).min(min, messages.range(min, max)).max(max, messages.range(min, max));
};

/** Which schedule fields each kind reads. */
const NEEDS: Record<ScheduleKind, readonly ('every_minutes' | 'minute' | 'time_of_day' | 'weekday' | 'day_of_month' | 'cron')[]> = {
  EVERY_MINUTES: ['every_minutes'],
  HOURLY: ['minute'],
  DAILY: ['time_of_day'],
  WEEKLY: ['weekday', 'time_of_day'],
  MONTHLY: ['day_of_month', 'time_of_day'],
  CRON: ['cron'],
};

export const needsField = (kind: ScheduleKind, field: (typeof NEEDS)[ScheduleKind][number]) => NEEDS[kind].includes(field);

export const jobSchema = (messages: JobMessages) =>
  z
    .object({
      kind: z.enum(SCHEDULE_KINDS),
      every_minutes: numberOrBlank(),
      minute: numberOrBlank(),
      time_of_day: z.string(),
      weekday: numberOrBlank(),
      day_of_month: numberOrBlank(),
      cron: z.string().trim().max(100),
      timezone: z.string().trim().min(1, messages.timezoneRequired).max(60, messages.timezoneRequired),
      window_start: z.union([z.literal(''), z.string().regex(TIME_OF_DAY_PATTERN, messages.time)]),
      window_end: z.union([z.literal(''), z.string().regex(TIME_OF_DAY_PATTERN, messages.time)]),
      max_duration_minutes: bounded('max_duration_minutes', messages),
      batch_size: bounded('batch_size', messages),
      retry_count: bounded('retry_count', messages),
      retry_interval_minutes: bounded('retry_interval_minutes', messages),
      max_cpu_pct: bounded('max_cpu_pct', messages),
      reason: z.string().trim().min(MIN_REASON, messages.reasonRequired).max(MAX_REASON, messages.reasonTooLong),
    })
    .superRefine((values, ctx) => {
      const check = (field: 'every_minutes' | 'minute' | 'weekday' | 'day_of_month') => {
        const result = bounded(field, messages).safeParse(values[field]);
        if (!result.success) ctx.addIssue({ code: 'custom', path: [field], message: result.error.issues[0]?.message ?? '' });
      };
      for (const field of ['every_minutes', 'minute', 'weekday', 'day_of_month'] as const) if (needsField(values.kind, field)) check(field);
      if (needsField(values.kind, 'time_of_day') && !TIME_OF_DAY_PATTERN.test(values.time_of_day)) ctx.addIssue({ code: 'custom', path: ['time_of_day'], message: messages.time });
      if (values.kind === 'CRON' && !values.cron) ctx.addIssue({ code: 'custom', path: ['cron'], message: messages.cronRequired });
    });

export type JobValues = z.infer<ReturnType<typeof jobSchema>>;

export const toJobValues = (job: ClickstreamJob): JobValues => ({
  kind: (SCHEDULE_KINDS as readonly string[]).includes(job.schedule.kind) ? (job.schedule.kind as ScheduleKind) : 'DAILY',
  every_minutes: job.schedule.every_minutes,
  minute: job.schedule.minute,
  time_of_day: job.schedule.time_of_day,
  weekday: job.schedule.weekday,
  day_of_month: job.schedule.day_of_month,
  cron: job.schedule.cron,
  timezone: job.timezone,
  window_start: job.window_start,
  window_end: job.window_end,
  max_duration_minutes: job.max_duration_minutes,
  batch_size: job.batch_size,
  retry_count: job.retry_count,
  retry_interval_minutes: job.retry_interval_minutes,
  max_cpu_pct: job.max_cpu_pct,
  reason: '',
});

/** The edit as the server's input: only the schedule fields its kind reads. */
export function toJobInput(key: string, values: JobValues): ClickstreamJobInput {
  const only = <T,>(field: Parameters<typeof needsField>[1], value: T) => (needsField(values.kind, field) ? value : null);
  return {
    key,
    action: 'EDIT',
    schedule: {
      kind: values.kind,
      every_minutes: only('every_minutes', values.every_minutes),
      minute: only('minute', values.minute),
      time_of_day: only('time_of_day', values.time_of_day),
      weekday: only('weekday', values.weekday),
      day_of_month: only('day_of_month', values.day_of_month),
      cron: only('cron', values.cron),
    },
    timezone: values.timezone,
    window_start: values.window_start,
    window_end: values.window_end,
    max_duration_minutes: values.max_duration_minutes,
    batch_size: values.batch_size,
    retry_count: values.retry_count,
    retry_interval_minutes: values.retry_interval_minutes,
    max_cpu_pct: values.max_cpu_pct,
    reason: values.reason.trim(),
  };
}
