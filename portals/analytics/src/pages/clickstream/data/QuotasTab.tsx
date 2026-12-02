import { useMemo } from 'react';
import { useMutation } from '@apollo/client/react';
import { Alert } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { SectionCard } from '@duncit/ui';
import { saved } from '../common/notify';
import QueryState from '../common/QueryState';
import { changedSettings, SettingsForm, type SettingSpec } from '../common/settings-form';
import { useClickstreamConfig } from '../configuration/useClickstreamConfig';
import { MANAGE_CLICKSTREAM_STORAGE_LIMITS } from './queries';
import { run } from '../common/run';

/** The storage and load ceilings, with the server's own bounds. Written out for the localization gate. */
const QUOTAS: ReadonlyArray<Omit<SettingSpec, 'label'> & { label: string }> = [
  { name: 'max_storage_mb', label: 'analytics.clickstream.quotas.maxStorage', kind: 'int', min: 100, max: 2_000_000 },
  { name: 'max_daily_events', label: 'analytics.clickstream.quotas.maxDailyEvents', kind: 'int', min: 1000, max: 100_000_000 },
  { name: 'max_replay_mb', label: 'analytics.clickstream.quotas.maxReplay', kind: 'int', min: 10, max: 1_000_000 },
  { name: 'max_recording_mb', label: 'analytics.clickstream.quotas.maxRecording', kind: 'int', min: 10, max: 1_000_000 },
  { name: 'max_queue', label: 'analytics.clickstream.quotas.maxQueue', kind: 'int', min: 100, max: 10_000_000 },
  { name: 'max_cpu_pct', label: 'analytics.clickstream.quotas.maxCpu', kind: 'int', min: 10, max: 100 },
  { name: 'max_memory_pct', label: 'analytics.clickstream.quotas.maxMemory', kind: 'int', min: 10, max: 100 },
  { name: 'max_bandwidth_mb_day', label: 'analytics.clickstream.quotas.maxBandwidth', kind: 'int', min: 10, max: 1_000_000 },
  { name: 'warning_pct', label: 'analytics.clickstream.quotas.warning', kind: 'int', min: 10, max: 99 },
  { name: 'critical_pct', label: 'analytics.clickstream.quotas.critical', kind: 'int', min: 20, max: 100 },
];

/** Storage Quotas: how much may be stored and how hard ingestion may push the server before it throttles. */
export default function QuotasTab({ canManage }: Readonly<{ canManage: boolean }>) {
  const { t } = useTranslation();
  const { config, loading, error, refetch } = useClickstreamConfig();
  const [save, saving] = useMutation(MANAGE_CLICKSTREAM_STORAGE_LIMITS);
  const specs = useMemo(() => QUOTAS.map((spec) => ({ ...spec, label: t(spec.label) })), [t]);
  const current = config?.quotas as Readonly<Record<string, unknown>> | undefined;
  return (
    <SectionCard title={t('analytics.clickstream.data.tabQuotas')} subtitle={t('analytics.clickstream.quotas.subtitle')}>
      <QueryState loading={loading && !config} error={error} onRetry={() => run(refetch(), 'QuotasTab')} testId="clickstream-quotas">
        {!canManage && <Alert severity="info">{t('analytics.clickstream.state.readOnly')}</Alert>}
        {current && (
          <SettingsForm
            key={config?.version}
            id="clickstream-quotas-form"
            specs={specs}
            current={current}
            disabled={!canManage}
            busy={saving.loading}
            onSave={async (values) => {
              const ok = await saved(t, save({ variables: { input: changedSettings(specs, current, values), reason: values.reason.trim() } }), t('analytics.clickstream.state.saved'));
              if (ok) await refetch();
              return ok;
            }}
          />
        )}
      </QueryState>
    </SectionCard>
  );
}
