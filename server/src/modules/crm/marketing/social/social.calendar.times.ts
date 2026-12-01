import { fromZonedTime } from 'date-fns-tz';
import { appFormat, getAppTimeZone, startOfAppDay } from '@utils/app-time';
import { SocialPostModel } from './social.model';
import { SocialScheduledPostModel } from './social.publish.model';
import { loadCalendarSettings, type PostingTime } from './social.calendar.settings';
import { groupBy } from './social.breakdowns';
import type { SocialPlatform } from './social.types';

/**
 * The calendar's clock: the next free posting time, the times past posts did
 * best at, and how the week stands against its goals. Every weekday and hour is
 * the admin's zone (Admin > Settings), so "Tuesday 18:00" is the marketer's.
 */
const DAY_MS = 86_400_000;
const HALF_DAY_MS = DAY_MS / 2;
const WEEK_DAYS = 7;
/** How far ahead a free time is looked for. */
const LOOK_AHEAD_DAYS = 60;
const MAX_TIMES = 20;
const LOOK_BACK_MS = 90 * DAY_MS;
/** One post at an hour is luck; from two on it is a pattern worth offering. */
const MIN_POSTS = 2;
const SUGGESTIONS = 7;

const isoWeekday = (date: Date): number => Number(appFormat(date, 'i'));

/** The admin's midnight, `days` days after the one that starts at `midnight`; aimed at noon, so a clock change never lands on the wrong day. */
const daysAfter = (midnight: Date, days: number): Date => startOfAppDay(new Date(midnight.getTime() + days * DAY_MS + HALF_DAY_MS));

const instantOf = (day: Date, time: string): Date => fromZonedTime(`${appFormat(day, 'yyyy-MM-dd')}T${time}:00`, getAppTimeZone());

const minuteOf = (date: Date): number => Math.floor(date.getTime() / 60_000);

/** Whether a time is one for any of the networks; with none picked yet, every time is. */
const serves = (slot: PostingTime, platforms: ReadonlySet<SocialPlatform>): boolean =>
  slot.platform === null || platforms.size === 0 || platforms.has(slot.platform);

/** The posting times ahead of `now`, soonest first, each minute once. */
export function upcomingTimes(slots: readonly PostingTime[], platforms: readonly SocialPlatform[], now: Date, days = LOOK_AHEAD_DAYS): Date[] {
  const wanted = new Set(platforms);
  const today = startOfAppDay(now);
  const instants = Array.from({ length: days }, (_, offset) => daysAfter(today, offset)).flatMap((day) =>
    slots.filter((slot) => slot.weekday === isoWeekday(day) && serves(slot, wanted)).map((slot) => instantOf(day, slot.time).getTime())
  );
  const ahead = [...new Set(instants)].filter((instant) => instant > now.getTime());
  ahead.sort((a, b) => a - b);
  return ahead.map((instant) => new Date(instant));
}

interface WaitingPost {
  scheduled_at: Date;
}

/** The next posting times nothing is waiting for on these networks. */
export async function nextFreeTimes(platforms: readonly SocialPlatform[], count: number, now = new Date()): Promise<string[]> {
  const { posting_times: slots } = await loadCalendarSettings();
  const ahead = upcomingTimes(slots, platforms, now);
  if (ahead.length === 0) return [];
  const waiting = await SocialScheduledPostModel.find({
    status: { $in: ['SCHEDULED', 'PENDING_APPROVAL'] },
    scheduled_at: { $gte: now },
    ...(platforms.length > 0 ? { 'targets.platform': { $in: platforms } } : {}),
  })
    .select('scheduled_at')
    .lean<WaitingPost[]>();
  const taken = new Set(waiting.map((post) => minuteOf(post.scheduled_at)));
  const limit = Math.max(1, Math.min(MAX_TIMES, count));
  return ahead
    .filter((time) => !taken.has(minuteOf(time)))
    .slice(0, limit)
    .map((time) => time.toISOString());
}

interface EngagedPost {
  published_at: Date;
  engagement?: number | null;
}

export interface SuggestedTime {
  weekday: number;
  time: string;
  average_engagement: number;
  posts: number;
}

/** The hours of the week past posts did best at, on the network's last 90 days. */
export async function suggestedTimes(platform?: SocialPlatform | null, now = new Date()): Promise<SuggestedTime[]> {
  const posts = await SocialPostModel.find({ published_at: { $gte: new Date(now.getTime() - LOOK_BACK_MS) }, ...(platform ? { platform } : {}) })
    .select('published_at engagement')
    .lean<EngagedPost[]>();
  const hours = [...groupBy(posts, (post) => appFormat(post.published_at, 'i HH'))].flatMap(([key, own]) => {
    const [weekday, hour] = key.split(' ');
    const total = own.reduce((sum, post) => sum + (post.engagement ?? 0), 0);
    if (own.length < MIN_POSTS || total === 0) return [];
    return [{ weekday: Number(weekday), time: `${hour}:00`, average_engagement: Math.round((total / own.length) * 10) / 10, posts: own.length }];
  });
  hours.sort((a, b) => b.average_engagement - a.average_engagement);
  return hours.slice(0, SUGGESTIONS);
}

/** The admin's week around `now`, Monday to the next Monday. */
export function weekOf(now: Date): { start: Date; end: Date } {
  const start = daysAfter(startOfAppDay(now), 1 - isoWeekday(now));
  return { start, end: daysAfter(start, WEEK_DAYS) };
}

export interface GoalProgress {
  platform: SocialPlatform;
  goal: number;
  /** Out on the network this week, however they were posted. */
  published: number;
  /** Waiting in Duncit for later this week. */
  planned: number;
}

/** This week against each network's goal. */
export async function weeklyGoals(now = new Date()): Promise<GoalProgress[]> {
  const { weekly_goals: goals } = await loadCalendarSettings();
  if (goals.length === 0) return [];
  const { start, end } = weekOf(now);
  const [out, waiting] = await Promise.all([
    SocialPostModel.aggregate<{ _id: string; posts: number }>([
      { $match: { published_at: { $gte: start, $lt: end } } },
      { $group: { _id: '$platform', posts: { $sum: 1 } } },
    ]),
    SocialScheduledPostModel.aggregate<{ _id: string; posts: number }>([
      { $match: { status: { $in: ['SCHEDULED', 'PENDING_APPROVAL'] }, scheduled_at: { $gte: start, $lt: end } } },
      { $unwind: '$targets' },
      { $match: { 'targets.status': 'PENDING' } },
      { $group: { _id: '$targets.platform', posts: { $sum: 1 } } },
    ]),
  ]);
  const published = new Map(out.map((row) => [row._id, row.posts]));
  const planned = new Map(waiting.map((row) => [row._id, row.posts]));
  return goals.map(({ platform, posts }) => ({ platform, goal: posts, published: published.get(platform) ?? 0, planned: planned.get(platform) ?? 0 }));
}
