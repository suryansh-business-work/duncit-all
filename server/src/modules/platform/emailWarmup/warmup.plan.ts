import {
  DAY_MS,
  MIN_SAMPLE,
  READY_AFTER_DAYS,
  READY_HEALTH,
  RECOVERY_HEALTH,
  type MailboxStatus,
} from './warmup.constants';

/**
 * The arithmetic of a warm-up, kept free of the database so each rule can be
 * tested on its own: how many mails today, whether now is inside the window,
 * whether the next one is due, and what the health and status are.
 */

export interface PlanSettings {
  start_per_day: number;
  ramp_per_day: number;
  max_per_day: number;
  weekdays_only: boolean;
  window_start: string;
  window_end: string;
  timezone: string;
}

/** Day 1 is the day warm-up was switched on. */
export function dayNumber(startedAt: Date | null, now: Date): number {
  if (!startedAt) return 1;
  return Math.max(1, Math.floor((now.getTime() - startedAt.getTime()) / DAY_MS) + 1);
}

/**
 * Today's number of new warm-up mails: the start plus the ramp for every day
 * since, never above the cap. A mailbox in recovery sends half (at least one),
 * the way vendors slow down a mailbox whose mail is landing in Spam.
 */
export function dailyQuota(day: number, s: PlanSettings, cap: number | null, recovering = false): number {
  const max = cap ?? s.max_per_day;
  const planned = Math.min(max, s.start_per_day + s.ramp_per_day * (day - 1));
  return recovering ? Math.max(1, Math.floor(planned / 2)) : planned;
}

const toMinutes = (clock: string): number => {
  const [h, m] = clock.split(':').map(Number);
  return h * 60 + m;
};

/** The wall clock in the settings' time zone: weekday (0 = Sunday) and minutes past midnight. */
export function localClock(now: Date, timezone: string): { weekday: number; minutes: number } {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: timezone, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now);
  const part: Record<string, string> = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  const weekday = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(part.weekday);
  return { weekday, minutes: Number(part.hour) * 60 + Number(part.minute) };
}

/** The instant the current local day began, in the settings' time zone. */
export function startOfLocalDay(now: Date, timezone: string): Date {
  const { minutes } = localClock(now, timezone);
  const seconds = now.getUTCSeconds() * 1000 + now.getUTCMilliseconds();
  return new Date(now.getTime() - minutes * 60_000 - seconds);
}

/** How far through today's sending window now is: null outside it (or on a weekend when weekdays only). */
export function windowProgress(now: Date, s: PlanSettings): number | null {
  const { weekday, minutes } = localClock(now, s.timezone);
  if (s.weekdays_only && (weekday === 0 || weekday === 6)) return null;
  const start = toMinutes(s.window_start);
  const end = toMinutes(s.window_end);
  if (minutes < start || minutes >= end) return null;
  return (minutes - start + 1) / (end - start);
}

/**
 * Whether the next mail is due: today's quota is spread evenly over the
 * window, so a mailbox never sends its whole day in one burst.
 */
export function isDue(quota: number, sentToday: number, progress: number | null): boolean {
  if (progress === null || sentToday >= quota) return false;
  return sentToday < Math.ceil(quota * progress);
}

/** Inbox share of the mail found, as a whole percentage; null before there is enough to say. */
export function healthScore(inbox: number, total: number): number | null {
  if (total < MIN_SAMPLE) return null;
  return Math.round((inbox / total) * 100);
}

/** Ready after 14 days above 90%; needs recovery below 70% once there is a sample. */
export function statusFor(health: number | null, day: number): MailboxStatus {
  if (health === null) return 'WARMING';
  if (health < RECOVERY_HEALTH) return 'NEEDS_RECOVERY';
  if (day >= READY_AFTER_DAYS && health > READY_HEALTH) return 'READY';
  return 'WARMING';
}

/** Failed sends as a whole percentage of attempts. */
export function failureRate(failed: number, attempts: number): number {
  return attempts ? Math.round((failed / attempts) * 100) : 0;
}
