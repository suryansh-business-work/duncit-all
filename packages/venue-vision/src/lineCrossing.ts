import { anchorOf } from './geometry';
import type { AnchorPoint, CrossingEvent, Point, Track } from './types';

/**
 * The door line, normalized, and which side of it is the venue.
 *
 * `insideSign` is the sign of the cross product (p2 − p1) × (point − p1) for a
 * point inside. Build it from a tap with `lineWithInsidePoint` rather than by
 * hand; `flipLine` swaps IN and OUT.
 */
export interface CountingLine {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  insideSign: 1 | -1;
}

export interface LineCrossingConfig {
  /** Which point of the person is tested against the line. */
  anchor: AnchorPoint;
  /**
   * Hysteresis band: a point closer to the line than this (normalized) is on
   * NEITHER side, so someone standing on the line never flips sides.
   */
  deadBand: number;
  /** Consecutive frames on the new side before a side change is believed. */
  confirmFrames: number;
  /** A track counts at most once per this many ms. */
  cooldownMs: number;
  /** How far past either end of the segment (fraction of its length) still counts. */
  segmentMargin: number;
  /** A track not seen for this long is forgotten (its pending crossing, if any, is counted then). */
  forgetAfterMs: number;
}

export const DEFAULT_LINE_CROSSING_CONFIG: LineCrossingConfig = {
  anchor: 'feet',
  deadBand: 0.02,
  confirmFrames: 2,
  cooldownMs: 1500,
  segmentMargin: 0.1,
  forgetAfterMs: 5000,
};

type Side = -1 | 0 | 1;

export interface TrackSide {
  trackId: number;
  /** The believed side (1 inside, −1 outside, 0 not yet known). */
  side: Side;
  /** The side as of the last count (or the first sighting). */
  countedSide: Side;
  pendingSide: Side;
  pendingFrames: number;
  lastCountAt: number | null;
  lastSeenAt: number;
}

export interface LineState {
  tracks: TrackSide[];
}

export function createLineState(): LineState {
  'worklet';
  return { tracks: [] };
}

/** A line from a to b whose inside is the side `inside` lies on. */
export function lineWithInsidePoint(a: Point, b: Point, inside: Point): CountingLine {
  'worklet';
  const cross = (b.x - a.x) * (inside.y - a.y) - (b.y - a.y) * (inside.x - a.x);
  return { x1: a.x, y1: a.y, x2: b.x, y2: b.y, insideSign: cross < 0 ? -1 : 1 };
}

/** The same line with IN and OUT swapped. */
export function flipLine(line: CountingLine): CountingLine {
  'worklet';
  return { ...line, insideSign: line.insideSign === 1 ? -1 : 1 };
}

/**
 * 1 inside, −1 outside, 0 when the point is inside the dead band, beyond the
 * ends of the segment, or the line has no length.
 */
export function sideOfLine(line: CountingLine, point: Point, deadBand: number, segmentMargin: number): Side {
  'worklet';
  const dx = line.x2 - line.x1;
  const dy = line.y2 - line.y1;
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return 0;
  const t = ((point.x - line.x1) * dx + (point.y - line.y1) * dy) / len2;
  if (t < -segmentMargin || t > 1 + segmentMargin) return 0;
  const distance = ((dx * (point.y - line.y1) - dy * (point.x - line.x1)) / Math.sqrt(len2)) * line.insideSign;
  if (Math.abs(distance) < deadBand) return 0;
  return distance > 0 ? 1 : -1;
}

/** Moves the believed side only after `confirmFrames` consecutive frames on the other side. */
function advanceSide(prev: TrackSide, observed: Side, confirmFrames: number): TrackSide {
  'worklet';
  if (observed === 0) return prev;
  if (prev.side === 0) return { ...prev, side: observed, countedSide: observed, pendingSide: 0, pendingFrames: 0 };
  if (observed === prev.side) return { ...prev, pendingSide: 0, pendingFrames: 0 };
  const pendingFrames = prev.pendingSide === observed ? prev.pendingFrames + 1 : 1;
  if (pendingFrames >= confirmFrames) return { ...prev, side: observed, pendingSide: 0, pendingFrames: 0 };
  return { ...prev, pendingSide: observed, pendingFrames };
}

/**
 * Counts when the believed side differs from the side last counted and the
 * cooldown has passed. A reversal inside the cooldown is not lost: it waits,
 * and is counted when the cooldown ends if the person is still there — or
 * cancels out if they step back first. So a track's counts always alternate
 * IN/OUT and follow where the person actually ended up.
 */
function maybeCount(t: TrackSide, at: number, cooldownMs: number): { track: TrackSide; event: CrossingEvent | null } {
  'worklet';
  const cooled = t.lastCountAt === null || at - t.lastCountAt >= cooldownMs;
  if (t.side === t.countedSide || !cooled) return { track: t, event: null };
  const event: CrossingEvent = { trackId: t.trackId, direction: t.side === 1 ? 'in' : 'out', at };
  return { track: { ...t, countedSide: t.side, lastCountAt: at }, event };
}

function freshSide(trackId: number, at: number): TrackSide {
  'worklet';
  return { trackId, side: 0, countedSide: 0, pendingSide: 0, pendingFrames: 0, lastCountAt: null, lastSeenAt: at };
}

export interface LineStep {
  state: LineState;
  events: CrossingEvent[];
}

/**
 * One frame of counting. `tracks` are the tracker's confirmed tracks for this
 * frame; each person counts on their own, so a group walking in together
 * counts once each. `at` is the frame time in ms.
 */
export function stepLine(state: LineState, line: CountingLine, tracks: readonly Track[], at: number, config: LineCrossingConfig): LineStep {
  'worklet';
  const events: CrossingEvent[] = [];
  const next: TrackSide[] = [];
  for (const track of tracks) {
    const prev = state.tracks.find((s) => s.trackId === track.id) ?? freshSide(track.id, at);
    const observed = sideOfLine(line, anchorOf(track.box, config.anchor), config.deadBand, config.segmentMargin);
    const counted = maybeCount({ ...advanceSide(prev, observed, config.confirmFrames), lastSeenAt: at }, at, config.cooldownMs);
    if (counted.event) events.push(counted.event);
    next.push(counted.track);
  }
  for (const old of state.tracks) {
    if (tracks.some((t) => t.id === old.trackId)) continue;
    if (at - old.lastSeenAt <= config.forgetAfterMs) {
      next.push(old);
      continue;
    }
    // Forgetting a track flushes a crossing its cooldown was still holding,
    // dated when the person was last seen.
    const flushed = maybeCount(old, old.lastSeenAt, 0);
    if (flushed.event) events.push(flushed.event);
  }
  return { state: { tracks: next }, events };
}
