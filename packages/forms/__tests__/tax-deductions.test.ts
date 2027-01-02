import { describe, expect, it } from 'vitest';
import { makeTaxDeductionSchema, tcsAdvice, tdsAdvice, type TaxDeductionValues } from '../src/schemas/tax-deductions';

const schema = makeTaxDeductionSchema((key) => key);

const values: TaxDeductionValues = {
  tds_enabled: false,
  tds_rate_pct: '0.1',
  tds_no_pan_rate_pct: '5',
  tds_threshold: '500000',
  tds_catch_up: true,
  tds_payout_kinds: ['HOST_PAYMENT'],
  tcs_enabled: false,
  tcs_rate_pct: '0.5',
  tcs_payout_kinds: ['HOST_PAYMENT'],
  host_base: 'HOST_SHARE',
  ca_confirmation: '',
};

const refused = (over: Partial<TaxDeductionValues>) => {
  const result = schema.safeParse({ ...values, ...over });
  return result.success ? [] : result.error.issues.map((issue) => `${issue.path.join('.')}:${issue.message}`);
};

describe('tax deduction schema', () => {
  it('reads the figures as numbers and needs no confirmation while both are off', () => {
    expect(schema.parse(values)).toMatchObject({ tds_rate_pct: 0.1, tds_threshold: 500_000, tcs_rate_pct: 0.5 });
  });

  it('accepts each figure at its bounds and refuses one past them, or empty', () => {
    expect(refused({ tds_rate_pct: '0', tds_no_pan_rate_pct: '20', tcs_rate_pct: '2' })).toEqual([]);
    for (const [field, value] of [
      ['tds_rate_pct', '5.01'],
      ['tds_no_pan_rate_pct', '20.5'],
      ['tds_threshold', '-1'],
      ['tcs_rate_pct', ''],
    ] as const) {
      expect(refused({ [field]: value })).toEqual([`${field}:finance.taxDeductions.validation.range`]);
    }
    expect(refused({ ca_confirmation: 'x'.repeat(301) })).toEqual(['ca_confirmation:finance.taxDeductions.validation.tooLong']);
  });

  it('needs a confirmation and a payout to switch either tax on', () => {
    expect(refused({ tds_enabled: true, tds_payout_kinds: [] })).toEqual([
      'ca_confirmation:finance.taxDeductions.validation.confirmation',
      'tds_payout_kinds:finance.taxDeductions.validation.kinds',
    ]);
    expect(refused({ tcs_enabled: true, tcs_payout_kinds: [], ca_confirmation: 'CA A. Sharma' })).toEqual([
      'tcs_payout_kinds:finance.taxDeductions.validation.kinds',
    ]);
  });
});

describe('tax advice', () => {
  it('stays quiet on the legal figures and on a box still being typed', () => {
    expect(tdsAdvice('0.1', '5', '500000')).toEqual([]);
    expect(tdsAdvice('', 'x', '')).toEqual([]);
    expect(tcsAdvice(0.5)).toEqual([]);
  });

  it('names each figure that differs', () => {
    expect(tdsAdvice(1, '20', '1000000')).toEqual([
      'finance.taxDeductions.warnings.tdsRate',
      'finance.taxDeductions.warnings.noPanRate',
      'finance.taxDeductions.warnings.threshold',
    ]);
    expect(tcsAdvice('1')).toEqual(['finance.taxDeductions.warnings.tcsRate']);
  });
});
