/** A person's payout cycle: the pickers' values and Finance's change form. */
import { describe, expect, it } from 'vitest';

import {
  DEFAULT_PAYOUT_CYCLE,
  makeUserPayoutCycleSchema,
  PAYOUT_CYCLE_LABEL_KEYS,
  PAYOUT_CYCLE_REASON_MAX,
  PAYOUT_CYCLES,
  payoutCycleArg,
} from '../src/schemas';

const t = (key: string, options?: { vars?: Record<string, string | number> }) =>
  options?.vars ? `${key}:${JSON.stringify(options.vars)}` : key;

describe('payout cycles', () => {
  it('lists the server enum with a label key for each', () => {
    expect(PAYOUT_CYCLES).toEqual(['IMMEDIATE', 'WEEKLY', 'MONTH_END']);
    expect(PAYOUT_CYCLES.map((c) => PAYOUT_CYCLE_LABEL_KEYS[c])).toEqual([
      'withdraw.cycle.immediate',
      'withdraw.cycle.weekly',
      'withdraw.cycle.monthEnd',
    ]);
  });

  it("sends the default as null and every real cycle as itself", () => {
    expect(payoutCycleArg(DEFAULT_PAYOUT_CYCLE)).toBeNull();
    expect(payoutCycleArg('')).toBeNull();
    expect(payoutCycleArg('WEEKLY')).toBe('WEEKLY');
    expect(payoutCycleArg('MONTH_END')).toBe('MONTH_END');
  });
});

describe('makeUserPayoutCycleSchema', () => {
  const schema = makeUserPayoutCycleSchema(t);
  const issues = (values: { mode: string; reason: string }) => {
    const r = schema.safeParse(values);
    return r.success ? [] : r.error.issues.map((i) => `${i.path.join('.')}=${i.message}`);
  };

  it('accepts a cycle or the default with a reason, trimmed', () => {
    expect(schema.parse({ mode: 'WEEKLY', reason: '  Asked on a call ' })).toEqual({ mode: 'WEEKLY', reason: 'Asked on a call' });
    expect(issues({ mode: DEFAULT_PAYOUT_CYCLE, reason: 'x'.repeat(PAYOUT_CYCLE_REASON_MAX) })).toEqual([]);
  });

  it('wants a reason of at most 300 characters and a known cycle', () => {
    expect(issues({ mode: 'WEEKLY', reason: '   ' })).toEqual(['reason=withdraw.cycle.reasonRequired']);
    expect(issues({ mode: 'WEEKLY', reason: 'x'.repeat(301) })).toEqual(['reason=withdraw.cycle.reasonTooLong:{"max":300}']);
    expect(issues({ mode: 'DAILY', reason: 'r' })).toHaveLength(1);
  });
});
