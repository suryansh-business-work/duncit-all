import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import { logs } from '@observability/log';
import { ClubModel } from '@modules/clubs/club/club.model';
import { CategoryModel } from '@modules/pods/category/category.model';
import { VENUE_FOOD_GST_PCT_MAX } from '@modules/venues/venue/venue.constants';
import { FinanceSettingsModel, getFinanceSettings, type IFinanceSettings } from './finance.model';
import { assertBusinessGstin, effectiveGstPct, GST_PCT_MAX, isGstRegistered, normalizeGstin } from './gstRegistration';
import {
  GST_APPLIED_TYPES,
  GST_TYPE_KEYS,
  TAN_PATTERN,
  type GstTypeKey,
  type IGstCategoryRate,
  type IGstSpecifiedPremises,
} from './gstDefaults';
import { gstSetupOf, podBookingGstPct, specifiedPremisesOf } from './gstRates';
import { isPodShopOpen } from './podShopOrdering';

/**
 * Finance › GST & tax: Duncit's tax identity (legal name, GSTIN, TAN, address,
 * every one optional) and the GST rate of each kind of payment. Read and written
 * by Finance only; every change is logged with who made it and from what.
 *
 * HSN/SAC shapes restate @duncit/regex `HSN_CODE` and `SAC_CODE`, because
 * server/src imports no @duncit/* package.
 */
const HSN_PATTERN = /^\d{4,8}$/;
const SAC_PATTERN = /^99\d{4}$/;
const MAX_ROWS = 200;
const MAX_SLABS = 20;
/** Rupees per room per day: a sanity bound, not a tax rule. */
const MAX_TARIFF_THRESHOLD = 10_000_000;

export interface GstTypeRateInput {
  type: string;
  enabled: boolean;
  rate: number;
}

export interface GstCategoryRateInput {
  category_id?: string | null;
  label: string;
  code?: string | null;
  rate: number;
}

/** Only what is sent changes; null is the same as left out. */
export interface GstSetupInput {
  legal_name?: string | null;
  gstin?: string | null;
  tan?: string | null;
  address?: string | null;
  types?: GstTypeRateInput[] | null;
  event_rates?: GstCategoryRateInput[] | null;
  shop_rates?: GstCategoryRateInput[] | null;
  valid_slabs?: number[] | null;
  /** Hold the pod shop as view only until GSTIN and TAN are on file (finance/podShopOrdering). */
  shop_needs_tax_ids?: boolean | null;
  specified_premises?: IGstSpecifiedPremises | null;
  /** The SAC on Duncit's commission invoices; empty to clear it. */
  commission_sac?: string | null;
  /** Take the commission's GST from the seller's payout as well, instead of reading it inside the commission. */
  commission_gst_on_top?: boolean | null;
}

const bad = (message: string, field: string): never => {
  throw new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT', field } });
};

function text(value: string, field: string, max: number): string {
  const trimmed = value.trim();
  if (trimmed.length > max) bad(`${field} must be at most ${max} characters`, field);
  return trimmed;
}

function tanOf(value: string): string {
  const tan = value.trim().toUpperCase();
  if (tan && !TAN_PATTERN.test(tan)) bad('Enter a valid 10-character TAN', 'tan');
  return tan;
}

function percent(value: unknown, field: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > GST_PCT_MAX) {
    bad(`GST must be a percent from 0 to ${GST_PCT_MAX}`, field);
  }
  return value as number;
}

/** A venue food bill carries a whole percent up to the food maximum. */
function typeRate(key: GstTypeKey, value: unknown): number {
  const rate = percent(value, key);
  if (key === 'restaurant_order' && (!Number.isInteger(rate) || rate > VENUE_FOOD_GST_PCT_MAX)) {
    bad(`Restaurant GST must be a whole number from 0 to ${VENUE_FOOD_GST_PCT_MAX}`, key);
  }
  return rate;
}

/** Each sent type as its own dotted paths, so the others are left as they are. */
function typeSet(rows: readonly GstTypeRateInput[]): Record<string, unknown> {
  const set: Record<string, unknown> = {};
  for (const row of rows) {
    const key = GST_TYPE_KEYS.find((k) => k === row.type.toLowerCase()) ?? bad('Unknown payment type', 'types');
    set[`gst_setup.types.${key}`] = { enabled: row.enabled === true, rate: typeRate(key, row.rate) };
  }
  return set;
}

function assertUnique(values: readonly string[], message: string, field: string): void {
  if (new Set(values).size !== values.length) bad(message, field);
}

/** The label and rate every category row has. */
function categoryRow(row: GstCategoryRateInput, field: string): IGstCategoryRate {
  const label = text(row.label, field, 80);
  if (!label) bad('Name every category', field);
  return {
    category_id: String(row.category_id ?? '').trim(),
    label,
    code: String(row.code ?? '').trim(),
    rate: percent(row.rate, field),
  };
}

function assertRowCount(rows: readonly unknown[], field: string): void {
  if (rows.length > MAX_ROWS) bad(`At most ${MAX_ROWS} categories`, field);
}

/** Event rows name a real category once, with an optional SAC. */
async function eventRows(input: readonly GstCategoryRateInput[]): Promise<IGstCategoryRate[]> {
  assertRowCount(input, 'event_rates');
  const rows = input.map((row) => categoryRow(row, 'event_rates'));
  const ids = rows.map((r) => r.category_id);
  if (!ids.every((id) => Types.ObjectId.isValid(id))) bad('Choose an event category for every row', 'event_rates');
  assertUnique(ids, 'Each event category can have one rate', 'event_rates');
  if (rows.some((r) => r.code && !SAC_PATTERN.test(r.code))) bad('A SAC is 6 digits starting 99', 'event_rates');
  const found = await CategoryModel.countDocuments({ _id: { $in: ids } });
  if (found !== ids.length) bad('That event category no longer exists', 'event_rates');
  return rows;
}

/** Shop rows are matched to a product by HSN, so each needs its own. */
function shopRows(input: readonly GstCategoryRateInput[]): IGstCategoryRate[] {
  assertRowCount(input, 'shop_rates');
  const rows = input.map((row) => ({ ...categoryRow(row, 'shop_rates'), category_id: '' }));
  if (!rows.every((r) => HSN_PATTERN.test(r.code))) bad('Enter an HSN code of 4 to 8 digits for every row', 'shop_rates');
  assertUnique(
    rows.map((r) => r.code),
    'Each HSN code can have one rate',
    'shop_rates'
  );
  return rows;
}

function slabsOf(input: readonly number[]): number[] {
  if (input.length === 0 || input.length > MAX_SLABS) bad(`Enter 1 to ${MAX_SLABS} GST slabs`, 'valid_slabs');
  return [...new Set(input.map((slab) => percent(slab, 'valid_slabs')))].sort((a, b) => a - b);
}

/** The room rate that makes a hotel "specified premises", and what its restaurant is billed at. */
function specifiedPremisesSet(input: IGstSpecifiedPremises): IGstSpecifiedPremises {
  const { tariff_threshold: threshold, restaurant_rate: rate } = input;
  if (!Number.isFinite(threshold) || threshold <= 0 || threshold > MAX_TARIFF_THRESHOLD) {
    bad(`Enter a room rate from 1 to ${MAX_TARIFF_THRESHOLD}`, 'specified_premises');
  }
  // A food bill carries a whole percent, the same bound as the restaurant type.
  return { tariff_threshold: threshold, restaurant_rate: typeRate('restaurant_order', rate) };
}

/** The commission SAC: 6 digits starting 99, or empty. */
function commissionSacOf(value: string): string {
  const sac = value.trim();
  if (sac && !SAC_PATTERN.test(sac)) bad('A SAC is 6 digits starting 99', 'commission_sac');
  return sac;
}

/** The `$set` for the tax identity fields that were sent. */
function identitySet(input: GstSetupInput, current: IFinanceSettings): Record<string, unknown> {
  const set: Record<string, unknown> = {};
  if (typeof input.legal_name === 'string') set.business_legal_name = text(input.legal_name, 'legal_name', 200);
  if (typeof input.address === 'string') set.business_address = text(input.address, 'address', 500);
  if (typeof input.tan === 'string') set.business_tan = tanOf(input.tan);
  if (typeof input.gstin === 'string') set.business_gstin = assertBusinessGstin(input.gstin, current);
  return set;
}

export function gstSetupPublic(doc: IFinanceSettings) {
  const setup = gstSetupOf(doc);
  return {
    legal_name: doc.business_legal_name ?? '',
    gstin: normalizeGstin(doc.business_gstin),
    tan: doc.business_tan ?? '',
    address: doc.business_address ?? '',
    registered: isGstRegistered(doc),
    types: GST_TYPE_KEYS.map((key) => ({
      type: key.toUpperCase(),
      ...setup.types[key],
      applied: GST_APPLIED_TYPES.has(key),
    })),
    event_rates: setup.event_rates,
    shop_rates: setup.shop_rates,
    valid_slabs: setup.valid_slabs,
    specified_premises: specifiedPremisesOf(doc),
    commission_sac: doc.gst_setup?.commission_sac || '',
    commission_gst_on_top: setup.commission_gst_on_top === true,
    shop_needs_tax_ids: doc.pod_shop_needs_tax_ids === true,
    shop_open: isPodShopOpen(doc),
    updated_at: doc.updated_at.toISOString(),
  };
}

export async function getGstSetup() {
  return gstSetupPublic(await getFinanceSettings());
}

export async function updateGstSetup(input: GstSetupInput, actorId: string | null) {
  const current = await getFinanceSettings();
  const before = gstSetupPublic(current);
  const set: Record<string, unknown> = {
    ...identitySet(input, current),
    ...typeSet(input.types ?? []),
  };
  if (input.event_rates) set['gst_setup.event_rates'] = await eventRows(input.event_rates);
  if (input.shop_rates) set['gst_setup.shop_rates'] = shopRows(input.shop_rates);
  if (input.valid_slabs) set['gst_setup.valid_slabs'] = slabsOf(input.valid_slabs);
  if (typeof input.shop_needs_tax_ids === 'boolean') set.pod_shop_needs_tax_ids = input.shop_needs_tax_ids;
  if (input.specified_premises) set['gst_setup.specified_premises'] = specifiedPremisesSet(input.specified_premises);
  if (typeof input.commission_sac === 'string') set['gst_setup.commission_sac'] = commissionSacOf(input.commission_sac);
  if (typeof input.commission_gst_on_top === 'boolean') set['gst_setup.commission_gst_on_top'] = input.commission_gst_on_top;
  await FinanceSettingsModel.updateOne({ singleton_key: 'finance' }, { $set: set });
  const after = await getGstSetup();
  const { updated_at: _before, ...was } = before;
  const { updated_at: _after, ...now } = after;
  logs.server.info('finance-settings', 'gstSetup', { actorId, before: was, after: now });
  return after;
}

/**
 * The rate a pod's booking is billed at. The pod's club is read only when the
 * booking type is on and some category has its own rate.
 */
export async function podGstPct(pod: { club_id?: unknown }): Promise<number> {
  const doc = await getFinanceSettings();
  const setup = gstSetupOf(doc);
  if (!setup.types.pod_booking.enabled) return effectiveGstPct(doc);
  const club =
    setup.event_rates.length > 0 && pod.club_id
      ? await ClubModel.findById(pod.club_id).select('category_id super_category_id').lean()
      : null;
  const categoryIds = [club?.category_id, club?.super_category_id].filter(Boolean).map(String);
  return podBookingGstPct(doc, categoryIds);
}
