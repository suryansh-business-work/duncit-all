import type { MockedResponse } from '@apollo/client/testing';
import { GraphQLError } from 'graphql';
import {
  REFERRAL_ADMIN_STATS,
  REFERRAL_SETTINGS,
  UPDATE_REFERRAL_SETTINGS,
  type ReferralAdminStats,
  type ReferralMonthBucket,
  type ReferralRow,
  type ReferralSettings,
  type ReferrerRow,
  type TopReferrer,
} from '../../src/pages/referrals/queries';

/**
 * Loyalty > Refer & Earn mocks: the dashboard stats and the settings go through
 * Apollo; the two tables reach the stubbed DuncitTable through `tableControls`,
 * so their rows are plain factories.
 */

export const makeReferralMonth = (month: string, joined: number, converted: number, coins: number) => ({
  __typename: 'ReferralMonthBucket' as const,
  month,
  joined,
  converted,
  coins,
});

export const makeTopReferrer = (over: Partial<TopReferrer> = {}) => ({
  __typename: 'TopReferrer' as const,
  user_id: 'u-asha',
  name: 'Asha Rao',
  email: 'asha@duncit.com',
  code: 'DUN-ASHA01',
  joined: 8,
  converted: 5,
  coins: 400,
  ...over,
});

export const makeReferralStats = (
  over: Partial<ReferralAdminStats> = {},
): { __typename: 'ReferralAdminStats' } & ReferralAdminStats => ({
  __typename: 'ReferralAdminStats',
  codes_issued: 1250,
  active_referrers: 40,
  idle_codes: 1210,
  total_referrals: 64,
  converted: 30,
  awaiting_first_payment: 34,
  conversion_pct: 46.9,
  coins_paid: 6200,
  referrer_coins: 3200,
  new_member_coins: 3000,
  payouts_paid: 60,
  payouts_partial: 3,
  payouts_unpaid: 1,
  coins_per_referral: 50,
  monthly: [makeReferralMonth('2026-07', 20, 9, 2000), makeReferralMonth('2026-08', 44, 21, 4200)] as ReferralMonthBucket[],
  top_referrers: [makeTopReferrer()],
  ...over,
});

export const referralStatsMock = (months: number, stats = makeReferralStats()): MockedResponse => ({
  request: { query: REFERRAL_ADMIN_STATS, variables: { months } },
  result: { data: { referralAdminStats: stats } },
  maxUsageCount: 10,
});

export const referralStatsErrorMock = (months = 12): MockedResponse => ({
  request: { query: REFERRAL_ADMIN_STATS, variables: { months } },
  error: new Error('referral stats unavailable'),
});

export const makeReferralSettings = (
  over: Partial<ReferralSettings> = {},
): { __typename: 'ReferralSettings' } & ReferralSettings => ({
  __typename: 'ReferralSettings',
  gift_description: 'Both of you get coins',
  coins_per_referral: 50,
  share_message: 'Join me on Duncit with {code}: {link}',
  ...over,
});

export const referralSettingsMock = (settings = makeReferralSettings()): MockedResponse => ({
  request: { query: REFERRAL_SETTINGS },
  result: { data: { referralSettings: settings } },
  maxUsageCount: 10,
});

export const referralSettingsErrorMock = (): MockedResponse => ({
  request: { query: REFERRAL_SETTINGS },
  error: new Error('settings unavailable'),
});

export const updateReferralSettingsMock = (
  input: { gift_description: string; share_message: string },
  fail = false,
): MockedResponse => ({
  request: { query: UPDATE_REFERRAL_SETTINGS, variables: { input } },
  result: fail
    ? { errors: [new GraphQLError('share_message is too long')] }
    : { data: { updateReferralSettings: makeReferralSettings(input) } },
});

export const makeReferralRow = (over: Partial<ReferralRow> = {}): ReferralRow => ({
  id: 'ref-1',
  code: 'DUN-ASHA01',
  referrer_user_id: 'u-asha',
  referrer_name: 'Asha Rao',
  referrer_email: 'asha@duncit.com',
  referred_user_id: 'u-ravi',
  referred_name: 'Ravi Kumar',
  referred_email: 'ravi@duncit.com',
  referrer_coins: 1500,
  referred_coins: 50,
  payout_status: 'PAID',
  converted: true,
  created_at: '2026-08-01T10:00:00.000Z',
  ...over,
});

export const makeReferrerRow = (over: Partial<ReferrerRow> = {}): ReferrerRow => ({
  id: 'code-1',
  user_id: 'u-asha',
  name: 'Asha Rao',
  email: 'asha@duncit.com',
  code: 'DUN-ASHA01',
  created_at: '2026-06-01T10:00:00.000Z',
  joined: 3,
  converted: 1,
  coins_earned: 1150,
  last_referral_at: '2026-08-01T10:00:00.000Z',
  ...over,
});
