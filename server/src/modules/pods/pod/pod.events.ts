/**
 * What counts as an EVENT in a business figure (Venue Studio's Events Conducted,
 * Upcoming and Ongoing), stated once for every reader.
 *
 * TEST EVENT  staff marked the pod as a test (`setPodTestEvent`). Never read off
 *             `is_hidden`: a hidden pod is a real one that is no longer offered.
 * CONFIRMED   the venue agreed to the booking and the pod is published.
 * CONDUCTED   the pod was completed: its host submitted it or Finance settled it,
 *             which is what stamps `completed_at`. A pod whose end time merely
 *             passed was never confirmed to have happened, so it does not count.
 */
import type { Types } from 'mongoose';

/** `$ne: true` rather than `false`: pods written before the flag have no value. */
export const NOT_TEST_EVENT = { is_test: { $ne: true } } as const;

/** The pod fields {@link isConductedVenueEvent} reads. */
export interface VenueEventFields {
  completed_at?: Date | null;
  deleted_at?: Date | null;
  is_test?: boolean | null;
  venue_approval_status?: string | null;
}

/** Whether a pod is an event these venues really hosted, for a pod already in memory. */
export const isConductedVenueEvent = (pod: VenueEventFields): boolean =>
  !!pod.completed_at && !pod.deleted_at && !pod.is_test && pod.venue_approval_status === 'APPROVED';

/**
 * The bookings a venue's figures are drawn from: accepted by the venue, and
 * published unless they already finished or were cancelled (an unpublished pod
 * is a draft, not a confirmed event). Test events are dropped by the summary.
 */
export const venueEventFilter = (venueIds: Types.ObjectId[]) => ({
  venue_id: { $in: venueIds },
  venue_approval_status: 'APPROVED',
  $or: [{ is_active: { $ne: false } }, { completed_at: { $ne: null } }, { deleted_at: { $ne: null } }],
});
