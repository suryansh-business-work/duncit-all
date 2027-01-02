import { GraphQLError } from 'graphql';
import {
  VENUE_FOOD_GST_PCT_MAX,
  VENUE_FOOD_TAX_DEFAULTS,
  VENUE_FOOD_TAX_MODES,
} from '@modules/venues/venue/venue.constants';
import { collectibleGstin, isSpecifiedPremises, type VenueTaxSource } from '@modules/venues/venue/venue.tax';
import { logs } from '@observability/log';
import type { VenueFoodTaxMode } from '@modules/venues/venue/venue.model';
import { FinanceSettingsModel, getFinanceSettings, type IFinanceSettings } from './finance.model';
import { venueGstPct } from './gstRegistration';
import { configuredPct, specifiedPremisesOf } from './gstRates';

/**
 * GST on venue food orders: Finance's default (Finance → Food Menu Defaults),
 * and the one rule that says which applies to a venue — its own override, or
 * that default, and nothing at all without the venue's GSTIN. Placing an order, previewing a coupon and the public venue all
 * read the tax through `effectiveFoodTax`, so a client never decides it.
 */

export interface FoodTax {
  tax_mode: VenueFoodTaxMode;
  gst_pct: number;
}

/** What a venue stores beside its ordering switch. Absent on a venue saved before tax existed. */
export interface FoodTaxOverride {
  tax_override?: boolean | null;
  tax_mode?: string | null;
  gst_pct?: number | null;
}

const bad = (message: string): never => {
  throw new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } });
};

export const isFoodTaxMode = (value: unknown): value is VenueFoodTaxMode =>
  (VENUE_FOOD_TAX_MODES as readonly unknown[]).includes(value);

/** A whole GST percent from 0 to the top slab, or a refusal naming the range. */
export function foodGstPct(raw: unknown): number {
  const pct = Number(raw);
  if (raw === null || raw === '' || !Number.isInteger(pct) || pct < 0 || pct > VENUE_FOOD_GST_PCT_MAX) {
    bad(`GST must be a whole number from 0 to ${VENUE_FOOD_GST_PCT_MAX}`);
  }
  return pct;
}

export function foodTaxMode(raw: unknown): VenueFoodTaxMode {
  if (!isFoodTaxMode(raw)) bad('Choose whether prices include GST or have it added');
  return raw as VenueFoodTaxMode;
}

type FoodTaxSource = Pick<IFinanceSettings, 'food_tax_mode' | 'food_gst_pct' | 'gst_setup'>;

/** Finance › Food Menu Defaults as saved. One written before this existed reads the shipped default. */
const storedFoodTaxOf = (doc: FoodTaxSource): FoodTax => ({
  tax_mode: isFoodTaxMode(doc.food_tax_mode) ? doc.food_tax_mode : VENUE_FOOD_TAX_DEFAULTS.tax_mode,
  gst_pct: doc.food_gst_pct ?? VENUE_FOOD_TAX_DEFAULTS.gst_pct,
});

/**
 * The default that venues without their own are billed by: the saved one, at the
 * GST & tax restaurant rate while that type is switched on.
 */
export const foodTaxDefaultsOf = (doc: FoodTaxSource): FoodTax => {
  const stored = storedFoodTaxOf(doc);
  return { ...stored, gst_pct: configuredPct(doc, 'restaurant_order', stored.gst_pct) };
};

/** Finance's saved default, with when the settings last changed: what its form edits. */
export async function getFoodTaxDefaults(): Promise<FoodTax & { updated_at: string }> {
  const doc = await getFinanceSettings();
  return { ...storedFoodTaxOf(doc), updated_at: doc.updated_at.toISOString() };
}

/** The default in force now, for a venue's public reading. */
export async function getEffectiveFoodTaxDefaults(): Promise<FoodTax> {
  return foodTaxDefaultsOf(await getFinanceSettings());
}

/**
 * Set Finance's default. Two dotted fields, never the whole settings document,
 * and a log line carrying who changed it from what — the setting decides how
 * every venue without its own override bills its guests.
 */
export async function updateFoodTaxDefaults(input: { tax_mode: unknown; gst_pct: unknown }, actorId: string | null) {
  const next = { food_tax_mode: foodTaxMode(input.tax_mode), food_gst_pct: foodGstPct(input.gst_pct) };
  const before = await getFoodTaxDefaults();
  await FinanceSettingsModel.updateOne({ singleton_key: 'finance' }, { $set: next });
  logs.server.info('finance-settings', 'foodTaxDefaults', {
    actorId,
    before: { tax_mode: before.tax_mode, gst_pct: before.gst_pct },
    after: { tax_mode: next.food_tax_mode, gst_pct: next.food_gst_pct },
  });
  return getFoodTaxDefaults();
}

/**
 * The tax a venue's orders are priced with: its own while it overrides,
 * otherwise Finance's default. The rate is 0 while the venue has no valid GSTIN,
 * whatever either of them says.
 */
export function effectiveFoodTax(
  override: FoodTaxOverride | null | undefined,
  defaults: FoodTax,
  venueGstin: string | null | undefined
): FoodTax {
  const own = override?.tax_override === true ? override : null;
  return {
    tax_mode: isFoodTaxMode(own?.tax_mode) ? own.tax_mode : defaults.tax_mode,
    gst_pct: venueGstPct(own?.gst_pct ?? defaults.gst_pct, venueGstin),
  };
}

type VenueFoodTaxSource = VenueTaxSource & { food_ordering?: FoodTaxOverride | null };

/**
 * What one venue's orders are priced with, its GST declaration included: a
 * composition taxpayer charges none, and specified premises take Finance's rate
 * for them in place of the default. A venue's own override still wins, and one
 * with no declaration is priced by `effectiveFoodTax` alone.
 */
export function venueFoodTax(venue: VenueFoodTaxSource, finance: FoodTaxSource): FoodTax {
  const defaults = foodTaxDefaultsOf(finance);
  const rule = specifiedPremisesOf(finance);
  const base = isSpecifiedPremises(venue.tax_profile, rule.tariff_threshold)
    ? { ...defaults, gst_pct: rule.restaurant_rate }
    : defaults;
  return effectiveFoodTax(venue.food_ordering, base, collectibleGstin(venue));
}

/** The rates a GST declaration is billed by, for the venue forms to state. */
export async function getVenueTaxRates() {
  const doc = await getFinanceSettings();
  const rule = specifiedPremisesOf(doc);
  return {
    standard_food_gst_pct: foodTaxDefaultsOf(doc).gst_pct,
    specified_premises_gst_pct: rule.restaurant_rate,
    tariff_threshold: rule.tariff_threshold,
  };
}
