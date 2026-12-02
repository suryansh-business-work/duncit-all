import { toZonedTime } from 'date-fns-tz';
import { nextMoments } from '@modules/ai/workflow/services/schedules.service';
import type { JobSchedule } from './clickstreamScheduler.model';

/**
 * A job's schedule as one cron expression, its next run, and its execution
 * window. Every kind compiles to cron so one tested parser (cron-parser, as the
 * workflow schedules use it) decides every next run, in the job's time zone.
 */

function hoursMinutes(time: string): [number, number] {
  const [hours, minutes] = time.split(':').map((part) => Number.parseInt(part, 10));
  return [Number.isFinite(hours) ? Math.min(23, Math.max(0, hours)) : 3, Number.isFinite(minutes) ? Math.min(59, Math.max(0, minutes)) : 0];
}

export function scheduleToCron(schedule: JobSchedule): string {
  const [hours, minutes] = hoursMinutes(schedule.time_of_day);
  switch (schedule.kind) {
    case 'EVERY_MINUTES':
      return `*/${Math.min(59, Math.max(5, schedule.every_minutes))} * * * *`;
    case 'HOURLY':
      return `${Math.min(59, Math.max(0, schedule.minute))} * * * *`;
    case 'WEEKLY':
      return `${minutes} ${hours} * * ${Math.min(6, Math.max(0, schedule.weekday))}`;
    case 'MONTHLY':
      return `${minutes} ${hours} ${Math.min(28, Math.max(1, schedule.day_of_month))} * *`;
    case 'CRON':
      return schedule.cron.trim();
    default:
      return `${minutes} ${hours} * * *`;
  }
}

/** The next moment the job is owed a run, after `from`. Throws (in words) for a cron that is not one. */
export function nextRunAfter(schedule: JobSchedule, timezone: string, from: Date): Date {
  return nextMoments(scheduleToCron(schedule), timezone, 1, from)[0];
}

/** The next few runs, for the console's preview. */
export const upcomingRuns = (schedule: JobSchedule, timezone: string, count = 5, from = new Date()) =>
  nextMoments(scheduleToCron(schedule), timezone, count, from);

const minutesOf = (time: string) => {
  const [hours, minutes] = hoursMinutes(time);
  return hours * 60 + minutes;
};

/**
 * Whether `now` is inside the job's window in its zone. An empty window is
 * always open; a window that crosses midnight (22:00–05:00) wraps.
 */
export function inWindow(start: string, end: string, timezone: string, now = new Date()): boolean {
  if (!start || !end) return true;
  const zoned = toZonedTime(now, timezone);
  const current = zoned.getHours() * 60 + zoned.getMinutes();
  const from = minutesOf(start);
  const to = minutesOf(end);
  return from <= to ? current >= from && current < to : current >= from || current < to;
}
