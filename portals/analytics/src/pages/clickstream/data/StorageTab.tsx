import { useQuery } from '@apollo/client/react';
import { Alert, Stack } from '@mui/material';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import type { ClickstreamStorage } from '@duncit/gql-types';
import { SectionCard } from '@duncit/ui';
import CountLineChart from '../common/CountLineChart';
import { asBytes, asCount, asPercent, asShare } from '../common/format';
import KpiGrid from '../common/KpiGrid';
import QueryState from '../common/QueryState';
import { CLICKSTREAM_STORAGE } from './queries';
import { run } from '../common/run';

/** Each part of the stored data, with its words. Written out for the localization gate. */
const PARTS: ReadonlyArray<{ field: keyof ClickstreamStorage; label: string }> = [
  { field: 'raw_event_bytes', label: 'analytics.clickstream.storage.rawEvents' },
  { field: 'session_metadata_bytes', label: 'analytics.clickstream.storage.sessionMetadata' },
  { field: 'session_replay_bytes', label: 'analytics.clickstream.storage.sessionReplay' },
  { field: 'screen_recording_bytes', label: 'analytics.clickstream.storage.screenRecording' },
  { field: 'ui_snapshot_bytes', label: 'analytics.clickstream.storage.uiSnapshot' },
  { field: 'heatmap_bytes', label: 'analytics.clickstream.storage.heatmap' },
  { field: 'error_log_bytes', label: 'analytics.clickstream.storage.errorLog' },
  { field: 'performance_bytes', label: 'analytics.clickstream.storage.performance' },
  { field: 'aggregated_bytes', label: 'analytics.clickstream.storage.aggregated' },
  { field: 'index_bytes', label: 'analytics.clickstream.storage.index' },
];

/** How much is stored and of what, how fast it grows, and how hard the server is working. */
export default function StorageTab() {
  const { t } = useTranslation();
  const { formatDate } = useDateFormat({ timeZoneAware: true });
  const { data, loading, error, refetch } = useQuery(CLICKSTREAM_STORAGE);
  const storage = data?.getClickstreamStorage;
  const forecast = data?.getClickstreamStorageForecast;
  const usage = data?.getClickstreamResourceUsage;
  return (
    <QueryState loading={loading && !storage} error={error} onRetry={() => run(refetch(), 'StorageTab')} testId="clickstream-storage">
      {storage && forecast && usage && (
        <Stack spacing={2} data-testid="clickstream-storage">
          {usage.throttle !== 'NONE' && (
            <Alert severity={usage.throttle === 'CRITICAL' ? 'error' : 'warning'} data-testid="clickstream-storage-throttle">
              {t('analytics.clickstream.storage.throttled', { vars: { level: usage.throttle, reason: usage.throttle_reason } })}
            </Alert>
          )}
          <KpiGrid
            testId="clickstream-storage-kpis"
            tiles={[
              { id: 'total', label: t('analytics.clickstream.kpi.storage'), value: asBytes(storage.total_bytes), hint: t('analytics.clickstream.kpi.quotaUsed', { vars: { share: asShare(storage.usage_share) } }) },
              { id: 'events', label: t('analytics.clickstream.kpi.events'), value: asCount(storage.events) },
              { id: 'sessions', label: t('analytics.clickstream.kpi.sessions'), value: asCount(storage.sessions) },
              { id: 'files', label: t('analytics.clickstream.storage.files'), value: asCount(storage.files) },
            ]}
          />
          <SectionCard title={t('analytics.clickstream.storage.breakdown')}>
            <KpiGrid testId="clickstream-storage-parts" tiles={PARTS.map((part) => ({ id: part.field, label: t(part.label), value: asBytes(Number(storage[part.field]) || 0) }))} />
          </SectionCard>
          <SectionCard title={t('analytics.clickstream.storage.growth')}>
            <Stack spacing={2}>
              <KpiGrid
                testId="clickstream-storage-forecast"
                tiles={[
                  { id: 'daily', label: t('analytics.clickstream.storage.daily'), value: asBytes(forecast.daily_growth_bytes) },
                  { id: 'weekly', label: t('analytics.clickstream.storage.weekly'), value: asBytes(forecast.weekly_growth_bytes) },
                  { id: 'monthly', label: t('analytics.clickstream.storage.monthly'), value: asBytes(forecast.monthly_forecast_bytes) },
                  { id: 'dropped', label: t('analytics.clickstream.storage.dropped'), value: asCount(forecast.dropped_events) },
                ]}
              />
              <CountLineChart
                labels={forecast.series.map((day) => formatDate(day.date))}
                series={[
                  { label: t('analytics.clickstream.col.received'), values: forecast.series.map((day) => day.received) },
                  { label: t('analytics.clickstream.col.stored'), values: forecast.series.map((day) => day.stored) },
                  { label: t('analytics.clickstream.col.dropped'), values: forecast.series.map((day) => day.dropped) },
                ]}
                ariaLabel={t('analytics.clickstream.storage.growth')}
                testId="clickstream-storage-chart"
              />
            </Stack>
          </SectionCard>
          <SectionCard title={t('analytics.clickstream.storage.resources')}>
            <KpiGrid
              testId="clickstream-storage-resources"
              tiles={[
                { id: 'cpu', label: t('analytics.clickstream.storage.cpu'), value: asPercent(usage.cpu_load_pct) },
                { id: 'memory', label: t('analytics.clickstream.storage.memory'), value: asPercent(usage.memory_used_pct) },
                { id: 'ingestion', label: t('analytics.clickstream.storage.ingestion'), value: asCount(usage.ingestion_per_minute) },
                { id: 'queue', label: t('analytics.clickstream.storage.queue'), value: asCount(usage.processing_queue) },
              ]}
            />
          </SectionCard>
        </Stack>
      )}
    </QueryState>
  );
}
