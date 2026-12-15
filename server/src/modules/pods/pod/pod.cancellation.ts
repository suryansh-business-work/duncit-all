/**
 * `podService` — ending a pod: host delete, venue and system cancellation,
 * admin removal, revoking a cancellation, and releasing a completed pod's
 * stock. Composed into `podService` in pod.service.ts.
 */
import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import { PodModel } from './pod.model';
import { InventoryProductModel } from '@modules/venues/inventory/inventory.model';
import { PaymentModel } from '@modules/finance/payment/payment.model';
import { getFinanceSettings } from '@modules/finance/finance/finance.model';
import { bucketForPod } from '@modules/finance/finance/breakdown.service';
import { settingsService } from '@modules/platform/settings/settings.service';
import { accountHealthService } from '@modules/access/accountHealth/accountHealth.service';
import { revokeCancellation } from './pod.revoke';
import { revokePreview } from './pod.revoke.preview';
import type { PodAuditSource } from '@modules/pods/podAudit/podAudit.model';
import { notFound, podOwnerId } from './pod.shared';
import { findHostedPod } from './pod.validation';
import { assertOwnedVenue } from './pod.venue';
import {
  emailHostAutoCancelled,
  refundAndNotifyCancellation,
  softDeletePod,
  whatsappHostCancellationRequested,
} from './pod.cancelRefund';

/** Subjects offered in the host's delete-pod reason dropdown (kept in sync with the apps). */
export const POD_DELETE_REASON_SUBJECTS = [
  'Event cancelled',
  'Venue unavailable',
  'Low attendance',
  'Rescheduling',
  'Other',
] as const;

const POD_DELETE_REASON_SET = new Set<string>(POD_DELETE_REASON_SUBJECTS);

function buildDeleteReason(subject: string, note?: string | null): string {
  const cleanSubject = (subject ?? '').trim();
  const cleanNote = (note ?? '').trim();
  if (!POD_DELETE_REASON_SET.has(cleanSubject)) {
    throw new GraphQLError('Select a valid delete reason', {
      extensions: { code: 'BAD_USER_INPUT' },
    });
  }
  if (cleanSubject === 'Other' && !cleanNote) {
    throw new GraphQLError('Please describe the reason', {
      extensions: { code: 'BAD_USER_INPUT' },
    });
  }
  return cleanNote ? `${cleanSubject} — ${cleanNote}` : cleanSubject;
}

/** Duncit's own side of a cancellation. A type guard rather than a comparison at
 * the call site so `remove` can hand the source straight to the shared path. */
const isDuncitCancel = (source: PodAuditSource): source is 'ADMIN' | 'CLUB_ADMIN' =>
  source === 'ADMIN' || source === 'CLUB_ADMIN';

/** The admin and club-admin deletes carry no reason field, and both the refund
 * metadata and the cancellation email print one. */
const DUNCIT_CANCEL_REASON = 'Cancelled by Duncit';

export const podCancellationMethods = {
  /** What deleting this pod means: other attendees + refundable paid amount (2B). */
  async hostDeleteImpact(id: string, userId: string) {
    const doc = await findHostedPod(id, userId);
    const hostIds = new Set((doc.pod_hosts_id ?? []).map(String));
    const others = (doc.pod_attendees ?? []).map(String).filter((uid: string) => !hostIds.has(uid));
    const payments = await PaymentModel.find({ pod_id: doc._id, status: 'SUCCESS' })
      .select('total currency_symbol')
      .lean();
    const settings = payments.length === 0 ? await getFinanceSettings() : null;
    return {
      // Seats, not buyers — this number is printed next to the refund total, and
      // one person cancelling a four-seat booking takes four people with them.
      other_attendee_count: others.length + (doc.extra_seats ?? 0),
      refundable_payment_count: payments.length,
      refund_total: payments.reduce((sum: number, p: any) => sum + (p.total ?? 0), 0),
      currency_symbol: payments[0]?.currency_symbol ?? settings?.currency_symbol ?? '₹',
    };
  },

  /**
   * Host self-service delete (2B): mandatory reason, refunds every SUCCESS
   * payment (visible in the Finance portal's payment logs), and emails the
   * audience — a cancellation note to each attendee and a refund note to payers.
   */
  async hostRemove(id: string, userId: string, reasonSubject: string, reasonNote?: string | null) {
    const doc = await findHostedPod(id, userId);
    const reason = buildDeleteReason(reasonSubject, reasonNote);
    const refunded = await refundAndNotifyCancellation(doc, userId, reason, 'HOST');
    // null means a concurrent cancel committed the delete first and has already
    // told everyone, the host included.
    if (refunded !== null) await whatsappHostCancellationRequested(doc, userId);
    return true;
  },

  /**
   * Venue owner cancels an UPCOMING pod booked at their venue: refunds every
   * SUCCESS payment, emails the audience and soft-deletes the pod (audit source
   * VENUE_OWNER, so Finance → Cancel & Refunds lists it as kind VENUE), then
   * deducts the Account Health penalty configured in Admin → Pods → Pod
   * Settings from that venue. Returns the penalty and the resulting score.
   */
  async venueCancelPod(podId: string, userId: string, reason: string) {
    if (!Types.ObjectId.isValid(podId)) {
      throw new GraphQLError('Invalid pod id', { extensions: { code: 'BAD_USER_INPUT' } });
    }
    const trimmed = String(reason ?? '').trim();
    if (trimmed.length < 5) {
      throw new GraphQLError('Please describe why you are cancelling this pod', {
        extensions: { code: 'BAD_USER_INPUT' },
      });
    }
    const note = trimmed.slice(0, 500);
    // Deliberately NOT includeDeleted: an already-cancelled pod is a clean
    // NOT_FOUND before any refund or penalty runs.
    const doc = await PodModel.findById(podId);
    if (!doc) notFound();
    await assertOwnedVenue(doc, userId);
    if (bucketForPod(doc, Date.now()) !== 'upcoming') {
      throw new GraphQLError('Only an upcoming pod can be cancelled', {
        extensions: { code: 'BAD_REQUEST' },
      });
    }

    const podTitle = doc!.pod_title;
    const venueId = String(doc!.venue_id);
    const refunded_count = await refundAndNotifyCancellation(doc, userId, note, 'VENUE_OWNER');
    // A concurrent cancel committed the delete first and already took the
    // penalty. Report that cancellation's outcome — docking the venue a second
    // time for one cancellation is the bug this guard exists to stop.
    if (refunded_count === null) {
      const current = await accountHealthService.getVenueHealth(venueId);
      return {
        pod_id: podId,
        health_penalty: 0,
        venue_health_score: current.total_score,
        refunded_count: 0,
      };
    }

    const health_penalty = await settingsService.getVenueCancelHealthPenalty();
    const venue_health_score = await accountHealthService.applySystemPenalty({
      subject_type: 'VENUE',
      subject_id: venueId,
      points: health_penalty,
      remark: `Venue owner cancelled the pod "${podTitle}". Reason: ${note}`,
    });

    return { pod_id: podId, health_penalty, venue_health_score, refunded_count };
  },

  /**
   * Platform-initiated cancellation (the auto-cancel sweep): the same
   * money-and-mail path as every other cancel, except the refund follows the
   * venue's cancellation policy — `refundPct` of each payment's refundable
   * remainder — and the host is emailed that their pod was cancelled for them.
   * Returns the refunded payment count, or null when the pod was already
   * cancelled (or never existed) — the caller must then treat it as done.
   */
  async systemCancelPod(podDocId: string, reason: string, refundPct: number) {
    if (!Types.ObjectId.isValid(podDocId)) return null;
    // The soft-delete pre-find hook hides already-cancelled pods, which is
    // exactly the answer wanted here: null, nothing left to do.
    const doc = await PodModel.findById(podDocId);
    if (!doc) return null;
    // The host is an attendee by default and is told by `emailHostAutoCancelled`
    // below, so they stay out of the member fan-out — the same rule the host
    // path applies. The audit actor and refund_initiator_id stay '' (nobody).
    const refunded = await refundAndNotifyCancellation(
      doc,
      '',
      reason,
      'SYSTEM',
      refundPct,
      podOwnerId(doc)
    );
    if (refunded !== null) await emailHostAutoCancelled(doc);
    return refunded;
  },

  async remove(id: string, audit?: { actorUserId?: string | null; source: PodAuditSource; note?: string | null }) {
    // An admin or club-admin delete IS a cancellation, and this path used to run
    // it in silence: no refund of the SUCCESS payments and not a word to the
    // attendees, unlike the host and venue flows. It now goes through the same
    // money-and-mail path. A pod that is already cancelled has nothing left to
    // refund and falls through to the idempotent soft delete below.
    if (audit && isDuncitCancel(audit.source)) {
      const doc = await PodModel.findById(id);
      if (doc) {
        const reason = audit.note ?? DUNCIT_CANCEL_REASON;
        await refundAndNotifyCancellation(doc, String(audit.actorUserId ?? ''), reason, audit.source);
        return;
      }
    }
    // Portals now list cancelled pods, so Delete can be pressed on one twice.
    // softDeletePod answers idempotently instead of a confusing 404 — the slot
    // and inventory releases already ran the first time — so a repeat delete
    // succeeds whether or not this call is the one that committed it.
    await softDeletePod(id, audit);
  },

  /** What reopening this pod would mean — see pod.revoke.preview.ts. */
  revokePreview(id: string, replacementSlotId?: string | null) {
    return revokePreview(id, replacementSlotId);
  },

  /** Reopen a cancelled pod — see pod.revoke.ts. */
  revokeCancellation(id: string, actorUserId: string, replacementSlotId?: string | null) {
    return revokeCancellation(id, actorUserId, replacementSlotId);
  },

  /**
   * When a pod completes (settlement submitted / finance approved), hand the
   * UNSOLD stocked units back to the sellable pool: each row's reservation
   * drops by (quantity − sold_count). Sold units already left inventory (and
   * their reservation share) at order time. Callers must invoke this exactly
   * once, at the moment completed_at transitions from null.
   */
  async releaseCompletedPodStock(podId: unknown) {
    const pod = await PodModel.findById(podId).select('product_requests');
    for (const row of (pod as any)?.product_requests ?? []) {
      const unsold = Math.max(0, Number(row.quantity || 0) - Number(row.sold_count || 0));
      if (!unsold) continue;
      const product = await InventoryProductModel.findById(row.product_id);
      if (!product) continue;
      product.requested_count = Math.max(0, product.requested_count - unsold);
      await product.save();
    }
    return true;
  },
};
