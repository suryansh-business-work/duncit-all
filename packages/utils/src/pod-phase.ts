/**
 * Where a pod sits in TIME — the rule behind the Home rails.
 *
 * The server states the same rule as a Mongo predicate in
 * `server/src/modules/pods/pod/pod.lifecycle.ts`; this is the CLIENT half, for
 * a feed already in memory. Both read a pod's end as `pod_end_date_time` when
 * the host set one and `start + POD_LIVE_TAIL_MS` when they did not, which is
 * why the tail is a shared constant rather than a number typed out per surface.
 *
 * A pod leaves the upcoming feed the moment it STARTS, but it is not
 * "previous" until it is actually over. That gap is the whole reason a phase
 * splits three ways instead of the two a plain start-has-passed test gave: a
 * pod that is happening right now used to drop straight into Previous Pods.
 * An ONGOING pod can still be joined while seats are left (Pod details asks the
 * member to confirm first); booking closes only once it is PREVIOUS, which is
 * the line the server's `podBookingClosed` draws too.
 */
export const POD_LIVE_TAIL_MS = 4 * 60 * 60 * 1000;

export type PodPhase = 'UPCOMING' | 'ONGOING' | 'PREVIOUS';

/** The two timestamps a phase is read from, as the feed queries return them. */
export interface PodPhaseFields {
  pod_date_time?: string | null;
  pod_end_date_time?: string | null;
}

export interface PodsByPhase<T> {
  upcoming: T[];
  ongoing: T[];
  previous: T[];
}

/**
 * UPCOMING before the start, ONGOING from the start up to and including the
 * end, PREVIOUS after it.
 *
 * A missing or unparseable start is UPCOMING: the pod cannot be placed on a
 * clock, and hiding it in Previous would be the worse of the two guesses. An
 * unparseable END falls back to the tail for the same reason — it means "the
 * host set no usable end", not "this pod is over".
 */
export function podPhase(
  start?: string | null,
  end?: string | null,
  now: number = Date.now(),
): PodPhase {
  if (!start) return 'UPCOMING';
  const startMs = new Date(start).getTime();
  if (Number.isNaN(startMs)) return 'UPCOMING';
  if (now < startMs) return 'UPCOMING';
  const setEndMs = end ? new Date(end).getTime() : Number.NaN;
  const endMs = Number.isNaN(setEndMs) ? startMs + POD_LIVE_TAIL_MS : setEndMs;
  return now <= endMs ? 'ONGOING' : 'PREVIOUS';
}

/**
 * Buckets a feed in ONE pass against ONE `now`, so the three Home rails cannot
 * disagree about which one a pod belongs to — which is exactly what a second
 * `Date.now()` read a few lines later would let them do at a boundary.
 */
export function splitPodsByPhase<T extends PodPhaseFields>(
  pods: readonly T[],
  now: number = Date.now(),
): PodsByPhase<T> {
  const out: PodsByPhase<T> = { upcoming: [], ongoing: [], previous: [] };
  for (const pod of pods) {
    const phase = podPhase(pod.pod_date_time, pod.pod_end_date_time, now);
    if (phase === 'UPCOMING') {
      out.upcoming.push(pod);
    } else if (phase === 'ONGOING') {
      out.ongoing.push(pod);
    } else {
      out.previous.push(pod);
    }
  }
  return out;
}

/**
 * True when none of these pods is still to come or running — every one is over,
 * or there are none. The cue a host's or venue's page reads to offer a member
 * "Request an event" (mWeb + native), against ONE `now` for the whole list.
 */
export function nothingUpcoming(pods: readonly PodPhaseFields[], now: number = Date.now()): boolean {
  return pods.every((pod) => podPhase(pod.pod_date_time, pod.pod_end_date_time, now) === 'PREVIOUS');
}

/** How many of these pods are still to happen — upcoming or running now. */
export function comingUpCount(pods: readonly PodPhaseFields[], now: number = Date.now()): number {
  return pods.filter((pod) => podPhase(pod.pod_date_time, pod.pod_end_date_time, now) !== 'PREVIOUS')
    .length;
}

/** What a club's list card needs beyond the club itself, looked up by id. */
export interface ClubCardFacts<P, C> {
  /** The club's live pods, by club id. */
  podCounts: ReadonlyMap<string, number>;
  nextPods: ReadonlyMap<string, P>;
  categories: ReadonlyMap<string, C>;
}

/** Those facts from one feed of pods and categories. mWeb + native Clubs list. */
export function clubCardFacts<P extends PodPhaseFields & { club_id?: string | null }, C extends { id: string }>(
  pods: readonly P[],
  categories: readonly C[],
  now: number = Date.now(),
): ClubCardFacts<P, C> {
  const podCounts = new Map<string, number>();
  for (const pod of pods) {
    if (pod.club_id) podCounts.set(pod.club_id, (podCounts.get(pod.club_id) ?? 0) + 1);
  }
  return {
    podCounts,
    nextPods: nextPodByClub(pods, now),
    categories: new Map(categories.map((category) => [category.id, category])),
  };
}

/**
 * The pod each club's list card names: its soonest one that has not ended.
 * An undated pod counts as upcoming but never jumps ahead of a dated one.
 */
export function nextPodByClub<T extends PodPhaseFields & { club_id?: string | null }>(
  pods: readonly T[],
  now: number = Date.now(),
): Map<string, T> {
  const startOf = (pod: T) => new Date(pod.pod_date_time ?? '').getTime() || Number.POSITIVE_INFINITY;
  const next = new Map<string, T>();
  for (const pod of pods) {
    if (!pod.club_id || podPhase(pod.pod_date_time, pod.pod_end_date_time, now) === 'PREVIOUS') continue;
    const held = next.get(pod.club_id);
    if (!held || startOf(pod) < startOf(held)) next.set(pod.club_id, pod);
  }
  return next;
}

/**
 * How many minutes before a pod's end its host may complete it.
 *
 * The server holds the same number (`POD_COMPLETE_LEAD_MINUTES` in
 * `server/src/modules/pods/pod/pod.lifecycle.ts`) and refuses an earlier
 * completion; this copy only decides when the menu row stops being greyed.
 * In minutes because that is the number the copy quotes.
 */
export const POD_COMPLETE_LEAD_MINUTES = 15;

/**
 * Whether a host may complete this pod — from `POD_COMPLETE_LEAD_MINUTES`
 * before its end onwards.
 *
 * Completing a pod is the settlement: it prices the payout off the seats
 * scanned in and hands Finance the releases to approve. Running it early
 * freezes that answer while the door is still open, so it opens only in the
 * last few minutes, once the guests are in. A pod that has not started yet
 * never qualifies, even one shorter than the lead. Host Studio keeps the row
 * visible but greyed until then, saying when it opens.
 */
export function canCompletePod(pod: PodPhaseFields, now: number = Date.now()): boolean {
  const { pod_date_time: start, pod_end_date_time: end } = pod;
  if (podPhase(start, end, now) === 'UPCOMING') return false;
  // Already PREVIOUS on a clock running the lead fast = within the lead of the end.
  const leadMs = POD_COMPLETE_LEAD_MINUTES * 60 * 1000;
  return podPhase(start, end, now + leadMs) === 'PREVIOUS';
}

/**
 * How many minutes before a pod's start its door opens to the host's scanner.
 *
 * Guests queue a little ahead of the start, so the scanner opens a little
 * ahead of it — and only a little: attendance is what a host is paid on, and a
 * ticket scanned the day before records someone present at an event that has
 * not happened. In minutes because that is the number the copy quotes.
 */
export const POD_SCAN_LEAD_MINUTES = 15;

/** Where a pod's door stands for the host's ticket scanner. */
export type PodScanWindow = 'NOT_OPEN' | 'OPEN' | 'CLOSED';

/**
 * NOT_OPEN until `POD_SCAN_LEAD_MINUTES` before the start, OPEN from then up
 * to and including the end, CLOSED after it.
 *
 * Three states rather than a boolean because the two shut ones tell the host
 * different things — "not yet" and "too late" — and Host Studio keeps the scan
 * row visible, greyed, saying whichever applies. Read off `podPhase`, so it
 * shares that function's fallbacks: a pod with no usable start cannot be placed
 * on a clock, so it never opens.
 */
export function podScanWindow(pod: PodPhaseFields, now: number = Date.now()): PodScanWindow {
  const { pod_date_time: start, pod_end_date_time: end } = pod;
  if (podPhase(start, end, now) === 'PREVIOUS') return 'CLOSED';
  // Still UPCOMING on a clock running the lead fast = more than the lead away.
  const leadMs = POD_SCAN_LEAD_MINUTES * 60 * 1000;
  if (podPhase(start, end, now + leadMs) === 'UPCOMING') return 'NOT_OPEN';
  return 'OPEN';
}

/**
 * Whether the host may scan tickets at this pod's door right now — from
 * `POD_SCAN_LEAD_MINUTES` before the start up to the end, and not a minute
 * either side (see `podScanWindow`).
 *
 * Marking someone present by hand is NOT gated by this: rule 41 keeps that
 * open until the pod is completed, cancelled or its completion window expires,
 * and the server is the one that says so. This is the affordance only.
 */
export function canScanPodTickets(pod: PodPhaseFields, now: number = Date.now()): boolean {
  return podScanWindow(pod, now) === 'OPEN';
}

/**
 * Whether the host may still change this pod's PLAN — FALSE once it is over.
 *
 * Editing it, asking for a different host and cancelling it are all ways of
 * changing something that has not happened yet. On a pod that already ran they
 * are not just useless, they are wrong: an edit would rewrite the description
 * of an event people already attended, a change of host would re-assign one
 * who has already hosted, and cancelling would refund seats that were used.
 * Settling a past pod is `canCompletePod`'s job, not any of these.
 *
 * Deliberately a separate predicate from `canScanPodTickets` even though the
 * two close at the same instant: the door closing and the plan freezing are
 * different rules, and one is free to move without the other.
 */
export function canAmendPod(pod: PodPhaseFields, now: number = Date.now()): boolean {
  return podPhase(pod.pod_date_time, pod.pod_end_date_time, now) !== 'PREVIOUS';
}

/** How many days ahead Home's "Happening nearby" looks until the admin's own
 * setting (Pods > Pod Settings) has loaded. */
export const DEFAULT_HAPPENING_NEARBY_DAYS = 7;

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * The pods "Happening nearby" shows: those starting within the next `days`
 * days of `now`. The feed it is given is already upcoming-only, so this only
 * caps how far ahead it reaches — a pod a month out belongs to its club's
 * section, not to what is happening around the reader soon.
 *
 * A pod with no usable start cannot be placed inside a window, so it is left
 * out here (its club section still lists it). A days value that is not a
 * positive number reads as the default rather than as "nothing ever".
 */
export function withinHappeningNearbyWindow<T extends PodPhaseFields>(
  pods: readonly T[],
  days: number,
  now: number = Date.now(),
): T[] {
  const span = Number.isFinite(days) && days > 0 ? days : DEFAULT_HAPPENING_NEARBY_DAYS;
  const until = now + span * DAY_MS;
  return pods.filter((pod) => {
    const start = Date.parse(pod.pod_date_time ?? '');
    return Number.isFinite(start) && start <= until;
  });
}
