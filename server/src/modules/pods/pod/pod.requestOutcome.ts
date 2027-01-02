/**
 * How a pod's venue booking request ended without a booking, kept on the pod:
 * the slot made for a host's offer is deleted on a decline, so this is the only
 * record left of what was asked. It tells the host which of the three happened
 * (the venue rejected it, the time ran out, or they turned the counter down)
 * and fills the quick re-request with their own last terms.
 */
import { Schema } from 'mongoose';

export const VENUE_REQUEST_OUTCOMES = ['REJECTED', 'EXPIRED', 'HOST_REJECTED'] as const;
export type VenueRequestOutcomeKind = (typeof VENUE_REQUEST_OUTCOMES)[number];

export interface IVenueRequestOutcome {
  kind: VenueRequestOutcomeKind;
  at: Date;
  /** The window that was asked for. */
  start_at: Date;
  end_at: Date;
  space_label: string;
  /** The host's own last terms; null on a request made before offers. */
  terms: { model: string; rate: number; pets: boolean; offerings: string[]; note: string } | null;
}

const termsSchema = new Schema(
  {
    model: { type: String, required: true },
    rate: { type: Number, required: true },
    pets: { type: Boolean, default: false },
    offerings: { type: [String], default: [] },
    note: { type: String, default: '' },
  },
  { _id: false }
);

export const venueRequestOutcomeSchema = new Schema<IVenueRequestOutcome>(
  {
    kind: { type: String, enum: VENUE_REQUEST_OUTCOMES, required: true },
    at: { type: Date, required: true },
    start_at: { type: Date, required: true },
    end_at: { type: Date, required: true },
    space_label: { type: String, default: '' },
    terms: { type: termsSchema, default: null },
  },
  { _id: false }
);

/** Who closed the request, as the decline write names it. */
const KIND_BY_SOURCE = { VENUE_OWNER: 'REJECTED', SYSTEM: 'EXPIRED', HOST: 'HOST_REJECTED' } as const;

interface DeclinedSlot {
  start_at: Date;
  end_at: Date;
  space_label?: string | null;
  offer?: { model: string; rate: number; pets?: boolean | null; offerings?: string[] | null; note?: string | null } | null;
}

/** The record to keep for a request being declined, read from the slot as it was asked. */
export function requestOutcomeOf(slot: DeclinedSlot, source: keyof typeof KIND_BY_SOURCE, at = new Date()): IVenueRequestOutcome {
  const offer = slot.offer;
  return {
    kind: KIND_BY_SOURCE[source],
    at,
    start_at: slot.start_at,
    end_at: slot.end_at,
    space_label: slot.space_label ?? '',
    terms: offer
      ? { model: offer.model, rate: offer.rate, pets: !!offer.pets, offerings: [...(offer.offerings ?? [])], note: offer.note ?? '' }
      : null,
  };
}
