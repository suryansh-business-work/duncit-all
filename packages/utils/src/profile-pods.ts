import { splitPodsByPhase, type PodPhaseFields } from './pod-phase';

/** How many past pods the Upcoming view of a profile tab shows under the list. */
export const PROFILE_PAST_PREVIEW = 2;

export interface ProfilePodTimeline<T> {
  /** Running now and still to come, soonest first. */
  upcoming: T[];
  /** Over, the latest first. */
  past: T[];
}

/** A pod with no usable start sorts after every dated one. */
const startOf = (pod: PodPhaseFields): number => {
  const start = Date.parse(pod.pod_date_time ?? '');
  return Number.isNaN(start) ? Number.MAX_SAFE_INTEGER : start;
};

/**
 * A profile tab's pods as its Upcoming and Past lists. Shared by mWeb and the
 * native app, so the two never disagree about where a pod sits.
 */
export function profilePodTimeline<T extends PodPhaseFields>(
  pods: readonly T[],
  now: number = Date.now(),
): ProfilePodTimeline<T> {
  const { upcoming, ongoing, previous } = splitPodsByPhase(pods, now);
  return {
    upcoming: [...ongoing, ...upcoming].sort((a, b) => startOf(a) - startOf(b)),
    past: previous.sort((a, b) => startOf(b) - startOf(a)),
  };
}

/** How full a pod is, 0 to 1. A pod with no seat limit has no bar to fill. */
export function seatFill(taken: number, total: number): number {
  return total > 0 ? Math.min(1, taken / total) : 0;
}
