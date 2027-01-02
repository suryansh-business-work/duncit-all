import { z } from 'zod';

import type { Translate } from './translate';

/**
 * Finance › GST & tax › TDS & TCS. The bounds are the server's
 * (`taxDeduction.settings.ts`), which checks every rule again. Figures arrive
 * from text fields, so each is read as a number here.
 */
export const TDS_RATE_MAX = 5;
export const TDS_NO_PAN_RATE_MAX = 20;
export const TCS_RATE_MAX = 2;
export const TDS_THRESHOLD_MAX = 1_000_000_000;
export const TAX_CONFIRMATION_MIN = 10;
export const TAX_CONFIRMATION_MAX = 300;

export const TAX_PAYOUT_KIND_OPTIONS = ['HOST_PAYMENT', 'VENUE_BILLING', 'ECOMM_PAYMENT'] as const;
export const TAX_HOST_BASE_OPTIONS = ['HOST_SHARE', 'TICKET_SALES'] as const;

/** An empty box is refused rather than read as 0. */
const figure = (max: number, message: string) =>
  z
    .union([z.string(), z.number()])
    .transform((value) => String(value).trim())
    .refine((value) => value !== '' && Number(value) >= 0 && Number(value) <= max, message)
    .transform(Number);

export function makeTaxDeductionSchema(t: Translate) {
  const range = (max: number) => t('finance.taxDeductions.validation.range', { vars: { max } });
  const kinds = z.array(z.enum(TAX_PAYOUT_KIND_OPTIONS));
  return z
    .object({
      tds_enabled: z.boolean(),
      tds_rate_pct: figure(TDS_RATE_MAX, range(TDS_RATE_MAX)),
      tds_no_pan_rate_pct: figure(TDS_NO_PAN_RATE_MAX, range(TDS_NO_PAN_RATE_MAX)),
      tds_threshold: figure(TDS_THRESHOLD_MAX, range(TDS_THRESHOLD_MAX)),
      tds_catch_up: z.boolean(),
      tds_payout_kinds: kinds,
      tcs_enabled: z.boolean(),
      tcs_rate_pct: figure(TCS_RATE_MAX, range(TCS_RATE_MAX)),
      tcs_payout_kinds: kinds,
      host_base: z.enum(TAX_HOST_BASE_OPTIONS),
      ca_confirmation: z
        .string()
        .trim()
        .max(TAX_CONFIRMATION_MAX, t('finance.taxDeductions.validation.tooLong', { vars: { max: TAX_CONFIRMATION_MAX } })),
    })
    .superRefine((value, ctx) => {
      const refuse = (path: string, key: string) =>
        ctx.addIssue({ code: 'custom', path: [path], message: t(`finance.taxDeductions.validation.${key}`) });
      const on = value.tds_enabled || value.tcs_enabled;
      if (on && value.ca_confirmation.length < TAX_CONFIRMATION_MIN) refuse('ca_confirmation', 'confirmation');
      if (value.tds_enabled && value.tds_payout_kinds.length === 0) refuse('tds_payout_kinds', 'kinds');
      if (value.tcs_enabled && value.tcs_payout_kinds.length === 0) refuse('tcs_payout_kinds', 'kinds');
    });
}

export type TaxDeductionValues = z.input<ReturnType<typeof makeTaxDeductionSchema>>;
export type TaxDeductionOutput = z.output<ReturnType<typeof makeTaxDeductionSchema>>;

/** What the law set when this screen was written; another figure is accepted with a warning. */
const USUAL = { tdsRate: 0.1, noPanRate: 5, threshold: 500_000, tcsRate: 0.5 } as const;

const differs = (value: number | string, usual: number) => {
  const text = String(value).trim();
  return text !== '' && !Number.isNaN(Number(text)) && Number(text) !== usual;
};

export function tdsAdvice(rate: number | string, noPanRate: number | string, threshold: number | string): string[] {
  const advice: string[] = [];
  if (differs(rate, USUAL.tdsRate)) advice.push('finance.taxDeductions.warnings.tdsRate');
  if (differs(noPanRate, USUAL.noPanRate)) advice.push('finance.taxDeductions.warnings.noPanRate');
  if (differs(threshold, USUAL.threshold)) advice.push('finance.taxDeductions.warnings.threshold');
  return advice;
}

export const tcsAdvice = (rate: number | string): string[] =>
  differs(rate, USUAL.tcsRate) ? ['finance.taxDeductions.warnings.tcsRate'] : [];
