import type { MockedResponse } from '@apollo/client/testing';
import { GraphQLError } from 'graphql';
import {
  SMART_INCENTIVE_ADMIN_STATS,
  SMART_INCENTIVE_CURRENCY,
  SMART_INCENTIVE_SETTINGS,
  UPDATE_SMART_INCENTIVE_SETTINGS,
  type SmartIncentiveAdminStats,
  type SmartIncentiveSettings,
  type SmartIncentiveSettingsInput,
  type SmartIncentiveTopHost,
} from '../../src/pages/smart-incentive/queries';

/** Loyalty > Smart Incentive mocks: the dashboard stats, the settings and the currency symbol. */

export const makeIncentiveMonth = (month: string, offers: number, bookings: number, discount: number) => ({
  __typename: 'SmartIncentiveMonthBucket' as const,
  month,
  offers,
  bookings,
  discount,
});

export const makeDiscountShare = (discount_pct: number, pods: number) => ({
  __typename: 'SmartIncentiveDiscountShare' as const,
  discount_pct,
  pods,
});

export const makeTopHost = (over: Partial<SmartIncentiveTopHost> = {}) => ({
  __typename: 'SmartIncentiveTopHost' as const,
  user_id: 'u-host',
  name: 'Kabir Host',
  email: 'kabir@duncit.com',
  pods: 6,
  avg_discount_pct: 12.5,
  bookings: 1200,
  discount_given: 4500,
  ...over,
});

export const makeIncentiveStats = (
  over: Partial<SmartIncentiveAdminStats> = {},
): { __typename: 'SmartIncentiveAdminStats' } & SmartIncentiveAdminStats => ({
  __typename: 'SmartIncentiveAdminStats',
  enabled: true,
  delay_seconds: 30,
  max_discount_pct: 20,
  hosts_opted_in: 14,
  pods_opted_in: 40,
  upcoming_pods: 9,
  avg_discount_pct: 11.5,
  offers_shown: 2400,
  bookings: 300,
  conversion_pct: 12.5,
  discount_given: 18500,
  monthly: [makeIncentiveMonth('2026-07', 1000, 120, 7000), makeIncentiveMonth('2026-08', 1400, 180, 11500)],
  discount_split: [makeDiscountShare(10, 25), makeDiscountShare(20, 15)],
  top_hosts: [makeTopHost()],
  ...over,
});

export const incentiveStatsMock = (months: number, stats = makeIncentiveStats()): MockedResponse => ({
  request: { query: SMART_INCENTIVE_ADMIN_STATS, variables: { months } },
  result: { data: { smartIncentiveAdminStats: stats } },
  maxUsageCount: 10,
});

export const incentiveStatsErrorMock = (months = 12): MockedResponse => ({
  request: { query: SMART_INCENTIVE_ADMIN_STATS, variables: { months } },
  error: new Error('stats unavailable'),
});

export const incentiveCurrencyMock = (symbol = '₹'): MockedResponse => ({
  request: { query: SMART_INCENTIVE_CURRENCY },
  result: { data: { publicFinanceSettings: { __typename: 'PublicFinanceSettings', currency_symbol: symbol } } },
  maxUsageCount: 10,
});

export const makeIncentiveSettings = (
  over: Partial<SmartIncentiveSettings> = {},
): { __typename: 'SmartIncentiveSettings' } & SmartIncentiveSettings => ({
  __typename: 'SmartIncentiveSettings',
  enabled: true,
  delay_seconds: 30,
  max_discount_pct: 20,
  ...over,
});

export const incentiveSettingsMock = (settings = makeIncentiveSettings()): MockedResponse => ({
  request: { query: SMART_INCENTIVE_SETTINGS },
  result: { data: { smartIncentiveSettings: settings } },
  maxUsageCount: 10,
});

export const incentiveSettingsErrorMock = (): MockedResponse => ({
  request: { query: SMART_INCENTIVE_SETTINGS },
  error: new Error('settings unavailable'),
});

/** A save of exactly `input`; the server answers with the loaded settings merged with it. */
export const updateIncentiveSettingsMock = (
  input: SmartIncentiveSettingsInput,
  opts: { fail?: boolean; empty?: boolean; delay?: number } = {},
): MockedResponse => {
  let result: MockedResponse['result'] = {
    data: { updateSmartIncentiveSettings: makeIncentiveSettings(input) },
  };
  if (opts.fail) result = { errors: [new GraphQLError('max_discount_pct must be at most 90')] };
  else if (opts.empty) result = { data: null };
  return {
    request: { query: UPDATE_SMART_INCENTIVE_SETTINGS, variables: { input } },
    result,
    delay: opts.delay,
  };
};
