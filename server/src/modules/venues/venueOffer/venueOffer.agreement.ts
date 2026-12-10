/**
 * The contract of a venue booking. Once the host and the venue have both
 * agreed — the venue accepting the host's terms, the host accepting the
 * venue's counter, or a venue that takes offers meeting its minimums by itself
 * — the agreed terms are written on the pod ONCE per booking (`venue_agreement`)
 * and each side is sent its own copy: a PDF by email and on WhatsApp, with only
 * that side's payout in it. "Your pods" and the venue's bookings read the same
 * record.
 *
 * The record also starts the booking cutoff: when the host set a minimum of
 * paid guests, they are counted at `booking_cutoff_at` (Pod Settings' hours
 * before the start, or halfway to the start when the agreement came later than
 * that) — pod.minPaidGuests acts on it.
 *
 * Finalising never throws: a booking both sides agreed stands whatever a
 * contract send does.
 */
import { PodModel, isFreePod } from '@modules/pods/pod/pod.model';
import { VenueSlotModel } from '@modules/venues/venueSlot/venueSlot.model';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { settingsService } from '@modules/platform/settings/settings.service';
import { logs } from '@observability/log';
import { currentTerms } from './venueOffer.view';
import { bookingPayout, effectiveMinPaidGuests, maxPaidGuests, payoutInputsOf, type PayoutPod } from './venueOffer.payout';
import { isFreeArrangement, type VenueAgreement, type VenueOffer, type VenueOfferParty } from './venueOffer.types';

const HOUR_MS = 3_600_000;

/**
 * When paid guests are counted: `hours` before the start, or — when the two
 * sides agreed later than that — halfway between agreeing and the start, so a
 * late booking still gets a fair chance to sell.
 */
export function bookingCutoff(start: Date, agreedAt: Date, hours: number): Date {
  const byHours = start.getTime() - Math.max(1, hours) * HOUR_MS;
  if (byHours > agreedAt.getTime()) return new Date(byHours);
  return new Date(agreedAt.getTime() + Math.max(0, start.getTime() - agreedAt.getTime()) / 2);
}

/** The booking's agreement number: the agreement day and the booking's own id, so it is unique and stable. */
export function agreementNo(slotId: string, at: Date): string {
  const ymd = at.toISOString().slice(0, 10).replaceAll('-', '');
  return `AGR-${ymd}-${slotId.slice(-8).toUpperCase()}`;
}

type AgreementPod = PayoutPod & {
  _id: unknown;
  pod_type?: string | null;
  pod_amount?: number | null;
  min_paid_guests?: number | null;
};

type AgreementSlot = {
  _id: unknown;
  venue_id: unknown;
  start_at: Date;
  end_at: Date;
  offer: VenueOffer;
};

/** The record both sides are sent, priced on the terms they accepted. */
export async function buildAgreement(
  pod: AgreementPod,
  slot: AgreementSlot,
  owner: { owner_user_id: unknown },
  opts: { closedBy: VenueOfferParty; autoAccepted?: boolean; at?: Date; cutoffHours: number }
): Promise<VenueAgreement> {
  const at = opts.at ?? new Date();
  const terms = currentTerms(slot.offer);
  const free = isFreePod(pod) || isFreeArrangement(slot.offer);
  const ticket = free ? 0 : Math.max(0, Number(pod.pod_amount) || 0);
  const inputs = payoutInputsOf(pod, slot, terms);
  const minPaid = pod.min_paid_guests ?? null;
  const payout = free ? null : await bookingPayout(inputs.terms, inputs.booking, { ticket_price: ticket, min_paid_guests: minPaid ?? 0 });
  const fewest = payout?.host.min.paid_guests ?? effectiveMinPaidGuests(minPaid, inputs.terms.min_guests, inputs.booking.spots);
  return {
    agreement_no: agreementNo(String(slot._id), at),
    agreed_at: at,
    closed_by: opts.closedBy,
    auto_accepted: !!opts.autoAccepted,
    venue_slot_id: slot._id,
    venue_id: slot.venue_id,
    venue_owner_user_id: owner.owner_user_id,
    round: slot.offer.round,
    model: terms.model,
    rate: terms.rate,
    venue_min_guests: inputs.terms.min_guests,
    venue_total: terms.quote.total,
    ticket_price: ticket,
    min_paid_guests: minPaid,
    confirm_at_paid_guests: fewest,
    max_paid_guests: maxPaidGuests(inputs.booking.spots),
    booking_cutoff_at: minPaid ? bookingCutoff(slot.start_at, at, opts.cutoffHours) : null,
    host_payout_min: payout?.host.min.amount ?? 0,
    host_payout_max: payout?.host.max.amount ?? 0,
    venue_payout_min: payout?.venue.min.amount ?? 0,
    venue_payout_max: payout?.venue.max.amount ?? 0,
    outcome: null,
    outcome_at: null,
  };
}

const POD_FIELDS = 'pod_hosts_id venue_id venue_slot_id no_of_spots pod_type pod_amount min_paid_guests commission_offers venue_agreement';

/**
 * Writes the agreement for the pod's current booking — once: a second call for
 * the same booking (a retried accept) finds it written and sends nothing —
 * then sends both sides their copy. Returns the record, or null when there is
 * nothing to agree (no pod, no offer, the host's own venue). Never throws.
 */
export async function finaliseVenueAgreement(
  podId: string,
  opts: { closedBy: VenueOfferParty; autoAccepted?: boolean }
): Promise<VenueAgreement | null> {
  try {
    const pod = await PodModel.findById(podId).select(POD_FIELDS).lean();
    if (!pod?.venue_slot_id) return null;
    const slot = await VenueSlotModel.findById(pod.venue_slot_id).select('venue_id start_at end_at offer status').lean();
    if (slot?.status !== 'BOOKED' || slot.offer?.status !== 'ACCEPTED') return null;
    const venue = await VenueModel.findById(slot.venue_id).select('owner_user_id').lean();
    // The host's own venue: there is nobody on the other side to sign with.
    if (!venue || (pod.pod_hosts_id ?? []).map(String).includes(String(venue.owner_user_id))) return null;
    const record = await buildAgreement(pod, { ...slot, offer: slot.offer }, venue, {
      ...opts,
      cutoffHours: await settingsService.getPodBookingCutoffHours(),
    });
    const written = await PodModel.updateOne(
      { _id: pod._id, $or: [{ venue_agreement: null }, { 'venue_agreement.venue_slot_id': { $ne: slot._id } }] },
      { $set: { venue_agreement: record } }
    );
    if (written.modifiedCount !== 1) return null;
    // The record is what the apps read straight after the accept; the copies follow off its path.
    const { sendVenueAgreement } = await import('./venueOffer.agreement.notify');
    sendVenueAgreement(String(pod._id), record).catch((error: unknown) =>
      logs.server.error('venueOffer', 'sendVenueAgreement', { error, pod_id: String(pod._id) })
    );
    return record;
  } catch (error) {
    logs.server.error('venueOffer', 'finaliseVenueAgreement', { error, pod_id: podId });
    return null;
  }
}
