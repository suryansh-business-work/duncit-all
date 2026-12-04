import { z } from 'zod';

import { TIME_OF_DAY_PATTERN } from '../patterns';
import type { Translate } from './translate';

/**
 * The Venue Options setup pages' rules — Type, Capacity & Hours and Amenities
 * & Security — as the Partner app and the native app both edit them. The
 * server (`updateVenueSetup`, `updateVenueSettings`) checks every rule again.
 */

// ── Opening hours ────────────────────────────────────────────────────────────

/** One daily window and the weekly off days (0 = Sunday). */
export interface OpeningHoursValues {
  open: string;
  close: string;
  weekly_off_days: number[];
}

/** The venue's stored settings, as the venue list reads them. */
export interface OpeningHoursSource {
  operating_hours?: { open: string; close: string } | null;
  weekly_off_days?: readonly number[] | null;
}

/** The server's own default window when a venue has none saved. */
const DEFAULT_OPEN = '09:00';
const DEFAULT_CLOSE = '23:00';

const sortedDays = (days: readonly number[]) => [...days].sort((a, b) => a - b);

export const openingHoursValues = (settings: OpeningHoursSource | null | undefined): OpeningHoursValues => ({
  open: settings?.operating_hours?.open || DEFAULT_OPEN,
  close: settings?.operating_hours?.close || DEFAULT_CLOSE,
  weekly_off_days: sortedDays(settings?.weekly_off_days ?? []),
});

/** What `updateVenueSettings` takes for the hours form — only its own two fields. */
export const toOpeningHoursInput = (values: OpeningHoursValues) => ({
  operating_hours: { open: values.open, close: values.close },
  weekly_off_days: sortedDays(values.weekly_off_days),
});

export const makeOpeningHoursSchema = (t: Translate) =>
  z
    .object({
      open: z.string().regex(TIME_OF_DAY_PATTERN, t('partners.venueSetup.timeRequired')),
      close: z.string().regex(TIME_OF_DAY_PATTERN, t('partners.venueSetup.timeRequired')),
      weekly_off_days: z.array(z.number().int().min(0).max(6)),
    })
    .refine((values) => values.close > values.open, {
      message: t('partners.venueSetup.closeAfterOpen'),
      path: ['close'],
    });

// ── Amenities, facilities and security ──────────────────────────────────────

/** How two spellings of one entry are compared — the server ignores case too. */
export const optionKey = (text: string): string => text.trim().toLowerCase();

/** Whether a chip's text holds what the owner typed in the search box. */
export const matchesSearch = (option: string, search: string): boolean =>
  optionKey(option).includes(optionKey(search));

/** The entries a venue chose that the catalogue does not offer — its own, kept on this venue only. */
export function ownEntriesOf(chosen: readonly string[], catalogue: readonly string[]): string[] {
  const known = new Set(catalogue.map(optionKey));
  return chosen.filter((entry) => !known.has(optionKey(entry)));
}

/** One chip list (Amenities, Facilities or Venue Security) as the page shows it under its one search. */
export interface OwnOptionListView {
  /** The venue's own entries, all of them — what the limit counts. */
  own: string[];
  /** Every chosen entry's {@link optionKey}: what is picked, and what a new own entry may not repeat. */
  taken: ReadonlySet<string>;
  /** The catalogue's options the search keeps. */
  options: string[];
  /** The venue's own entries the search keeps. */
  ownShown: string[];
  /** The search, trimmed — what a new own entry starts from. */
  term: string;
  /** A search that keeps nothing at all. */
  nothingMatches: boolean;
  /** Whether the venue may add another entry of its own. */
  canAdd: boolean;
}

export function ownOptionListView(
  chosen: readonly string[],
  catalogue: readonly string[],
  search: string,
  limit: number,
): OwnOptionListView {
  const own = ownEntriesOf(chosen, catalogue);
  const options = catalogue.filter((option) => matchesSearch(option, search));
  const ownShown = own.filter((entry) => matchesSearch(entry, search));
  const term = search.trim();
  return {
    own,
    taken: new Set(chosen.map(optionKey)),
    options,
    ownShown,
    term,
    nothingMatches: term !== '' && options.length === 0 && ownShown.length === 0,
    canAdd: own.length < limit,
  };
}

/** Picks a catalogue option, or unpicks it in whatever spelling it was chosen. */
export function toggleOption(chosen: readonly string[], option: string): string[] {
  const key = optionKey(option);
  return chosen.some((item) => optionKey(item) === key)
    ? chosen.filter((item) => optionKey(item) !== key)
    : [...chosen, option];
}

/** Adds an own entry — in the catalogue's spelling when the catalogue already offers it. */
export const addOwnEntry = (chosen: readonly string[], catalogue: readonly string[], entry: string): string[] => [
  ...chosen,
  catalogue.find((option) => optionKey(option) === optionKey(entry)) ?? entry,
];

/** No client-side cap: stands in until the config has answered, so the server's own limit decides. */
export const NO_OWN_OPTION_CAP = Number.MAX_SAFE_INTEGER;

export interface OwnOptionLimits {
  /** Entries of its own a venue may add to one list. */
  limit: number;
  /** Characters in one such entry. */
  maxLength: number;
}

export const ownOptionLimitsOf = (config: {
  own_option_limit?: number | null;
  own_option_max_length?: number | null;
}): OwnOptionLimits => ({
  limit: config.own_option_limit ?? NO_OWN_OPTION_CAP,
  maxLength: config.own_option_max_length ?? NO_OWN_OPTION_CAP,
});

/** One entry a venue adds of its own to a chip list: named, short, and not on the list already. */
export const makeOwnEntrySchema = (t: Translate, maxLength: number, taken: ReadonlySet<string>) =>
  z.object({
    entry: z
      .string()
      .trim()
      .min(1, t('partners.registerVenuePage.ownEntryRequired'))
      .max(maxLength, t('partners.registerVenuePage.ownEntryTooLong', { vars: { max: maxLength } }))
      .refine((text) => !taken.has(optionKey(text)), t('partners.registerVenuePage.ownEntryDuplicate')),
  });

export type OwnEntryValues = z.infer<ReturnType<typeof makeOwnEntrySchema>>;

// ── Venue type and capacity ─────────────────────────────────────────────────

/** The server's bounds on one capacity row. */
export const CAPACITY_LABEL_MAX = 80;
export const CAPACITY_MAX = 100_000;

/** One space of the venue as the form holds it — the number as typed. */
export interface CapacityItemValues {
  label: string;
  capacity: string;
}

export interface VenueTypeCapacityValues {
  venue_type: string;
  capacity_items: CapacityItemValues[];
}

/** A stored venue's type and spaces as the form's values. */
export const venueTypeCapacityValues = (venue: {
  venue_type?: string | null;
  capacity_items?: readonly { label: string; capacity: number }[] | null;
}): VenueTypeCapacityValues => ({
  venue_type: venue.venue_type ?? '',
  capacity_items: (venue.capacity_items ?? []).map((item) => ({ label: item.label, capacity: String(item.capacity) })),
});

/** What `updateVenueSetup` takes for Type & Capacity (blank rows dropped). */
export const toVenueTypeCapacityInput = (values: VenueTypeCapacityValues) => ({
  venue_type: values.venue_type,
  capacity_items: values.capacity_items
    .filter((item) => item.label.trim() || item.capacity.trim() !== '')
    .map((item) => ({ label: item.label.trim(), capacity: Number(item.capacity) || 0 })),
});

/** The sum of the spaces' capacities — what the page shows as the total. */
export const capacityTotal = (items: readonly CapacityItemValues[]): number =>
  items.reduce((sum, item) => sum + (Number(item.capacity) || 0), 0);

const capacityItemSchema = (t: Translate) =>
  z.object({
    label: z
      .string()
      .trim()
      .min(1, t('partners.venueSetup.capacityLabelRequired'))
      .max(CAPACITY_LABEL_MAX, t('partners.venueSetup.capacityLabelTooLong', { vars: { max: CAPACITY_LABEL_MAX } })),
    capacity: z
      .string()
      .trim()
      .min(1, t('partners.venueSetup.capacityNumber'))
      .refine((raw) => Number.isFinite(Number(raw)), t('partners.venueSetup.capacityNumber'))
      .refine((raw) => Number.isInteger(Number(raw)), t('partners.venueSetup.capacityWhole'))
      .refine((raw) => Number(raw) >= 1, t('partners.venueSetup.capacityMin'))
      .refine((raw) => Number(raw) <= CAPACITY_MAX, t('partners.venueSetup.capacityMax')),
  });

/** The venue type and at least one space, each within the server's bounds. */
export const makeVenueTypeCapacitySchema = (t: Translate) =>
  z.object({
    venue_type: z.string().trim().min(1, t('partners.venueSetup.venueTypeRequired')),
    capacity_items: z.array(capacityItemSchema(t)).min(1, t('partners.venueSetup.capacityRequired')),
  });
