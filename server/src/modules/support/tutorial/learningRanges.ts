import { MAX_RANGES, RANGE_GAP_SEC, round3 } from './learning.constants';

/**
 * The stretches of a video a person has actually played, as merged intervals.
 * Coverage is their total length, so watching the same minute ten times counts
 * once and skipping over a minute counts for nothing.
 */
export interface WatchedRange {
  start: number;
  end: number;
}

/** Sorted, with overlapping ranges and ranges less than RANGE_GAP_SEC apart joined. */
export function mergeRanges(ranges: readonly WatchedRange[]): WatchedRange[] {
  const sorted = ranges
    .filter((range) => range.end > range.start)
    .map((range) => ({ ...range }))
    .sort((a, b) => a.start - b.start || a.end - b.end);
  const merged: WatchedRange[] = [];
  for (const range of sorted) {
    const last = merged.at(-1);
    if (last && range.start - last.end <= RANGE_GAP_SEC) last.end = Math.max(last.end, range.end);
    else merged.push(range);
  }
  return merged;
}

/** Joins the two neighbours with the smallest gap until at most `max` ranges are left. */
export function capRanges(ranges: readonly WatchedRange[], max = MAX_RANGES): WatchedRange[] {
  const kept = ranges.map((range) => ({ ...range }));
  while (kept.length > Math.max(1, max)) {
    let at = 0;
    for (let i = 1; i < kept.length - 1; i += 1) {
      if (kept[i + 1].start - kept[i].end < kept[at + 1].start - kept[at].end) at = i;
    }
    kept.splice(at, 2, { start: kept[at].start, end: kept[at + 1].end });
  }
  return kept;
}

/** Adds one played stretch, clamped to the video's length (when known), and keeps the list merged and bounded. */
export function addRange(ranges: readonly WatchedRange[], start: number, end: number, duration: number, max = MAX_RANGES): WatchedRange[] {
  const ceiling = duration > 0 ? duration : Number.POSITIVE_INFINITY;
  const from = Math.max(0, Math.min(start, ceiling));
  const to = Math.max(0, Math.min(end, ceiling));
  if (to <= from) return capRanges(mergeRanges(ranges), max);
  return capRanges(mergeRanges([...ranges, { start: round3(from), end: round3(to) }]), max);
}

/** Seconds of the video the ranges cover. */
export const coveredSeconds = (ranges: readonly WatchedRange[]): number =>
  round3(ranges.reduce((sum, range) => sum + (range.end - range.start), 0));
