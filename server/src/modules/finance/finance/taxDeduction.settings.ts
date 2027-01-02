import { GraphQLError } from 'graphql';
import { logs } from '@observability/log';
import { FinanceSettingsModel, getFinanceSettings, type IFinanceSettings } from './finance.model';
import { TAN_PATTERN } from './gstDefaults';
import { isValidGstin, normalizeGstin } from './gstRegistration';
import {
  TAX_HOST_BASES,
  TAX_PAYOUT_KINDS,
  taxDeductionSettingsOf,
  type ITaxDeductionSettings,
  type TaxHostBase,
  type TaxPayoutKind,
} from './taxDeduction.model';

/**
 * Finance › GST & tax › TDS & TCS: the rates, thresholds and switches. Read by
 * Finance, written by a platform-wide Finance admin, and every change logged
 * with who made it and from what. A change applies to payouts approved after it.
 */
export type TaxDeductionSettingsInput = {
  [K in keyof ITaxDeductionSettings]?: ITaxDeductionSettings[K] | null;
};

/** The highest each figure may be set to; the form restates these. */
const TDS_RATE_MAX = 5;
const TDS_NO_PAN_RATE_MAX = 20;
const TCS_RATE_MAX = 2;
const THRESHOLD_MAX = 1_000_000_000;
const CONFIRMATION_MIN = 10;
const CONFIRMATION_MAX = 300;

const bad = (message: string, field: string): never => {
  throw new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT', field } });
};

function within(value: number, max: number, field: string): void {
  if (!Number.isFinite(value) || value < 0 || value > max) bad(`${field} must be from 0 to ${max}`, field);
}

function kindsOf(kinds: readonly string[], field: string): TaxPayoutKind[] {
  if (!kinds.every((kind) => (TAX_PAYOUT_KINDS as readonly string[]).includes(kind))) {
    bad('Only host, venue and seller payouts can carry TDS or TCS', field);
  }
  return TAX_PAYOUT_KINDS.filter((kind) => kinds.includes(kind));
}

/** Turning either tax on needs the CA's confirmation and the registration it is paid under. */
function assertCanSwitchOn(next: ITaxDeductionSettings, fs: IFinanceSettings): void {
  if (!next.tds_enabled && !next.tcs_enabled) return;
  if (next.ca_confirmation.length < CONFIRMATION_MIN) {
    bad('Record who confirmed these rules, and when, before switching a tax on', 'ca_confirmation');
  }
  if (next.tds_enabled) {
    if (!TAN_PATTERN.test(fs.business_tan ?? '')) bad('Add Duncit’s TAN before switching TDS on', 'tds_enabled');
    if (next.tds_payout_kinds.length === 0) bad('Choose at least one payout for TDS', 'tds_payout_kinds');
  }
  if (next.tcs_enabled) {
    if (!isValidGstin(normalizeGstin(fs.business_gstin))) bad('Add Duncit’s GSTIN before switching TCS on', 'tcs_enabled');
    if (next.tcs_payout_kinds.length === 0) bad('Choose at least one payout for TCS', 'tcs_payout_kinds');
  }
}

function merged(current: ITaxDeductionSettings, input: TaxDeductionSettingsInput): ITaxDeductionSettings {
  const sent = Object.fromEntries(Object.entries(input).filter(([, value]) => value !== null && value !== undefined));
  const next = { ...current, ...(sent as Partial<ITaxDeductionSettings>) };
  within(next.tds_rate_pct, TDS_RATE_MAX, 'tds_rate_pct');
  within(next.tds_no_pan_rate_pct, TDS_NO_PAN_RATE_MAX, 'tds_no_pan_rate_pct');
  within(next.tds_threshold, THRESHOLD_MAX, 'tds_threshold');
  within(next.tcs_rate_pct, TCS_RATE_MAX, 'tcs_rate_pct');
  if (!TAX_HOST_BASES.includes(next.host_base as TaxHostBase)) bad('Choose what a host is taxed on', 'host_base');
  const ca_confirmation = next.ca_confirmation.trim();
  if (ca_confirmation.length > CONFIRMATION_MAX) {
    bad(`The confirmation note must be at most ${CONFIRMATION_MAX} characters`, 'ca_confirmation');
  }
  return {
    ...next,
    ca_confirmation,
    tds_payout_kinds: kindsOf(next.tds_payout_kinds, 'tds_payout_kinds'),
    tcs_payout_kinds: kindsOf(next.tcs_payout_kinds, 'tcs_payout_kinds'),
  };
}

function publicOf(fs: IFinanceSettings) {
  return {
    ...taxDeductionSettingsOf(fs),
    has_tan: TAN_PATTERN.test(fs.business_tan ?? ''),
    has_gstin: isValidGstin(normalizeGstin(fs.business_gstin)),
  };
}

export async function getTaxDeductionSettings() {
  return publicOf(await getFinanceSettings());
}

export async function updateTaxDeductionSettings(input: TaxDeductionSettingsInput, actorId: string | null) {
  const fs = await getFinanceSettings();
  const before = taxDeductionSettingsOf(fs);
  const next = merged(before, input);
  assertCanSwitchOn(next, fs);
  await FinanceSettingsModel.updateOne(
    { singleton_key: 'finance' },
    { $set: { tax_deductions: next } },
    { runValidators: true }
  );
  logs.server.info('finance-settings', 'taxDeductions', { actorId, before, after: next });
  return getTaxDeductionSettings();
}
