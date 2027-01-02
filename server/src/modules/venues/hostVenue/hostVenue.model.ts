/**
 * A pod held at the host's OWN venue: one Duncit has not onboarded. The pod
 * carries no venue_id and no slot; what the host typed about the place lives
 * here, with Duncit's review of it.
 *
 * Google Maps Platform terms allow keeping a `place_id` indefinitely and forbid
 * copying a place's name, address or photos. So only the id is stored from
 * Google: `name` and `address` are the host's own words, and everything Google
 * says about the place is read live (hostVenue.places).
 */
import { Schema, type Types } from 'mongoose';

export type HostVenueReviewStatus = 'PENDING' | 'APPROVED' | 'REJECTED';
export const HOST_VENUE_REVIEW_STATUSES: HostVenueReviewStatus[] = ['PENDING', 'APPROVED', 'REJECTED'];

export type HostVenueGoogleStatus = 'FOUND' | 'NOT_FOUND' | 'UNAVAILABLE';
export const HOST_VENUE_GOOGLE_STATUSES: HostVenueGoogleStatus[] = ['FOUND', 'NOT_FOUND', 'UNAVAILABLE'];

export type HostVenueRejectReason = 'NOT_ENOUGH_DETAILS' | 'NO_PHOTOS' | 'UNSUITABLE' | 'NOT_FOUND' | 'OTHER';
export const HOST_VENUE_REJECT_REASONS: HostVenueRejectReason[] = [
  'NOT_ENOUGH_DETAILS',
  'NO_PHOTOS',
  'UNSUITABLE',
  'NOT_FOUND',
  'OTHER',
];

/** Longest the reviewer's own words may be, and the whole text the host reads. */
export const HOST_VENUE_NOTE_MAX = 500;
export const HOST_VENUE_REASON_MAX = 1000;

/** One decision, kept so the next reviewer sees what was already asked for. */
export interface HostVenueRound {
  status: HostVenueReviewStatus;
  decided_at: Date;
  decided_by?: Types.ObjectId | null;
  reason_codes: HostVenueRejectReason[];
  note: string;
  /** What the host had sent that time, in their own words. */
  name: string;
  address: string;
}

/** What the host gave about the place. */
export interface HostVenueDetails {
  name: string;
  address: string;
  landmark: string;
  google_place_id: string | null;
  image_urls: string[];
}

export interface IHostVenue extends HostVenueDetails {
  /** Groups repeat uses of one place in the Venues console (hostVenueKey). */
  venue_key: string;
  /** Duncit's commission percent on this pod's host, frozen when the host sent it. */
  commission_pct: number;
  review: {
    status: HostVenueReviewStatus;
    submitted_at: Date;
    decided_at?: Date | null;
    decided_by?: Types.ObjectId | null;
    /** What the host reads: the chosen reasons in their language, then the note. */
    reason: string;
    reason_codes?: HostVenueRejectReason[];
    note?: string;
  };
  /** Every decision so far, oldest first; carried over when the host sends again. */
  rounds?: HostVenueRound[];
  /** Set when the pod's date passed without an approval: nothing was sold. */
  closed_at?: Date | null;
  /** AI's advisory view of whether the place exists; it decides nothing. */
  ai?: { confidence: number | null; summary: string; checked_at: Date } | null;
  /** Whether Google knows the place: a status and its place_id, nothing it said. */
  google_check?: { status: HostVenueGoogleStatus; place_id: string | null; checked_at: Date } | null;
}

const reviewSchema = new Schema(
  {
    status: { type: String, enum: HOST_VENUE_REVIEW_STATUSES, default: 'PENDING', required: true },
    submitted_at: { type: Date, required: true },
    decided_at: { type: Date, default: null },
    decided_by: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    reason: { type: String, default: '', trim: true, maxlength: HOST_VENUE_REASON_MAX },
    reason_codes: { type: [String], enum: HOST_VENUE_REJECT_REASONS, default: [] },
    note: { type: String, default: '', trim: true, maxlength: HOST_VENUE_NOTE_MAX },
  },
  { _id: false }
);

const roundSchema = new Schema(
  {
    status: { type: String, enum: HOST_VENUE_REVIEW_STATUSES, required: true },
    decided_at: { type: Date, required: true },
    decided_by: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    reason_codes: { type: [String], enum: HOST_VENUE_REJECT_REASONS, default: [] },
    note: { type: String, default: '', maxlength: HOST_VENUE_NOTE_MAX },
    name: { type: String, default: '', maxlength: 120 },
    address: { type: String, default: '', maxlength: 300 },
  },
  { _id: false }
);

const aiSchema = new Schema(
  {
    confidence: { type: Number, default: null, min: 0, max: 100 },
    summary: { type: String, default: '', maxlength: 600 },
    checked_at: { type: Date, required: true },
  },
  { _id: false }
);

const googleCheckSchema = new Schema(
  {
    status: { type: String, enum: HOST_VENUE_GOOGLE_STATUSES, required: true },
    place_id: { type: String, default: null, maxlength: 300 },
    checked_at: { type: Date, required: true },
  },
  { _id: false }
);

export const hostVenueSchema = new Schema<IHostVenue>(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    address: { type: String, default: '', trim: true, maxlength: 300 },
    landmark: { type: String, default: '', trim: true, maxlength: 120 },
    google_place_id: { type: String, default: null, maxlength: 300 },
    image_urls: { type: [String], default: [] },
    venue_key: { type: String, required: true, maxlength: 400 },
    commission_pct: { type: Number, required: true, min: 0, max: 100 },
    review: { type: reviewSchema, required: true },
    rounds: { type: [roundSchema], default: [] },
    closed_at: { type: Date, default: null },
    ai: { type: aiSchema, default: null },
    google_check: { type: googleCheckSchema, default: null },
  },
  { _id: false }
);

/** The commission this pod was sent with when it is at the host's own venue;
 * null for every other pod, which keeps following the live rates. */
export const ownVenueCommissionOf = (pod: { host_venue?: { commission_pct?: number | null } | null }): number | null =>
  pod.host_venue?.commission_pct ?? null;
