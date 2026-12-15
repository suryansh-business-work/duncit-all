import { describe, expect, it } from 'vitest';
import { blankWithdrawValues, buildWithdrawInput, buildWithdrawSchema as makeSchema } from './index';

/** The shared schema takes the reader's translator; these assert on rules. */
const buildWithdrawSchema = (max: number, min = 0) => makeSchema(max, min, (key: string) => key);

const valid = { ...blankWithdrawValues, amount: '500', account_id: 'USER:1' };

describe('buildWithdrawSchema (mWeb re-export)', () => {
  it('accepts a withdrawal within balance to a picked account', () => {
    expect(buildWithdrawSchema(1000).safeParse(valid).success).toBe(true);
  });

  it('rejects an amount over the balance, and a missing account', () => {
    expect(buildWithdrawSchema(100).safeParse(valid).success).toBe(false);
    expect(buildWithdrawSchema(1000).safeParse({ ...valid, account_id: '' }).success).toBe(false);
  });
});

describe('buildWithdrawInput (mWeb re-export)', () => {
  it("maps to the server input with the account's id and method", () => {
    expect(buildWithdrawInput({ ...valid, amount: '750' }, { id: 'USER:1', payout_method: 'UPI' })).toEqual({
      amount: 750,
      payout_method: 'UPI',
      account_id: 'USER:1',
    });
  });
});
