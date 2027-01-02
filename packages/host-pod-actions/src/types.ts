import type { ReactElement } from 'react';
import type { EarningsWaterfall } from '@duncit/utils';

/** The media a pod carries, as the dialogs read and write it. */
export interface HostPodMedia {
  url: string;
  type: string;
}

/**
 * The pod as the action surface needs it.
 *
 * Deliberately narrow: mWeb reads it off `myHostPods` and the portals read it
 * off a `myHostPodsTable` row, and the two selections are not the same shape.
 * Everything below is present in both.
 */
export interface HostPodTarget {
  id: string;
  pod_title: string;
  /** When the pod runs — the Complete action is offered only once it is over. */
  pod_date_time?: string | null;
  pod_end_date_time?: string | null;
  pod_description?: string | null;
  pod_images_and_videos?: HostPodMedia[] | null;
  venue_id?: string | null;
  venue_approval_status?: string | null;
  /** Capacity as last published — the edit dialog starts its slider here. */
  no_of_spots?: number | null;
  /** FREE / PAID — a free pod never carries a Smart Incentive. */
  pod_type?: string | null;
  /** The ticket price; 0 means the pod is free, whatever its type says. */
  pod_amount?: number | null;
  /**
   * The pod's Smart Incentive as stored. Undefined when the list that fed the
   * dialog did not select it: the edit then neither shows nor sends it, so a
   * narrow list can never switch a host's offer off on an unrelated save.
   */
  smart_incentive_enabled?: boolean | null;
  /** The offer's whole percentage — 0 while it is off. */
  smart_incentive_pct?: number | null;
}

/** The range a live pod may be resized within — one definition, in @duncit/utils. */
export type { PodSpotLimits } from '@duncit/utils';

/** The pod the completion dialog settles. */
export interface HostPodForComplete {
  id: string;
  pod_title: string;
  venue_id?: string | null;
  /** FREE / PAID — a free pod asks for no venue bill: its host settles the venue directly. */
  pod_type?: string | null;
}

/**
 * The media field each surface supplies.
 *
 * The picker is the one part of these dialogs that is genuinely per-surface —
 * mWeb opens its own Pexels-backed picker, a portal opens the ImageKit one —
 * so the package renders whatever the caller hands it rather than pulling a
 * second picker implementation into the shared build.
 */
export interface MediaFieldRenderProps {
  value: string;
  onChange: (text: string) => void;
  error?: string;
  label: string;
  /** Upload destination for the surface's picker. */
  folder?: string;
  /**
   * The device alone — no stock library. Set where the answer has to be a real
   * photograph of something that happened, i.e. a pod's own media.
   */
  deviceOnly?: boolean;
  /** Set where the field is the pod's cover: the crop every upload is cut to. */
  cropKey?: string;
  /** Draw the empty field as one full-width button instead of the dashed drop zone. */
  appearance?: 'button';
}

export type RenderMediaField = (props: Readonly<MediaFieldRenderProps>) => ReactElement;

/** One venue a rejected pod can be resubmitted to. */
export interface ResubmitVenueOption {
  id: string;
  venue_name: string;
  city?: string | null;
}

/** One bookable slot at the chosen venue. */
/** What deleting a pod means for the people who joined it. */
export interface PodDeleteImpact {
  other_attendee_count: number;
  refundable_payment_count: number;
  refund_total: number;
  currency_symbol: string;
}

/** One booking on the completion roster. Attendance comes from the door scan,
 * so `attended` is true only once a host has scanned that ticket. */
export interface PodSettlementAttendee {
  membership_id: string;
  user_id: string;
  name: string;
  seats: number;
  attended: boolean;
  attended_at: string | null;
  amount: number;
}

/** The settlement preview for one pod, at a given venue bill amount. */
export interface PodSettlement {
  /** A FREE pod: nothing was collected and nothing is paid out, so no figure is shown. */
  is_free: boolean;
  currency_symbol: string;
  collected_total: number;
  /** The venue’s final bill as entered. 0 when none was. */
  venue_bill: number;
  /** The slot’s booked price — what the venue was promised before any bill. */
  venue_slot_price: number;
  /** True when the bill is paid on top of the slot price, not instead of it. */
  include_slot_price: boolean;
  /** Charges on the venue's bill beyond the agreed amount, paid on top once Finance approves. */
  venue_extra_amount: number;
  /** An agreed per-guest booking's minimum guests (0 = no minimum). */
  venue_min_guests: number;
  /** The guests the venue is charged for — on an agreed per-guest booking, the
   * people who came (or the count entered), never fewer than its minimum. */
  venue_pax: number;
  /** The agreed offer's pricing model (VenueOfferModel) and rate; null for a booking made before offers. */
  venue_agreed_model: string | null;
  venue_agreed_rate: number | null;
  /** Duncit's venue fee sat inside the booking's price, so it came out of the agreed amount and any extras (false = on top, or a booking made before the pricing switches). */
  venue_commission_inclusive?: boolean;
  has_venue: boolean;
  /** Seats the settlement was computed on — the ones scanned in. */
  paying_attendees: number;
  attended_seats: number;
  booked_seats: number;
  /** Money from the attended bookings: what the payout was computed from. */
  attended_total: number;
  attendees: PodSettlementAttendee[];
  waterfall: EarningsWaterfall;
  /** When the host's window to complete this pod closes (ISO), or null. */
  complete_deadline: string | null;
  /** True once it has closed — the host's share of this pod is nil. */
  complete_expired: boolean;
  /** What the host is actually paid: the floored remainder, or 0 once expired.
   * The waterfall still states the computed split. */
  host_payout_amount: number;
}

/** One scanned attendee — the same shape the native twin renders (rule 27). */
export interface ScannedAttendee {
  user_id: string;
  full_name: string;
  profile_photo: string;
  profile_path: string;
  email: string;
  phone: string;
  whatsapp: string;
  bio: string;
  address: string;
  city: string;
  joined_at: string | null;
}

/** One extra person a multi-seat ticket admits, recorded at the door. */
export interface PodCompanionInput {
  name: string;
  phone_extension: string;
  phone_number: string;
  /** A verified POD_COMPANION challenge, null when the host did not send one. */
  otp_challenge_id: string | null;
}

/** A companion already on file — what the green-tick roster renders. */
export interface PodCompanionRecord {
  name: string;
  phone_number: string;
  /** ISO when their own number answered a code, null when it never did. */
  verified_at: string | null;
}

export interface HostTicketScanResult {
  ok: boolean;
  message: string;
  already_checked_in: boolean;
  /** True when the ticket admits more people whose details are not on file yet. */
  requires_companions: boolean;
  /** How many still need a name and phone number. */
  companions_required: number;
  /** The other people on this booking, once recorded. */
  companions: PodCompanionRecord[];
  ticket: {
    id: string;
    ticket_code: string;
    status: string;
    /** People this one QR admits. 1 for every single-seat and legacy ticket. */
    seats: number;
    checked_in_at: string | null;
    /** The booking behind this ticket — what a companion's code is raised on. */
    membership_id: string;
  } | null;
  attendee: ScannedAttendee | null;
}

/** The pod the ticket scanner is checking people into. */
export interface ScanTarget {
  id: string;
  pod_title: string;
}
