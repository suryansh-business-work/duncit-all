import { useMemo } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { Alert } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { SectionCard } from '@duncit/ui';
import { saved } from '../common/notify';
import QueryState from '../common/QueryState';
import { changedSettings, SettingsForm, type SettingSpec } from '../common/settings-form';
import { CLICKSTREAM_RETENTION, UPDATE_CLICKSTREAM_RETENTION } from './queries';
import { run } from '../common/run';

/** How long any data type may be kept, in days — the server's own bounds. */
export const RETENTION_DAYS = { min: 1, max: 1095 } as const;

/** Data Retention: days each kind of data is kept before the cleanup job removes it. */
export default function RetentionPolicyTab({ canManage }: Readonly<{ canManage: boolean }>) {
  const { t } = useTranslation();
  const { data, loading, error, refetch } = useQuery(CLICKSTREAM_RETENTION);
  const [update, updating] = useMutation(UPDATE_CLICKSTREAM_RETENTION);
  const entries = data?.getClickstreamRetention;
  const specs = useMemo<SettingSpec[]>(
    () =>
      (entries ?? []).map((entry) => ({
        name: entry.data_type,
        label: entry.data_type,
        hint: t('analytics.clickstream.retentionPolicy.defaultDays', { vars: { days: entry.default_days } }),
        kind: 'int',
        min: RETENTION_DAYS.min,
        max: RETENTION_DAYS.max,
      })),
    [entries, t]
  );
  const current = useMemo(() => Object.fromEntries((entries ?? []).map((entry) => [entry.data_type, entry.days])), [entries]);
  return (
    <SectionCard title={t('analytics.clickstream.data.tabRetention')} subtitle={t('analytics.clickstream.retentionPolicy.subtitle')}>
      <QueryState loading={loading && !entries} error={error} onRetry={() => run(refetch(), 'RetentionPolicyTab')} empty={entries?.length === 0} testId="clickstream-retention-policy">
        {!canManage && <Alert severity="info">{t('analytics.clickstream.state.readOnly')}</Alert>}
        {entries && entries.length > 0 && (
          <SettingsForm
            key={entries.map((entry) => `${entry.data_type}:${entry.days}`).join('|')}
            id="clickstream-retention-form"
            specs={specs}
            current={current}
            disabled={!canManage}
            busy={updating.loading}
            onSave={async (values) => {
              const policies = Object.entries(changedSettings(specs, current, values)).map(([data_type, days]) => ({ data_type, days: Number(days) }));
              const ok = await saved(t, update({ variables: { policies, reason: values.reason.trim() } }), t('analytics.clickstream.state.saved'));
              if (ok) await refetch();
              return ok;
            }}
          />
        )}
      </QueryState>
    </SectionCard>
  );
}
