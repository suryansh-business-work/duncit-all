import type { SyncProblem } from '../sync/syncErrors';

/**
 * The counter lease: one phone counts a camera at a time. The phone claims it
 * when counting starts, renews it well before it runs out (the server grants
 * COUNTER_LEASE_SECONDS, 120 s) and gives it back when it stops. Pure timing
 * and state rules; the hook that calls the server is useCounterLease.
 */

/** When the server's answer carries no end time, assume its 120 s lease. */
export const FALLBACK_LEASE_MS = 120_000;
/** Never renew more often than this. */
export const MIN_RENEW_MS = 10_000;

/** How long to wait before renewing: half the lease that is left, between 10 s and 60 s. */
export function renewDelay(counterUntil: string | null | undefined, now: number): number {
  const until = counterUntil ? Date.parse(counterUntil) : Number.NaN;
  const left = Number.isNaN(until) ? FALLBACK_LEASE_MS : until - now;
  return Math.min(FALLBACK_LEASE_MS / 2, Math.max(MIN_RENEW_MS, left / 2));
}

/**
 * Where the phone stands with the counter:
 * - `claiming`: asking for it;
 * - `held`: this phone counts;
 * - `paused`: held, but the venue paused the camera (nothing is counted);
 * - `lost`: another phone counts this camera;
 * - `signedOut`: this phone is no longer paired;
 * - `off`: the feature was switched off;
 * - `retrying`: the server could not be reached; counting goes on and the claim is tried again.
 */
export type LeaseState = 'claiming' | 'held' | 'paused' | 'lost' | 'signedOut' | 'off' | 'retrying';

/** True while frames should be counted: the lease is ours (or just unreachable — the counts wait in the queue). */
export const countsFrames = (lease: LeaseState): boolean =>
  lease === 'held' || lease === 'retrying';

const BY_PROBLEM: Readonly<Record<SyncProblem, LeaseState>> = {
  offline: 'retrying',
  failed: 'retrying',
  leaseLost: 'lost',
  paused: 'paused',
  signedOut: 'signedOut',
  off: 'off',
  // The server will never let this phone count this camera (it was removed).
  refused: 'lost',
};

/** Where a failed claim (or a refused report) leaves the lease. */
export const leaseStateOf = (problem: SyncProblem): LeaseState => BY_PROBLEM[problem];
