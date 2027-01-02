import { effectiveGstPct, isGstRegistered } from './gstRegistration';
import {
  GST_DEFAULT_SHOP_RATES,
  GST_DEFAULT_SLABS,
  GST_DEFAULT_SPECIFIED_PREMISES,
  GST_TYPE_DEFAULT_RATES,
  GST_TYPE_KEYS,
  type GstTypeKey,
  type IGstCategoryRate,
  type IGstSetup,
  type IGstSpecifiedPremises,
  type IGstTypeRate,
} from './gstDefaults';
import type { IFinanceSettings } from './finance.model';

/** Which rate each kind of payment is billed at, as Finance › GST & tax has set it. */

type GstDoc = Pick<IFinanceSettings, 'gst_registered' | 'gst_pct' | 'business_gstin' | 'gst_setup'>;

/** The setup with everything a record written before it existed is missing. */
export function gstSetupOf(doc: Pick<IFinanceSettings, 'gst_setup'>): IGstSetup {
  const stored = doc.gst_setup;
  const types = Object.fromEntries(
    GST_TYPE_KEYS.map((key) => [
      key,
      {
        enabled: stored?.types?.[key]?.enabled === true,
        rate: stored?.types?.[key]?.rate ?? GST_TYPE_DEFAULT_RATES[key],
      },
    ])
  ) as Record<GstTypeKey, IGstTypeRate>;
  const rows = (list: readonly IGstCategoryRate[]) =>
    list.map(({ category_id, label, code, rate }) => ({ category_id: category_id ?? '', label, code: code ?? '', rate }));
  return {
    types,
    event_rates: rows(stored?.event_rates ?? []),
    shop_rates: rows(stored?.shop_rates ?? GST_DEFAULT_SHOP_RATES),
    valid_slabs: [...(stored?.valid_slabs ?? GST_DEFAULT_SLABS)],
    specified_premises: specifiedPremisesOf(doc),
    commission_sac: stored?.commission_sac ?? '',
    commission_gst_on_top: stored?.commission_gst_on_top === true,
  };
}

/** Every GST rate Finance has set a product to be sold at: its slabs and its shop category rates. */
export function productGstRates(doc: Pick<IFinanceSettings, 'gst_setup'>): number[] {
  const { valid_slabs, shop_rates } = gstSetupOf(doc);
  return [...new Set([...valid_slabs, ...shop_rates.map((row) => row.rate)])].sort((a, b) => a - b);
}

/** The specified premises rule as saved, or the shipped one on an older record. */
export function specifiedPremisesOf(doc: Pick<IFinanceSettings, 'gst_setup'>): IGstSpecifiedPremises {
  const stored = doc.gst_setup?.specified_premises;
  return {
    tariff_threshold: stored?.tariff_threshold ?? GST_DEFAULT_SPECIFIED_PREMISES.tariff_threshold,
    restaurant_rate: stored?.restaurant_rate ?? GST_DEFAULT_SPECIFIED_PREMISES.restaurant_rate,
  };
}

/** The configured rate while the type is on, else `fallback` (the rule it had before). */
export function configuredPct(doc: Pick<IFinanceSettings, 'gst_setup'>, key: GstTypeKey, fallback: number): number {
  const type = gstSetupOf(doc).types[key];
  return type.enabled ? type.rate : fallback;
}

/** The rate on a venue's own price; the venue's GSTIN still decides whether any is charged. */
export const venueRentGstPct = (doc: Pick<IFinanceSettings, 'gst_pct' | 'gst_setup'>): number =>
  configuredPct(doc, 'venue_rent', doc.gst_pct);

/**
 * The rate on a pod booking: the event category's own rate (the first of
 * `categoryIds`, most specific first, that has one), else the booking rate.
 * Nothing while Duncit is not GST-registered (CGST Act s.32).
 */
export function podBookingGstPct(doc: GstDoc, categoryIds: readonly string[] = []): number {
  const setup = gstSetupOf(doc);
  const type = setup.types.pod_booking;
  if (!type.enabled) return effectiveGstPct(doc);
  if (!isGstRegistered(doc)) return 0;
  for (const id of categoryIds) {
    const row = setup.event_rates.find((r) => r.category_id === id);
    if (row) return row.rate;
  }
  return type.rate;
}

/** Money inside one bill, GST included, and the rate that applies to it. */
export interface GstPortion {
  amount: number;
  pct: number;
}

/**
 * The single rate that extracts the same GST from the whole bill as each part's
 * own rate does from that part (prices include GST). Parts at one rate keep it
 * exactly.
 */
export function blendGstPct(parts: readonly GstPortion[]): number {
  const billed = parts.filter((p) => p.amount > 0);
  if (billed.length === 0) return parts[0]?.pct ?? 0;
  if (billed.every((p) => p.pct === billed[0].pct)) return billed[0].pct;
  const gross = billed.reduce((sum, p) => sum + p.amount, 0);
  const tax = billed.reduce((sum, p) => sum + (p.amount * p.pct) / (100 + p.pct), 0);
  return Math.round(((100 * tax) / (gross - tax)) * 10000) / 10000;
}

/** A goods line: what it costs and the HSN code on its product. */
export interface GstGoodsLine {
  amount: number;
  hsn: string;
}

/** The longest shop row whose HSN starts the product's; else the shop rate. */
export function shopRateFor(setup: IGstSetup, hsn: string): number {
  const matches = setup.shop_rates.filter((r) => r.code && hsn.startsWith(r.code));
  matches.sort((a, b) => b.code.length - a.code.length);
  return matches[0]?.rate ?? setup.types.shop_product.rate;
}

/**
 * The rate for a product order: goods by their HSN category and the delivery
 * charge at the delivery rate, for whichever of the two is on. Undefined when
 * neither is, so the checkout prices exactly as before.
 */
export function cartGstPct(
  doc: GstDoc,
  goods: readonly GstGoodsLine[],
  goodsPaid: number,
  delivery: number
): number | undefined {
  const setup = gstSetupOf(doc);
  const { shop_product: shop, delivery_fee: fee } = setup.types;
  if (!shop.enabled && !fee.enabled) return undefined;
  if (!isGstRegistered(doc)) return 0;
  const base = effectiveGstPct(doc);
  const goodsPct = shop.enabled ? blendGstPct(goods.map((l) => ({ amount: l.amount, pct: shopRateFor(setup, l.hsn) }))) : base;
  return blendGstPct([
    { amount: goodsPaid, pct: goodsPct },
    { amount: delivery, pct: fee.enabled ? fee.rate : base },
  ]);
}
