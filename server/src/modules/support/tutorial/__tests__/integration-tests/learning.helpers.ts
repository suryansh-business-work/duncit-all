import { makeContext } from '@test/harness';
import { UserModel } from '@modules/access/user/user.model';
import { LearningDayModel, LearningProgressModel } from '../../learningProgress.model';
import { newId, tutorial } from './tutorial.helpers';

/** The moment the reports are read at: 11:30 on this day in the admin's time zone. */
export const NOW = new Date('2026-12-20T06:00:00.000Z');
export const TODAY = '2026-12-20';

/** A day this many days before today (yyyy-MM-dd). */
export const daysAgo = (days: number): string => {
  const date = new Date(NOW);
  date.setUTCDate(date.getUTCDate() - days);
  return date.toISOString().slice(0, 10);
};

export interface StaffUser {
  id: string;
  roles: string[];
  ctx: ReturnType<typeof makeContext>;
}

/** A person with an account (a name and an email) and the roles the server reads from it. */
export async function staffUser(first: string, roles: string[], metadata: Record<string, unknown> = {}): Promise<StaffUser> {
  const user = await UserModel.create({
    auth: { email: `${first.toLowerCase()}-${newId()}@example.com` },
    profile: { first_name: first, last_name: 'Tester' },
    metadata: { role_keys: roles, ...metadata },
  });
  const id = String(user._id);
  return { id, roles, ctx: makeContext({ id, roles }) };
}

/** A published staff video of a portal. */
export const portalVideo = (portal: string, title: string, over: Record<string, unknown> = {}) =>
  tutorial({ title, audience: 'STAFF', portal, playlist: 'Basics', duration_sec: 100, ...over });

interface ProgressOver {
  completed?: boolean;
  watched_sec?: number;
  position_sec?: number;
  completed_at?: Date | null;
  completed_manual?: boolean;
  watch_seconds?: number;
  wall_seconds?: number;
  last_watched_at?: Date;
}

/** The running state of one person on one video, as the heartbeat would have left it. */
export const progressOf = (user: string, video: string, over: ProgressOver = {}) =>
  LearningProgressModel.create({
    user_id: user,
    tutorial_id: video,
    watched_sec: over.completed ? 100 : 0,
    last_watched_at: over.last_watched_at ?? NOW,
    ...(over.completed ? { completed_at: NOW } : {}),
    ...over,
  });

interface DayOver {
  portal?: string | null;
  played_sec?: number;
  wall_sec?: number;
  fast_sec?: number;
  hidden_sec?: number;
  muted_sec?: number;
  skipped_sec?: number;
  skip_count?: number;
  speed_sum?: number;
  max_speed?: number;
  sessions?: number;
  completions?: number;
  at?: Date;
}

/** What one person did with one video on one day, as the heartbeat would have summed it. */
export function dayOf(user: string, video: string, day: string, over: DayOver = {}) {
  const { at, ...figures } = over;
  const when = at ?? new Date(`${day}T06:00:00.000Z`);
  return LearningDayModel.create({
    user_id: user,
    tutorial_id: video,
    day,
    portal: 'crm',
    played_sec: 600,
    wall_sec: 600,
    sessions: 1,
    speed_sum: figures.played_sec ?? 600,
    max_speed: 1,
    first_at: when,
    last_at: when,
    ...figures,
  });
}

export type Library = Awaited<ReturnType<typeof library>>;

/** Three CRM videos of 100, 200 and 300 seconds and one finance video. */
export async function library() {
  const one = await portalVideo('crm', 'One');
  const two = await portalVideo('crm', 'Two', { duration_sec: 200 });
  const three = await portalVideo('crm', 'Three', { duration_sec: 300 });
  const money = await portalVideo('finance', 'Refunds');
  return { one, two, three, money };
}

/** Three days in a row, a hundred seconds of each of the three videos, the first one finished: nothing to flag. */
export async function steady(person: { id: string }, v: Library) {
  await progressOf(person.id, v.one.id, { completed: true, wall_seconds: 100 });
  await dayOf(person.id, v.one.id, TODAY, { played_sec: 100, wall_sec: 100 });
  await dayOf(person.id, v.two.id, daysAgo(1), { played_sec: 100, wall_sec: 100 });
  await dayOf(person.id, v.three.id, daysAgo(2), { played_sec: 100, wall_sec: 100 });
}

/** The same three days, with a skip, a fast video and a completion ticked by hand. */
export async function flagged(person: { id: string }, v: Library) {
  await progressOf(person.id, v.one.id, { completed: true, completed_manual: true, wall_seconds: 100 });
  await dayOf(person.id, v.one.id, TODAY, { played_sec: 100, wall_sec: 100 });
  await dayOf(person.id, v.two.id, daysAgo(1), { played_sec: 100, wall_sec: 100, skipped_sec: 80, skip_count: 2 });
  await dayOf(person.id, v.three.id, daysAgo(2), { played_sec: 100, wall_sec: 100, fast_sec: 90, speed_sum: 300, max_speed: 3 });
}
