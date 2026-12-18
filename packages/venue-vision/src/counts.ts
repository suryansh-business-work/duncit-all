import type { CrossingEvent, StreamGap } from './types';

/**
 * The running footfall for one camera stream and the batches it syncs.
 *
 * Batches tile time: each covers [from, to) with `from` the previous batch's
 * `to`, so the server can tell "nobody came in" (a batch with zero events)
 * from "we were not counting" (a gap). A batch keeps its id across retries —
 * the id is the stream, the sequence number and a hash of the content — so the
 * server can drop a duplicate upload, and a phone that lost its state and
 * restarted at sequence 0 can never collide with an earlier batch.
 */

export interface CountsConfig {
  /** No frame for longer than this is a stream gap; counts are stale meanwhile. */
  gapMs: number;
  /** Seal a batch once it holds this many events… */
  maxBatchEvents: number;
  /** …or once its window is this long. */
  maxBatchMs: number;
}

export const DEFAULT_COUNTS_CONFIG: CountsConfig = {
  gapMs: 3_000,
  maxBatchEvents: 50,
  maxBatchMs: 60_000,
};

export interface CountBatch {
  id: string;
  streamId: string;
  seq: number;
  from: number;
  to: number;
  inCount: number;
  outCount: number;
  events: CrossingEvent[];
  gaps: StreamGap[];
}

export interface CountsState {
  streamId: string;
  seq: number;
  totalIn: number;
  totalOut: number;
  /** In − out, never below 0: an OUT nobody saw come in does not make the room negative. */
  insideNow: number;
  windowStart: number;
  openEvents: CrossingEvent[];
  openGaps: StreamGap[];
  /** Sealed and not yet acknowledged by the server, oldest first. */
  pending: CountBatch[];
  lastFrameAt: number;
  pausedAt: number | null;
}

export function createCountsState(streamId: string, startedAt: number): CountsState {
  'worklet';
  return {
    streamId,
    seq: 0,
    totalIn: 0,
    totalOut: 0,
    insideNow: 0,
    windowStart: startedAt,
    openEvents: [],
    openGaps: [],
    pending: [],
    lastFrameAt: startedAt,
    pausedAt: null,
  };
}

/** Notes a processed frame; a frame after a long silence closes a stream gap. */
export function recordFrame(state: CountsState, at: number, config: CountsConfig): { state: CountsState; gap: StreamGap | null } {
  'worklet';
  if (state.pausedAt !== null) return { state, gap: null };
  const gap: StreamGap | null = at - state.lastFrameAt > config.gapMs ? { start: state.lastFrameAt, end: at, reason: 'stream' } : null;
  const openGaps = gap ? [...state.openGaps, gap] : state.openGaps;
  return { state: { ...state, lastFrameAt: at, openGaps }, gap };
}

/** Adds crossings to the totals and the open batch. Ignored while paused. */
export function recordEvents(state: CountsState, events: readonly CrossingEvent[]): CountsState {
  'worklet';
  if (state.pausedAt !== null || events.length === 0) return state;
  let { totalIn, totalOut, insideNow } = state;
  for (const e of events) {
    if (e.direction === 'in') {
      totalIn += 1;
      insideNow += 1;
    } else {
      totalOut += 1;
      insideNow = Math.max(0, insideNow - 1);
    }
  }
  return { ...state, totalIn, totalOut, insideNow, openEvents: [...state.openEvents, ...events] };
}

/** Staff paused counting (e.g. a private event). Frames and crossings are ignored until `resumeCounting`. */
export function pauseCounting(state: CountsState, at: number): CountsState {
  'worklet';
  return state.pausedAt === null ? { ...state, pausedAt: at } : state;
}

/** Counting again; the paused window is recorded so it is never mistaken for a quiet hour. */
export function resumeCounting(state: CountsState, at: number): CountsState {
  'worklet';
  if (state.pausedAt === null) return state;
  const gap: StreamGap = { start: state.pausedAt, end: at, reason: 'paused' };
  return { ...state, pausedAt: null, lastFrameAt: at, openGaps: [...state.openGaps, gap] };
}

export interface StreamHealth {
  /** True when frames stopped arriving: show the counts as stale. */
  stale: boolean;
  /** When the current silence began (the last frame), or null when live or paused. */
  gapStartedAt: number | null;
}

/** For a UI timer: the gap a frame has not yet closed. */
export function streamHealth(state: CountsState, now: number, config: CountsConfig): StreamHealth {
  'worklet';
  const stale = state.pausedAt === null && now - state.lastFrameAt > config.gapMs;
  return { stale, gapStartedAt: stale ? state.lastFrameAt : null };
}

/** True when the open batch is full or its window has run its length. */
export function shouldSealBatch(state: CountsState, now: number, config: CountsConfig): boolean {
  'worklet';
  return state.openEvents.length >= config.maxBatchEvents || now - state.windowStart >= config.maxBatchMs;
}

/** FNV-1a, 32-bit, as 8 hex digits. Deterministic on every JS engine. */
export function fnv1a(text: string): string {
  'worklet';
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

function batchFingerprint(from: number, to: number, events: readonly CrossingEvent[], gaps: readonly StreamGap[]): string {
  'worklet';
  const e = events.map((x) => `${x.trackId}${x.direction === 'in' ? '+' : '-'}${x.at}`).join(',');
  const g = gaps.map((x) => `${x.reason}:${x.start}-${x.end}`).join(',');
  return `${from}|${to}|${e}|${g}`;
}

/**
 * Closes the open window at `at` into a batch — even an empty one, which is
 * the server's proof the camera was live — and queues it in `pending`.
 */
export function sealBatch(state: CountsState, at: number): { state: CountsState; batch: CountBatch } {
  'worklet';
  const seq = state.seq + 1;
  const from = state.windowStart;
  const events = state.openEvents;
  const gaps = state.openGaps;
  const batch: CountBatch = {
    id: `${state.streamId}:${seq}:${fnv1a(batchFingerprint(from, at, events, gaps))}`,
    streamId: state.streamId,
    seq,
    from,
    to: at,
    inCount: events.filter((e) => e.direction === 'in').length,
    outCount: events.filter((e) => e.direction === 'out').length,
    events,
    gaps,
  };
  const next = { ...state, seq, windowStart: at, openEvents: [], openGaps: [], pending: [...state.pending, batch] };
  return { state: next, batch };
}

/** The server stored this batch: stop retrying it. Unknown ids are ignored. */
export function ackBatch(state: CountsState, batchId: string): CountsState {
  'worklet';
  return { ...state, pending: state.pending.filter((b) => b.id !== batchId) };
}
