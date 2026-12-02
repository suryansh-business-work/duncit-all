import type { AnalyticsTrend } from '@duncit/gql-types';
import { countTrend } from '../product-trend';

/**
 * The words of Time Spent's fixed sets, written out literally for the
 * localization gate: the daily-time bands the server counts member-days in.
 */
export const BAND_COPY: Readonly<Record<string, string>> = {
  under_1m: 'analytics.product.timeSpent.band.under1m',
  from_1m_to_5m: 'analytics.product.timeSpent.band.from1to5m',
  from_5m_to_15m: 'analytics.product.timeSpent.band.from5to15m',
  from_15m_to_30m: 'analytics.product.timeSpent.band.from15to30m',
  from_30m_to_60m: 'analytics.product.timeSpent.band.from30to60m',
  over_60m: 'analytics.product.timeSpent.band.over60m',
};

/** A series of milliseconds as the console's trend chart draws it — values written as durations. */
export const durationTrend = (
  key: string,
  buckets: readonly string[],
  series: ReadonlyArray<{ key: string; values: readonly number[] }>,
  granularity: AnalyticsTrend['granularity'] = 'DAY'
): AnalyticsTrend => ({ ...countTrend(key, buckets, series, granularity), format: 'DURATION' });
