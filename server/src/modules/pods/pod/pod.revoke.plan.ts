/**
 * Everything a revoke depends on, worked out WITHOUT writing anything.
 *
 * `podRevokePreview` and `revokePodCancellation` both call `planRevoke`, so the
 * panel can never say yes to a revoke the mutation then refuses — which is
 * exactly how Potluck Picnic got stuck: the preview only checked the cancel flag
 * and the date, while the mutation also needed the venue slot the cancel had
 * deleted.
 */
import { Types } from 'mongoose';
import { VenueSlotModel } from '@modules/venues/venueSlot/venueSlot.model';
import { PaymentModel } from '@modules/finance/payment/payment.model';
import { PodMemberModel } from '@modules/pods/podMember/podMember.model';
import { PodAuditLogModel } from '@modules/pods/podAudit/podAudit.model';
import { payingSeats } from '@modules/finance/finance/breakdown.math';
import { settingsService } from '@modules/platform/settings/settings.service';
import { isRevokeWindowOpen } from './pod.refundHold';
import { productShortfalls, type ProductShortfall } from './pod.products';
import { cutoffDeadline } from './pod.bookingCutoff';
import { round2 } from './pod.cancelRefund';
import type { IPod } from './pod.model';

/** The payment fields a cancellation refund is read from. */
interface RefundPaymentRow {
  _id: unknown;
  user_id?: unknown;
  user_name: string;
  user_email: string;
  currency_symbol: string;
  status: string;
  metadata: { refund_hold?: boolean; refund_hold_amount?: number; cancel_refund_amount?: number };
}

export type RevokeBlockedReason =
  | 'NOT_CANCELLED'
  | 'POD_DATE_PASSED'
  | 'REPLACEMENT_SLOT_REQUIRED'
  | 'REPLACEMENT_SLOT_INVALID'
  | 'INVENTORY_SHORT'
  | 'BELOW_MINIMUM_AFTER_CUTOFF';

/** NONE: the pod holds no slot. HELD: it still has it. RECLAIMABLE: it can take it back. TAKEN / MISSING: it needs another. */
export type RevokeSlotState = 'NONE' | 'HELD' | 'RECLAIMABLE' | 'TAKEN' | 'MISSING';

/** How the slot is claimed on revoke: the open one by hold/book, the kept one by its own reclaim. */
export type SlotClaim = { slotId: string; venueId: string; kind: 'OPEN' | 'RETAINED' } | null;

export interface SlotRow {
  _id: Types.ObjectId;
  venue_id: Types.ObjectId;
  start_at: Date;
  end_at: Date;
  price: number;
  capacity: number;
  space_label: string;
  status: string;
  booked_by_pod_id?: Types.ObjectId | null;
  decided_pod_id?: Types.ObjectId | null;
  requested_by_host?: boolean;
}

export interface RevokeRefundRow {
  payment_id: string;
  user_id: string | null;
  user_name: string;
  user_email: string;
  amount: number;
  currency_symbol: string;
  state: 'PAID' | 'HELD';
}

/** A booking whose money the cancellation paid back: it does not come back as a seat. */
export interface VoidedBooking {
  member_id: string;
  user_id: string;
  seats: number;
  payment_id: string;
}

export interface RevokePlan {
  blocked: RevokeBlockedReason[];
  slotState: RevokeSlotState;
  originalSlotId: string | null;
  claim: SlotClaim;
  replacement: SlotRow | null;
  replacementError: string | null;
  refunds: RevokeRefundRow[];
  voided: VoidedBooking[];
  shortfalls: ProductShortfall[];
  minPaidGuests: number;
  paidGuestsAfter: number;
  nextCutoffAt: Date | null;
  cancelReason: string;
  cancelledAt: Date | null;
}

const same = (a: unknown, b: unknown) => a != null && b != null && String(a) === String(b);

const SLOT_FIELDS = 'venue_id start_at end_at price capacity space_label status booked_by_pod_id decided_pod_id requested_by_host';

/** Where the pod's own slot stands, and how to claim it if it can be. */
async function assessOriginalSlot(pod: IPod): Promise<{ state: RevokeSlotState; claim: SlotClaim }> {
  if (!pod.venue_slot_id) return { state: 'NONE', claim: null };
  const slot = await VenueSlotModel.findById(pod.venue_slot_id).select(SLOT_FIELDS).lean<SlotRow>();
  if (!slot) return { state: 'MISSING', claim: null };
  const ids = { slotId: String(slot._id), venueId: String(slot.venue_id) };
  if (same(slot.booked_by_pod_id, pod._id)) return { state: 'HELD', claim: null };
  if (slot.status === 'AVAILABLE') return { state: 'RECLAIMABLE', claim: { ...ids, kind: 'OPEN' } };
  const retained = slot.status === 'BLOCKED' && !slot.booked_by_pod_id && slot.requested_by_host && same(slot.decided_pod_id, pod._id);
  return retained ? { state: 'RECLAIMABLE', claim: { ...ids, kind: 'RETAINED' } } : { state: 'TAKEN', claim: null };
}

/** Why `slot` cannot stand in for the pod's lost one, or null when it can. The
 * pod keeps its venue, its schedule and its agreed venue price: a replacement
 * may only carry the same booking, never change it. */
export function replacementProblem(pod: IPod, slot: SlotRow, now: Date): string | null {
  if (!same(slot.venue_id, pod.venue_id)) return "The replacement slot must be at the pod's own venue.";
  if (slot.status !== 'AVAILABLE' && !same(slot.booked_by_pod_id, pod._id)) return 'That venue slot is not available.';
  if (slot.start_at.getTime() <= now.getTime()) return 'That venue slot has already started.';
  const start = new Date(pod.pod_date_time).getTime();
  const end = new Date(pod.pod_end_date_time ?? pod.pod_date_time).getTime();
  if (slot.start_at.getTime() > start || slot.end_at.getTime() < end) return "The replacement slot must cover the pod's original date and time.";
  if (slot.capacity > 0 && slot.capacity < pod.no_of_spots) return "The replacement slot cannot hold the pod's spots.";
  const agreed = pod.venue_agreement?.venue_total;
  if (agreed != null && round2(slot.price) !== round2(Number(agreed))) {
    return `The replacement slot must carry the agreed venue price (${round2(Number(agreed))}).`;
  }
  return null;
}

/** The cancellation's refunds: PAID is money gone, HELD is money a revoke keeps. */
async function cancellationRefunds(podId: unknown): Promise<{ refunds: RevokeRefundRow[]; paidIds: string[] }> {
  const payments = await PaymentModel.find({
    pod_id: podId,
    $or: [{ 'metadata.cancel_refund_amount': { $gt: 0 } }, { 'metadata.refund_hold': true }],
  }).lean<RefundPaymentRow[]>();
  const refunds = payments.map((payment): RevokeRefundRow => {
    // The query only returns rows with a cancellation share or a hold, so the
    // figure a row is quoted at is always present for its state.
    const meta = payment.metadata;
    const held = meta.refund_hold === true;
    return {
      payment_id: String(payment._id),
      user_id: payment.user_id ? String(payment.user_id) : null,
      user_name: payment.user_name,
      user_email: payment.user_email,
      amount: round2(Number(held ? meta.refund_hold_amount : meta.cancel_refund_amount)),
      currency_symbol: payment.currency_symbol,
      state: held ? 'HELD' : 'PAID',
    };
  });
  const paidIds = payments.filter((p) => p.status === 'REFUNDED').map((p) => String(p._id));
  return { refunds, paidIds };
}

/** Bookings the cancellation refunded in money: they are voided, never restored as paid seats. */
async function refundedBookings(podId: unknown, paidIds: string[]): Promise<VoidedBooking[]> {
  if (!paidIds.length) return [];
  const rows = await PodMemberModel.find({ pod_id: podId, status: 'JOINED', payment_id: { $in: paidIds } })
    .select('user_id seats payment_id')
    .lean<Array<{ _id: unknown; user_id: unknown; seats: number; payment_id: unknown }>>();
  return rows.map((r) => ({
    member_id: String(r._id),
    user_id: String(r.user_id),
    seats: r.seats,
    payment_id: String(r.payment_id),
  }));
}

/** The paying seats left once the voided bookings are gone. */
function paidSeatsAfter(pod: IPod, voided: VoidedBooking[]): number {
  const gone = new Set(voided.map((v) => v.user_id));
  const attendees = pod.pod_attendees.filter((id: unknown) => !gone.has(String(id)));
  const extra = pod.extra_seats - voided.reduce((sum, v) => sum + v.seats - 1, 0);
  return payingSeats(attendees, pod.pod_hosts_id, Math.max(0, extra));
}

async function lastCancellation(podId: unknown): Promise<string> {
  const row = await PodAuditLogModel.findOne({ pod_id: podId, action: 'DELETE' }).sort({ created_at: -1 }).select('note').lean<{ note: string }>();
  return row ? row.note : '';
}

interface SlotDecision {
  state: RevokeSlotState;
  claim: SlotClaim;
  replacement: SlotRow | null;
  replacementError: string | null;
  blocked: RevokeBlockedReason | null;
}

/** The pod's own slot when it can be had; otherwise the replacement the admin picked, checked. */
async function decideSlot(pod: IPod, replacementSlotId: string | null | undefined, now: Date): Promise<SlotDecision> {
  const original = await assessOriginalSlot(pod);
  const base = { state: original.state, claim: original.claim, replacement: null, replacementError: null, blocked: null };
  if (original.state !== 'TAKEN' && original.state !== 'MISSING') return base;
  if (!replacementSlotId) return { ...base, blocked: 'REPLACEMENT_SLOT_REQUIRED' };
  const slot = Types.ObjectId.isValid(replacementSlotId)
    ? await VenueSlotModel.findById(replacementSlotId).select(SLOT_FIELDS).lean<SlotRow>()
    : null;
  const problem = slot ? replacementProblem(pod, slot, now) : 'That venue slot does not exist.';
  if (problem || !slot) return { ...base, replacementError: problem, blocked: 'REPLACEMENT_SLOT_INVALID' };
  const claim: SlotClaim = same(slot.booked_by_pod_id, pod._id)
    ? null
    : { slotId: String(slot._id), venueId: String(slot.venue_id), kind: 'OPEN' };
  return { ...base, claim, replacement: slot };
}

/** When the minimum-paid-guests rule will count this pod again, or null when it does not apply. */
async function nextCutoff(pod: IPod, minPaidGuests: number): Promise<Date | null> {
  const agreement = pod.venue_agreement;
  if (!agreement || minPaidGuests <= 0) return null;
  const { hours } = await settingsService.getPodBookingCutoffPolicy();
  return cutoffDeadline(new Date(pod.pod_date_time), agreement.agreed_at, hours);
}

/** Read every dependency of a revoke and say whether it may go ahead. */
export async function planRevoke(pod: IPod, replacementSlotId?: string | null, now = new Date()): Promise<RevokePlan> {
  const blocked: RevokeBlockedReason[] = [];
  if (!pod.deleted_at) blocked.push('NOT_CANCELLED');
  else if (!isRevokeWindowOpen(pod)) blocked.push('POD_DATE_PASSED');

  const slot = await decideSlot(pod, replacementSlotId, now);
  if (slot.blocked) blocked.push(slot.blocked);

  const shortfalls = pod.deleted_at ? await productShortfalls(pod.product_requests) : [];
  if (shortfalls.length) blocked.push('INVENTORY_SHORT');

  const { refunds, paidIds } = await cancellationRefunds(pod._id);
  const voided = await refundedBookings(pod._id, paidIds);
  const minPaidGuests = Number(pod.min_paid_guests) || 0;
  const paidGuestsAfter = paidSeatsAfter(pod, voided);
  const nextCutoffAt = await nextCutoff(pod, minPaidGuests);
  // Reopening after the count is due, still short, would only be cancelled again by the next sweep.
  if (nextCutoffAt && nextCutoffAt <= now && paidGuestsAfter < minPaidGuests) blocked.push('BELOW_MINIMUM_AFTER_CUTOFF');

  return {
    blocked,
    slotState: slot.state,
    originalSlotId: pod.venue_slot_id ? String(pod.venue_slot_id) : null,
    claim: slot.claim,
    replacement: slot.replacement,
    replacementError: slot.replacementError,
    refunds,
    voided,
    shortfalls,
    minPaidGuests,
    paidGuestsAfter,
    nextCutoffAt,
    cancelReason: pod.deleted_at ? await lastCancellation(pod._id) : '',
    cancelledAt: pod.deleted_at ?? null,
  };
}
