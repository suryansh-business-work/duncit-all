import { Types } from 'mongoose';
import { STAFF_LEARNING_PORTALS } from './tutorial.audience';
import { LearningDayModel, LearningProgressModel, type ILearningProgress } from './learningProgress.model';
import type { DayTotals } from './learningFigures';

/**
 * Reads of the two tracking collections, grouped by the database so a page of a
 * report is a handful of queries however many people and days it covers. Only
 * days of videos filed under a staff portal count as learning: a member app
 * tutorial watched by a staff member is not part of their training.
 */

export interface DayRow extends DayTotals {
  /** The last moment of study on the day. */
  last_at: Date;
}

/** user id -> day (yyyy-MM-dd) -> what they played that day, over every video. */
export type UserDays = Map<string, Map<string, DayRow>>;

/** These portals only; left out, any staff portal. An empty list matches nothing. */
const portalFilter = (portals: readonly string[] | null | undefined) => ({ portal: { $in: [...(portals ?? STAFF_LEARNING_PORTALS)] } });

/** Every day of study of these people, in every video of the portal (or of any staff portal). */
export async function userDays(userIds: readonly Types.ObjectId[], portals?: readonly string[] | null): Promise<UserDays> {
  if (userIds.length === 0) return new Map();
  const rows = await LearningDayModel.aggregate<{
    _id: { user: Types.ObjectId; day: string };
    played_sec: number;
    fast_sec: number;
    completions: number;
    last_at: Date;
  }>([
    { $match: { user_id: { $in: [...userIds] }, ...portalFilter(portals) } },
    {
      $group: {
        _id: { user: '$user_id', day: '$day' },
        played_sec: { $sum: '$played_sec' },
        fast_sec: { $sum: '$fast_sec' },
        completions: { $sum: '$completions' },
        last_at: { $max: '$last_at' },
      },
    },
  ]);
  const byUser: UserDays = new Map();
  for (const row of rows) {
    const user = String(row._id.user);
    const days = byUser.get(user) ?? new Map<string, DayRow>();
    days.set(row._id.day, { played_sec: row.played_sec, fast_sec: row.fast_sec, completions: row.completions, last_at: row.last_at });
    byUser.set(user, days);
  }
  return byUser;
}

/** What one person did with one recording over a period. */
export interface VideoSum {
  user_id: string;
  tutorial_id: string;
  played_sec: number;
  wall_sec: number;
  fast_sec: number;
  hidden_sec: number;
  muted_sec: number;
  skip_count: number;
  skipped_sec: number;
  speed_sum: number;
  max_speed: number;
  sessions: number;
  completions: number;
  first_at: Date;
  last_at: Date;
}

/** Per person and recording, summed over the days from..to (yyyy-MM-dd, both included). */
export async function videoSums(userIds: readonly Types.ObjectId[], from: string, to: string, portals?: readonly string[] | null): Promise<VideoSum[]> {
  if (userIds.length === 0) return [];
  const rows = await LearningDayModel.aggregate<Omit<VideoSum, 'user_id' | 'tutorial_id'> & { _id: { user: Types.ObjectId; tutorial: Types.ObjectId } }>([
    { $match: { user_id: { $in: [...userIds] }, day: { $gte: from, $lte: to }, ...portalFilter(portals) } },
    {
      $group: {
        _id: { user: '$user_id', tutorial: '$tutorial_id' },
        played_sec: { $sum: '$played_sec' },
        wall_sec: { $sum: '$wall_sec' },
        fast_sec: { $sum: '$fast_sec' },
        hidden_sec: { $sum: '$hidden_sec' },
        muted_sec: { $sum: '$muted_sec' },
        skip_count: { $sum: '$skip_count' },
        skipped_sec: { $sum: '$skipped_sec' },
        speed_sum: { $sum: '$speed_sum' },
        max_speed: { $max: '$max_speed' },
        sessions: { $sum: '$sessions' },
        completions: { $sum: '$completions' },
        first_at: { $min: '$first_at' },
        last_at: { $max: '$last_at' },
      },
    },
  ]);
  return rows.map(({ _id, ...sum }) => ({ ...sum, user_id: String(_id.user), tutorial_id: String(_id.tutorial) }));
}

export type ProgressRow = Pick<
  ILearningProgress,
  'user_id' | 'tutorial_id' | 'completed' | 'completed_at' | 'completed_manual' | 'watched_sec' | 'position_sec' | 'wall_seconds' | 'last_watched_at'
>;

/** The progress rows of these people, on these recordings. */
export async function progressRows(userIds: readonly Types.ObjectId[], tutorialIds: readonly string[]): Promise<ProgressRow[]> {
  if (userIds.length === 0 || tutorialIds.length === 0) return [];
  return LearningProgressModel.find({ user_id: { $in: [...userIds] }, tutorial_id: { $in: [...tutorialIds] } })
    .select('user_id tutorial_id completed completed_at completed_manual watched_sec position_sec wall_seconds last_watched_at')
    .lean<ProgressRow[]>();
}

/** user id -> the recordings (ids) they have completed, among these. */
export async function completedBy(userIds: readonly Types.ObjectId[], tutorialIds: readonly string[]): Promise<Map<string, Set<string>>> {
  if (userIds.length === 0 || tutorialIds.length === 0) return new Map();
  const rows = await LearningProgressModel.aggregate<{ _id: Types.ObjectId; ids: Types.ObjectId[] }>([
    { $match: { user_id: { $in: [...userIds] }, tutorial_id: { $in: tutorialIds.map((id) => new Types.ObjectId(id)) }, completed: true } },
    { $group: { _id: '$user_id', ids: { $addToSet: '$tutorial_id' } } },
  ]);
  return new Map(rows.map((row) => [String(row._id), new Set(row.ids.map(String))]));
}

/** user id -> recording id -> its progress row. */
export function progressByUser(rows: readonly ProgressRow[]): Map<string, Map<string, ProgressRow>> {
  const byUser = new Map<string, Map<string, ProgressRow>>();
  for (const row of rows) {
    const user = String(row.user_id);
    const own = byUser.get(user) ?? new Map<string, ProgressRow>();
    own.set(String(row.tutorial_id), row);
    byUser.set(user, own);
  }
  return byUser;
}
