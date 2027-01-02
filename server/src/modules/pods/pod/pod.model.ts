import { GraphQLError } from 'graphql';
import {
  Schema,
  model,
  Types,
  type CallbackWithoutResultAndOptionalError,
  type Document,
  type Query,
} from 'mongoose';
import { venueRequestOutcomeSchema, type IVenueRequestOutcome } from './pod.requestOutcome';
import { hostVenueSchema, type IHostVenue } from '@modules/venues/hostVenue/hostVenue.model';
import { ClubModel } from '@modules/clubs/club/club.model';
import { freeJustificationSchema } from '@modules/venues/venueOffer/venueOffer.schema.model';
import type { FreeJustification, VenueAgreement } from '@modules/venues/venueOffer/venueOffer.types';
import { podCommissionOfferSchema } from '@modules/engagement/commissionOffer/commissionOffer.snapshot.model';
import type { PodCommissionOffer } from '@modules/engagement/commissionOffer/commissionOffer.rules';

/** A pod of either mode can be FREE (amount 0) or PAID. Legacy values are
 * collapsed to these two by the boot-time migration (pod-type.migration.ts). */
export type PodType = 'FREE' | 'PAID';

/**
 * The one test for "this pod moves no platform money".
 *
 * A free pod sells no ticket, so nothing is collected, and whatever its venue
 * charges is settled between the host and the venue OFF the platform. Every
 * finance path — cancellation risk, auto-cancel, the earnings previews, the
 * settlement and the payout releases — asks this and stands down. Keyed on the
 * type alone, never on the amount, so a paid pod can never be read as free.
 */
export const isFreePod = (pod: { pod_type?: string | null } | null | undefined): boolean =>
  pod?.pod_type === 'FREE';
export type PodOccurrence =
  | 'ONE_TIME'
  | 'DAILY'
  | 'WEEKLY'
  | 'BIWEEKLY'
  | 'MONTHLY'
  | 'ALTERNATE_DAY'
  | 'WEEKENDS_ONLY';
export type PodMode = 'PHYSICAL' | 'VIRTUAL';
/** Venue's decision on the pod's slot request. NONE = no approval needed
 * (own venue / no slot); PENDING pods stay offline until APPROVED. */
export type PodVenueApproval = 'NONE' | 'PENDING' | 'APPROVED' | 'DECLINED';

/** Retired recurring pods: the PARENT row people saw, and the DATE rows that
 * were its real, bookable dates. */
export type PodSeriesRole = 'PARENT' | 'DATE';

/**
 * A pod is sold only while it is live and its venue has not still to accept it
 * or turned it down. Checked when a booking starts and again when it is paid:
 * a link opened earlier must not book a pod taken down since. A retired
 * recurring PARENT row never held seats and is not reachable at all — see the
 * `retiredSeriesParent` hook below.
 */
export function assertBookableRow(pod: {
  is_active?: boolean | null;
  venue_approval_status?: PodVenueApproval | null;
}): void {
  if (pod.venue_approval_status === 'PENDING' || pod.venue_approval_status === 'DECLINED') {
    throw new GraphQLError('This pod is not confirmed by the venue yet.', {
      extensions: { code: 'BAD_USER_INPUT' },
    });
  }
  if (pod.is_active === false) {
    throw new GraphQLError('This pod is not open for booking right now.', {
      extensions: { code: 'BAD_USER_INPUT' },
    });
  }
}

export interface IPodMedia {
  url: string;
  type: 'IMAGE' | 'VIDEO';
}

/** Who put a piece of party media on the pod. */
export type PodPartyMediaSource = 'HOST' | 'GUEST';

/**
 * A photo or video FROM the pod, as opposed to the pictures that advertised it.
 *
 * Kept apart from `pod_images_and_videos` on purpose: that list is the pod's
 * shop window and a host curates it, while this one is what the evening
 * actually looked like — the host's own upload plus whatever the people who
 * came sent in from the link. It also carries who added each item, because a
 * guest may take their own photo back down and a host may take any of them
 * down, and neither can be decided from a bare URL.
 */
export interface IPodPartyMedia {
  url: string;
  type: 'IMAGE' | 'VIDEO';
  uploaded_by: Types.ObjectId;
  source: PodPartyMediaSource;
  uploaded_at: Date;
}

export interface IPodPlaceCharge {
  label: string;
  amount: number;
  note?: string | null;
  is_mandatory?: boolean | null;
}

export interface IPodProductRequest {
  product_id: Types.ObjectId;
  product_name: string;
  image_url: string;
  images: string[];
  unit_cost: number;
  quantity: number;
  /** Units already bought from this pod — available = quantity - sold_count. */
  sold_count: number;
  total_cost: number;
}

export interface IPodComment {
  _id?: Types.ObjectId;
  author_id: Types.ObjectId;
  text: string;
  /** Users who liked this comment (B-explore comment reactions). */
  likes: Types.ObjectId[];
  created_at: Date;
}

/** Who cancelled a pod and why, kept while its guests' refunds are still being recorded. */
export interface IPodRefundsDue {
  /** Renewed with each refund recorded, so an old one means nobody is working on it. */
  at: Date;
  reason: string;
  initiated_by: string;
  actor_user_id: string;
}

/**
 * What the risk sweep last found for an upcoming pod inside the risk window.
 *
 * Only what a LIST needs is stored — the flag, the rupee gap and the bookings
 * that would close it — so the admin table can tint a row without running the
 * settlement waterfall per row. The pod detail page recomputes the full picture
 * live through `podCancellationRisk`. The alert stamps live beside the verdict
 * because they are meaningless without it: a pod that turns healthy loses the
 * whole record, and a later relapse starts its alerts from one again.
 */
export interface IPodCancellationRisk {
  at_risk: boolean;
  evaluated_at: Date;
  /** Rupees short of covering the venue's booked slot price, as of evaluation. */
  shortfall: number;
  /** Bookings at the current ticket price that would close the gap; null when
   * bookings alone cannot (a free pod, or more bookings than the pod holds). */
  spots_needed: number | null;
  /** When the host and club admins were last alerted; null until the first. */
  alerted_at?: Date | null;
  /** How many alert rounds have gone out for this risk episode. */
  alert_count: number;
}

export type CoHostStatus = 'PENDING' | 'ACCEPTED' | 'DECLINED';

/**
 * A co-host invited to help run a pod.
 *
 * Deliberately NOT stored in `pod_hosts_id`: membership of that array is what
 * `findHostedPod` uses to authorise hostUpdatePod / hostDeletePod /
 * addPodStatus, so putting a co-host there would let them DELETE the pod and
 * trigger attendee refunds. A co-host is view-only, and the pod's earnings are
 * unaffected — the primary host still receives 100%.
 */
export interface IPodCoHost {
  user_id: Types.ObjectId;
  status: CoHostStatus;
  invited_at: Date;
  responded_at?: Date | null;
}

export interface IPod extends Document {
  pod_id: string;
  pod_title: string;
  /** The pod's real hosts. Membership here grants full host powers. */
  pod_hosts_id: Types.ObjectId[];
  /** Invited co-hosts (view-only). See IPodCoHost. */
  co_hosts: IPodCoHost[];
  location_id?: Types.ObjectId | null;
  venue_id?: Types.ObjectId | null;
  venue_slot_id?: Types.ObjectId | null;
  club_id: Types.ObjectId;
  zone_name?: string | null;
  pod_mode: PodMode;
  meeting_platform?: string | null;
  meeting_url?: string | null;
  meeting_notes?: string | null;
  pod_hashtag: string[];
  pod_images_and_videos: IPodMedia[];
  /** Photos and videos FROM the pod — the host's and the guests'. See IPodPartyMedia. */
  pod_party_media: IPodPartyMedia[];
  /** Explore reel video URL (direct ImageKit upload, ≤100MB). Presence = reel enabled. */
  reel_url?: string | null;
  /** Whether the reel carries an audio track, probed once per `url` — a replaced
   * reel no longer matches, so it is probed again on its next read. */
  reel_audio?: { url: string; has_audio: boolean } | null;
  pod_hits: number;
  /**
   * WHO is in the pod — one entry per person, hosts included. Drives chat
   * access, permissions and the audience fan-outs, so an id appears exactly
   * once no matter how many seats they bought.
   */
  pod_attendees: Types.ObjectId[];
  /**
   * HOW MANY extra seats those people hold beyond their own: the sum of
   * `seats - 1` over every JOINED membership. Occupancy is therefore
   * `pod_attendees.length + extra_seats`, which leaves every single-seat pod
   * (and all historical data) reading exactly as it did before.
   */
  extra_seats: number;
  pod_description: string;
  pod_date_time: Date;
  pod_end_date_time?: Date | null;
  pod_type: PodType;
  /** Why a FREE pod is free, as its host gave it (Pods portal > Free Arrangements audits it). Null on paid pods. */
  free_justification?: FreeJustification | null;
  /** Why the pod's latest venue offer asked for the venue free (a copy of the offer's), for the same audit. Null otherwise. */
  venue_free_justification?: FreeJustification | null;
  pod_amount: number;
  pod_occurrence: PodOccurrence;
  no_of_spots: number;
  pod_info?: string;
  what_this_pod_offers: string[];
  available_perks: string[];
  payment_terms?: string | null;
  place_charges: IPodPlaceCharge[];
  products_enabled: boolean;
  product_requests: IPodProductRequest[];
  product_cost_total: number;
  /** The host offers members who linger on the pod page without booking a
   * one-time discount (Loyalty > Smart Incentive). Always false (with 0%) on a
   * FREE or zero-priced pod. Rules: engagement/smartIncentive. */
  smart_incentive_enabled: boolean;
  /** Percent off the ticket money the offer gives; 0 when switched off. */
  smart_incentive_pct: number;
  /** The Loyalty commission offers this pod was created with, frozen: ending or
   * editing a campaign never changes them. Rules: engagement/commissionOffer. */
  commission_offers: PodCommissionOffer[];
  liked_user_ids: Types.ObjectId[];
  comments: IPodComment[];
  completed_at?: Date | null;
  /**
   * The auto-cancel sweep's verdict on an UPCOMING pod inside the risk window
   * (Admin > Pods > Pod Settings): whether its live settlement is negative, and
   * the alert bookkeeping. Written only by `pod.cancellationRisk.ts`, cleared
   * the moment the pod is healthy again or leaves the window, so a read never
   * has to ask "is this stale" — an absent field IS "no risk".
   */
  cancellation_risk?: IPodCancellationRisk | null;
  is_active: boolean;
  /** An admin took THIS pod off every member-facing surface. Bookings already
   * made are untouched — hiding is not cancelling. Rules: pod.visibility.ts. */
  is_hidden: boolean;
  /** Why it was hidden — mandatory on a hide, cleared on a show. */
  hidden_reason: string;
  hidden_at?: Date | null;
  hidden_by?: Types.ObjectId | null;
  /** The pod's CLUB is hidden. Kept apart from `is_hidden` so showing the club
   * again brings back only the pods the club took down, never one an admin hid
   * on its own. Written by the club's hide/show and by the save hook below. */
  hidden_by_club: boolean;
  /** Staff marked this pod a TEST event: no business figure counts it. Independent
   * of `is_hidden`. Rules: pod.events.ts. */
  is_test: boolean;
  venue_approval_status: PodVenueApproval;
  /**
   * The fewest PAID guests (the host's own seat never counts) the host runs a
   * venue-booked pod with. Checked at the booking cutoff: fewer, and the pod is
   * cancelled with a full refund to every guest (pod.minPaidGuests). Null on
   * pods from before the rule and on pods with no venue offer.
   */
  min_paid_guests?: number | null;
  /** What the host and the venue agreed, once both did — the contract both were sent. Null until then. */
  venue_agreement?: VenueAgreement | null;
  /** The venue's words when it turned the pod down (Requested Pods › Rejected); cleared once the host sends it again. */
  venue_decline_reason?: string | null;
  /** How the last booking request ended without a booking (pod.requestOutcome); cleared once the host sends it again. */
  venue_request_outcome?: IVenueRequestOutcome | null;
  /** Set when the pod is at the host's own venue (venues/hostVenue): no venue_id, no slot. */
  host_venue?: IHostVenue | null;
  /** The Auto Pod offer this pod materialized from (null for ordinary pods). */
  source_auto_pod_id?: Types.ObjectId | null;
  /** Retired recurring pods, kept on the rows so a rollback can rebuild them:
   * the series, and whether this row was its PARENT or one of its DATEs. Each
   * DATE is an ordinary pod now; PARENT rows are hidden from every read. */
  series_id?: Types.ObjectId | null;
  series_role?: PodSeriesRole | null;
  series_parent_id?: Types.ObjectId | null;
  // Soft-delete marker (distinct from is_active, which is the venue-approval
  // offline flag). Set instead of hard-deleting so bookings/payments/history
  // survive; excluded from every discovery/listing read.
  deleted_at?: Date | null;
  /** Set by the cancelling write while the guests' refunds are still being recorded — see pod.cancelMoney.ts. */
  cancel_refunds_due?: IPodRefundsDue | null;
  created_at: Date;
  updated_at: Date;
}

const mediaSchema = new Schema<IPodMedia>(
  {
    url: { type: String, required: true },
    type: { type: String, enum: ['IMAGE', 'VIDEO'], default: 'IMAGE' },
  },
  { _id: false }
);

const partyMediaSchema = new Schema<IPodPartyMedia>(
  {
    url: { type: String, required: true },
    type: { type: String, enum: ['IMAGE', 'VIDEO'], default: 'IMAGE' },
    uploaded_by: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    source: { type: String, enum: ['HOST', 'GUEST'], default: 'GUEST' },
    uploaded_at: { type: Date, default: Date.now },
  },
  { _id: false }
);

const placeChargeSchema = new Schema<IPodPlaceCharge>(
  {
    label: { type: String, required: true, trim: true, maxlength: 80 },
    amount: { type: Number, required: true, min: 0, max: 100000 },
    note: { type: String, default: null, trim: true, maxlength: 200 },
    // Null on rows saved before the question existed: read as "not stated".
    is_mandatory: { type: Boolean, default: null },
  },
  { _id: false }
);

const productRequestSchema = new Schema<IPodProductRequest>(
  {
    product_id: { type: Schema.Types.ObjectId, ref: 'InventoryProduct', required: true },
    product_name: { type: String, required: true, trim: true },
    image_url: { type: String, default: '' },
    images: { type: [String], default: [] },
    unit_cost: { type: Number, required: true, min: 0 },
    quantity: { type: Number, required: true, min: 1 },
    sold_count: { type: Number, default: 0, min: 0 },
    total_cost: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

const commentSchema = new Schema<IPodComment>(
  {
    author_id: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    text: { type: String, required: true, trim: true, maxlength: 1000 },
    likes: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    created_at: { type: Date, default: () => new Date() },
  },
  { _id: true }
);

const refundsDueSchema = new Schema<IPodRefundsDue>(
  {
    at: { type: Date, required: true },
    reason: { type: String, default: '' },
    initiated_by: { type: String, required: true },
    actor_user_id: { type: String, default: '' },
  },
  { _id: false }
);

const cancellationRiskSchema = new Schema<IPodCancellationRisk>(
  {
    at_risk: { type: Boolean, required: true },
    evaluated_at: { type: Date, required: true },
    shortfall: { type: Number, default: 0, min: 0 },
    spots_needed: { type: Number, default: null },
    alerted_at: { type: Date, default: null },
    alert_count: { type: Number, default: 0, min: 0 },
  },
  { _id: false }
);

const coHostSchema = new Schema<IPodCoHost>(
  {
    user_id: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    status: {
      type: String,
      enum: ['PENDING', 'ACCEPTED', 'DECLINED'],
      default: 'PENDING',
    },
    invited_at: { type: Date, default: () => new Date() },
    responded_at: { type: Date, default: null },
  },
  { _id: false }
);

const podSchema = new Schema<IPod>(
  {
    // Slug is unique per club via a compound index below, not globally.
    pod_id: { type: String, required: true, lowercase: true, trim: true, index: true },
    pod_title: { type: String, required: true, trim: true },
    pod_hosts_id: [{ type: Schema.Types.ObjectId, ref: 'User', required: true }],
    co_hosts: { type: [coHostSchema], default: [] },
    location_id: { type: Schema.Types.ObjectId, ref: 'Location', default: null },
    venue_id: { type: Schema.Types.ObjectId, ref: 'Venue', default: null, index: true },
    venue_slot_id: { type: Schema.Types.ObjectId, ref: 'VenueSlot', default: null, index: true },
    club_id: { type: Schema.Types.ObjectId, ref: 'Club', required: true },
    zone_name: { type: String, default: null, trim: true },
    pod_mode: { type: String, enum: ['PHYSICAL', 'VIRTUAL'], default: 'PHYSICAL', required: true },
    meeting_platform: { type: String, default: null, trim: true, maxlength: 80 },
    meeting_url: { type: String, default: null, trim: true, maxlength: 1000 },
    meeting_notes: { type: String, default: null, trim: true, maxlength: 1000 },
    pod_hashtag: { type: [String], default: [] },
    pod_images_and_videos: { type: [mediaSchema], default: [] },
    pod_party_media: { type: [partyMediaSchema], default: [] },
    reel_url: { type: String, default: null, trim: true, maxlength: 1000 },
    reel_audio: {
      type: new Schema({ url: String, has_audio: Boolean }, { _id: false }),
      default: null,
    },
    pod_hits: { type: Number, default: 0 },
    pod_attendees: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    extra_seats: { type: Number, default: 0, min: 0 },
    pod_description: { type: String, required: true },
    pod_date_time: { type: Date, required: true },
    pod_end_date_time: { type: Date, default: null },
    pod_type: {
      type: String,
      enum: ['FREE', 'PAID'],
      required: true,
    },
    free_justification: { type: freeJustificationSchema, default: null },
    venue_free_justification: { type: freeJustificationSchema, default: null },
    pod_amount: { type: Number, default: 0, min: 0, max: 1999 },
    pod_occurrence: {
      type: String,
      enum: ['ONE_TIME', 'DAILY', 'WEEKLY', 'BIWEEKLY', 'MONTHLY', 'ALTERNATE_DAY', 'WEEKENDS_ONLY'],
      default: 'ONE_TIME',
    },
    no_of_spots: { type: Number, default: 0 },
    pod_info: { type: String, default: '' },
    what_this_pod_offers: { type: [String], default: [] },
    available_perks: { type: [String], default: [] },
    payment_terms: { type: String, default: null, trim: true, maxlength: 4000 },
    place_charges: { type: [placeChargeSchema], default: [] },
    products_enabled: { type: Boolean, default: false },
    product_requests: { type: [productRequestSchema], default: [] },
    product_cost_total: { type: Number, default: 0, min: 0 },
    smart_incentive_enabled: { type: Boolean, default: false },
    smart_incentive_pct: { type: Number, default: 0, min: 0, max: 90 },
    commission_offers: { type: [podCommissionOfferSchema], default: [] },
    liked_user_ids: [{ type: Schema.Types.ObjectId, ref: 'User', default: [] }],
    comments: { type: [commentSchema], default: [] },
    completed_at: { type: Date, default: null, index: true },
    cancellation_risk: { type: cancellationRiskSchema, default: null },
    is_active: { type: Boolean, default: true },
    is_hidden: { type: Boolean, default: false },
    hidden_reason: { type: String, default: '', trim: true, maxlength: 500 },
    hidden_at: { type: Date, default: null },
    hidden_by: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    hidden_by_club: { type: Boolean, default: false },
    is_test: { type: Boolean, default: false },
    deleted_at: { type: Date, default: null, index: true },
    cancel_refunds_due: { type: refundsDueSchema },
    venue_approval_status: {
      type: String,
      enum: ['NONE', 'PENDING', 'APPROVED', 'DECLINED'],
      default: 'NONE',
    },
    venue_decline_reason: { type: String, default: null, trim: true, maxlength: 1000 },
    venue_request_outcome: { type: venueRequestOutcomeSchema, default: null },
    host_venue: { type: hostVenueSchema, default: null },
    min_paid_guests: { type: Number, default: null, min: 1 },
    // The agreed terms (VenueAgreement): written once per booking by venueOffer.agreement.
    venue_agreement: { type: Schema.Types.Mixed, default: null },
    source_auto_pod_id: { type: Schema.Types.ObjectId, ref: 'AutoPod', default: null, index: true },
    series_id: { type: Schema.Types.ObjectId, ref: 'PodSeries', default: null, index: true },
    series_role: { type: String, enum: ['PARENT', 'DATE'], default: null },
    series_parent_id: { type: Schema.Types.ObjectId, ref: 'Pod', default: null, index: true },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

// Slug must be unique inside a club; same title can be reused across clubs.
podSchema.index({ club_id: 1, pod_id: 1 }, { unique: true });
podSchema.index({ club_id: 1, pod_date_time: -1 });
podSchema.index({ location_id: 1, zone_name: 1, pod_date_time: -1 });
podSchema.index({ venue_id: 1, pod_date_time: -1 });
// Pods console › Host venue reviews, newest request first.
podSchema.index({ 'host_venue.review.submitted_at': -1 }, { sparse: true });
podSchema.index({ 'host_venue.venue_key': 1 }, { sparse: true });
// The shown booking cutoff of undecided agreements (the sweep itself works the deadline out live).
podSchema.index({ 'venue_agreement.booking_cutoff_at': 1 }, { sparse: true });
// "Pods I'm co-hosting" / "my pods that have co-hosts" both look up by co-host
// user, so keep that a covered index rather than a collection scan.
podSchema.index({ 'co_hosts.user_id': 1, 'co_hosts.status': 1 });
// The discovery feed (`pods` with no club/venue): the soft-delete hook's
// `deleted_at: null` and `is_active` are equalities, then it sorts newest
// first. Without this it scanned the collection and sorted in memory.
podSchema.index({ deleted_at: 1, is_active: 1, pod_date_time: -1 });
// A host's own pods (profile tab, host dashboards) and the chat-room list,
// which ORs host and attendee membership — each side needs its own index.
podSchema.index({ pod_hosts_id: 1, pod_date_time: -1 });
podSchema.index({ pod_attendees: 1 });
// Cancelled pods whose refunds stopped half way; sparse, because almost no pod is one.
podSchema.index({ 'cancel_refunds_due.at': 1 }, { sparse: true });
// Loyalty > Smart Incentive's dashboard reads only the opted-in pods. PARTIAL:
// they are a slice of every pod, and the dashboard's filter is this predicate.
podSchema.index(
  { smart_incentive_enabled: 1 },
  { name: 'smart_incentive_opted_in', partialFilterExpression: { smart_incentive_enabled: true } }
);

// Soft-delete: every read automatically excludes deleted pods (deleted_at set),
// so discovery/listing/metrics never surface a deleted pod. Callers that must
// see deleted pods (e.g. Pod History resolving a booking's pod) opt in with
// `.setOptions({ includeDeleted: true })`; queries that already filter on
// `deleted_at` are left untouched.
function excludeDeleted(this: any, next: (err?: any) => void) {
  if (this.getOptions?.().includeDeleted) return next();
  const filter = this.getQuery ? this.getQuery() : this.getFilter?.();
  if (filter?.deleted_at === undefined) this.where({ deleted_at: null });
  next();
}
podSchema.pre('find', excludeDeleted);
podSchema.pre('findOne', excludeDeleted);
podSchema.pre('findOneAndUpdate', excludeDeleted);
podSchema.pre('countDocuments', excludeDeleted);
podSchema.pre('updateMany', excludeDeleted);
podSchema.pre('updateOne', excludeDeleted);
podSchema.pre('aggregate', function (next) {
  if ((this.options as { includeDeleted?: boolean } | undefined)?.includeDeleted) return next();
  this.pipeline().unshift({ $match: { deleted_at: null } });
  next();
});

// Recurring pods are retired: each of their dates is an ordinary pod now, and
// the PARENT row that stood for the whole series (no seats, no money) must
// never be listed, opened or booked again.
const RETIRED_SERIES_PARENT = { series_role: { $ne: 'PARENT' as PodSeriesRole } };
function retiredSeriesParent(this: Query<unknown, unknown>, next: CallbackWithoutResultAndOptionalError) {
  this.where(RETIRED_SERIES_PARENT);
  next();
}
podSchema.pre('find', retiredSeriesParent);
podSchema.pre('findOne', retiredSeriesParent);
podSchema.pre('countDocuments', retiredSeriesParent);
podSchema.pre('aggregate', function (next) {
  this.pipeline().unshift({ $match: RETIRED_SERIES_PARENT });
  next();
});

// A pod takes on its club's hidden state the moment it is created in, or moved
// to, that club. The club's own hide only reaches the pods it had at the time,
// so without this a pod published into a hidden club would be live.
podSchema.pre('save', async function () {
  if (!this.isNew && !this.isModified('club_id')) return;
  this.hidden_by_club = !!(await ClubModel.exists({ _id: this.club_id, is_hidden: true }));
});

export const PodModel = model<IPod>('Pod', podSchema);
