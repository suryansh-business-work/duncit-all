/**
 * A host's offer to a venue: the host names the window, the guests (from the
 * venue's minimum up to the pod's spots), how they will pay (per guest, per
 * hour or a flat price for the window) and what the venue should provide. The two
 * sides bargain in the venue chat: whoever's move it is accepts, rejects or
 * counters, until one side accepts, one rejects or the answer runs late. The
 * venue's own charges (fees, price rules, GST) are added by the
 * one venue price calculation, and Duncit's venue commission goes on top.
 */
import type { VenuePriceBreakdown, VenuePricing } from '@modules/venues/venuePricing/venuePricing.types';

/** The priced options: the venue's minimum-business guide and every counter use these. */
export const VENUE_OFFER_MODELS = ['PER_GUEST', 'PER_HOUR', 'FLAT'] as const;
export type VenueOfferModel = (typeof VENUE_OFFER_MODELS)[number];

/**
 * The venue gives the window for nothing. Only a host's opening offer may name
 * it, with a justification (FreeJustification); the venue accepts or declines
 * it and nobody counters it.
 */
export const FREE_OFFER_MODEL = 'FREE' as const;

/** Every model an offer may carry: the priced ones and FREE. */
export const OFFER_MODELS = [...VENUE_OFFER_MODELS, FREE_OFFER_MODEL] as const;
export type OfferModel = (typeof OFFER_MODELS)[number];

/** Why a host made a pod or a venue booking free: Duncit allows it only for these. */
export const FREE_REASONS = ['INITIATIVE', 'PROMOTIONAL', 'CAMPAIGN', 'OTHER'] as const;
export type FreeReason = (typeof FREE_REASONS)[number];

/**
 * The host's justification for a free arrangement, kept for Duncit's audit:
 * the reason, its details (required for OTHER), and when and by whom the free
 * policy was accepted.
 */
export interface FreeJustification {
  reason: FreeReason;
  details: string;
  accepted_at: Date;
  accepted_by: unknown;
}

/** What a client sends for a free arrangement; `accepted` must be true. */
export interface FreeJustificationInput {
  reason?: string | null;
  details?: string | null;
  accepted?: boolean | null;
}

/**
 * A model as the API names it now: "for the slot" (PER_SLOT) was retired for the
 * flat price it was always priced as (venueOffer.migration), so a row written
 * before that migration reached it reads as FLAT.
 */
export const currentOfferModel = (model: string): string => (model === 'PER_SLOT' ? 'FLAT' : model);

/** SENT: the host's terms, waiting on the venue. COUNTERED: the venue's terms, waiting on the host. The rest are closed. */
export const VENUE_OFFER_STATUSES = ['SENT', 'COUNTERED', 'ACCEPTED', 'DECLINED'] as const;
export type VenueOfferStatus = (typeof VENUE_OFFER_STATUSES)[number];

export const VENUE_OFFER_ACTIONS = ['OFFER', 'COUNTER', 'ACCEPT', 'REJECT'] as const;
export type VenueOfferAction = (typeof VENUE_OFFER_ACTIONS)[number];

export type VenueOfferParty = 'HOST' | 'VENUE';

/** The price terms one side put forward. */
export interface VenueOfferTerms {
  model: OfferModel;
  /** Rupees: per guest, per hour, or the flat price for the window. 0 for FREE. */
  rate: number;
}

/**
 * What a side asks of the venue beside the price: the fewest guests the money
 * is for, what the venue should provide for it (a list of points), and a note.
 * Both sides may change all three when they counter; the window and the most
 * guests (the pod's spots) are fixed for the life of an offer.
 */
export interface VenueOfferAsk {
  /** The fewest guests the venue is paid for (the host's seat counts). */
  min_guests: number;
  /** What the venue provides for this money, one point per entry. */
  offerings: string[];
  /** Anything else asked of the venue. Optional. */
  note: string;
}

/** Bounds on what a side writes into an offer; `images` is the photos one counter may carry. */
export const OFFER_ASK_LIMITS = { offerings: 20, offeringLength: 120, note: 1000, images: 4 } as const;

/** What a host asks for. Times are ISO instants. */
export interface VenueOfferRequest extends VenueOfferTerms {
  start_at: string;
  end_at: string;
  space_label?: string | null;
  pax?: number | null;
  pets?: boolean | null;
  /** The fewest guests (Create Pod: the venue's own minimum, set by the server). */
  min_guests?: number | null;
  offerings?: string[] | null;
  note?: string | null;
  /** Required with FREE: why the venue is asked to give the window for nothing. */
  free_justification?: FreeJustificationInput | null;
}

export type OfferQuote = VenuePriceBreakdown & { confirmed_at: Date };

/**
 * The venue's own charges a set of terms was priced with — its price rules,
 * fees and GST switch. Frozen beside the quote so a per-guest booking can be
 * priced again for the people who actually came, with the charges both sides
 * saw, whatever the venue changes later. `min_spend` is only on charges frozen
 * while the minimum spend still topped the bill up (see `atAgreedMinSpend`).
 */
export type OfferCharges = VenuePricing & { min_spend?: number };

/** One side's proposal on the table: terms, the ask, and its price at the most and the fewest guests. */
export interface VenueOfferProposal extends VenueOfferTerms, VenueOfferAsk {
  /** Priced for the most guests (the pod's spots). */
  quote: OfferQuote;
  /** Priced for `min_guests`; the same as `quote` when they are equal. Null on offers made before minimums. */
  quote_min: OfferQuote | null;
  charges: OfferCharges | null;
  /** Photos the side attached to a counter (uploaded https URLs); an opening offer carries none. */
  images?: string[];
}

export interface VenueOfferCounter extends VenueOfferProposal {
  at: Date;
}

export interface VenueOfferHistoryEntry {
  by: VenueOfferParty;
  action: VenueOfferAction;
  model: OfferModel | null;
  rate: number | null;
  total: number | null;
  /** The fewest guests on the terms this move was about. Null before minimums. */
  min_guests?: number | null;
  note: string;
  at: Date;
}

/** The host's own terms, as the top level of an offer holds them. */
export type VenueOfferHostTerms = Pick<
  VenueOfferProposal,
  'model' | 'rate' | 'quote' | 'quote_min' | 'charges' | 'min_guests' | 'offerings' | 'note' | 'images'
>;

/**
 * Where the offer stood before its latest counter — what withdrawing that
 * counter puts back. Written with every counter, as plain values.
 */
export interface VenueOfferPrior {
  status: VenueOfferStatus;
  round: number;
  expires_at: Date | null;
  counter: VenueOfferCounter | null;
  /** The host's terms then: a host's counter-back replaces them. */
  host: VenueOfferHostTerms;
}

/**
 * The negotiation, stored on the booking's VenueSlot while it is PENDING and
 * kept after. The top-level terms are the HOST's latest proposal (their offer,
 * or their counter to the venue); `counter` is the VENUE's latest.
 */
export interface VenueOffer extends VenueOfferProposal {
  pax: number;
  pets: boolean;
  status: VenueOfferStatus;
  /**
   * The version of the terms on the table: 1 for the host's offer, +1 for every
   * counter and every edit of one — an answer names the round it read, so an
   * edited counter can never be accepted as it stood before.
   */
  round: number;
  counter: VenueOfferCounter | null;
  history: VenueOfferHistoryEntry[];
  /** When the side whose move it is must have answered; null on offers made before expiry. */
  expires_at: Date | null;
  /** Bumped on every move: a move names the value it read, so two answers can never both land. */
  move: number;
  /** Where it stood before the latest counter; null before any counter and on offers from before withdrawal. */
  prior?: VenueOfferPrior | null;
  /** The pod was free when the offer was made: the venue accepts or declines, nobody counters. */
  free_pod?: boolean;
  /** Why a FREE offer is free; null on priced offers and older rows. */
  free_justification?: FreeJustification | null;
  /**
   * The venue's minimums (Fees & Minimum Spend) as they stood when both sides
   * agreed: the booking is judged on these afterwards, so a venue changing its
   * settings later never moves a booking it already accepted. Null before
   * accept and on bookings agreed before minimums were frozen.
   */
  agreed_minimums?: AgreedMinimums | null;
}

/** A venue's minimum business and minimum spend, frozen with an agreed booking. */
export interface AgreedMinimums {
  min_business: Array<{ model: VenueOfferModel; amount: number }>;
  min_spend: number;
}

/** A free venue or a free pod: the venue may only accept or decline, and neither side counters. */
export const isFreeArrangement = (offer: { model?: string | null; free_pod?: boolean | null }): boolean =>
  offer.model === FREE_OFFER_MODEL || !!offer.free_pod;

/** An agreed per-guest booking's terms, frozen at accept to price it again at completion. */
export interface VenuePriceBasis {
  model: VenueOfferModel;
  rate: number;
  min_guests: number;
  pets: boolean;
  charges: OfferCharges | null;
}

/** The largest per-unit or flat amount an offer may name, in rupees. */
export const MAX_OFFER_RATE = 10_000_000;

/** How a pod's minimum paid guests stood at its booking cutoff. */
export type VenueAgreementOutcome = 'CONFIRMED' | 'CANCELLED';

/**
 * What a host and a venue agreed for one booking — written on the pod once
 * both did (the venue accepting, the host accepting the venue's counter, or a
 * venue that accepts offers meeting its minimums by itself), and sent to both
 * as a PDF by email and on WhatsApp. Each side only ever reads its own payout.
 */
export interface VenueAgreement {
  agreement_no: string;
  agreed_at: Date;
  /** Who accepted the last terms. */
  closed_by: VenueOfferParty;
  /** The venue's auto-accept took it: nobody pressed accept. */
  auto_accepted: boolean;
  venue_slot_id: unknown;
  venue_id: unknown;
  venue_owner_user_id: unknown;
  round: number;
  model: OfferModel;
  rate: number;
  /** The fewest people the venue is paid for (0 = whoever comes). */
  venue_min_guests: number;
  /** What the booking costs the pod at a full pod, Duncit's commission included. */
  venue_total: number;
  ticket_price: number;
  /** The host's own minimum paid guests; null = no cutoff check (a pod from before the rule). */
  min_paid_guests: number | null;
  /** The paid guests the payouts' MIN is worked out at. */
  confirm_at_paid_guests: number;
  max_paid_guests: number;
  /** When paid guests are counted against `min_paid_guests`; null without one. */
  booking_cutoff_at: Date | null;
  host_payout_min: number;
  host_payout_max: number;
  venue_payout_min: number;
  venue_payout_max: number;
  outcome: VenueAgreementOutcome | null;
  outcome_at: Date | null;
  /** How the booking-cutoff sweep decided this booking; absent until it did (and on older records). */
  cutoff_decision?: VenueAgreementCutoffDecision | null;
}

/** The audit record of one booking-cutoff decision: the setting it applied and the count it saw. */
export interface VenueAgreementCutoffDecision {
  scheduler: string;
  policy: string;
  /** Pod Settings `pod_booking_cutoff_hours` as it stood at the decision. */
  cutoff_hours: number;
  /** APP_SETTINGS: the saved value; DEFAULT: none was saved. */
  config_source: 'APP_SETTINGS' | 'DEFAULT';
  /** The Pod Settings document's last save (ISO), null when there is none. */
  config_version: string | null;
  pod_start_at: Date;
  deadline_at: Date;
  executed_at: Date;
  required_paid_guests: number;
  actual_paid_guests: number;
  outcome: VenueAgreementOutcome;
  reason: string;
}
