import type { MockedResponse } from '@apollo/client/testing';
import {
  COIN_PAYOUT_CONVERSION_STATS,
  type PayoutConversionRow,
  type PayoutConversionStats,
} from '../../src/pages/duncit-coin/payout-conversions/queries';

/**
 * Loyalty > Duncit Coin > Payout Conversions mocks: the totals go through
 * Apollo; the table rows reach the stubbed DuncitTable through `tableControls`.
 */

export const makeConversionStats = (
  over: Partial<PayoutConversionStats> = {},
): { __typename: 'CoinPayoutConversionStats' } & PayoutConversionStats => ({
  __typename: 'CoinPayoutConversionStats',
  converted_paid: 2500,
  converted_pending: 750,
  pods_paid: 4,
  pods_pending: 2,
  currency_symbol: '₹',
  ...over,
});

export const conversionStatsMock = (stats = makeConversionStats()): MockedResponse => ({
  request: { query: COIN_PAYOUT_CONVERSION_STATS },
  result: { data: { coinPayoutConversionStats: stats } },
  maxUsageCount: 10,
});

export const conversionStatsErrorMock = (): MockedResponse => ({
  request: { query: COIN_PAYOUT_CONVERSION_STATS },
  error: new Error('conversion stats unavailable'),
});

export const makeConversionRow = (over: Partial<PayoutConversionRow> = {}): PayoutConversionRow => ({
  id: 'rel-1',
  release_id: 'REL-0001',
  pod_id: 'pod-1',
  pod_title: 'Sunday Pottery',
  host_name: 'Asha Host',
  coins_converted: 1000,
  attended_total: 3000,
  host_payout: 1850.5,
  status: 'APPROVED',
  requested_at: '2026-12-01T10:00:00.000Z',
  reviewed_at: '2026-12-02T10:00:00.000Z',
  ...over,
});
