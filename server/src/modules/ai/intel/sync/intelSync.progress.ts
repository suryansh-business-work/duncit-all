/**
 * How far one sync is, as a percentage a person can trust: it only moves
 * forward, it is 100 only once the run has finished, and a driver that cannot
 * know how much is left leaves it where it is and says what it is reading.
 *
 * A driver is handed a slice and divides it as it likes — repositories, then
 * files inside each — without knowing where its slice sits in the whole run.
 */

export interface ProgressSlice {
  /** How much of this slice is done (0 to 1), and what is being read now. */
  set(fraction: number, item?: string): void;
  /** The piece of this slice from `from` to `to` (0 to 1). */
  between(from: number, to: number): ProgressSlice;
  /** The `index`-th of `count` equal pieces. */
  part(index: number, count: number): ProgressSlice;
}

export const SYNC_STAGES = ['STARTING', 'READING', 'CLEANING', 'DONE'] as const;
export type SyncStage = (typeof SYNC_STAGES)[number];

export interface ProgressState {
  percent: number;
  stage: SyncStage;
  item: string;
}

/** A running sync never shows 100: that is what a finished one shows. */
const MAX_RUNNING_PERCENT = 99;
const MAX_ITEM_CHARS = 120;

const clamp = (n: number, low: number, high: number): number => Math.min(high, Math.max(low, n));

function slice(from: number, to: number, report: (fraction: number, item?: string) => void): ProgressSlice {
  const at = (fraction: number) => from + (to - from) * clamp(fraction, 0, 1);
  return {
    set: (fraction, item) => report(at(fraction), item),
    between: (a, b) => slice(at(a), at(b), report),
    part: (index, count) => slice(at(index / Math.max(1, count)), at((index + 1) / Math.max(1, count)), report),
  };
}

/** Tracks one run's progress and tells `changed` when there is something new to show. */
export class SyncProgress {
  private current: ProgressState = { percent: 0, stage: 'STARTING', item: '' };

  constructor(private readonly changed: (state: ProgressState) => void = () => undefined) {}

  get state(): ProgressState {
    return { ...this.current };
  }

  private update(next: Partial<ProgressState>): void {
    const merged = { ...this.current, ...next, percent: Math.max(this.current.percent, next.percent ?? 0) };
    if (merged.percent === this.current.percent && merged.stage === this.current.stage && merged.item === this.current.item) return;
    this.current = merged;
    this.changed(this.state);
  }

  stage(stage: SyncStage): void {
    this.update({ stage, item: '' });
  }

  /** The slice a driver fills: `from` to `to` (0 to 1) of the run. */
  slice(from: number, to: number): ProgressSlice {
    return slice(from, to, (fraction, item) => {
      this.update({ stage: 'READING', percent: clamp(Math.floor(fraction * 100), 0, MAX_RUNNING_PERCENT), item: (item ?? this.current.item).slice(0, MAX_ITEM_CHARS) });
    });
  }
}
