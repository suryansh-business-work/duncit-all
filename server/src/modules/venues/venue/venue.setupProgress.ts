import { normalizeBankAccountInput } from '@modules/finance/finance/bankAccount';
import { venueCategoriesOf } from './venue.categories';
import type { IVenue } from './venue.model';

/**
 * How far a venue is set up, worked out here once so the Partner console, mWeb,
 * the native apps, the Venues portal and MCP all say the same thing.
 *
 * A REQUIRED field is one a booking breaks or is unprotected without: a venue
 * with no city shows in no city's list, one with no capacity has no guest
 * limit, one with no minimum business takes any offer, one with no cancellation
 * rule is cancelled free on the day, and one with no payout account cannot
 * withdraw. The rest only make the venue's page better.
 *
 * Opening hours are not listed: every venue is created with 09:00–23:00, so
 * they are never missing.
 */
export type VenueSetupSectionKey =
  | 'DETAILS'
  | 'TYPE_CAPACITY'
  | 'AMENITIES'
  | 'LEAVES'
  | 'FEES'
  | 'PRICE_RULES'
  | 'CANCELLATION'
  | 'PAYOUT';

export type VenueSetupField =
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

/** The parts of a venue the rules below read. */
export type VenueSetupSource = Pick<
  Partial<IVenue>,
  | 'location_id'
  | 'venue_categories'
  | 'venue_category'
  | 'cover_image_url'
  | 'venue_type'
  | 'capacity'
  | 'amenities'
  | 'facilities'
  | 'security'
  | 'settings'
  | 'pricing'
  | 'bank_account'
>;

interface FieldRule {
  section: VenueSetupSectionKey;
  field: VenueSetupField;
  required: boolean;
  /** Without it the venue may not be approved: it would be invisible or have no size. */
  toApprove?: boolean;
  done: (venue: VenueSetupSource) => boolean;
}

const some = (list: readonly unknown[] | null | undefined): boolean => (list ?? []).length > 0;

const hasPayoutAccount = (venue: VenueSetupSource): boolean => {
  const bank = normalizeBankAccountInput(venue.bank_account ?? {});
  if (bank.payout_method === 'UPI') return Boolean(bank.upi_id);
  return Boolean(bank.payout_method && bank.account_number && bank.ifsc_code);
};

const hasCancellationRule = ({ settings }: VenueSetupSource): boolean =>
  settings?.cancellation?.reschedule_only === true || some(settings?.cancellation?.tiers);

const FIELD_RULES: readonly FieldRule[] = [
  { section: 'DETAILS', field: 'CITY', required: true, toApprove: true, done: (v) => Boolean(v.location_id) },
  { section: 'DETAILS', field: 'CATEGORY', required: true, toApprove: true, done: (v) => some(venueCategoriesOf(v)) },
  { section: 'DETAILS', field: 'COVER_PHOTO', required: false, done: (v) => Boolean(v.cover_image_url) },
  { section: 'TYPE_CAPACITY', field: 'VENUE_TYPE', required: true, toApprove: true, done: (v) => Boolean(v.venue_type) },
  { section: 'TYPE_CAPACITY', field: 'CAPACITY', required: true, toApprove: true, done: (v) => Number(v.capacity) > 0 },
  { section: 'AMENITIES', field: 'AMENITIES', required: false, done: (v) => some(v.amenities) },
  { section: 'AMENITIES', field: 'FACILITIES', required: false, done: (v) => some(v.facilities) },
  { section: 'AMENITIES', field: 'SECURITY', required: false, done: (v) => some(v.security) },
  { section: 'LEAVES', field: 'HOLIDAYS', required: false, done: (v) => some(v.settings?.holidays) },
  { section: 'FEES', field: 'MIN_BUSINESS', required: true, done: (v) => some(v.settings?.offers?.min_business) },
  { section: 'PRICE_RULES', field: 'PRICE_RULES', required: false, done: (v) => some(v.pricing?.price_rules) },
  { section: 'CANCELLATION', field: 'CANCELLATION', required: true, done: hasCancellationRule },
  { section: 'PAYOUT', field: 'PAYOUT_ACCOUNT', required: true, done: hasPayoutAccount },
];

const SECTIONS = [...new Set(FIELD_RULES.map((rule) => rule.section))];

export interface VenueSetupSection {
  key: VenueSetupSectionKey;
  /** At least one of its fields is required. */
  required: boolean;
  done: number;
  total: number;
  missing: VenueSetupField[];
}

export interface VenueSetupProgress {
  /** Filled fields out of all of them, 0–100. */
  percent: number;
  /** Every required field is filled. */
  ready: boolean;
  sections: VenueSetupSection[];
}

export function venueSetupProgress(venue: VenueSetupSource): VenueSetupProgress {
  const rows = FIELD_RULES.map((rule) => ({ ...rule, filled: rule.done(venue) }));
  const filled = rows.filter((row) => row.filled).length;
  return {
    percent: Math.floor((filled / rows.length) * 100),
    ready: rows.every((row) => row.filled || !row.required),
    sections: SECTIONS.map((key) => {
      const own = rows.filter((row) => row.section === key);
      const missing = own.filter((row) => !row.filled).map((row) => row.field);
      return { key, required: own.some((row) => row.required), done: own.length - missing.length, total: own.length, missing };
    }),
  };
}

/** What an application still lacks before staff may approve it, in form order. */
export const missingToApprove = (venue: VenueSetupSource): VenueSetupField[] =>
  FIELD_RULES.filter((rule) => rule.toApprove && !rule.done(venue)).map((rule) => rule.field);
