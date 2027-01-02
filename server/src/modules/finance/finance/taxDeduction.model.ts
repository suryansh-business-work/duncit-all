import { Schema, model } from 'mongoose';
import type { PaymentReleaseKind } from './paymentRelease.model';

/**
 * Income-tax TDS on e-commerce participants (1961 Act s.194-O; Income-tax Act
 * 2025 s.393(1), Table Sl. No. 8(v)) and GST TCS (CGST Act s.52): what Finance
 * sets, and what is recorded on each payout they touch.
 *
 * Both switches are OFF until Finance turns them on with its CA's confirmation.
 * While they are off no payout is read, changed or recorded any differently.
 */

/** The payouts that can be a participant's own sale. A club admin's cut is Duncit paying commission, never one. */
export const TAX_PAYOUT_KINDS = ['HOST_PAYMENT', 'VENUE_BILLING', 'ECOMM_PAYMENT'] as const satisfies readonly PaymentReleaseKind[];
export type TaxPayoutKind = (typeof TAX_PAYOUT_KINDS)[number];

/** What a host is treated as having sold: their own share of a pod, or all its ticket sales. */
export const TAX_HOST_BASES = ['HOST_SHARE', 'TICKET_SALES'] as const;
export type TaxHostBase = (typeof TAX_HOST_BASES)[number];

export interface ITaxDeductionSettings {
  tds_enabled: boolean;
  tds_rate_pct: number;
  /** The rate on a payee with no PAN on file. */
  tds_no_pan_rate_pct: number;
  /** An individual or HUF with a PAN has no TDS while the year's sales stay at or under this. */
  tds_threshold: number;
  /** Once the threshold is crossed, also take TDS on the year's earlier sales that were under it. */
  tds_catch_up: boolean;
  tds_payout_kinds: TaxPayoutKind[];
  tcs_enabled: boolean;
  tcs_rate_pct: number;
  tcs_payout_kinds: TaxPayoutKind[];
  host_base: TaxHostBase;
  /** Who confirmed these rules, and when. Required to turn either switch on. */
  ca_confirmation: string;
}

export const TAX_DEDUCTION_DEFAULTS: Readonly<ITaxDeductionSettings> = {
  tds_enabled: false,
  tds_rate_pct: 0.1,
  tds_no_pan_rate_pct: 5,
  tds_threshold: 500_000,
  tds_catch_up: true,
  tds_payout_kinds: [...TAX_PAYOUT_KINDS],
  tcs_enabled: false,
  tcs_rate_pct: 0.5,
  tcs_payout_kinds: [...TAX_PAYOUT_KINDS],
  host_base: 'HOST_SHARE',
  ca_confirmation: '',
};

const kindList = (kinds: readonly TaxPayoutKind[]) => ({
  type: [{ type: String, enum: TAX_PAYOUT_KINDS }],
  default: () => [...kinds],
});

export const taxDeductionSettingsSchema = new Schema<ITaxDeductionSettings>(
  {
    tds_enabled: { type: Boolean, default: TAX_DEDUCTION_DEFAULTS.tds_enabled },
    tds_rate_pct: { type: Number, default: TAX_DEDUCTION_DEFAULTS.tds_rate_pct, min: 0, max: 5 },
    tds_no_pan_rate_pct: { type: Number, default: TAX_DEDUCTION_DEFAULTS.tds_no_pan_rate_pct, min: 0, max: 20 },
    tds_threshold: { type: Number, default: TAX_DEDUCTION_DEFAULTS.tds_threshold, min: 0 },
    tds_catch_up: { type: Boolean, default: TAX_DEDUCTION_DEFAULTS.tds_catch_up },
    tds_payout_kinds: kindList(TAX_DEDUCTION_DEFAULTS.tds_payout_kinds),
    tcs_enabled: { type: Boolean, default: TAX_DEDUCTION_DEFAULTS.tcs_enabled },
    tcs_rate_pct: { type: Number, default: TAX_DEDUCTION_DEFAULTS.tcs_rate_pct, min: 0, max: 2 },
    tcs_payout_kinds: kindList(TAX_DEDUCTION_DEFAULTS.tcs_payout_kinds),
    host_base: { type: String, enum: TAX_HOST_BASES, default: TAX_DEDUCTION_DEFAULTS.host_base },
    ca_confirmation: { type: String, default: '', trim: true, maxlength: 300 },
  },
  { _id: false }
);

/** The saved settings, with everything a document written before them is missing. */
export function taxDeductionSettingsOf(doc: { tax_deductions?: Partial<ITaxDeductionSettings> | null }): ITaxDeductionSettings {
  const saved = doc.tax_deductions;
  const read = <K extends keyof ITaxDeductionSettings>(key: K): ITaxDeductionSettings[K] =>
    saved?.[key] ?? TAX_DEDUCTION_DEFAULTS[key];
  return {
    tds_enabled: saved?.tds_enabled === true,
    tds_rate_pct: read('tds_rate_pct'),
    tds_no_pan_rate_pct: read('tds_no_pan_rate_pct'),
    tds_threshold: read('tds_threshold'),
    tds_catch_up: read('tds_catch_up'),
    tds_payout_kinds: [...read('tds_payout_kinds')],
    tcs_enabled: saved?.tcs_enabled === true,
    tcs_rate_pct: read('tcs_rate_pct'),
    tcs_payout_kinds: [...read('tcs_payout_kinds')],
    host_base: read('host_base'),
    ca_confirmation: read('ca_confirmation'),
  };
}

export const TDS_STATUSES = ['DEDUCTED', 'BELOW_THRESHOLD', 'NOT_APPLICABLE'] as const;
export type TdsStatus = (typeof TDS_STATUSES)[number];
export const TCS_STATUSES = ['COLLECTED', 'PAYEE_NOT_REGISTERED', 'COMPOSITION', 'NOT_APPLICABLE'] as const;
export type TcsStatus = (typeof TCS_STATUSES)[number];
export const PAN_SOURCES = ['', 'VERIFICATION', 'VENUE', 'BRAND', 'GSTIN'] as const;
export type PanSource = (typeof PAN_SOURCES)[number];

/** What was withheld from one payout and why, frozen when it was approved. */
export interface IReleaseTax {
  payee_pan: string;
  pan_source: PanSource;
  payee_gstin: string;
  /** The payee's sale before Duncit's commission. */
  gross_amount: number;
  /** The payee's own GST inside gross_amount. */
  gst_excluded_amount: number;
  /** gross_amount less that GST: what both taxes are worked on. */
  taxable_amount: number;
  tds_status: TdsStatus;
  tds_rate_pct: number;
  /** What this payout made payable, and what was actually taken from it (an earlier shortfall included). */
  tds_due_amount: number;
  tds_amount: number;
  tcs_status: TcsStatus;
  tcs_rate_pct: number;
  tcs_due_amount: number;
  tcs_amount: number;
  total_amount: number;
}

const money = { type: Number, default: 0, min: 0 };

export const releaseTaxSchema = new Schema<IReleaseTax>(
  {
    payee_pan: { type: String, default: '' },
    pan_source: { type: String, enum: PAN_SOURCES, default: '' },
    payee_gstin: { type: String, default: '' },
    gross_amount: money,
    gst_excluded_amount: money,
    taxable_amount: money,
    tds_status: { type: String, enum: TDS_STATUSES, required: true },
    tds_rate_pct: money,
    tds_due_amount: money,
    tds_amount: money,
    tcs_status: { type: String, enum: TCS_STATUSES, required: true },
    tcs_rate_pct: money,
    tcs_due_amount: money,
    tcs_amount: money,
    total_amount: money,
  },
  { _id: false }
);

/**
 * One row per payee, written first by every approval that withholds tax, so that
 * two approvals for the same payee at once cannot both read the same year-to-date.
 */
const taxLockSchema = new Schema<{ owner_user_id: string; seq: number }>({
  owner_user_id: { type: String, required: true, unique: true },
  seq: { type: Number, default: 0 },
});

export const TaxWithholdingLockModel = model('TaxWithholdingLock', taxLockSchema);
