/**
 * The booking cutoff of a venue-booked pod, worked out LIVE.
 *
 * Pod Settings `pod_booking_cutoff_hours` is the one source of truth. The
 * agreement's `booking_cutoff_at` is only the copy the apps and the contract
 * show: the minimum-paid-guests sweep never trusts it, it works the deadline
 * out again from the current setting, the pod's current start and the moment
 * both sides agreed. A setting saved after a booking was agreed therefore
 * applies to that booking too, with no restart and no job to reschedule, and
 * the stored copy is rewritten to match (on save and on every sweep) so every
 * screen shows the deadline the sweep will act on.
 */
import { PodModel } from './pod.model';
import { bookingCutoff } from '@modules/venues/venueOffer/venueOffer.agreement';

/** What the minimum-paid-guests rule is called in its audit record and logs. */
export const CUTOFF_POLICY = 'MIN_PAID_GUESTS_AT_BOOKING_CUTOFF';
export const CUTOFF_SCHEDULER = 'pod-min-paid-guests';

const HOUR_MS = 3_600_000;

/** The deadline for a pod starting at `start`, or null when the agreement has no valid agreed time. */
export function cutoffDeadline(start: Date, agreedAt: unknown, hours: number): Date | null {
  const agreed = agreedAt instanceof Date || typeof agreedAt === 'string' ? new Date(agreedAt) : null;
  if (!agreed || Number.isNaN(agreed.getTime())) return null;
  return bookingCutoff(start, agreed, hours);
}

/**
 * Upcoming agreements still waiting for their decision that carry a cutoff —
 * the only pods the rule may act on. With `hours`, only those starting within
 * that many hours: a deadline is never earlier than `hours` before the start,
 * so no pod starting later can be due yet.
 */
export function undecidedCutoffFilter(now: Date, hours?: number) {
  const startsBy = hours === undefined ? {} : { $lte: new Date(now.getTime() + hours * HOUR_MS) };
  return {
    deleted_at: null,
    completed_at: null,
    pod_date_time: { $gt: now, ...startsBy },
    min_paid_guests: { $gt: 0 },
    'venue_agreement.outcome': null,
    'venue_agreement.booking_cutoff_at': { $ne: null },
  };
}

interface StoredCutoffRow {
  _id: unknown;
  pod_date_time: Date;
  /** Never null here: the filter asks for a stored cutoff. */
  venue_agreement: { agreed_at?: unknown; booking_cutoff_at: Date };
}

/** Rewrites the shown cutoff of every upcoming undecided agreement to `hours`. Returns how many changed. */
export async function resyncBookingCutoffs(hours: number, now = new Date()): Promise<number> {
  const rows = await PodModel.find(undecidedCutoffFilter(now))
    .select('pod_date_time venue_agreement.agreed_at venue_agreement.booking_cutoff_at')
    .lean<StoredCutoffRow[]>();
  const ops = rows.flatMap((row) => {
    const at = cutoffDeadline(new Date(row.pod_date_time), row.venue_agreement.agreed_at, hours);
    if (!at || new Date(row.venue_agreement.booking_cutoff_at).getTime() === at.getTime()) return [];
    return [
      {
        updateOne: {
          filter: { _id: row._id, 'venue_agreement.outcome': null },
          update: { $set: { 'venue_agreement.booking_cutoff_at': at } },
        },
      },
    ];
  });
  if (!ops.length) return 0;
  return (await PodModel.bulkWrite(ops)).modifiedCount;
}
