/**
 * A pod at the host's own venue — one Duncit has not onboarded. Shared by mWeb
 * and the native app (rules 29 + 56): the form fields, what is required of them
 * and what Create Pod sends. The bounds are the server's (`cleanHostVenue`).
 */

export type PodVenueSource = 'DUNCIT' | 'OWN';

/** Google requires this line beside its place data, word for word — never translated. */
export const GOOGLE_MAPS_ATTRIBUTION = 'Google Maps';

export const OWN_VENUE_LIMITS = {
  nameMin: 2,
  nameMax: 120,
  addressMin: 5,
  addressMax: 300,
  landmarkMax: 120,
  /** Typed characters before Google is searched. */
  searchMin: 3,
} as const;

/** The form's own-venue fields. `own_venue_images` is one URL per line, as the media picker holds them. */
export interface OwnVenueFields {
  venue_source: PodVenueSource;
  own_venue_name: string;
  own_venue_address: string;
  own_venue_landmark: string;
  own_venue_place_id: string;
  own_venue_images: string;
}

export const ownVenueDefaults: OwnVenueFields = {
  venue_source: 'DUNCIT',
  own_venue_name: '',
  own_venue_address: '',
  own_venue_landmark: '',
  own_venue_place_id: '',
  own_venue_images: '',
};

/** What a Duncit venue booking holds, emptied when the host switches to their own venue. */
export const NO_DUNCIT_VENUE = {
  venue_id: '',
  venue_slot_id: '',
  venue_space_label: '',
  venue_booking_pets: false,
  venue_offer_model: '',
  venue_offer_rate: '',
  min_paid_guests: '',
  no_of_spots: 0,
} as const;

export const isOwnVenuePod = (values: Readonly<{ pod_mode?: string | null; venue_source?: string | null }>): boolean =>
  values.pod_mode === 'PHYSICAL' && values.venue_source === 'OWN';

export interface OwnVenueIssue {
  field: 'own_venue_name' | 'own_venue_address' | 'own_venue_landmark';
  /** Catalogue key of the message. */
  key: string;
}

const KEY = 'mweb.createPod.ownVenue.validation';

const outside = (text: string, min: number, max: number) => text.length < min || text.length > max;

/** What is wrong with the venue the host typed; empty when it can be sent. A picked
 * Google place carries its own address, so one need not be typed. */
export function ownVenueIssues(values: Readonly<OwnVenueFields>): OwnVenueIssue[] {
  const name = values.own_venue_name.trim();
  const address = values.own_venue_address.trim();
  const issues: OwnVenueIssue[] = [];
  if (outside(name, OWN_VENUE_LIMITS.nameMin, OWN_VENUE_LIMITS.nameMax)) {
    issues.push({ field: 'own_venue_name', key: `${KEY}.name` });
  }
  const addressMin = values.own_venue_place_id ? 0 : OWN_VENUE_LIMITS.addressMin;
  if (outside(address, addressMin, OWN_VENUE_LIMITS.addressMax)) {
    issues.push({ field: 'own_venue_address', key: `${KEY}.address` });
  }
  if (values.own_venue_landmark.trim().length > OWN_VENUE_LIMITS.landmarkMax) {
    issues.push({ field: 'own_venue_landmark', key: `${KEY}.landmark` });
  }
  return issues;
}

/** `CreatePodInput.host_venue`. */
export function hostVenueInput(values: Readonly<OwnVenueFields>) {
  return {
    name: values.own_venue_name.trim(),
    address: values.own_venue_address.trim(),
    landmark: values.own_venue_landmark.trim(),
    google_place_id: values.own_venue_place_id || null,
    image_urls: values.own_venue_images
      .split('\n')
      .map((url) => url.trim())
      .filter(Boolean),
  };
}

/** What a pod page and checkout read of a host's own venue (`Pod.host_venue`). */
export interface HostVenueView {
  name: string;
  address: string;
  landmark: string;
  image_urls: readonly string[];
  maps_url: string;
}

/** The address line a member reads: what the host typed, with their landmark. */
export const hostVenueAddress = (venue: Readonly<{ address: string; landmark: string }>): string =>
  [venue.address, venue.landmark].filter(Boolean).join(', ');

let sessions = 0;

/** Groups one search and the pick that ends it into one Google billing session. */
export function newPlaceSessionToken(): string {
  sessions += 1;
  return `pod-${Date.now().toString(36)}-${sessions.toString(36)}`;
}

export interface OwnVenueRowPod {
  host_venue?: { name: string } | null;
  venue_approval_status?: string | null;
  venue_decline_reason?: string | null;
}

/**
 * What a host's pod list says about a pod at their own venue. Duncit reviews it,
 * so nothing here may read as a venue answering: null for every other pod, which
 * keeps the venue wording. mWeb and native share it.
 */
export function ownVenueRowCopy(
  pod: OwnVenueRowPod,
  t: (key: string, options?: { vars?: Record<string, string> }) => string
) {
  if (!pod.host_venue) return null;
  const rejected = pod.venue_approval_status === 'DECLINED';
  return {
    venueName: pod.host_venue.name,
    status: t(rejected ? 'mweb.hostVenue.statusRejected' : 'mweb.hostVenue.statusPending'),
    note: rejected ? t('mweb.hostVenue.rejectedBody') : null,
    reason:
      rejected && pod.venue_decline_reason
        ? t('mweb.hostVenue.reason', { vars: { reason: pod.venue_decline_reason } })
        : null,
  };
}

/** One of the host's own past venues (`myHostVenues`): one row per place, latest first. */
export interface SavedHostVenue {
  id: string;
  name: string;
  address: string;
  landmark: string;
  google_place_id?: string | null;
  image_urls: readonly string[];
  /** How Duncit answered the latest time it was sent. */
  review_status: 'PENDING' | 'APPROVED' | 'REJECTED';
}

/** Rows drawn before the host asks for the rest, so the screen stays short. */
export const SAVED_HOST_VENUES_PREVIEW = 3;

/** The form fields a saved venue fills. The host can still change each one, and the pod is reviewed again. */
export const savedHostVenueValues = (venue: Readonly<SavedHostVenue>): Omit<OwnVenueFields, 'venue_source'> => ({
  own_venue_name: venue.name,
  own_venue_address: venue.address,
  own_venue_landmark: venue.landmark,
  own_venue_place_id: venue.google_place_id ?? '',
  own_venue_images: venue.image_urls.join('\n'),
});

/** Catalogue key of how Duncit answered the venue the last time. */
export const savedHostVenueStatusKey = (status: SavedHostVenue['review_status']): string =>
  ({
    APPROVED: `mweb.createPod.ownVenue.saved.approved`,
    PENDING: `mweb.createPod.ownVenue.saved.pending`,
    REJECTED: `mweb.createPod.ownVenue.saved.rejected`,
  })[status];

/** The lines said about an own venue before it is sent. With no rate known the money line names none. */
export const ownVenueRuleKeys = (pct: number | null | undefined): string[] => [
  'mweb.createPod.ownVenue.rules.talk',
  'mweb.createPod.ownVenue.rules.noContract',
  'mweb.createPod.ownVenue.rules.review',
  pct === null || pct === undefined
    ? 'mweb.createPod.ownVenue.rules.noCharge'
    : 'mweb.createPod.ownVenue.rules.money',
];
