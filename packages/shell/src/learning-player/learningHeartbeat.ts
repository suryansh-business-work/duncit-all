/**
 * What one watch-time beat says, worked out from the playhead and the clock.
 * The server rebuilds "watched" from these beats (the union of the ranges that
 * were really played), so each number here is a fact about the last window:
 * how far the video advanced, how long that took, and what the viewer did.
 */
import type { TutorialLanguageCode } from '@duncit/utils';
import type { LearningHeartbeatInput } from './queries';

/** About how often a beat is sent while the video plays. */
export const BEAT_INTERVAL_MS = 5000;
/** The most video seconds, or wall seconds, one beat may claim (the server's limit). */
export const MAX_BEAT_SEC = 30;
/** After this many beats in a row that failed, the player stops sending: playback matters more. */
export const MAX_BEAT_FAILURES = 5;

/** A beat's seconds: finite, never negative, never more than {@link MAX_BEAT_SEC}, to the millisecond. */
export function clampBeatSec(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.round(Math.min(MAX_BEAT_SEC, value) * 1000) / 1000;
}

/** How long the tab has been hidden, kept as a running total so a window can be measured. */
export interface HiddenClock {
  total: number;
  /** When it went hidden, or null while it is shown. */
  since: number | null;
}

export const hiddenMsAt = (clock: HiddenClock, now: number): number => clock.total + (clock.since === null ? 0 : Math.max(0, now - clock.since));

/** The clock after the tab was shown or hidden at `now`. */
export function withVisibility(clock: HiddenClock, hidden: boolean, now: number): HiddenClock {
  if (hidden) return clock.since === null ? { ...clock, since: now } : clock;
  return { total: hiddenMsAt(clock, now), since: null };
}

/** Where a window of playing started. */
export interface BeatWindow {
  position: number;
  wallAt: number;
  hiddenMs: number;
}

export interface BeatContext {
  tutorialId: string;
  sessionId: string;
  seq: number;
  speed: number;
  muted: boolean;
  language?: TutorialLanguageCode;
  ended?: boolean;
  /** A seek made since the last beat: this beat carries it. */
  seek?: { from: number; to: number } | null;
}

/**
 * The beat for the window that ran from `since` to now (the playhead at
 * `position`, the clock at `wallAt`, the hidden total at `hiddenMs`); null when
 * there is nothing to say (no video advanced, no seek, not the end).
 */
export function buildBeat(since: BeatWindow, now: BeatWindow, context: BeatContext): LearningHeartbeatInput | null {
  const played = clampBeatSec(now.position - since.position);
  const elapsed = (now.wallAt - since.wallAt) / 1000;
  const wall = clampBeatSec(elapsed);
  if (played <= 0 && !context.ended && !context.seek) return null;
  const hidden = now.hiddenMs - since.hiddenMs;
  return {
    tutorial_id: context.tutorialId,
    session_id: context.sessionId,
    seq: context.seq,
    position_sec: Math.max(0, Math.round(now.position * 1000) / 1000),
    played_sec: played,
    wall_sec: wall,
    speed: context.speed,
    muted: context.muted,
    // Half of the real time away, not of the capped figure the server is told.
    tab_hidden: elapsed > 0 && hidden > (elapsed * 1000) / 2,
    ...(context.language ? { language: context.language } : {}),
    ...(context.seek ? { seek_from_sec: Math.max(0, context.seek.from), seek_to_sec: Math.max(0, context.seek.to) } : {}),
    ...(context.ended ? { ended: true } : {}),
  };
}

/** One id for one mounted player: the server de-duplicates beats on (session, seq). */
export function newSessionId(random: () => number = Math.random, uuid: (() => string) | undefined = globalThis.crypto?.randomUUID?.bind(globalThis.crypto)): string {
  if (uuid) return uuid();
  return ['s', Date.now().toString(36), Math.floor(random() * 36 ** 8).toString(36)].join('');
}
