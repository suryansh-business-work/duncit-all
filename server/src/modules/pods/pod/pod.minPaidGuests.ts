/**
 * The "minimum paid guests" rule of a venue booking agreement.
 *
 * When a host books a venue they may name how many PAID guests the pod needs to
 * go ahead (`Pod.min_paid_guests`; the host's own seat never counts). The
 * agreement written on accept carries the booking cutoff — Admin > Pods > Pod
 * Settings `pod_booking_cutoff_hours` before the start — and at that moment this
 * sweep decides the pod:
 *
 * - fewer paid seats than the minimum → the pod is cancelled through
 *   `podService.systemCancelPod` with a 100% refund to every guest; that path
 *   also releases the venue slot and emails the host;
 * - otherwise the agreement is marked CONFIRMED and both sides are told.
 *
 * Each pod is decided once: the outcome is claimed with a compare-and-set on
 * `venue_agreement.outcome: null`, so a second process or a re-run is a no-op.
 * A cancel that fails hands the claim back so the next tick retries it.
 * SINGLE REPLICA ONLY, like every scheduler here; no-ops under NODE_ENV=test.
 */
import { PodModel } from './pod.model';
import { podService } from './pod.service';
import { payingSeats } from '@modules/finance/finance/breakdown.math';
import { inAppOfferNote } from '@modules/venues/venueOffer/venueOffer.notify';
import type { VenueAgreement, VenueAgreementOutcome } from '@modules/venues/venueOffer/venueOffer.types';
import { logs } from '@observability/log';
import { startClusterJob } from '@utils/clusterJob';

const SWEEP_INTERVAL_MS = 10 * 60_000; // every 10 minutes
const FIRST_SWEEP_DELAY_MS = 120_000; // ~2 min after boot, after the auto-cancel sweep

/** The fields one decision reads. */
export interface CutoffPod {
  _id: unknown;
  pod_title?: string | null;
  pod_hosts_id?: unknown[] | null;
  pod_attendees?: unknown[] | null;
  extra_seats?: number | null;
  min_paid_guests?: number | null;
  venue_agreement?: VenueAgreement | null;
}

/** The refund reason and audit note for a pod that missed its minimum. */
export function shortfallReason(minPaid: number): string {
  return `Cancelled automatically — fewer than ${minPaid} paid guests by the booking cutoff`;
}

/** What the cutoff makes of this pod: go ahead, or cancel. */
export function cutoffOutcome(pod: CutoffPod): VenueAgreementOutcome {
  const paid = payingSeats(pod.pod_attendees, pod.pod_hosts_id, pod.extra_seats);
  return paid >= Number(pod.min_paid_guests ?? 0) ? 'CONFIRMED' : 'CANCELLED';
}

/** Claim the decision; false when another run already made it. */
async function claim(podId: unknown, outcome: VenueAgreementOutcome | null, from: VenueAgreementOutcome | null, at: Date | null) {
  const res = await PodModel.updateOne(
    { _id: podId, 'venue_agreement.outcome': from },
    { $set: { 'venue_agreement.outcome': outcome, 'venue_agreement.outcome_at': at } }
  );
  return res.modifiedCount === 1;
}

/** Decide one pod. Returns the outcome it applied, or null when it applied none. */
export async function decideAtCutoff(pod: CutoffPod, now = new Date()): Promise<VenueAgreementOutcome | null> {
  const minPaid = Number(pod.min_paid_guests ?? 0);
  if (minPaid <= 0 || !pod.venue_agreement) return null;
  const outcome = cutoffOutcome(pod);
  if (!(await claim(pod._id, outcome, null, now))) return null;
  const podId = String(pod._id);
  const title = pod.pod_title ?? 'Your pod';
  const venueOwner = pod.venue_agreement.venue_owner_user_id;
  if (outcome === 'CONFIRMED') {
    const body = `${title} reached ${minPaid} paid guests — it is going ahead.`;
    await inAppOfferNote(pod.pod_hosts_id ?? [], 'Pod confirmed', body, podId);
    await inAppOfferNote([venueOwner], 'Pod confirmed', body, podId);
    return outcome;
  }
  try {
    await podService.systemCancelPod(podId, shortfallReason(minPaid), 100);
  } catch (error) {
    // Hand the claim back: the next tick retries the cancel rather than leave
    // a pod marked cancelled that still runs.
    await claim(pod._id, null, 'CANCELLED', null);
    throw error;
  }
  const body = `${title} did not reach ${minPaid} paid guests by the cutoff. It is cancelled, every guest gets a full refund and the slot is free again.`;
  await inAppOfferNote([venueOwner], 'Pod cancelled', body, podId);
  return outcome;
}

/** One sweep over every agreement whose cutoff has passed. Returns how many it decided. */
export async function runMinPaidGuestsSweep(now = new Date()): Promise<number> {
  const cursor = PodModel.find({
    deleted_at: null,
    completed_at: null,
    pod_date_time: { $gt: now },
    min_paid_guests: { $gt: 0 },
    'venue_agreement.outcome': null,
    'venue_agreement.booking_cutoff_at': { $lte: now },
  })
    .select('pod_title pod_hosts_id pod_attendees extra_seats min_paid_guests venue_agreement')
    .sort({ 'venue_agreement.booking_cutoff_at': 1 })
    .lean<CutoffPod[]>()
    .cursor();
  let decided = 0;
  for await (const pod of cursor) {
    try {
      if (await decideAtCutoff(pod, now)) decided += 1;
    } catch (error) {
      // One pod's failure never aborts the sweep — the next tick retries it.
      logs.server.error('pod-min-paid-guests', 'decideAtCutoff', { error, pod_id: String(pod._id) });
    }
  }
  return decided;
}

/** Start the booking-cutoff loop. Returns a stop function. */
export function startMinPaidGuestsScheduler(): () => void {
  return startClusterJob({
    component: 'pod-min-paid-guests',
    operation: 'sweep',
    firstDelayMs: FIRST_SWEEP_DELAY_MS,
    intervalMs: SWEEP_INTERVAL_MS,
    run: async () => {
      await runMinPaidGuestsSweep();
    },
  });
}
