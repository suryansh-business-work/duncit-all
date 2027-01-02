import { fromZonedTime, formatInTimeZone } from 'date-fns-tz';
import { toPaise } from '@utils/money';
import type { IPaymentRelease } from './paymentRelease.model';
import type { ITaxDeductionSettings, TaxHostBase, TcsStatus, TdsStatus } from './taxDeduction.model';

/** The arithmetic of TDS and TCS. Pure; every amount in integer paise. */

/** Indian tax months and years run on Indian time, whatever zone the screens show. */
const TAX_ZONE = 'Asia/Kolkata';

/** `pct` percent of `paise`, half-up to the paisa. The rate is read to three decimals, so 0.1% is exact. */
export const pctOfPaise = (paise: number, pct: number): number => Math.round((paise * Math.round(pct * 1000)) / 100_000);

/** The fourth letter of a PAN names the holder: P an individual, H a Hindu undivided family. */
export const isIndividualOrHuf = (pan: string): boolean => pan.charAt(3) === 'P' || pan.charAt(3) === 'H';

export interface TdsInput {
  taxablePaise: number;
  pan: string;
  /** Every sale already paid to this payee this financial year. */
  priorPaise: number;
  /** Of those, the sales recorded as under the threshold, which had no TDS. */
  deferredPaise: number;
  /** TDS has already been taken from this payee this year. */
  hasDeducted: boolean;
}

export interface TaxDue<Status> {
  status: Status;
  ratePct: number;
  duePaise: number;
}

type TdsRules = Pick<ITaxDeductionSettings, 'tds_rate_pct' | 'tds_no_pan_rate_pct' | 'tds_threshold' | 'tds_catch_up'>;

export function tdsDue(rules: TdsRules, input: TdsInput): TaxDue<TdsStatus> {
  // No PAN: the higher rate from the first rupee, and no threshold.
  if (!input.pan) {
    const ratePct = rules.tds_no_pan_rate_pct;
    return { status: 'DEDUCTED', ratePct, duePaise: pctOfPaise(input.taxablePaise, ratePct) };
  }
  const ratePct = rules.tds_rate_pct;
  const individual = isIndividualOrHuf(input.pan);
  if (individual && input.priorPaise + input.taxablePaise <= toPaise(rules.tds_threshold)) {
    return { status: 'BELOW_THRESHOLD', ratePct, duePaise: 0 };
  }
  // The first payout over the threshold also carries the earlier ones, once.
  const catchUp = individual && rules.tds_catch_up && !input.hasDeducted ? input.deferredPaise : 0;
  return { status: 'DEDUCTED', ratePct, duePaise: pctOfPaise(input.taxablePaise, ratePct) + pctOfPaise(catchUp, ratePct) };
}

export interface TcsInput {
  taxablePaise: number;
  gstin: string;
  composition: boolean;
}

export function tcsDue(ratePct: number, input: TcsInput): TaxDue<TcsStatus> {
  const none = (status: TcsStatus) => ({ status, ratePct: 0, duePaise: 0 });
  if (!input.gstin) return none('PAYEE_NOT_REGISTERED');
  if (input.composition) return none('COMPOSITION');
  return { status: 'COLLECTED', ratePct, duePaise: pctOfPaise(input.taxablePaise, ratePct) };
}

type SaleSource = Pick<IPaymentRelease, 'kind' | 'amount_requested' | 'approved_amount' | 'breakdown' | 'sale_gross_amount'>;

/** What the payee sold, before Duncit's commission, as the payout recorded it. */
function recordedGrossPaise(release: SaleSource, hostBase: TaxHostBase): number {
  if (release.kind === 'ECOMM_PAYMENT') return toPaise(release.sale_gross_amount || release.amount_requested);
  const b = release.breakdown;
  if (release.kind === 'HOST_PAYMENT' && hostBase === 'TICKET_SALES' && b) {
    return b.version >= 2 ? toPaise(b.net_amount) : toPaise(b.collected_total) - toPaise(b.gst_amount);
  }
  if (!b || b.version < 2) return toPaise(release.amount_requested);
  // A commission carved out of the venue's price is still part of what the venue sold.
  const commission = release.kind === 'VENUE_BILLING' && b.venue_commission_inclusive ? toPaise(b.commission_amount) : 0;
  return toPaise(b.share_amount) + commission;
}

/** The sale behind what Finance approved: a part approval approves that part of the sale. */
export function approvedGrossPaise(release: SaleSource, hostBase: TaxHostBase): number {
  const requested = toPaise(release.amount_requested);
  if (requested <= 0) return 0;
  const approved = toPaise(release.approved_amount ?? release.amount_requested);
  return Math.max(0, Math.round((recordedGrossPaise(release, hostBase) * approved) / requested));
}

/** The GST at `gstPct` already inside a GST-inclusive amount. */
export const gstInsidePaise = (paise: number, gstPct: number): number => Math.round((paise * gstPct) / (100 + gstPct));

const midnight = (day: string) => fromZonedTime(`${day}T00:00:00`, TAX_ZONE);

/** The April-to-March year `at` falls in, as dates and as "2026-27". */
export function financialYearOf(at: Date): { from: Date; to: Date; label: string } {
  const [year, month] = formatInTimeZone(at, TAX_ZONE, 'yyyy-MM').split('-').map(Number);
  const start = month >= 4 ? year : year - 1;
  return {
    from: midnight(`${start}-04-01`),
    to: midnight(`${start + 1}-04-01`),
    label: `${start}-${String(start + 1).slice(-2)}`,
  };
}

const MONTH = /^(\d{4})-(0[1-9]|1[0-2])$/;

/** The calendar month "2026-07" as dates; null for anything else. */
export function monthRange(month: string): { from: Date; to: Date } | null {
  const match = MONTH.exec(month);
  if (!match) return null;
  const year = Number(match[1]);
  const index = Number(match[2]);
  const next = index === 12 ? `${year + 1}-01` : `${year}-${String(index + 1).padStart(2, '0')}`;
  return { from: midnight(`${month}-01`), to: midnight(`${next}-01`) };
}
