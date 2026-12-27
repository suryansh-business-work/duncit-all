/**
 * A venue's setup progress, as every surface shows it: the Partner console,
 * mWeb, the member app, Venue Studio and the Venues console. The server works
 * out what is filled (`Venue.setup_progress`); this file only says what each
 * part is called and which Venue Options page fills it, so the five surfaces
 * never drift apart. Framework-free: copy KEYS only.
 */

// The server's enums, written out: the native apps typecheck this file with no @duncit/gql-types installed.
type VenueSetupSectionKey =
  | 'DETAILS'
  | 'TYPE_CAPACITY'
  | 'AMENITIES'
  | 'LEAVES'
  | 'FEES'
  | 'PRICE_RULES'
  | 'CANCELLATION'
  | 'PAYOUT';
type VenueSetupField =
  | 'CITY'
  | 'CATEGORY'
  | 'COVER_PHOTO'
  | 'VENUE_TYPE'
  | 'CAPACITY'
  | 'AMENITIES'
  | 'FACILITIES'
  | 'SECURITY'
  | 'HOLIDAYS'
  | 'MIN_BUSINESS'
  | 'PRICE_RULES'
  | 'CANCELLATION'
  | 'PAYOUT_ACCOUNT';

/** `Venue.setup_progress`, as the server answers it. */
export interface VenueSetupProgressView {
  /** Filled fields out of all of them, 0 to 100. */
  percent: number;
  /** Everything a booking needs is filled. */
  ready: boolean;
  sections: readonly {
    key: VenueSetupSectionKey;
    required: boolean;
    done: number;
    total: number;
    missing: readonly VenueSetupField[];
  }[];
}

/** One Venue Options page's address on each surface: `portal` in the consoles, `path` in mWeb, `route` in the apps. */
export interface VenueSetupTarget {
  portal: string;
  path: string;
  route:
    | 'VenueList'
    | 'VenueTypeCapacity'
    | 'VenueAmenities'
    | 'VenueLeaves'
    | 'VenueFees'
    | 'VenuePriceRules'
    | 'VenueSettings';
}

// The name, category, cover and bank account are in the registration form.
const REGISTRATION: VenueSetupTarget = { portal: '/register-venue', path: '/venues/list', route: 'VenueList' };

/** The page that fills each part — the studio catalogue's own addresses, pinned to it by the unit test. */
const TARGET: Readonly<Record<VenueSetupSectionKey, VenueSetupTarget>> = {
  DETAILS: REGISTRATION,
  TYPE_CAPACITY: { portal: '/venues/type-capacity', path: '/venues/type-capacity', route: 'VenueTypeCapacity' },
  AMENITIES: { portal: '/venues/amenities', path: '/venues/amenities', route: 'VenueAmenities' },
  LEAVES: { portal: '/venues/leaves', path: '/venues/leaves', route: 'VenueLeaves' },
  FEES: { portal: '/venues/fees', path: '/venues/fees', route: 'VenueFees' },
  PRICE_RULES: { portal: '/venues/price-rules', path: '/venues/price-rules', route: 'VenuePriceRules' },
  CANCELLATION: { portal: '/venues/settings', path: '/venues/settings', route: 'VenueSettings' },
  PAYOUT: REGISTRATION,
};

export interface VenueSetupRow {
  key: VenueSetupSectionKey;
  titleKey: string;
  /** One name key per field still empty; none = the part is done. */
  missingKeys: string[];
  done: boolean;
  /** Still empty, and a booking needs it. */
  needed: boolean;
  target: VenueSetupTarget;
}

const fieldKey = (field: VenueSetupField): string => `venueSettings.progress.fields.${field}`;

/** The parts of the setup, in form order. */
export const venueSetupRows = (progress: VenueSetupProgressView): VenueSetupRow[] =>
  progress.sections.map(({ key, required, missing }) => ({
    key,
    titleKey: `venueSettings.progress.sections.${key}`,
    missingKeys: missing.map(fieldKey),
    done: missing.length === 0,
    needed: required && missing.length > 0,
    target: TARGET[key],
  }));

/** The line under the bar: what is left is needed for bookings, or only makes the venue's page better. */
export const venueSetupNoteKey = ({ percent, ready }: VenueSetupProgressView): string => {
  if (percent >= 100) return 'venueSettings.progress.complete';
  return ready ? 'venueSettings.progress.ready' : 'venueSettings.progress.needed';
};

/**
 * Whether the owner may no longer change the venue's type: it is fixed once
 * the venue is approved, but a venue approved before one was picked may still
 * pick it. The server refuses the same.
 */
export const isVenueTypeLocked = (venue: { status?: string | null; venue_type?: string | null }): boolean =>
  venue.status === 'APPROVED' && Boolean(venue.venue_type);
