/**
 * What reopening this pod would mean, before anybody presses anything. Built on
 * the same `planRevoke` the mutation refuses on, so `can_revoke` is true only
 * when the revoke itself would go through with the same answers.
 *
 * A PAID refund is a loss: that money is back with the attendee, and the
 * booking is voided rather than restored as a free seat. A HELD refund costs
 * nothing yet; reopening drops it and the booking stands. A Backout's partial
 * refund is not counted: it would have been paid whether or not the pod was
 * cancelled.
 */
import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import { PodModel, type IPod } from './pod.model';
import { VenueSlotModel } from '@modules/venues/venueSlot/venueSlot.model';
import { notFound } from './pod.shared';
import { round2 } from './pod.cancelRefund';
import { planRevoke, replacementProblem, type RevokePlan, type SlotRow } from './pod.revoke.plan';

const iso = (d: unknown) => (d instanceof Date ? d.toISOString() : null);

const toSlot = (s: SlotRow) => ({
  id: String(s._id),
  start_at: s.start_at.toISOString(),
  end_at: s.end_at.toISOString(),
  price: s.price,
  space_label: s.space_label,
  capacity: s.capacity,
});

/** Open slots at the pod's venue that could carry its booking unchanged, soonest first. */
async function replacementOptions(pod: IPod, now: Date) {
  const start = new Date(pod.pod_date_time);
  const end = new Date(pod.pod_end_date_time ?? pod.pod_date_time);
  const rows = await VenueSlotModel.find({
    venue_id: pod.venue_id,
    status: 'AVAILABLE',
    start_at: { $gt: now, $lte: start },
    end_at: { $gte: end },
  })
    .sort({ start_at: -1 })
    .limit(20)
    .lean<SlotRow[]>();
  return rows.filter((slot) => !replacementProblem(pod, slot, now)).map(toSlot);
}

const needsReplacement = (plan: RevokePlan) => plan.slotState === 'TAKEN' || plan.slotState === 'MISSING';

export async function revokePreview(id: string, replacementSlotId?: string | null) {
  if (!Types.ObjectId.isValid(id)) throw new GraphQLError('Invalid pod id', { extensions: { code: 'BAD_USER_INPUT' } });
  const doc = await PodModel.findById(id).setOptions({ includeDeleted: true });
  if (!doc) notFound();
  const pod = doc;
  const now = new Date();
  const plan = await planRevoke(pod, replacementSlotId, now);
  const totalOf = (state: string) =>
    round2(plan.refunds.filter((r) => r.state === state).reduce((sum, r) => sum + r.amount, 0));
  const replace = needsReplacement(plan);
  return {
    pod_id: String(pod._id),
    pod_title: pod.pod_title,
    pod_date_time: iso(pod.pod_date_time),
    pod_end_date_time: iso(pod.pod_end_date_time),
    is_cancelled: Boolean(pod.deleted_at),
    can_revoke: plan.blocked.length === 0,
    blocked_reason: plan.blocked[0] ?? null,
    blocked_reasons: plan.blocked,
    cancel_reason: plan.cancelReason,
    cancelled_at: iso(plan.cancelledAt),
    refunds: plan.refunds,
    loss_total: totalOf('PAID'),
    held_total: totalOf('HELD'),
    currency_symbol: plan.refunds.find((r) => r.currency_symbol)?.currency_symbol ?? '₹',
    slot_state: plan.slotState,
    original_slot_id: plan.originalSlotId,
    requires_replacement_slot: replace,
    replacement_slot: plan.replacement ? toSlot(plan.replacement) : null,
    replacement_error: plan.replacementError,
    replacement_options: replace ? await replacementOptions(pod, now) : [],
    needs_venue_approval: pod.venue_approval_status === 'PENDING',
    voided_booking_count: plan.voided.length,
    paid_guests: plan.paidGuestsAfter,
    min_paid_guests: plan.minPaidGuests,
    next_cutoff_at: iso(plan.nextCutoffAt),
    auto_cancel_risk: Boolean(plan.nextCutoffAt && plan.nextCutoffAt > now && plan.paidGuestsAfter < plan.minPaidGuests),
    inventory_shortfalls: plan.shortfalls,
  };
}
