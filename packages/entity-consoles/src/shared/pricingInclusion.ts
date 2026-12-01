import {
  PRICING_INCLUSION_SWITCHES,
  pricingInclusionFormValues,
  pricingInclusionInput,
  type PricingInclusionFormValues,
  type PricingInclusionLevel,
  type VenuePricingInclusion,
  type VenuePricingInclusionDefaults,
} from '@duncit/utils';

/**
 * A venue's or a host's venue-offer pricing switches in the Venues and Hosts
 * consoles — the form ↔ API mapping is @duncit/utils'; this only adds what the
 * record form and the record page's own card need on top of it.
 */

/**
 * Before Finance's defaults answer (or when they cannot be read) a followed
 * switch's position is unknown. It is never shown — the section draws the
 * switches only once the defaults are in — and a followed switch is sent as
 * null whatever its position, so this stand-in reaches neither the screen nor
 * the API.
 */
const UNKNOWN_DEFAULTS: VenuePricingInclusionDefaults = { gst_inclusive: false, commission_inclusive: false };

/** A record's stored switches as form values; `inherited` is Finance's defaults, null until they answer. */
export const pricingInclusionValues = (
  own: Partial<VenuePricingInclusion> | null | undefined,
  inherited: VenuePricingInclusionDefaults | null | undefined,
  level: PricingInclusionLevel,
): PricingInclusionFormValues => pricingInclusionFormValues(own, inherited ?? UNKNOWN_DEFAULTS, level);

/**
 * The switches that moved since the record was read, as the mutation's input —
 * null when none did, so nothing is written. Only the moved ones are sent (the
 * server leaves an omitted switch as it is), so a switch somebody else changed
 * in the meantime is not overwritten by a save that never touched it.
 */
export function movedPricingInclusion(
  next: Readonly<VenuePricingInclusion>,
  stored: Partial<VenuePricingInclusion> | null | undefined,
): Partial<VenuePricingInclusion> | null {
  const moved = PRICING_INCLUSION_SWITCHES.filter((sw) => next[sw.key] !== (stored?.[sw.key] ?? null));
  if (moved.length === 0) return null;
  return Object.fromEntries(moved.map((sw) => [sw.key, next[sw.key]]));
}

/** `movedPricingInclusion` for a record form that holds the switches as form values. */
export const pricingInclusionChanges = (
  values: Readonly<PricingInclusionFormValues>,
  stored: Partial<VenuePricingInclusion> | null | undefined,
  level: PricingInclusionLevel,
): Partial<VenuePricingInclusion> | null => movedPricingInclusion(pricingInclusionInput(values, level), stored);
