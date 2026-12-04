import { Box, Stack } from '@mui/material';
import { formatElapsedMs, useTranslation } from '@duncit/app-settings';
import { DistributionCard, SectionCard, StatCard } from '@duncit/ui';
import type { ProductTimeSpent } from '@duncit/gql-types';
import TrendChart from '../../entity-analytics/TrendChart';
import { asCount, platformLabel } from '../labels';
import { BAND_COPY, durationTrend } from './time-spent-copy';

const GRID = { display: 'grid', gap: 2, gridTemplateColumns: { xs: 'repeat(2, 1fr)', md: 'repeat(4, 1fr)' } } as const;

interface Tile {
  key: string;
  label: string;
  hint: string;
  value: string;
}

const duration = (ms: number | null | undefined, none: string) => (ms === null || ms === undefined ? none : formatElapsedMs(ms));

/** Time Spent's headline: the averages as tiles, time over the period as two lines, then how days and platforms split. */
export default function TimeSpentSummary({ data }: Readonly<{ data: ProductTimeSpent }>) {
  const { t } = useTranslation();
  const none = t('analytics.product.timeSpent.none');
  const tiles: Tile[] = [
    { key: 'daily', label: t('analytics.product.timeSpent.avgDaily'), hint: t('analytics.product.timeSpent.avgDailyHint'), value: duration(data.avg_daily_per_user_ms, none) },
    { key: 'monthly', label: t('analytics.product.timeSpent.avgMonthly'), hint: t('analytics.product.timeSpent.avgMonthlyHint'), value: duration(data.avg_monthly_per_user_ms, none) },
    { key: 'perUser', label: t('analytics.product.timeSpent.avgPerUser'), hint: t('analytics.product.timeSpent.avgPerUserHint'), value: duration(data.avg_per_user_ms, none) },
    { key: 'session', label: t('analytics.product.timeSpent.avgSession'), hint: t('analytics.product.timeSpent.avgSessionHint'), value: duration(data.avg_session_ms, none) },
    { key: 'total', label: t('analytics.product.timeSpent.total'), hint: t('analytics.product.timeSpent.totalHint'), value: formatElapsedMs(data.total_time_ms) },
    { key: 'users', label: t('analytics.product.timeSpent.activeUsers'), hint: t('analytics.product.timeSpent.activeUsersHint'), value: asCount(data.active_users) },
    {
      key: 'days',
      label: t('analytics.product.timeSpent.avgDaysActive'),
      hint: t('analytics.product.timeSpent.avgDaysActiveHint'),
      value: data.avg_days_active === null || data.avg_days_active === undefined ? none : String(data.avg_days_active),
    },
    { key: 'sessions', label: t('analytics.product.timeSpent.sessions'), hint: t('analytics.product.timeSpent.sessionsHint'), value: asCount(data.sessions) },
  ];
  const empty = t('analytics.product.empty');
  return (
    <Stack spacing={2} data-testid="product-time-spent-summary">
      <Box sx={GRID}>
        {tiles.map((tile) => (
          <StatCard key={tile.key} testId={`product-time-spent-${tile.key}`} label={tile.label} value={tile.value} hint={tile.hint} />
        ))}
      </Box>
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', lg: '1fr 1fr' } }}>
        <SectionCard title={t('analytics.product.timeSpent.avgDailyTrend')}>
          <TrendChart
            label={t('analytics.product.timeSpent.avgDailyTrend')}
            trend={durationTrend('prd_time_avg_daily_trend', data.buckets, [{ key: 'prd_series_time_avg_daily', values: data.avg_daily_series }], data.granularity)}
          />
        </SectionCard>
        <SectionCard title={t('analytics.product.timeSpent.totalTrend')}>
          <TrendChart
            label={t('analytics.product.timeSpent.totalTrend')}
            trend={durationTrend('prd_time_total_trend', data.buckets, [{ key: 'prd_series_time_total', values: data.total_series }], data.granularity)}
          />
        </SectionCard>
      </Box>
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={2}>
        <DistributionCard
          title={t('analytics.product.timeSpent.bands')}
          buckets={data.daily_bands.map((band) => ({ key: BAND_COPY[band.key] ? t(BAND_COPY[band.key]) : band.key, count: band.count }))}
          emptyText={empty}
        />
        <DistributionCard
          title={t('analytics.product.timeSpent.platforms')}
          buckets={data.platforms.map((share) => ({ key: platformLabel(share.key, t), count: share.time_ms }))}
          formatValue={formatElapsedMs}
          emptyText={empty}
        />
      </Stack>
    </Stack>
  );
}
