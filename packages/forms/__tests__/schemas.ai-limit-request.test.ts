/**
 * Asking for more AI usage — the one schema mWeb, native, the CRM app and every
 * portal share. Every assertion is on a KEY, never a sentence.
 */
import { describe, expect, it } from 'vitest';

import { aiLimitRequestDefaults, makeAiLimitRequestSchema, toAiLimitRequestInput } from '../src/schemas';

const t = (key: string, options?: { vars?: Record<string, string | number> }) => (options?.vars ? `${key}:${JSON.stringify(options.vars)}` : key);
const schema = makeAiLimitRequestSchema(t);
const reason = 'Writing the December campaign';

const messagesFor = (values: { amount: string; reason: string }) => {
  const result = schema.safeParse(values);
  return result.success ? [] : result.error.issues.map((issue) => issue.message);
};

describe('makeAiLimitRequestSchema', () => {
  it('accepts an amount with cents and a reason, trimmed', () => {
    const values = schema.parse({ amount: ' 2.50 ', reason: `  ${reason}  ` });
    expect(values).toEqual({ amount: '2.50', reason });
    expect(toAiLimitRequestInput(values)).toEqual({ amount_usd: 2.5, reason });
  });

  it('starts on the usual five dollars, and waits for a reason', () => {
    expect(messagesFor(aiLimitRequestDefaults)).toEqual(['aiLimits.request.reasonMin:{"min":"10"}']);
  });

  it('refuses no amount, a word, nothing, too little and too much', () => {
    expect(messagesFor({ amount: '', reason })).toContain('aiLimits.request.amountRequired');
    expect(messagesFor({ amount: 'five', reason })).toEqual(['aiLimits.request.amountNumber']);
    expect(messagesFor({ amount: '0', reason })).toEqual(['aiLimits.request.amountMin:{"min":"0.01"}']);
    expect(messagesFor({ amount: '-3', reason })).toEqual(['aiLimits.request.amountMin:{"min":"0.01"}']);
    expect(messagesFor({ amount: '100001', reason })).toEqual(['aiLimits.request.amountMax:{"max":"100000"}']);
    expect(messagesFor({ amount: '100000', reason })).toEqual([]);
  });

  it('bounds the reason the way the server does', () => {
    expect(messagesFor({ amount: '1', reason: 'too short' })).toEqual(['aiLimits.request.reasonMin:{"min":"10"}']);
    expect(messagesFor({ amount: '1', reason: 'x'.repeat(501) })).toEqual(['aiLimits.request.reasonMax:{"max":"500"}']);
  });
});
