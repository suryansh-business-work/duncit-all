/**
 * The wallet withdrawal contract, shared by mWeb, the native and Studio apps and
 * the partner console.
 *
 * The floor is the rule worth pinning: the server enforces BOTH `balance >= min`
 * and `amount >= min`, so validating only the balance let somebody with a
 * healthy wallet submit an under-floor amount and meet a raw server error
 * instead of a field message. The money goes only to a verified account, picked
 * by id.
 */
import { describe, expect, it } from 'vitest';

import {
  blankWithdrawValues,
  buildWithdrawInput,
  defaultPayoutAccountId,
  makeWithdrawSchema,
  WITHDRAW_METHODS,
  type WithdrawValues,
} from '../src/schemas';

const t = (key: string, options?: { vars?: Record<string, string | number> }) =>
  options?.vars ? `${key}:${JSON.stringify(options.vars)}` : key;
const schemaFor = (max: number, min = 0) => makeWithdrawSchema(max, min, t);

const valid = (over: Partial<WithdrawValues> = {}): WithdrawValues => ({ amount: '500', account_id: 'USER:abc', ...over });

const messages = (max: number, min: number, values: WithdrawValues) => {
  const r = schemaFor(max, min).safeParse(values);
  return r.success ? [] : r.error.issues.map((i) => `${i.path.join('.')}=${i.message}`);
};

describe('makeWithdrawSchema', () => {
  it('accepts an amount within the balance and above the floor, to a picked account', () => {
    expect(schemaFor(1000, 100).safeParse(valid()).success).toBe(true);
    expect(schemaFor(500, 500).safeParse(valid()).success).toBe(true);
  });

  it('refuses nothing, more than the balance, and less than the floor, each with its own message', () => {
    expect(messages(1000, 0, valid({ amount: '0' }))).toEqual(['amount=withdraw.enterAnAmount']);
    expect(messages(100, 0, valid({ amount: '500' }))).toEqual(['amount=withdraw.maxAmount:{"max":100}']);
    expect(messages(1000, 600, valid({ amount: '500' }))).toEqual(['amount=withdraw.minimumAmount:{"min":600}']);
  });

  it('wants an account picked', () => {
    expect(messages(1000, 0, valid({ account_id: '  ' }))).toEqual(['account_id=withdraw.chooseAccount']);
    expect(messages(1000, 0, { ...blankWithdrawValues, amount: '10' })).toEqual(['account_id=withdraw.chooseAccount']);
  });
});

describe('buildWithdrawInput', () => {
  it("sends the amount as a number with the picked account's id and method", () => {
    expect(buildWithdrawInput(valid({ amount: '750.5' }), { id: 'HOST:1', payout_method: 'NEFT' })).toEqual({
      amount: 750.5,
      payout_method: 'NEFT',
      account_id: 'HOST:1',
    });
  });
});

describe('defaultPayoutAccountId', () => {
  it('starts on the first verified account, or none', () => {
    expect(defaultPayoutAccountId([{ id: 'USER:1' }, { id: 'HOST:2' }])).toBe('USER:1');
    expect(defaultPayoutAccountId([])).toBe('');
  });
});

describe('WITHDRAW_METHODS', () => {
  it('lists the server enum in picker order', () => {
    expect(WITHDRAW_METHODS).toEqual(['UPI', 'IMPS', 'NEFT']);
  });
});
