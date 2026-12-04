import { useQuery } from '@apollo/client/react';
import { Stack } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import type { ClickstreamFilterInput } from '@duncit/gql-types';
import { DistributionCard } from '@duncit/ui';
import { asBytes, asCount, asDuration, asShare, platformLabel } from '../common/format';
import KpiGrid from '../common/KpiGrid';
import QueryState from '../common/QueryState';
import { CLICKSTREAM_OVERVIEW, CLICKSTREAM_STORAGE_TOTAL } from './queries';
import { run } from '../common/run';

/** The period's headline numbers, where people come from, and what they look at and press most. */
export default function OverviewSummary({ filter }: Readonly<{ filter: ClickstreamFilterInput }>) {
  const { t } = useTranslation();
  const { data, loading, error, refetch } = useQuery(CLICKSTREAM_OVERVIEW, { variables: { filter } });
  const storage = useQuery(CLICKSTREAM_STORAGE_TOTAL);
  const overview = data?.getClickstreamOverview;
  const stored = storage.data?.getClickstreamStorage;
  return (
    <QueryState loading={loading && !overview} error={error} onRetry={() => run(refetch(), 'OverviewSummary')} testId="clickstream-overview">
      {overview && (
        <Stack spacing={2}>
          <KpiGrid
            testId="clickstream-overview-kpis"
            tiles={[
              { id: 'events', label: t('analytics.clickstream.kpi.events'), value: asCount(overview.total_events) },
              { id: 'users', label: t('analytics.clickstream.kpi.activeUsers'), value: asCount(overview.active_users) },
              { id: 'sessions', label: t('analytics.clickstream.kpi.sessions'), value: asCount(overview.total_sessions) },
              { id: 'duration', label: t('analytics.clickstream.kpi.avgSession'), value: asDuration(overview.avg_session_duration_ms) },
              {
                id: 'conversion',
                label: t('analytics.clickstream.kpi.conversion'),
                value: asShare(overview.conversion_rate),
                hint: t('analytics.clickstream.kpi.converted', { vars: { count: asCount(overview.converted_members) } }),
              },
              { id: 'dropoff', label: t('analytics.clickstream.kpi.dropOff'), value: asShare(overview.drop_off_rate), hint: t('analytics.clickstream.kpi.dropOffHint') },
              { id: 'frustration', label: t('analytics.clickstream.kpi.frustration'), value: asCount(overview.frustration_events) },
              {
                id: 'storage',
                label: t('analytics.clickstream.kpi.storage'),
                value: stored ? asBytes(stored.total_bytes) : t('analytics.clickstream.kpi.unavailable'),
                hint: stored ? t('analytics.clickstream.kpi.quotaUsed', { vars: { share: asShare(stored.usage_share) } }) : undefined,
              },
            ]}
          />
          <Stack direction={{ xs: 'column', lg: 'row' }} spacing={2}>
            <DistributionCard
              title={t('analytics.clickstream.overview.platforms')}
              buckets={overview.platform_distribution.map((row) => ({ key: platformLabel(row.key, t), count: row.count }))}
              emptyText={t('analytics.clickstream.state.empty')}
            />
            <DistributionCard
              title={t('analytics.clickstream.overview.topScreens')}
              buckets={overview.top_screens}
              emptyText={t('analytics.clickstream.state.empty')}
            />
            <DistributionCard
              title={t('analytics.clickstream.overview.topComponents')}
              buckets={overview.top_components}
              emptyText={t('analytics.clickstream.state.empty')}
            />
          </Stack>
        </Stack>
      )}
    </QueryState>
  );
}
