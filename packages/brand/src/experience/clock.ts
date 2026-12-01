/**
 * A cached answer carries the time it was made, not the time it was read. Up
 * to this much behind cannot be told apart from a cache, so the visitor's own
 * clock is kept; beyond it the clock itself is wrong and the server's counts.
 */
const CACHE_WINDOW_MS = 60_000;

/** The time as the server has it, in milliseconds. */
export function serverClock(serverTime: string, now: () => number = Date.now): () => number {
  const offset = Date.parse(serverTime) - now();
  const wrong = Number.isFinite(offset) && Math.abs(offset) > CACHE_WINDOW_MS;
  return wrong ? () => now() + offset : now;
}

/** A moment as milliseconds; null when there is none, or it cannot be read. */
export function moment(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const at = Date.parse(iso);
  return Number.isNaN(at) ? null : at;
}
