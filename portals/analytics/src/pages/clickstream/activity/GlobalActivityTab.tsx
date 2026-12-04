import { useMemo } from 'react';
import { useQuery } from '@apollo/client/react';
import { Stack } from '@mui/material';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import type { ClickstreamActivityBucket, ClickstreamFilterInput } from '@duncit/gql-types';
import { DistributionCard, SectionCard } from '@duncit/ui';
import CountLineChart from '../common/CountLineChart';
import { categoryLabel } from '../common/labels';
import QueryState from '../common/QueryState';
import { CLICKSTREAM_GLOBAL_ACTIVITY } from './queries';
import { run } from '../common/run';

/** Each category's events over the whole period, busiest first. */
export function categoryTotals(buckets: readonly Pick<ClickstreamActivityBucket, 'by_category'>[]) {
  const totals = new Map<string, number>();
  for (const bucket of buckets) {
    for (const row of bucket.by_category) totals.set(row.key, (totals.get(row.key) ?? 0) + row.count);
  }
  return [...totals].map(([key, count]) => ({ key, count })).sort((a, b) => b.count - a.count);
}

/** Everybody's events over the period, and which categories they fell in. */
export default function GlobalActivityTab({ filter }: Readonly<{ filter: ClickstreamFilterInput }>) {
  const { t } = useTranslation();
  const { formatDateTime, formatDate } = useDateFormat({ timeZoneAware: true });
  const { data, loading, error, refetch } = useQuery(CLICKSTREAM_GLOBAL_ACTIVITY, { variables: { filter } });
  const activity = data?.getClickstreamGlobalActivity;
  const hourly = activity?.granularity === 'HOUR';
  const labels = useMemo(
    () => (activity?.buckets ?? []).map((bucket) => (hourly ? formatDateTime(bucket.bucket) : formatDate(bucket.bucket))),
    [activity, hourly, formatDateTime, formatDate]
  );
  const totals = useMemo(() => categoryTotals(activity?.buckets ?? []), [activity]);
  return (
    <QueryState
      loading={loading && !activity}
      error={error}
      empty={activity?.buckets.length === 0}
      onRetry={() => run(refetch(), 'GlobalActivityTab')}
      testId="clickstream-global"
    >
      {activity && (
        <Stack spacing={2} data-testid="clickstream-global">
          <SectionCard title={t('analytics.clickstream.activity.globalChart')}>
            <CountLineChart
              labels={labels}
              series={[{ label: t('analytics.clickstream.kpi.events'), values: activity.buckets.map((bucket) => bucket.total) }]}
              ariaLabel={t('analytics.clickstream.activity.globalChart')}
              testId="clickstream-global-chart"
            />
          </SectionCard>
          <DistributionCard
            title={t('analytics.clickstream.activity.byCategory')}
            buckets={totals.map((row) => ({ key: categoryLabel(row.key, t), count: row.count }))}
            emptyText={t('analytics.clickstream.state.empty')}
          />
        </Stack>
      )}
    </QueryState>
  );
}
