import {
  COMPLETE_SHARE,
  ENDED_SHARE,
  FAST_SPEED,
  MAX_SESSIONS,
  PLAYED_TOLERANCE,
  SKIP_MIN_SEC,
  WALL_SLACK_SEC,
  round3,
} from './learning.constants';
import { addRange, coveredSeconds, type WatchedRange } from './learningRanges';

/**
 * What a person's heartbeats add up to for one video — the pure half of watch
 * tracking, so every rule is testable without a database. The server never
 * takes the client's word for completion: it derives it from the ranges the
 * beats prove were played, and it bounds each beat by the time that really
 * passed on its own clock.
 */

/** One player session on one video, kept so a replayed beat is recognised. */
export interface LearningSession {
  id: string;
  last_seq: number;
  started_at: Date;
  /** Clock seconds this session has reported so far. */
  wall_sum: number;
}

export interface ProgressState {
  ranges: WatchedRange[];
  watched_sec: number;
  position_sec: number;
  completed: boolean;
  completed_at: Date | null;
  /** Ticked by hand and not (yet) earned by watching. */
  completed_manual: boolean;
  /** Seconds of video played, replays included. */
  watch_seconds: number;
  /** Clock seconds spent. */
  wall_seconds: number;
  fast_seconds: number;
  hidden_seconds: number;
  muted_seconds: number;
  skip_count: number;
  skipped_sec: number;
  /** Sum of speed x seconds played: divided by watch_seconds it is the average speed. */
  speed_sum: number;
  max_speed: number;
  session_count: number;
  sessions: LearningSession[];
  first_watched_at: Date | null;
  last_watched_at: Date | null;
}

export const emptyState = (): ProgressState => ({
  ranges: [],
  watched_sec: 0,
  position_sec: 0,
  completed: false,
  completed_at: null,
  completed_manual: false,
  watch_seconds: 0,
  wall_seconds: 0,
  fast_seconds: 0,
  hidden_seconds: 0,
  muted_seconds: 0,
  skip_count: 0,
  skipped_sec: 0,
  speed_sum: 0,
  max_speed: 0,
  session_count: 0,
  sessions: [],
  first_watched_at: null,
  last_watched_at: null,
});

export interface BeatInput {
  session_id: string;
  seq: number;
  position_sec: number;
  played_sec: number;
  wall_sec: number;
  speed: number;
  muted?: boolean | null;
  tab_hidden?: boolean | null;
  seek_from_sec?: number | null;
  seek_to_sec?: number | null;
  ended?: boolean | null;
}

/** What one beat adds to the person's day, so the rollup never has to re-read the state. */
export interface DayEffect {
  played_sec: number;
  wall_sec: number;
  fast_sec: number;
  hidden_sec: number;
  muted_sec: number;
  skip_count: number;
  skipped_sec: number;
  speed_sum: number;
  max_speed: number;
  new_session: boolean;
  completed: boolean;
}

export type BeatOutcome =
  | { replay: true }
  | {
      replay: false;
      state: ProgressState;
      effect: DayEffect;
      /** Completion was just earned by watching: the video is marked watched. */
      earned: boolean;
    };

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/** Whether the ranges prove the video was watched. */
export function earnsCompletion(watched: number, duration: number, ended: boolean): boolean {
  return duration > 0 && (watched >= duration * COMPLETE_SHARE || (ended && watched >= duration * ENDED_SHARE));
}

/**
 * Applies one heartbeat. A beat whose (session, seq) was already applied — a
 * retry, a double send — changes nothing. A beat claims no more clock time than
 * its session has really been open, and no more video than that time allows at
 * the speed it reports.
 */
export function applyBeat(prev: ProgressState | null, beat: BeatInput, duration: number, now: Date): BeatOutcome {
  const state = prev ?? emptyState();
  const known = state.sessions.find((session) => session.id === beat.session_id);
  if (known && beat.seq <= known.last_seq) return { replay: true };

  const startedAt = known?.started_at ?? new Date(now.getTime() - beat.wall_sec * 1000);
  const elapsed = (now.getTime() - startedAt.getTime()) / 1000;
  const wall = Math.min(beat.wall_sec, Math.max(0, elapsed + WALL_SLACK_SEC - (known?.wall_sum ?? 0)));
  const scale = beat.wall_sec > 0 ? wall / beat.wall_sec : 1;
  const played = Math.min(beat.played_sec * scale, wall * beat.speed * PLAYED_TOLERANCE);

  const ceiling = duration > 0 ? duration : Number.POSITIVE_INFINITY;
  const position = clamp(beat.position_sec, 0, ceiling);
  const seek =
    typeof beat.seek_from_sec === 'number' && typeof beat.seek_to_sec === 'number'
      ? { from: beat.seek_from_sec, to: beat.seek_to_sec }
      : null;

  // Played after the jump ends at the playhead; whatever is left was played before it.
  const after = seek ? clamp(position - seek.to, 0, played) : played;
  const before = played - after;
  let ranges = state.ranges;
  if (after > 0) ranges = addRange(ranges, position - after, position, duration);
  if (seek && before > 0) ranges = addRange(ranges, seek.from - before, seek.from, duration);

  const jump = seek ? seek.to - seek.from : 0;
  const skipped = seek && jump > SKIP_MIN_SEC ? Math.min(jump, Math.max(0, ceiling - seek.from)) : 0;
  const fast = beat.speed > FAST_SPEED ? played : 0;
  const hidden = beat.tab_hidden ? wall : 0;
  const muted = beat.muted ? wall : 0;

  const watched = coveredSeconds(ranges);
  const earned = earnsCompletion(watched, duration, beat.ended === true);
  const becameCompleted = earned && !state.completed;
  const becameEarned = earned && (!state.completed || state.completed_manual);

  const session: LearningSession = {
    id: beat.session_id,
    last_seq: beat.seq,
    started_at: startedAt,
    wall_sum: round3((known?.wall_sum ?? 0) + wall),
  };
  const maxSpeed = played > 0 ? Math.max(state.max_speed, beat.speed) : state.max_speed;

  const next: ProgressState = {
    ranges,
    watched_sec: watched,
    position_sec: round3(position),
    completed: state.completed || earned,
    completed_at: becameEarned ? now : state.completed_at,
    completed_manual: earned ? false : state.completed_manual,
    watch_seconds: round3(state.watch_seconds + played),
    wall_seconds: round3(state.wall_seconds + wall),
    fast_seconds: round3(state.fast_seconds + fast),
    hidden_seconds: round3(state.hidden_seconds + hidden),
    muted_seconds: round3(state.muted_seconds + muted),
    skip_count: state.skip_count + (skipped > 0 ? 1 : 0),
    skipped_sec: round3(state.skipped_sec + skipped),
    speed_sum: round3(state.speed_sum + beat.speed * played),
    max_speed: maxSpeed,
    session_count: state.session_count + (known ? 0 : 1),
    sessions: [...state.sessions.filter((item) => item.id !== beat.session_id), session].slice(-MAX_SESSIONS),
    first_watched_at: state.first_watched_at ?? now,
    last_watched_at: now,
  };
  const effect: DayEffect = {
    played_sec: round3(played),
    wall_sec: round3(wall),
    fast_sec: round3(fast),
    hidden_sec: round3(hidden),
    muted_sec: round3(muted),
    skip_count: skipped > 0 ? 1 : 0,
    skipped_sec: round3(skipped),
    speed_sum: round3(beat.speed * played),
    max_speed: played > 0 ? beat.speed : 0,
    new_session: !known,
    completed: becameCompleted,
  };
  return { replay: false, state: next, effect, earned: becameEarned };
}

export type ManualOutcome =
  /** Nothing to change (already ticked, or nothing to untick). */
  | { kind: 'same'; state: ProgressState }
  | { kind: 'changed'; state: ProgressState }
  /** Completed by watching: the record is evidence and is never cleared. */
  | { kind: 'earned'; state: ProgressState };

/** The "mark as done" tick, and taking a tick back. Only a tick made by hand can be taken back. */
export function applyManual(prev: ProgressState | null, completed: boolean, now: Date): ManualOutcome {
  const state = prev ?? emptyState();
  if (completed) {
    if (state.completed) return { kind: 'same', state };
    return { kind: 'changed', state: { ...state, completed: true, completed_manual: true, completed_at: now } };
  }
  if (!state.completed) return { kind: 'same', state };
  if (!state.completed_manual) return { kind: 'earned', state };
  return { kind: 'changed', state: { ...state, completed: false, completed_manual: false, completed_at: null } };
}
