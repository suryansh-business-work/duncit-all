import { freeJustificationDefaults, type FreeJustificationValues } from '@duncit/forms/schemas';
import type { SlotFormatter, SlotLabels } from '@duncit/slots';
import type { ClubCityLocation } from '@duncit/utils';

export type PodMode = 'PHYSICAL' | 'VIRTUAL';

export interface PodPlaceCharge {
  label: string;
  amount: number;
  note: string;
  /** True: every guest pays. False: only if used. Null or missing: not said yet. */
  is_mandatory?: boolean | null;
}

export interface PodProductRequest {
  product_id: string;
  quantity: number;
}

/**
 * The unified SUPERSET of every field the Admin and Partner pod editors edit.
 * Dates are `Date | null` (MUI X pickers); perks/offers are string arrays;
 * media is newline-separated text.
 *
 * `free_reason` / `free_details` / `free_accepted` (`FreeJustificationValues`)
 * are why a FREE pod or a FREE venue offer is free and the free policy
 * accepted — one set for both. They start empty on an edit too: a pod's stored
 * justification is never re-sent, so re-saving it never re-stamps who accepted.
 */
export interface PodFormValues extends FreeJustificationValues {
  pod_id?: string;
  pod_title: string;
  club_id: string;
  /**
   * Auto Pod mode only: the category chosen INSTEAD of a club (a pod inherits
   * its category from its club, and an Auto Pod has no club until one claims
   * it). Empty and ignored for an ordinary pod.
   */
  super_category_id: string;
  sub_category_id: string;
  pod_mode: PodMode;
  venue_id: string;
  venue_slot_id: string;
  /** An edited pod at its host's own venue: that venue's name, else ''. Such a
   * pod books no Duncit venue unless one is picked. */
  host_venue_name: string;
  /** Venue offer: how the host pays the venue (a VenueOfferModel), '' until picked. */
  venue_offer_model: string;
  /** Venue offer: the amount typed for that option, in rupees ('' until typed). */
  venue_offer_rate: string;
  /** Venue offer: what the host needs from the venue, one point per line (at least one). */
  venue_offer_offerings: string;
  /** Venue offer: the request note to the venue (optional). */
  venue_offer_note: string;
  /** On an edit: the venue + window the pod was loaded with (bookingKeyOf), so an
   * edit that keeps them keeps its booking. '' for a new pod. */
  kept_booking: string;
  location_id: string;
  zone_name: string;
  meeting_platform: string;
  meeting_url: string;
  meeting_notes: string;
  pod_hosts_id: string[];
  pod_description: string;
  pod_date_time: Date | null;
  pod_end_date_time: Date | null;
  pod_type: string;
  pod_amount: number;
  pod_occurrence: string;
  no_of_spots: number;
  pod_info: string;
  pod_hashtag_text: string;
  media_text: string;
  /** Explore reel video URL — set = reel enabled while the pod is live. */
  reel_url: string;
  payment_terms: string;
  what_this_pod_offers: string[];
  available_perks: string[];
  place_charges: PodPlaceCharge[];
  products_enabled: boolean;
  product_requests: PodProductRequest[];
  is_active: boolean;
}

/**
 * Feature flags that gate BOTH which sections render and which schema branches
 * validate. Admin turns (nearly) everything on; the partner/host flows turn the
 * admin-only sections off and turn the venue-slot picker on.
 */
export interface PodFormConfig {
  /** Host picker + `pod_hosts_id` min-1 rule. */
  showHosts: boolean;
  /** Reserved location/zone editing (no editor exists in either source form yet). */
  showLocationZone: boolean;
  /** Venue availability-slot picker (drives date/time) + slot-required rule. */
  showVenueSlot: boolean;
  /** Optional per-venue place charges editor. */
  showPlaceCharges: boolean;
  /** Feed selected-product cost into the finance price breakdown. */
  showInventory: boolean;
  /** Live platform-fee / GST / payout breakdown for paid pods. */
  showFinance: boolean;
  /** Active/inactive toggle (only shown while editing an existing pod). */
  showIsActive: boolean;
  /** Approved-products section + product validation rules. */
  showProducts: boolean;
  /** Explore reel video field (`reel_url`). Off when omitted. */
  showReel?: boolean;
  /**
   * Min-1 host rule when hosts are shown. Defaults to true (admin). Club-admin
   * turns it off — the server injects the acting admin when none is supplied.
   */
  requireHosts?: boolean;
  /**
   * Exactly one host: the picker becomes a single-select and more than one id
   * is a validation error. Admin turns it on (finance settles against
   * `pod_hosts_id[0]`, so a second host is never paid). Off when omitted —
   * Club Admin keeps assigning several.
   */
  singleHost?: boolean;
  /**
   * Auto Pod mode: the author writes the pod ONLY, as a three-step stepper —
   * category, details, review — and a venue, a host and a club admin each
   * enrol later. A required category field replaces the club picker; the
   * where/when, meeting and Payment & Charges sections are all dropped — the
   * venue's slot fixes the date, and the host sets the price, the spots and
   * (on a VIRTUAL offer) the meeting details when they assign themselves; the
   * pod type is fixed to PAID (an Auto Pod is never free) and "Save as Draft"
   * is gone. Off when omitted.
   */
  autoPod?: boolean;
  /**
   * Auto Pod mode only: step 1 counts the venues, hosts and club admins the
   * chosen category would offer the pod to, and refuses to go on until all
   * three are above zero. Admin turns it on; the Partners console leaves it
   * off, because the rows behind the counts carry partners' contact details.
   */
  showAutoPodAudience?: boolean;
  /**
   * Auto Pod mode only: the category is fixed (a Club Admin opening one for
   * their club, or a template a host or club has already enrolled on) and is
   * shown read-only.
   */
  lockCategory?: boolean;
  /**
   * The author is the pod's own host (the Partners host forms): a FREE pod then
   * needs the free justification before it saves, as the server requires of a
   * host. Off when omitted — a staff editor may give one but need not, though
   * one started must be finished. A FREE venue offer needs one either way.
   */
  requireFreeJustification?: boolean;
  /**
   * Price the venue offer's live quote with the lead host's (`pod_hosts_id[0]`)
   * venue-offer pricing switches — whether the offered amount already holds the
   * venue's GST and Duncit's commission — as the saved offer is priced. Only pod
   * staff may quote with another host's switches, so the Admin console turns it
   * on. Off when omitted: the quote follows the venue's switches, then Finance's
   * default.
   */
  quoteWithLeadHost?: boolean;
  /**
   * Staff and club-admin editors: while editing an existing pod, put a warning
   * under every field the pod's host cannot change themselves (anything outside
   * the server's HostUpdatePodInput), so whoever edits knows the change is
   * theirs alone and goes live for the host and the guests. Off when omitted —
   * the host's own forms never show it.
   */
  showHostLockedNotes?: boolean;
}

/** A host option in the assign-host pickers. */
export interface PodHostOption {
  user_id: string;
  full_name?: string | null;
  email?: string | null;
}

/** Server-backed host search injected by the portal (e.g. clubAdminHostSearch). */
export type SearchPodHosts = (term: string) => Promise<PodHostOption[]>;

/** Public finance settings feeding the live price breakdown. */
export interface PodFormFinance {
  platform_fee_pct: number;
  gst_pct: number;
  currency_symbol?: string;
}

export interface PodOption {
  value: string;
  label: string;
}

/**
 * A picker option whose name is OUR copy rather than server data.
 *
 * Separate from `PodOption` on purpose: a meeting platform's label is typed by
 * whoever configured it and is shown as they wrote it, while these three lists
 * are fixed menus this package owns — so their names are catalogue keys.
 */
export interface PodKeyedOption {
  value: string;
  labelKey: string;
}

/** Input for the optional server-backed meeting-link generator. */
export interface GenerateMeetingLinkInput {
  platform: string;
  title: string;
  startISO: string;
  endISO?: string;
}

/** What the form knows when it opens the media picker, so the picker need not ask. */
export interface PodMediaPickOptions {
  /** The Pexels search to open on — the pod's sub-category, as people doing it. */
  seedQuery?: string;
}

/**
 * Non-form-value data + injected behaviours the form needs. Passed once to
 * `<PodForm>` and shared with sections via context so props stay shallow.
 */
export interface PodFormData {
  config: PodFormConfig;
  clubs: any[];
  /** The cities clubs run in — when given, each club option carries its place tag. */
  locations?: ClubCityLocation[];
  venues: any[];
  users: any[];
  products: any[];
  finance?: PodFormFinance;
  /** Portal-specific accessor for the venue ids linked to a club. */
  getClubVenueIds: (club: any) => string[];
  /** When provided, the meeting platform renders as a select of these options. */
  meetingPlatforms?: PodOption[];
  /** When provided, shows an auto-generate button next to the meeting link. */
  onGenerateMeetingLink?: (input: GenerateMeetingLinkInput) => Promise<string>;
  /** When provided, the media field uses a rich picker instead of a textarea. */
  onPickImage?: (options?: PodMediaPickOptions) => Promise<string | null>;
  /** When provided, the reel field uses a video picker instead of a URL input. */
  onPickVideo?: (options?: PodMediaPickOptions) => Promise<string | null>;
  /** When provided (and hosts are shown), hosts use a server-search picker. */
  searchHosts?: SearchPodHosts;
  /**
   * The admin-configured formatter, from `useDateFormat()`. Required: the slot
   * calendar buckets days and renders times through it, so a missing formatter
   * would silently fall back to device-local behaviour (rule 11).
   */
  dateFormatter: SlotFormatter & {
    formatPattern: (input: Date, pattern: string) => string;
    /** The admin-configured zone the venue calendar's days are counted in. */
    timeZone: string;
  };
  /**
   * Slot-picker copy. Required and never defaulted, so no English literal ships
   * inside the shared form (rule 38). Portals pass `shell.slots.*`.
   */
  slotLabels: Readonly<SlotLabels>;
  /**
   * The DOCUMENT id of the pod being edited (not `pod_id`, which is the
   * human-readable code). Set only on an edit, and only so the spots control
   * can ask the server for the range a live pod may be resized within — its
   * booked slot is no longer in any list this form reads.
   */
  editingPodDocId?: string;
  /**
   * The venues the pod's host owns. A slot there books without a request, so a
   * free pod on one owes the venue nothing and shows no settle-directly note.
   * Omitted, no venue is treated as the host's own.
   */
  ownVenueIds?: readonly string[];
  /**
   * The pod being edited is completed or cancelled. The server never judges
   * such a pod's money, so Save is never held back by its earnings verdict.
   */
  podClosed?: boolean;
  /**
   * The signed-in author, when the author IS the pod's host (the Partners host
   * forms, where the server adds the host itself): the venue offer's live quote
   * is priced with their own venue-offer pricing switches, as the saved offer
   * is. A picked lead host wins when `config.quoteWithLeadHost` is on.
   */
  quoteHostUserId?: string | null;
}

/**
 * The picker options. The VALUE is the stored enum; the name a person reads is
 * a catalogue key resolved where the menu is drawn (rule 38), written out in
 * full because `verify-translation-keys.mjs` greps for the literal.
 *
 * `POD_TYPES` is the server's `PodType` — FREE or PAID, for a physical pod and
 * a virtual one alike. A legacy value on a row is collapsed by
 * `normalizePodType` before it reaches the picker.
 */
export const POD_TYPES: PodKeyedOption[] = [
  { value: 'FREE', labelKey: 'podForm.podType.free' },
  { value: 'PAID', labelKey: 'podForm.podType.paid' },
];

export const OCCURRENCES: PodKeyedOption[] = [
  { value: 'ONE_TIME', labelKey: 'podForm.occurrence.oneTime' },
  { value: 'DAILY', labelKey: 'podForm.occurrence.daily' },
  { value: 'WEEKLY', labelKey: 'podForm.occurrence.weekly' },
  { value: 'BIWEEKLY', labelKey: 'podForm.occurrence.biweekly' },
  { value: 'MONTHLY', labelKey: 'podForm.occurrence.monthly' },
  { value: 'ALTERNATE_DAY', labelKey: 'podForm.occurrence.alternateDay' },
  { value: 'WEEKENDS_ONLY', labelKey: 'podForm.occurrence.weekends' },
];

export const POD_MODES: PodKeyedOption[] = [
  { value: 'PHYSICAL', labelKey: 'podForm.podMode.physical' },
  { value: 'VIRTUAL', labelKey: 'podForm.podMode.virtual' },
];

/** The AutoPod's own pod_type — physical, and never free. */
export const AUTO_POD_TYPE = 'PAID';

export const blankPodFormValues: PodFormValues = {
  pod_id: '',
  pod_title: '',
  club_id: '',
  super_category_id: '',
  sub_category_id: '',
  pod_mode: 'PHYSICAL',
  venue_id: '',
  venue_slot_id: '',
  host_venue_name: '',
  venue_offer_model: '',
  venue_offer_rate: '',
  venue_offer_offerings: '',
  venue_offer_note: '',
  kept_booking: '',
  location_id: '',
  zone_name: '',
  meeting_platform: '',
  meeting_url: '',
  meeting_notes: '',
  pod_hosts_id: [],
  pod_description: '',
  pod_date_time: null,
  pod_end_date_time: null,
  pod_type: 'FREE',
  pod_amount: 0,
  pod_occurrence: 'ONE_TIME',
  no_of_spots: 0,
  pod_info: '',
  pod_hashtag_text: '',
  media_text: '',
  reel_url: '',
  payment_terms: '',
  what_this_pod_offers: [],
  available_perks: [],
  place_charges: [],
  products_enabled: false,
  product_requests: [],
  is_active: true,
  ...freeJustificationDefaults,
};

/**
 * Where an Auto Pod template starts: PAID (the only type it can be), one
 * ticket-price floor above free, and the two spots a physical pod needs before
 * anyone but the host is billed.
 */
export const blankAutoPodFormValues: PodFormValues = {
  ...blankPodFormValues,
  pod_type: AUTO_POD_TYPE,
  pod_amount: 1,
  no_of_spots: 2,
};
