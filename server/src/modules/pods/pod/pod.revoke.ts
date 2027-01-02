/**
 * Reopening a cancelled pod — one workflow, the same pod.
 *
 * `planRevoke` reads every dependency first and the revoke refuses unless all
 * of them pass. Then the cancel flag is flipped as a conditional write (two
 * admins pressing at once: one wins, the other reads "not cancelled"), and the
 * venue slot, the product stock and the refunded bookings are settled. Any
 * failure puts every claim back and the pod back to cancelled at its ORIGINAL
 * timestamp — Mongo here has no multi-document transaction, so this is the
 * compensating rollback the old revoke already used, extended to each claim.
 *
 * Money is never reversed: a refund already paid stays paid and that booking is
 * voided rather than restored as a free seat; a refund only HELD is dropped and
 * its booking stands. The pod keeps its id, slug, link, likes and comments.
 */
import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import { PodModel, type IPod, type IPodProductRequest } from './pod.model';
import { PaymentModel } from '@modules/finance/payment/payment.model';
import { PodMemberModel } from '@modules/pods/podMember/podMember.model';
import { venueSlotService } from '@modules/venues/venueSlot/venueSlot.service';
import { podAuditService } from '@modules/pods/podAudit/podAudit.service';
import { rentalLifecycleService } from '@modules/venues/venueRental/rentalLifecycle.service';
import { cancelHeldRefundsForPod } from './pod.refundHold';
import { applyProductDeltas } from './pod.products';
import { restoreCommissionOffers } from './pod.commissionOffers';
import { releaseSeats } from './pod.seats.service';
import { loadClubSlugMap, notFound, toPub } from './pod.shared';
import { planRevoke, type RevokeBlockedReason, type RevokePlan, type SlotClaim, type VoidedBooking } from './pod.revoke.plan';
import { notifyPodReopened } from './pod.revoke.notify';

/** The note a revoke records ahead of its details. */
const REVOKE_NOTE = 'Cancellation revoked by Duncit';

/** Back ONLINE — except a pod its venue never answered: publishing it would advertise a booking the venue has not agreed to. */
const isActiveAfterRevoke = (doc: IPod): boolean =>
  doc.venue_approval_status !== 'PENDING' &&
  // A host's own venue that Duncit has not approved never goes back on sale.
  (!doc.host_venue || doc.host_venue.review.status === 'APPROVED');

const REFUSAL: Record<Exclude<RevokeBlockedReason, 'REPLACEMENT_SLOT_INVALID' | 'INVENTORY_SHORT'>, string> = {
  NOT_CANCELLED: 'This pod is not cancelled.',
  POD_DATE_PASSED: 'This pod already started — a cancellation can only be revoked before the pod date and time.',
  REPLACEMENT_SLOT_REQUIRED:
    'The venue slot this pod held is gone. Pick a replacement slot at the same venue for the same date and time.',
  BELOW_MINIMUM_AFTER_CUTOFF:
    'The booking cutoff has passed and the pod is short of its minimum paid guests — it would be cancelled again.',
};

function messageFor(plan: RevokePlan, reason: RevokeBlockedReason): string {
  if (reason === 'REPLACEMENT_SLOT_INVALID') return String(plan.replacementError);
  if (reason === 'INVENTORY_SHORT') return `Not enough inventory for ${plan.shortfalls.map((s) => s.product_name).join(', ')}`;
  return REFUSAL[reason];
}

/** The first blocking reason, in words the console can show as is. */
function refuse(plan: RevokePlan): never {
  const [reason] = plan.blocked;
  throw new GraphQLError(messageFor(plan, reason), {
    extensions: { code: reason === 'REPLACEMENT_SLOT_REQUIRED' ? 'CONFLICT' : 'BAD_USER_INPUT', reasons: plan.blocked },
  });
}

/** The same atomic claim the original booking used: PENDING while the venue decides, BOOKED once it said yes. */
async function claimSlot(claim: SlotClaim, pod: IPod): Promise<void> {
  if (!claim) return;
  const podId = String(pod._id);
  if (claim.kind === 'RETAINED') await venueSlotService.reclaimRetainedForPod(claim.slotId, podId);
  else if (pod.venue_approval_status === 'PENDING') await venueSlotService.holdForPod(claim.slotId, claim.venueId, podId);
  else await venueSlotService.bookForPod(claim.slotId, claim.venueId, podId);
}

/** Reserve the pod's stock row by row, recording each one taken so a rollback returns exactly those. */
async function reserveProducts(rows: IPodProductRequest[], taken: IPodProductRequest[]): Promise<void> {
  for (const row of rows) {
    await applyProductDeltas([], [row]);
    taken.push(row);
  }
}

/** Refunded bookings leave the pod: the person's seat goes, their refund stays. Idempotent per booking. */
async function voidRefundedBookings(podId: unknown, voided: VoidedBooking[]): Promise<void> {
  for (const booking of voided) {
    const res = await PodMemberModel.updateOne(
      { _id: booking.member_id, status: 'JOINED' },
      { $set: { status: 'BACKED_OUT', backed_out_at: new Date(), refund_status: 'PROCESSED' } }
    );
    if (res.modifiedCount === 1) await releaseSeats(podId as Types.ObjectId, booking.user_id, booking.seats);
  }
}

/** The pod's last write: the new slot, and a cutoff decision the cancel made, undone so the rule counts again. */
function finalSet(pod: IPod, plan: RevokePlan): Record<string, unknown> {
  const set: Record<string, unknown> = {};
  const replacementId = plan.replacement?._id ?? null;
  if (replacementId) set.venue_slot_id = replacementId;
  const agreement = pod.venue_agreement;
  if (agreement && replacementId) set['venue_agreement.venue_slot_id'] = replacementId;
  if (agreement?.outcome === 'CANCELLED') {
    set['venue_agreement.outcome'] = null;
    set['venue_agreement.outcome_at'] = null;
    set['venue_agreement.cutoff_decision'] = null;
    set['venue_agreement.booking_cutoff_at'] = plan.nextCutoffAt;
  }
  return set;
}

function auditNote(plan: RevokePlan, cancelledAt: Date | null, newSlotId: string | null): string {
  const lossTotal = plan.refunds.filter((r) => r.state === 'PAID').reduce((sum, r) => sum + r.amount, 0);
  return [
    REVOKE_NOTE,
    `previous cancellation: ${plan.cancelReason || 'no reason recorded'} at ${new Date(Number(cancelledAt)).toISOString()}`,
    `venue slot: ${plan.originalSlotId ?? 'none'} -> ${newSlotId ?? 'none'}`,
    `refunds already paid (not reversed): ${Math.round(lossTotal * 100) / 100}`,
    `refunded bookings voided: ${plan.voided.length}`,
    `next booking cutoff: ${plan.nextCutoffAt ? plan.nextCutoffAt.toISOString() : 'none'}`,
  ].join('; ');
}

export async function revokeCancellation(id: string, actorUserId: string, replacementSlotId?: string | null) {
  if (!Types.ObjectId.isValid(id)) throw new GraphQLError('Invalid pod id', { extensions: { code: 'BAD_USER_INPUT' } });
  const doc = await PodModel.findById(id).setOptions({ includeDeleted: true });
  if (!doc) notFound();
  const cancelledAt: Date | null = doc.deleted_at ?? null;
  const plan = await planRevoke(doc, replacementSlotId);
  if (plan.blocked.length) refuse(plan);
  // The filter names deleted_at itself, so the soft-delete hook stands down and only one revoke wins.
  const restored = await PodModel.findOneAndUpdate(
    { _id: doc._id, deleted_at: { $ne: null } },
    // A refund not recorded yet is not owed any more; one being recorded right now is settled first.
    { $set: { deleted_at: null, is_active: isActiveAfterRevoke(doc), cancel_refunds_due: null } },
    { new: true }
  ).setOptions({ includeDeleted: true });
  if (!restored) refuse({ ...plan, blocked: ['NOT_CANCELLED'] });
  const taken: IPodProductRequest[] = [];
  let final: IPod | null = null;
  try {
    await claimSlot(plan.claim, restored);
    await reserveProducts(restored.product_requests, taken);
    await voidRefundedBookings(restored._id, plan.voided);
    final = await PodModel.findOneAndUpdate({ _id: restored._id }, { $set: finalSet(restored, plan) }, { new: true });
  } catch (error) {
    // Hand back whatever was claimed, then cancel again at the original time.
    // Refunded bookings stay voided: they were refunded whatever happens next.
    await venueSlotService.releaseForCancelledPod(String(restored._id));
    if (taken.length) await applyProductDeltas(taken, []);
    await PodModel.updateOne(
      { _id: restored._id },
      { $set: { deleted_at: cancelledAt, is_active: false, cancel_refunds_due: doc.cancel_refunds_due ?? null } }
    ).setOptions({ includeDeleted: true });
    throw error;
  }
  // Cancelled again while this ran. That cancel already released the slot and
  // the stock, so there is nothing to hand back: rolling back would credit twice.
  if (!final) throw new GraphQLError('This pod was cancelled again while it was being reopened.', { extensions: { code: 'CONFLICT' } });
  await restoreCommissionOffers(final);
  const held = await PaymentModel.find({ pod_id: final._id, 'metadata.refund_hold': true }).select('_id').lean();
  await cancelHeldRefundsForPod(final._id);
  await rentalLifecycleService.restoreForPayments(held.map((p) => p._id));
  const newSlotId = final.venue_slot_id ? String(final.venue_slot_id) : null;
  await podAuditService.record({
    pod: final,
    action: 'RESTORE',
    source: 'ADMIN',
    actorUserId,
    changes: [
      { field: 'status', from: 'CANCELLED', to: final.is_active ? 'LIVE' : 'AWAITING_VENUE' },
      ...(newSlotId === plan.originalSlotId ? [] : [{ field: 'venue_slot_id', from: String(plan.originalSlotId), to: String(newSlotId) }]),
    ],
    note: auditNote(plan, cancelledAt, newSlotId),
  });
  const slugMap = await loadClubSlugMap([final]);
  await notifyPodReopened(final, plan.voided, slugMap);
  return toPub(final, slugMap);
}
