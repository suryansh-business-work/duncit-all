import type { MockedResponse } from '@apollo/client/testing';
import { SET_USER_PAYOUT_CYCLE, type UserPayoutCycleRow } from '../../src/pages/finance/user-payout-cycles-page/queries';

/** One person in Finance › User Payout Cycles, as the server sends them. */
export const makeCycleRow = (over: Partial<UserPayoutCycleRow> = {}): UserPayoutCycleRow => ({
  user_id: 'u1',
  name: 'Asha Rao',
  email: 'asha@duncit.com',
  phone: '+91 9876543210',
  withdrawer_role: 'HOST',
  payout_mode: 'WEEKLY',
  payout_mode_choice: null,
  default_payout_mode: 'WEEKLY',
  next_payout_at: '2026-12-21T12:30:00.000Z',
  payout_mode_reason: '',
  balance: 2500,
  bank_verification: 'APPROVED',
  bank_destination: 'as***@okicici',
  ...over,
});

export const setCycleMock = (variables: { user_id: string; mode: string | null; reason: string }, error?: string): MockedResponse => ({
  request: { query: SET_USER_PAYOUT_CYCLE, variables },
  result: error
    ? { errors: [{ message: error } as never] }
    : { data: { setUserPayoutCycle: { __typename: 'UserPayoutCycleChange', user_id: variables.user_id, payout_mode_choice: variables.mode } } },
});
