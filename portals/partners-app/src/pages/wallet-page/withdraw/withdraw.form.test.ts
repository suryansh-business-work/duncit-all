import { describe, expect, it } from 'vitest';
import { blankWithdrawValues, buildWithdrawInput, buildWithdrawSchema, defaultPayoutAccountId } from './index';

/** The page's re-exports are the shared contract: an amount, and a verified account. */
describe('withdraw re-exports', () => {
  const schema = buildWithdrawSchema(500, 0, (key: string) => key);

  it('rejects a non-positive or over-max amount, and a missing account', () => {
    expect(schema.safeParse({ ...blankWithdrawValues, amount: '0', account_id: 'USER:1' }).success).toBe(false);
    expect(schema.safeParse({ ...blankWithdrawValues, amount: '600', account_id: 'USER:1' }).success).toBe(false);
    expect(schema.safeParse({ ...blankWithdrawValues, amount: '100' }).success).toBe(false);
    expect(schema.safeParse({ ...blankWithdrawValues, amount: '100', account_id: 'USER:1' }).success).toBe(true);
  });

  it("builds the server input from the picked account's id and method", () => {
    expect(buildWithdrawInput({ amount: '120', account_id: 'VENUE:2' }, { id: 'VENUE:2', payout_method: 'IMPS' })).toEqual({
      amount: 120,
      payout_method: 'IMPS',
      account_id: 'VENUE:2',
    });
    expect(defaultPayoutAccountId([{ id: 'VENUE:2' }])).toBe('VENUE:2');
  });
});
