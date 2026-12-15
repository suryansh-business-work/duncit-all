import {
  blankWithdrawValues,
  buildWithdrawInput,
  defaultPayoutAccountId,
  makeWithdrawSchema,
  type WithdrawValues,
} from '../withdraw.form';
import { WithdrawalMethod } from '@/generated/graphql/graphql';

/** The shared schema takes the reader's translator; the tests assert on keys. */
const schemaFor = (max: number, min = 0) => makeWithdrawSchema(max, min, (key: string) => key);

const valid = (over: Partial<WithdrawValues> = {}): WithdrawValues => ({
  ...blankWithdrawValues,
  amount: '500',
  account_id: 'USER:1',
  ...over,
});

const issues = (max: number, values: WithdrawValues, min = 0) => {
  const r = schemaFor(max, min).safeParse(values);
  return r.success ? [] : r.error.issues.map((i) => `${i.path.join('.')}:${i.message}`);
};

describe('makeWithdrawSchema', () => {
  it('accepts an amount within balance going to a picked account', () => {
    expect(schemaFor(1000).safeParse(valid()).success).toBe(true);
  });

  it('rejects an amount over balance, under the floor, or non-positive', () => {
    expect(issues(100, valid())).toEqual(['amount:withdraw.maxAmount']);
    expect(issues(1000, valid({ amount: '0' }))).toEqual(['amount:withdraw.enterAnAmount']);
    expect(issues(1000, valid({ amount: '200' }), 300)).toEqual(['amount:withdraw.minimumAmount']);
  });

  it('requires an account to be picked', () => {
    expect(issues(1000, valid({ account_id: '' }))).toEqual(['account_id:withdraw.chooseAccount']);
  });
});

describe('buildWithdrawInput', () => {
  it("sends the amount, the account's id and its own method", () => {
    expect(
      buildWithdrawInput(valid({ amount: '750' }), { id: 'USER:1', payout_method: 'UPI' }),
    ).toEqual({
      amount: 750,
      payout_method: WithdrawalMethod.Upi,
      account_id: 'USER:1',
    });
    expect(buildWithdrawInput(valid(), { id: 'HOST:2', payout_method: 'NEFT' }).payout_method).toBe(
      WithdrawalMethod.Neft,
    );
  });
});

describe('defaultPayoutAccountId', () => {
  it('starts on the first verified account, or nothing when there is none', () => {
    expect(defaultPayoutAccountId([{ id: 'HOST:2' }, { id: 'USER:1' }])).toBe('HOST:2');
    expect(defaultPayoutAccountId([])).toBe('');
  });
});
