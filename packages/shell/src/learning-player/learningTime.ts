/**
 * The player's time arithmetic, with no React in it: where the other language's
 * recording carries on, what `?t=` means, where a viewer resumes, and what a
 * pointer over the seek bar points at.
 */
import { activeChapterIndex, clampTime } from '@duncit/utils';
import type { LearningChapter } from './types';

/** One recording's timeline: how long it is and where its chapters start. */
export interface Timeline {
  duration: number;
  chapters: readonly LearningChapter[];
  /** The two recordings are one timeline (an audio version): the same second is the same moment. */
  sameTimeline?: boolean;
}

const finite = (value: number) => (Number.isFinite(value) && value > 0 ? value : 0);

/** A chapter's end: where the next one starts, or the end of the recording. */
const chapterEnd = (chapters: readonly LearningChapter[], index: number, duration: number): number =>
  chapters[index + 1]?.start_sec ?? duration;

/**
 * Where the other language's recording carries on: the same chapter and the
 * same fraction of it. With no chapters on either side (or before the first
 * chapter starts) it is the same fraction of the whole video. A recording that
 * shares the timeline keeps the same second.
 */
export function mapLanguagePosition(position: number, from: Timeline, to: Timeline): number {
  const at = finite(position);
  if (to.sameTimeline || from.sameTimeline) return clampTime(at, to.duration);
  const chapter = from.chapters.length > 0 && to.chapters.length > 0 ? activeChapterIndex(from.chapters, at) : -1;
  if (chapter >= 0) {
    const start = (from.chapters[chapter] as LearningChapter).start_sec;
    const length = chapterEnd(from.chapters, chapter, from.duration) - start;
    const fraction = length > 0 ? Math.min(1, Math.max(0, (at - start) / length)) : 0;
    const target = Math.min(chapter, to.chapters.length - 1);
    const targetStart = (to.chapters[target] as LearningChapter).start_sec;
    return clampTime(targetStart + fraction * (chapterEnd(to.chapters, target, to.duration) - targetStart), to.duration);
  }
  const fraction = from.duration > 0 ? Math.min(1, at / from.duration) : 0;
  return clampTime(fraction * to.duration, to.duration);
}

const CLOCK = /^(\d+):(\d{1,2})(?::(\d{1,2}))?$/;
const UNITS = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/;

/** `m:ss` or `h:mm:ss`; null when the minutes (with hours) or the seconds are 60 or more. */
function clockSeconds(first: number, second: number, third?: number): number | null {
  if (third === undefined) return second < 60 ? first * 60 + second : null;
  return second < 60 && third < 60 ? first * 3600 + second * 60 + third : null;
}

/**
 * A link's `t` / `start` value as seconds: `90`, `1m30s`, `1h2m3s` or `1:30`
 * (`h:mm:ss`). Null when it is not a time at all.
 */
export function parseStartTime(raw: string | null | undefined): number | null {
  const value = raw?.trim().toLowerCase();
  if (!value) return null;
  const clock = CLOCK.exec(value);
  if (clock) return clockSeconds(Number(clock[1]), Number(clock[2]), clock[3] === undefined ? undefined : Number(clock[3]));
  const units = UNITS.exec(value);
  if (!units) return null;
  return Number(units[1] ?? 0) * 3600 + Number(units[2] ?? 0) * 60 + Number(units[3] ?? 0);
}

/** Resume points closer than this to the start are not worth jumping to. */
export const RESUME_MIN_SEC = 5;
/** Within this many seconds of the end a viewer starts over rather than resuming. */
export const RESUME_END_MARGIN_SEC = 10;

/**
 * Where a video opens: the link's `?t=` first, else where the viewer left off
 * (not for a finished video, a few seconds in, or the last seconds), else 0.
 */
export function openingPosition(
  startAt: number | null | undefined,
  progress: { position_sec: number; completed: boolean } | null | undefined,
  duration: number,
): { at: number; resumed: boolean } {
  if (startAt !== null && startAt !== undefined && Number.isFinite(startAt) && startAt > 0) {
    return { at: clampTime(startAt, duration), resumed: false };
  }
  if (!progress || progress.completed) return { at: 0, resumed: false };
  const resumable = progress.position_sec >= RESUME_MIN_SEC && (duration <= 0 || progress.position_sec <= duration - RESUME_END_MARGIN_SEC);
  return resumable ? { at: progress.position_sec, resumed: true } : { at: 0, resumed: false };
}

/** The fraction (0..1) of a bar a pointer at `clientX` is over; 0 for a bar with no width. */
export function fractionOfBar(clientX: number, bar: { left: number; width: number }): number {
  if (!(bar.width > 0)) return 0;
  return Math.min(1, Math.max(0, (clientX - bar.left) / bar.width));
}

/** The time a keyboard arrow, Home, End or Page key moves the seek bar to; null for any other key. */
export function seekBarKeyTarget(key: string, position: number, duration: number, step: number): number | null {
  const page = Math.max(step, duration / 10);
  const moves: Record<string, number> = {
    ArrowLeft: position - step,
    ArrowDown: position - step,
    ArrowRight: position + step,
    ArrowUp: position + step,
    PageDown: position - page,
    PageUp: position + page,
    Home: 0,
    End: duration,
  };
  const target = moves[key];
  return target === undefined ? null : clampTime(target, duration);
}

/** A frame-step: one frame at 30 fps. */
export const FRAME_STEP_SEC = 1 / 30;

/** The A and B points of a loop; either is null until set. */
export interface LoopPoints {
  a: number | null;
  b: number | null;
}

export const NO_LOOP: LoopPoints = { a: null, b: null };

/** A loop shorter than this is not a loop. */
export const LOOP_MIN_SEC = 0.5;

/**
 * Sets point A or B at `position`. B must come after A (setting A past B drops
 * B; a B at or before A becomes the new A).
 */
export function withLoopPoint(loop: LoopPoints, point: 'a' | 'b', position: number): LoopPoints {
  const at = Math.max(0, position);
  if (point === 'a') return { a: at, b: loop.b !== null && loop.b - at >= LOOP_MIN_SEC ? loop.b : null };
  if (loop.a === null || at - loop.a < LOOP_MIN_SEC) return { a: at, b: null };
  return { a: loop.a, b: at };
}

/** Where to jump back to: A, once the playhead has reached B; null while inside the loop (or with no loop). */
export function loopJump(loop: LoopPoints, position: number): number | null {
  return loop.a !== null && loop.b !== null && position >= loop.b ? loop.a : null;
}
