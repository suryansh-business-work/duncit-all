/**
 * The "minimum paid guests" rule of a venue booking agreement.
 *
 * When a host books a venue they may name how many PAID guests the pod needs to
 * go ahead (`Pod.min_paid_guests`; the host's own seat never counts). At the
 * booking cutoff — Admin > Pods > Pod Settings `pod_booking_cutoff_hours`
 * before the start, worked out LIVE from the current setting and the pod's
 * current start (pod.bookingCutoff) — this sweep decides the pod:
 *
 * - fewer paid seats than the minimum → the pod is cancelled through
 *   `podService.systemCancelPod` with a 100% refund to every guest; that path
 *   also releases the venue slot and emails the host;
 * - otherwise the agreement is marked CONFIRMED and both sides are told.
 *
 * Right before deciding, the latest setting and the pod as it stands now are
 * read again, so a setting saved or a guest who paid mid-sweep is honoured.
 * Each pod is decided once: the outcome is claimed with a compare-and-set on
 * `venue_agreement.outcome: null`, so a second process or a re-run is a no-op,
 * and the claim stores the decision's audit record (`cutoff_decision`).
 * A cancel that fails hands the claim back so the next tick retries it.
 *
 * This rule is separate from the finance auto-cancel (pod.autoCancel), which
 * has its own switch and lead hours and never reads the booking cutoff.
 * SINGLE REPLICA ONLY, like every scheduler here; no-ops under NODE_ENV=test.
 */
import { PodModel } from './pod.model';
import { podService } from './pod.service';
import { CUTOFF_POLICY, CUTOFF_SCHEDULER, cutoffDeadline, resyncBookingCutoffs, undecidedCutoffFilter } from './pod.bookingCutoff';
import { payingSeats } from '@modules/finance/finance/breakdown.math';
import { settingsService } from '@modules/platform/settings/settings.service';
import { inAppOfferNote } from '@modules/venues/venueOffer/venueOffer.notify';
import type { VenueAgreement, VenueAgreementCutoffDecision, VenueAgreementOutcome } from '@modules/venues/venueOffer/venueOffer.types';
import { logs } from '@observability/log';
import { startClusterJob } from '@utils/clusterJob';

const SWEEP_INTERVAL_MS = 10 * 60_000; // every 10 minutes
const FIRST_SWEEP_DELAY_MS = 120_000; // ~2 min after boot, after the auto-cancel sweep
const POD_FIELDS = 'pod_title pod_hosts_id pod_attendees extra_seats min_paid_guests pod_date_time venue_agreement';

/** The fields one decision reads. */
export interface CutoffPod {
  _id: unknown;
  pod_title?: string | null;
  pod_hosts_id?: unknown[] | null;
  pod_attendees?: unknown[] | null;
  extra_seats?: number | null;
  min_paid_guests?: number | null;
  pod_date_time?: Date | null;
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
async function claim(podId: unknown, from: VenueAgreementOutcome | null, decision: VenueAgreementCutoffDecision | null) {
  const res = await PodModel.updateOne(
    { _id: podId, 'venue_agreement.outcome': from },
    {
      $set: {
        'venue_agreement.outcome': decision?.outcome ?? null,
        'venue_agreement.outcome_at': decision?.executed_at ?? null,
        'venue_agreement.cutoff_decision': decision,
        ...(decision ? { 'venue_agreement.booking_cutoff_at': decision.deadline_at } : {}),
      },
    }
  );
  return res.modifiedCount === 1;
}

/**
 * The decision for a pod as it stands now under the latest setting, or null
 * when nothing may be decided yet: no minimum, no agreement, already decided,
 * started, cancelled, or its deadline still ahead of `now`.
 */
async function currentDecision(podId: unknown, now: Date): Promise<{ pod: CutoffPod; agreement: VenueAgreement; decision: VenueAgreementCutoffDecision } | null> {
  const [policy, pod] = await Promise.all([
    settingsService.getPodBookingCutoffPolicy(),
    PodModel.findOne({ _id: podId, deleted_at: null, completed_at: null }).select(POD_FIELDS).lean<CutoffPod>(),
  ]);
  const minPaid = Number(pod?.min_paid_guests ?? 0);
  const agreement = pod?.venue_agreement;
  const start = pod?.pod_date_time ? new Date(pod.pod_date_time) : null;
  if (!pod || !agreement || agreement.outcome || minPaid <= 0 || !start || start <= now) return null;
  const deadline = cutoffDeadline(start, agreement.agreed_at, policy.hours);
  if (!deadline || deadline > now) return null;
  const outcome = cutoffOutcome(pod);
  const decision: VenueAgreementCutoffDecision = {
    scheduler: CUTOFF_SCHEDULER,
    policy: CUTOFF_POLICY,
    cutoff_hours: policy.hours,
    config_source: policy.source,
    config_version: policy.version,
    pod_start_at: start,
    deadline_at: deadline,
    executed_at: new Date(),
    required_paid_guests: minPaid,
    actual_paid_guests: payingSeats(pod.pod_attendees, pod.pod_hosts_id, pod.extra_seats),
    outcome,
    reason: outcome === 'CANCELLED' ? shortfallReason(minPaid) : `Reached ${minPaid} paid guests by the booking cutoff`,
  };
  return { pod, agreement, decision };
}

/** Decide one pod. Returns the outcome it applied, or null when it applied none. */
export async function decideAtCutoff(candidate: CutoffPod, now = new Date()): Promise<VenueAgreementOutcome | null> {
  if (Number(candidate.min_paid_guests ?? 0) <= 0 || !candidate.venue_agreement) return null;
  const current = await currentDecision(candidate._id, now);
  if (!current) return null;
  const { pod, agreement, decision } = current;
  if (!(await claim(pod._id, null, decision))) return null;
  const podId = String(pod._id);
  logs.server.info(CUTOFF_SCHEDULER, 'decision', { pod_id: podId, ...decision });
  const minPaid = decision.required_paid_guests;
  const title = pod.pod_title ?? 'Your pod';
  const venueOwner = agreement.venue_owner_user_id;
  if (decision.outcome === 'CONFIRMED') {
    const body = `${title} reached ${minPaid} paid guests — it is going ahead.`;
    await inAppOfferNote(pod.pod_hosts_id ?? [], 'Pod confirmed', body, podId);
    await inAppOfferNote([venueOwner], 'Pod confirmed', body, podId);
    return decision.outcome;
  }
  try {
    await podService.systemCancelPod(podId, decision.reason, 100);
  } catch (error) {
    // Hand the claim back: the next tick retries the cancel rather than leave
    // a pod marked cancelled that still runs.
    await claim(pod._id, 'CANCELLED', null);
    throw error;
  }
  const body = `${title} did not reach ${minPaid} paid guests by the cutoff. It is cancelled, every guest gets a full refund and the slot is free again.`;
  await inAppOfferNote([venueOwner], 'Pod cancelled', body, podId);
  return decision.outcome;
}

/** One sweep over every agreement whose cutoff, under the current setting, has passed. Returns how many it decided. */
export async function runMinPaidGuestsSweep(now = new Date()): Promise<number> {
  const policy = await settingsService.getPodBookingCutoffPolicy();
  // Keep every screen's copy of the deadline on the current setting.
  await resyncBookingCutoffs(policy.hours, now);
  const cursor = PodModel.find(undecidedCutoffFilter(now, policy.hours))
    .select(POD_FIELDS)
    .sort({ pod_date_time: 1 })
    .lean<CutoffPod[]>()
    .cursor();
  let decided = 0;
  for await (const pod of cursor) {
    try {
      if (await decideAtCutoff(pod, now)) decided += 1;
    } catch (error) {
      // One pod's failure never aborts the sweep — the next tick retries it.
      logs.server.error(CUTOFF_SCHEDULER, 'decideAtCutoff', { error, pod_id: String(pod._id) });
    }
  }
  return decided;
}

/** Start the booking-cutoff loop. Returns a stop function. */
export function startMinPaidGuestsScheduler(): () => void {
  return startClusterJob({
    component: CUTOFF_SCHEDULER,
    operation: 'sweep',
    firstDelayMs: FIRST_SWEEP_DELAY_MS,
    intervalMs: SWEEP_INTERVAL_MS,
    run: async () => {
      await runMinPaidGuestsSweep();
    },
  });
}
