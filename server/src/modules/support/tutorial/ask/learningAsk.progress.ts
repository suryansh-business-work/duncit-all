import { Types } from 'mongoose';
import { LearningProgressModel } from '../learningProgress.model';
import { TutorialViewModel } from '../tutorialEngagement.model';

/**
 * THE SEAM to what a person has learned: the one place Ask AI reads "which
 * videos has this person watched". It answers by recording (tutorial id), and
 * the retrieval folds the two recordings of a pair into one video.
 *
 *  - `completed` — the person finished it: the watch tracker's `completed`
 *    (earned by playing about nine tenths of it, or ticked by hand), or a
 *    watched mark that was played through.
 *  - `watched` — they started it: the tracker holds real watched seconds for
 *    it, or they marked it watched from the menu without playing it through
 *    (the "Watched" mark every video row shows as `watched_by_me`).
 *
 * Two collections, both real evidence of watching: the watch tracker's
 * progress rows (learningProgress.model, written by the heartbeat service) and
 * the watched marks (tutorialEngagement.model, which the tracker itself writes
 * when a completion is earned). A bare "play" record is NOT read: pressing play
 * is not watching.
 */

export type WatchLevel = 'completed' | 'watched';

/** Which of two answers for one recording wins: finishing it beats starting it. */
export const WATCH_RANK: Record<WatchLevel, number> = { watched: 1, completed: 2 };

/** Keeps the higher of two answers for one recording. */
function remember(levels: Map<string, WatchLevel>, id: unknown, level: WatchLevel): void {
  const key = String(id);
  const seen = levels.get(key);
  if (!seen || WATCH_RANK[level] > WATCH_RANK[seen]) levels.set(key, level);
}

/** The recordings this person has watched, each with how far they got. Nothing for an id that names nobody. */
export async function watchedTutorialIds(userId: string): Promise<Map<string, WatchLevel>> {
  const levels = new Map<string, WatchLevel>();
  if (!Types.ObjectId.isValid(userId)) return levels;
  const user_id = new Types.ObjectId(userId);
  const [tracked, marked] = await Promise.all([
    LearningProgressModel.find({ user_id, $or: [{ completed: true }, { watched_sec: { $gt: 0 } }] })
      .select('tutorial_id completed')
      .lean<{ tutorial_id: unknown; completed?: boolean }[]>(),
    TutorialViewModel.find({ user_id }).select('tutorial_id completed').lean<{ tutorial_id: unknown; completed?: boolean }[]>(),
  ]);
  for (const row of tracked) remember(levels, row.tutorial_id, row.completed ? 'completed' : 'watched');
  for (const row of marked) remember(levels, row.tutorial_id, row.completed ? 'completed' : 'watched');
  return levels;
}
