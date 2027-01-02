import { GraphQLError } from 'graphql';
import { logs } from '@observability/log';
import { VENUE_GSTIN_PATTERN, VENUE_TAX_CATEGORIES, VENUE_TAX_REGISTRATIONS } from './venue.constants';

/**
 * How a venue declares itself for GST, beside its GSTIN.
 *
 * It only ever moves what is charged for a venue that has made the declaration:
 * a venue with none is billed exactly as before. A composition taxpayer may not
 * collect GST (CGST Act s.10(4)), and a hotel that is "specified premises" has
 * its restaurant billed at Finance's rate for it (finance/gstRates). An
 * unregistered venue needs no rule here: without a GSTIN it already charges none.
 */
export type VenueTaxRegistration = (typeof VENUE_TAX_REGISTRATIONS)[number];
export type VenueTaxCategory = (typeof VENUE_TAX_CATEGORIES)[number];

/** Rupees per room per day: a sanity bound, not a tax rule. */
const ROOM_TARIFF_MAX = 10_000_000;

export interface IVenueTaxProfile {
  registration: VenueTaxRegistration;
  category: VenueTaxCategory;
  /** A hotel's highest room rate per day in the previous financial year; null otherwise. */
  room_tariff: number | null;
  /** A hotel that declared itself specified premises whatever its room rate. */
  specified_premises_opted_in: boolean;
}

export interface VenueTaxProfileInput {
  registration: string;
  category: string;
  room_tariff?: number | null;
  specified_premises_opted_in?: boolean | null;
}

/** What the tax rules read off a venue. */
export interface VenueTaxSource {
  gstin?: string | null;
  tax_profile?: Partial<IVenueTaxProfile> | null;
}

const bad = (message: string, field: string): never => {
  throw new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT', field } });
};

const gstinOf = (raw: unknown) => (typeof raw === 'string' ? raw.trim().toUpperCase() : '');

/** A GSTIN as a venue stores it: upper-cased, blank or well-formed (@duncit/regex `GSTIN`). */
export function venueGstinInput(raw: unknown): string {
  const gstin = gstinOf(raw);
  if (gstin && !VENUE_GSTIN_PATTERN.test(gstin)) bad('Enter a valid 15-character GSTIN', 'gstin');
  return gstin;
}

/** The GSTIN tax may be collected under: none for a composition taxpayer. */
export const collectibleGstin = (venue: VenueTaxSource | null | undefined): string =>
  venue?.tax_profile?.registration === 'COMPOSITION' ? '' : (venue?.gstin ?? '');

/** A hotel above the threshold, or one that opted in. */
export const isSpecifiedPremises = (profile: Partial<IVenueTaxProfile> | null | undefined, threshold: number): boolean =>
  profile?.category === 'HOTEL' &&
  (profile.specified_premises_opted_in === true || (profile.room_tariff ?? 0) > threshold);

function roomTariffOf(raw: unknown, optedIn: boolean): number | null {
  if (raw === undefined || raw === null) {
    return optedIn ? null : bad('Enter the highest room rate per day of the last financial year', 'room_tariff');
  }
  const tariff = Number(raw);
  if (!Number.isFinite(tariff) || tariff < 0 || tariff > ROOM_TARIFF_MAX) {
    bad(`Enter a room rate from 0 to ${ROOM_TARIFF_MAX}`, 'room_tariff');
  }
  return tariff;
}

/** The declaration as it may be stored against the venue's GSTIN. */
function taxProfileOf(input: VenueTaxProfileInput, gstin: string): IVenueTaxProfile {
  const registration =
    VENUE_TAX_REGISTRATIONS.find((value) => value === input.registration) ??
    bad('Choose how the venue is registered for GST', 'registration');
  const category =
    VENUE_TAX_CATEGORIES.find((value) => value === input.category) ?? bad('Choose the type of business', 'category');
  if (registration === 'UNREGISTERED') {
    if (gstin) bad('This venue has a GSTIN on file, so it cannot be marked unregistered', 'registration');
  } else if (!VENUE_GSTIN_PATTERN.test(gstin)) {
    bad('Add the venue GSTIN before marking it GST-registered', 'gstin');
  }
  const hotel = category === 'HOTEL';
  const optedIn = hotel && input.specified_premises_opted_in === true;
  return {
    registration,
    category,
    room_tariff: hotel ? roomTariffOf(input.room_tariff, optedIn) : null,
    specified_premises_opted_in: optedIn,
  };
}

/**
 * Writes the declaration a save carried, if any, checked against the GSTIN the
 * venue will hold. Left out (an older client) keeps what is stored. Logged with
 * who changed it: it decides the tax on the venue's new bills.
 */
export function applyVenueTaxProfile(
  venue: VenueTaxSource & { id?: string; tax_profile?: IVenueTaxProfile | null },
  input: VenueTaxProfileInput | null | undefined,
  actorId: string | null
): void {
  if (!input) return;
  const next = taxProfileOf(input, gstinOf(venue.gstin));
  const before = toVenueTaxProfilePub(venue);
  venue.tax_profile = next;
  logs.server.info('venue', 'taxProfile', { venueId: venue.id, actorId, before, after: next });
}

/**
 * The declaration as clients read it, or null. One stored as unregistered on a
 * venue that has since been given a GSTIN reads as registered, which is how it
 * is billed.
 */
export function toVenueTaxProfilePub(venue: VenueTaxSource): IVenueTaxProfile | null {
  const profile = venue.tax_profile;
  if (!profile?.registration || !profile.category) return null;
  const registered = profile.registration === 'UNREGISTERED' && gstinOf(venue.gstin);
  return {
    registration: registered ? 'REGISTERED' : profile.registration,
    category: profile.category,
    room_tariff: profile.room_tariff ?? null,
    specified_premises_opted_in: profile.specified_premises_opted_in === true,
  };
}
