/**
 * How long somebody really watched.
 *
 * A player's clock jumps: a seek moves it, a pause stops it, a loop rewinds it.
 * Only the small steps forward between two ticks of the same playback are time
 * somebody watched; a jump is none. The furthest point is kept apart, because a
 * seek does not mean the video was watched up to there either: it only counts
 * once it has been played.
 */

/** Two ticks further apart than this are a seek or a sleep, not watching. */
const MAX_STEP_S = 1.5;

export interface WatchFigures {
  watched_ms: number;
  furthest_ms: number;
}

export class WatchMeter {
  private last: number | null = null;
  private watched = 0;
  private furthest = 0;

  /** The player's clock, in seconds, as it plays. */
  tick(seconds: number): void {
    const step = this.last === null ? 0 : seconds - this.last;
    this.last = seconds;
    if (step <= 0 || step > MAX_STEP_S) return;
    this.watched += step;
    this.furthest = Math.max(this.furthest, seconds);
  }

  /** The player stopped, or moved: the next tick starts a new stretch. */
  pause(): void {
    this.last = null;
  }

  get figures(): WatchFigures {
    return { watched_ms: Math.round(this.watched * 1000), furthest_ms: Math.round(this.furthest * 1000) };
  }
}
