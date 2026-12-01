import type { Translate } from '@duncit/shell';

/** Between the five fields of a cron schedule and the choices a person makes. */

export type Repeat = 'HOURS' | 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'CRON';

export interface When {
  repeat: Repeat;
  hours: number;
  time: string;
  weekday: string;
  monthday: number;
  cron: string;
}

export const DEFAULT_WHEN: When = { repeat: 'DAILY', hours: 6, time: '09:00', weekday: '1', monthday: 1, cron: '0 9 * * *' };

export const WEEKDAY_KEYS: Readonly<Record<string, string>> = {
  '1': 'workflows.schedule.monday',
  '2': 'workflows.schedule.tuesday',
  '3': 'workflows.schedule.wednesday',
  '4': 'workflows.schedule.thursday',
  '5': 'workflows.schedule.friday',
  '6': 'workflows.schedule.saturday',
  '0': 'workflows.schedule.sunday',
};

export const REPEAT_KEYS: Readonly<Record<Repeat, string>> = {
  HOURS: 'workflows.schedule.everyHours',
  DAILY: 'workflows.schedule.daily',
  WEEKLY: 'workflows.schedule.weekly',
  MONTHLY: 'workflows.schedule.monthly',
  CRON: 'workflows.schedule.custom',
};

/** Cron's fields, one blank between them. */
export const cronFields = (cron: string): string[] => cron.split(' ').filter(Boolean);

export function cronOf(when: When): string {
  const [hour, minute] = when.time.split(':').map(Number);
  switch (when.repeat) {
    case 'HOURS':
      return `0 */${when.hours} * * *`;
    case 'DAILY':
      return `${minute} ${hour} * * *`;
    case 'WEEKLY':
      return `${minute} ${hour} * * ${when.weekday}`;
    case 'MONTHLY':
      return `${minute} ${hour} ${when.monthday} * *`;
    default:
      return cronFields(when.cron).join(' ');
  }
}

/** A whole number within bounds, or null: anything else (a list, a range, a step) stays cron. */
function whole(field: string, min: number, max: number): number | null {
  const number = Number(field);
  return field !== '' && Number.isInteger(number) && number >= min && number <= max ? number : null;
}

function everyHours(fields: readonly string[]): number | null {
  const [minute, hour, ...rest] = fields;
  if (minute !== '0' || !hour.startsWith('*/') || rest.some((field) => field !== '*')) return null;
  return whole(hour.slice(2), 1, 23);
}

/** The choices a cron schedule stands for; one that is none of them stays cron. */
export function whenOf(cron: string): When {
  const base: When = { ...DEFAULT_WHEN, cron };
  const fields = cronFields(cron);
  if (fields.length !== 5) return { ...base, repeat: 'CRON' };
  const hours = everyHours(fields);
  if (hours !== null) return { ...base, repeat: 'HOURS', hours };
  const [minute, hour, day, month, weekday] = fields;
  const m = whole(minute, 0, 59);
  const h = whole(hour, 0, 23);
  if (m === null || h === null || month !== '*') return { ...base, repeat: 'CRON' };
  const time = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  if (day === '*' && weekday === '*') return { ...base, repeat: 'DAILY', time };
  if (day === '*' && whole(weekday, 0, 6) !== null) return { ...base, repeat: 'WEEKLY', time, weekday };
  const monthday = whole(day, 1, 31);
  if (weekday === '*' && monthday !== null) return { ...base, repeat: 'MONTHLY', time, monthday };
  return { ...base, repeat: 'CRON' };
}

/** A schedule in words: `Every week, Monday, 09:30`. */
export function whenText(cron: string, t: Translate): string {
  const when = whenOf(cron);
  if (when.repeat === 'CRON') return cron;
  const parts = [t(REPEAT_KEYS[when.repeat])];
  if (when.repeat === 'HOURS') parts.push(String(when.hours));
  else {
    if (when.repeat === 'WEEKLY') parts.push(t(WEEKDAY_KEYS[when.weekday]));
    if (when.repeat === 'MONTHLY') parts.push(String(when.monthday));
    parts.push(when.time);
  }
  return parts.join(', ');
}
