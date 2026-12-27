import { GraphQLError } from 'graphql';
import { VENUE_GSTIN_PATTERN } from '@modules/venues/venue/venue.constants';
import { logs } from '@observability/log';
import { FinanceSettingsModel, getFinanceSettings, type IFinanceSettings } from './finance.model';

/**
 * Whether Duncit is GST-registered, and the one rule every bill follows from it.
 *
 * A business that is not registered may not charge GST at all (CGST Act s.76),
 * so while registration is off every quote, checkout and settlement uses 0% and
 * the invoice is a plain invoice. Turning it on needs a valid GSTIN, which the
 * tax invoices then print. The configured rate (`gst_pct`) is kept while off, so
 * switching back on restores it. Each payment freezes the rate it was charged
 * at, so a change only affects new bookings.
 *
 * GSTIN is checked with the @duncit/regex GSTIN pattern, restated server-side
 * as VENUE_GSTIN_PATTERN because server/src imports no @duncit/* package.
 */

/** The highest GST percent Finance may set: the same bound updateFinanceSettings enforces. */
export const GST_PCT_MAX = 50;

export interface GstRegistration {
  registered: boolean;
  gstin: string;
  /** The configured GST percent, kept while registration is off. */
  gst_pct: number;
  /** What bills are charged at now: `gst_pct` when registered, else 0. */
  effective_gst_pct: number;
  /** GST is being charged but no valid GSTIN is on file: what the warning shows. */
  collecting_without_gstin: boolean;
  updated_at: string;
}

type GstSource = Pick<IFinanceSettings, 'gst_registered' | 'gst_pct' | 'business_gstin'>;

const bad = (message: string): never => {
  throw new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } });
};

/** A GSTIN as stored: trimmed and upper-cased. */
export const normalizeGstin = (raw: unknown): string => (typeof raw === 'string' ? raw.trim().toUpperCase() : '');

export const isValidGstin = (gstin: string): boolean => VENUE_GSTIN_PATTERN.test(gstin);

/**
 * The switch, or — on a settings document saved before it existed — whether it
 * already behaves as registered: it charges GST or holds a valid GSTIN. Either
 * way no bill changes on deploy: a document charging 0% with no GSTIN reads off,
 * and off charges 0%.
 */
export const isGstRegistered = (doc: GstSource): boolean =>
  typeof doc.gst_registered === 'boolean'
    ? doc.gst_registered
    : (Number(doc.gst_pct) || 0) > 0 || isValidGstin(normalizeGstin(doc.business_gstin));

/** The GST percent bills are charged at right now. */
export const effectiveGstPct = (doc: GstSource): number =>
  isGstRegistered(doc) ? Math.max(0, Number(doc.gst_pct) || 0) : 0;

/**
 * The GST percent a seller may charge: theirs to collect only under their own
 * valid GSTIN (CGST Act s.32), so 0 without one.
 */
export const sellerGstPct = (pct: unknown, gstin: unknown): number =>
  isValidGstin(normalizeGstin(gstin)) ? Math.max(0, Number(pct) || 0) : 0;

/**
 * The same rule for what a VENUE sells (its slot price, its food): that tax is
 * the venue's own, so it follows the venue's GSTIN and not Duncit's registration.
 */
export const venueGstPct = sellerGstPct;

export function gstRegistrationOf(doc: GstSource & Pick<IFinanceSettings, 'updated_at'>): GstRegistration {
  const gstin = normalizeGstin(doc.business_gstin);
  const effective = effectiveGstPct(doc);
  return {
    registered: isGstRegistered(doc),
    gstin,
    gst_pct: Math.max(0, Number(doc.gst_pct) || 0),
    effective_gst_pct: effective,
    collecting_without_gstin: effective > 0 && !isValidGstin(gstin),
    updated_at: doc.updated_at.toISOString(),
  };
}

export async function getGstRegistration(): Promise<GstRegistration> {
  return gstRegistrationOf(await getFinanceSettings());
}

/**
 * Checks a GSTIN about to be saved through the general settings form: blank or
 * valid, and never blank while GST registration is on (the invoices print it).
 */
export function assertBusinessGstin(raw: unknown, current: Pick<IFinanceSettings, 'gst_registered'>): string {
  const gstin = normalizeGstin(raw);
  if (gstin && !isValidGstin(gstin)) bad('Enter a valid 15-character GSTIN');
  // Only an explicit switch blocks it: a legacy document charging GST with no
  // GSTIN has nothing valid to lose, and the warning already flags it.
  if (!gstin && current.gst_registered === true) bad('Turn off GST registration before removing the GSTIN');
  return gstin;
}

function gstPctOf(raw: unknown, fallback: number): number {
  if (raw === undefined || raw === null) return fallback;
  const pct = Number(raw);
  if (typeof raw !== 'number' || !Number.isFinite(pct) || pct < 0 || pct > GST_PCT_MAX) {
    bad(`GST must be a percent from 0 to ${GST_PCT_MAX}`);
  }
  return pct;
}

/**
 * Switch GST registration on (with its GSTIN and rate) or off. Turning it on
 * without a valid GSTIN is refused; turning it off keeps the stored GSTIN and
 * rate for later. Logged with who changed it from what: it decides the tax on
 * every new bill.
 */
export async function updateGstRegistration(
  input: { registered: unknown; gstin?: unknown; gst_pct?: unknown },
  actorId: string | null
): Promise<GstRegistration> {
  if (typeof input.registered !== 'boolean') bad('Choose whether Duncit is GST-registered');
  const before = await getGstRegistration();
  const gstin = input.gstin === undefined || input.gstin === null ? before.gstin : normalizeGstin(input.gstin);
  if (input.registered === true && !isValidGstin(gstin)) bad('Enter a valid 15-character GSTIN to turn on GST');
  if (gstin && !isValidGstin(gstin)) bad('Enter a valid 15-character GSTIN');
  const gstPct = gstPctOf(input.gst_pct, before.gst_pct);
  await FinanceSettingsModel.updateOne(
    { singleton_key: 'finance' },
    { $set: { gst_registered: input.registered, business_gstin: gstin, gst_pct: gstPct } },
    { upsert: true }
  );
  const after = await getGstRegistration();
  logs.server.info('finance-settings', 'gstRegistration', {
    actorId,
    before: { registered: before.registered, gstin: before.gstin, gst_pct: before.gst_pct },
    after: { registered: after.registered, gstin: after.gstin, gst_pct: after.gst_pct },
  });
  return after;
}
