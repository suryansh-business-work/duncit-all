import { GraphQLError } from 'graphql';
import type { Types } from 'mongoose';
import { appFormat } from '@utils/app-time';
import { validate } from '@utils/validate';
import { TutorialModel } from './tutorial.model';
import { canWatch } from './tutorial.audience';
import { isDuplicateKey, notFound, toObjectId } from './tutorial.mappers';
import { tutorialEngagementService } from './tutorialEngagement.service';
import { applyBeat, applyManual, emptyState, type DayEffect, type ProgressState } from './learningBeat';
import { learningHeartbeatSchema, type LearningHeartbeatInput } from './learningBeat.validator';
import { LearningDayModel, LearningProgressModel, type ILearningProgress } from './learningProgress.model';
import { END_SLACK_SEC, MAX_WRITE_ATTEMPTS, round1 } from './learning.constants';

/**
 * Watch tracking: the heartbeat and the manual tick. The rules live in
 * learningBeat (pure); this file reads, applies and writes them safely:
 * compare-and-swap on the row's `rev`, so two beats racing on one video never
 * lose each other, and a replayed beat is recognised by its session and ignored.
 */

const refuse = (message: string, code = 'BAD_USER_INPUT', field?: string) =>
  new GraphQLError(message, { extensions: { code, ...(field ? { field } : {}) } });

/** The fields of a stored row that make up its state. */
export function toState(row: ILearningProgress): ProgressState {
  return {
    ranges: (row.ranges ?? []).map(({ start, end }) => ({ start, end })),
    watched_sec: row.watched_sec ?? 0,
    position_sec: row.position_sec ?? 0,
    completed: row.completed === true,
    completed_at: row.completed_at ?? null,
    completed_manual: row.completed_manual === true,
    watch_seconds: row.watch_seconds ?? 0,
    wall_seconds: row.wall_seconds ?? 0,
    fast_seconds: row.fast_seconds ?? 0,
    hidden_seconds: row.hidden_seconds ?? 0,
    muted_seconds: row.muted_seconds ?? 0,
    skip_count: row.skip_count ?? 0,
    skipped_sec: row.skipped_sec ?? 0,
    speed_sum: row.speed_sum ?? 0,
    max_speed: row.max_speed ?? 0,
    session_count: row.session_count ?? 0,
    sessions: (row.sessions ?? []).map(({ id, last_seq, started_at, wall_sum }) => ({ id, last_seq, started_at, wall_sum: wall_sum ?? 0 })),
    first_watched_at: row.first_watched_at ?? null,
    last_watched_at: row.last_watched_at ?? null,
  };
}

/** What the signed-in person sees of their own progress. */
export function toMyProgress(state: ProgressState, duration: number) {
  return {
    position_sec: state.position_sec,
    watched_pct: duration > 0 ? round1(Math.min(100, (state.watched_sec / duration) * 100)) : 0,
    completed: state.completed,
    watch_seconds: Math.round(state.watch_seconds),
    last_watched_at: state.last_watched_at ? state.last_watched_at.toISOString() : null,
  };
}

interface Watchable {
  id: Types.ObjectId;
  duration: number;
  portal: string | null;
}

/** A published video this person may watch; to anyone else it does not exist. */
async function loadWatchable(tutorialId: string, roles: readonly string[]): Promise<Watchable> {
  const _id = toObjectId(tutorialId, 'tutorial_id');
  const doc = await TutorialModel.findOne({ _id, status: 'PUBLISHED' }).select('audience portal duration_sec').lean();
  if (!doc || !canWatch(doc, roles)) throw notFound('Tutorial');
  return { id: _id, duration: doc.duration_sec ?? 0, portal: doc.portal || null };
}

interface Decision<X> {
  state: ProgressState;
  extra: X;
}

interface Written<X> {
  /** What was written; null when the decision was to change nothing. */
  saved: Decision<X> | null;
  /** The row as it stands after the call (null when there is none yet). */
  current: ProgressState | null;
}

/**
 * Reads the row, lets `decide` build its next state, and writes it only if no
 * one else wrote in between (compare-and-swap on `rev`); otherwise reads again
 * and decides again, so a beat is judged against the freshest state.
 */
async function writeProgress<X>(
  user_id: Types.ObjectId,
  tutorial_id: Types.ObjectId,
  decide: (current: ProgressState | null) => Decision<X> | null
): Promise<Written<X>> {
  for (let attempt = 0; attempt < MAX_WRITE_ATTEMPTS; attempt += 1) {
    const row = await LearningProgressModel.findOne({ user_id, tutorial_id }).lean<ILearningProgress | null>();
    const current = row ? toState(row) : null;
    const decision = decide(current);
    if (!decision) return { saved: null, current };
    if (!row) {
      try {
        await LearningProgressModel.create({ user_id, tutorial_id, ...decision.state, rev: 1 });
        return { saved: decision, current: decision.state };
      } catch (error) {
        // Another beat created the row first: decide again on top of it.
        if (!isDuplicateKey(error)) throw error;
        continue;
      }
    }
    const swapped = await LearningProgressModel.updateOne({ _id: row._id, rev: row.rev }, { $set: decision.state, $inc: { rev: 1 } });
    if (swapped.matchedCount === 1) return { saved: decision, current: decision.state };
  }
  throw refuse('Your progress is being saved from another tab. Try again.', 'CONFLICT');
}

/** The numbers one beat adds to its day, left out when zero. */
function dayUpdate(effect: DayEffect, portal: string | null, now: Date) {
  const increments: Record<string, number> = {
    played_sec: effect.played_sec,
    wall_sec: effect.wall_sec,
    ...(effect.fast_sec > 0 ? { fast_sec: effect.fast_sec } : {}),
    ...(effect.hidden_sec > 0 ? { hidden_sec: effect.hidden_sec } : {}),
    ...(effect.muted_sec > 0 ? { muted_sec: effect.muted_sec } : {}),
    ...(effect.skip_count > 0 ? { skip_count: effect.skip_count, skipped_sec: effect.skipped_sec } : {}),
    ...(effect.speed_sum > 0 ? { speed_sum: effect.speed_sum } : {}),
    ...(effect.new_session ? { sessions: 1 } : {}),
    ...(effect.completed ? { completions: 1 } : {}),
  };
  return {
    $inc: increments,
    $max: { last_at: now, ...(effect.max_speed > 0 ? { max_speed: effect.max_speed } : {}) },
    $min: { first_at: now },
    $setOnInsert: { portal },
  };
}

/** Adds the effect to the person's day (in the admin's time zone). Two first writers of a day race on the unique key: the loser adds on top. */
async function recordDay(user_id: Types.ObjectId, tutorial_id: Types.ObjectId, portal: string | null, effect: DayEffect, now: Date): Promise<void> {
  const key = { user_id, tutorial_id, day: appFormat(now, 'yyyy-MM-dd') };
  const update = dayUpdate(effect, portal, now);
  try {
    await LearningDayModel.updateOne(key, update, { upsert: true });
  } catch (error) {
    if (!isDuplicateKey(error)) throw error;
    await LearningDayModel.updateOne(key, update, { upsert: true });
  }
}

/** A position or jump must lie inside the video (the player may round past its end by a second). */
function assertInsideVideo(beat: LearningHeartbeatInput, duration: number): void {
  if (duration <= 0) return;
  const limit = duration + END_SLACK_SEC;
  const named: [string, number | null | undefined][] = [
    ['position_sec', beat.position_sec],
    ['seek_from_sec', beat.seek_from_sec],
    ['seek_to_sec', beat.seek_to_sec],
  ];
  for (const [field, value] of named) {
    if (typeof value === 'number' && value > limit) throw refuse(`${field} is past the end of the video`, 'BAD_USER_INPUT', field);
  }
}

const NOTHING: DayEffect = {
  played_sec: 0,
  wall_sec: 0,
  fast_sec: 0,
  hidden_sec: 0,
  muted_sec: 0,
  skip_count: 0,
  skipped_sec: 0,
  speed_sum: 0,
  max_speed: 0,
  new_session: false,
  completed: true,
};

export const learningProgressService = {
  /**
   * One heartbeat. Validated, bounded by the clock, applied once per (session,
   * seq), and completion is worked out from the ranges played — never read from
   * the client. A completion earned here marks the video watched, once.
   */
  async heartbeat(userId: string, roles: readonly string[], input: unknown, now = new Date()) {
    const beat = await validate(learningHeartbeatSchema, input);
    const video = await loadWatchable(beat.tutorial_id, roles);
    assertInsideVideo(beat, video.duration);
    const user_id = toObjectId(userId, 'user');
    const written = await writeProgress(user_id, video.id, (current) => {
      const outcome = applyBeat(current, beat, video.duration, now);
      return outcome.replay ? null : { state: outcome.state, extra: { effect: outcome.effect, earned: outcome.earned } };
    });
    if (written.saved) {
      await recordDay(user_id, video.id, video.portal, written.saved.extra.effect, now);
      if (written.saved.extra.earned) await tutorialEngagementService.markWatched(userId, String(video.id), false, roles);
    }
    const state = written.current ?? emptyState();
    return { completed: state.completed, watched_pct: toMyProgress(state, video.duration).watched_pct, position_sec: state.position_sec };
  },

  /** The tick by hand. Taking back a tick is only for a tick made by hand: a completion earned by watching is evidence and stays. */
  async setCompleted(userId: string, roles: readonly string[], tutorialId: string, completed: boolean, now = new Date()) {
    const video = await loadWatchable(tutorialId, roles);
    const user_id = toObjectId(userId, 'user');
    const written = await writeProgress(user_id, video.id, (current) => {
      const outcome = applyManual(current, completed, now);
      if (outcome.kind === 'earned') {
        throw refuse('You completed this video by watching it, so it cannot be un-ticked.', 'BAD_USER_INPUT', 'completed');
      }
      return outcome.kind === 'changed' ? { state: outcome.state, extra: null } : null;
    });
    if (written.saved && completed) {
      await recordDay(user_id, video.id, video.portal, NOTHING, now);
      await tutorialEngagementService.markWatched(userId, String(video.id), true, roles);
    }
    return toMyProgress(written.current ?? emptyState(), video.duration);
  },
};
