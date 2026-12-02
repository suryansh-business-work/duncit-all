import { useMemo } from 'react';
import { useQuery } from '@apollo/client/react';
import { Chip, Stack } from '@mui/material';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import type { DuncitColumn } from '@duncit/table';
import type { ClickstreamHealthPlatform } from '@duncit/gql-types';
import { SectionCard } from '@duncit/ui';
import { asBytes, asCount, platformLabel, type Translate } from '../common/format';
import QueryState from '../common/QueryState';
import RowsTable from '../common/RowsTable';
import { CLICKSTREAM_TRACKING_HEALTH } from './queries';
import { run } from '../common/run';

const STATUS_COLOR: Record<string, 'success' | 'warning' | 'default'> = { OK: 'success', QUIET: 'warning', DISABLED: 'default' };
const STATUS_LABEL: Record<string, string> = {
  OK: 'analytics.clickstream.health.statusOk',
  QUIET: 'analytics.clickstream.health.statusQuiet',
  DISABLED: 'analytics.clickstream.health.statusDisabled',
};

const searchOf = (row: ClickstreamHealthPlatform) => row.platform;

const columns = (t: Translate, when: (at: Date | string) => string): Array<DuncitColumn<ClickstreamHealthPlatform>> => [
  { field: 'platform', headerName: t('analytics.clickstream.col.platform'), type: 'text', flex: 1, minWidth: 130, cellRenderer: (row) => platformLabel(row.platform, t) },
  {
    field: 'status',
    headerName: t('analytics.clickstream.col.status'),
    type: 'text',
    width: 130,
    cellRenderer: (row) => <Chip size="small" color={STATUS_COLOR[row.status] ?? 'default'} label={t(STATUS_LABEL[row.status] ?? row.status)} />,
  },
  { field: 'last_event_at', headerName: t('analytics.clickstream.col.lastEvent'), type: 'text', width: 180, cellRenderer: (row) => (row.last_event_at ? when(row.last_event_at) : '') },
  { field: 'received', headerName: t('analytics.clickstream.col.received'), type: 'number', width: 120, cellRenderer: (row) => asCount(row.received) },
  { field: 'stored', headerName: t('analytics.clickstream.col.stored'), type: 'number', width: 120, cellRenderer: (row) => asCount(row.stored) },
  { field: 'bytes', headerName: t('analytics.clickstream.col.bytes'), type: 'number', width: 120, cellRenderer: (row) => asBytes(row.bytes) },
  {
    field: 'dropped',
    headerName: t('analytics.clickstream.col.dropped'),
    type: 'text',
    flex: 1,
    minWidth: 160,
    sortable: false,
    filterable: false,
    cellRenderer: (row) => row.dropped.map((one) => `${one.key}: ${asCount(one.count)}`).join(', '),
  },
];

/** Whether every platform is sending, what the server kept, and why anything was dropped. */
export default function TrackingHealth() {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  const { data, loading, error, refetch } = useQuery(CLICKSTREAM_TRACKING_HEALTH, { variables: { days: 1 } });
  const health = data?.getClickstreamTrackingHealth;
  const cols = useMemo(() => columns(t, formatDateTime), [t, formatDateTime]);
  return (
    <SectionCard title={t('analytics.clickstream.health.title')} subtitle={t('analytics.clickstream.health.subtitle')}>
      <QueryState loading={loading && !health} error={error} onRetry={() => run(refetch(), 'TrackingHealth')} testId="clickstream-health">
        {health && (
          <Stack spacing={1.5} data-testid="clickstream-health">
            <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', rowGap: 1 }}>
              <Chip label={t('analytics.clickstream.health.configVersion', { vars: { version: health.config_version } })} />
              {health.killed && <Chip color="error" label={t('analytics.clickstream.health.killed')} data-testid="clickstream-health-killed" />}
              {health.throttle !== 'NONE' && (
                <Chip color="warning" label={t('analytics.clickstream.health.throttled', { vars: { level: health.throttle } })} />
              )}
            </Stack>
            <RowsTable
              tableId="clickstream-health-platforms"
              rows={health.platforms}
              columns={cols}
              getRowId={(row) => row.platform}
              searchOf={searchOf}
              ariaLabel={t('analytics.clickstream.health.title')}
            />
          </Stack>
        )}
      </QueryState>
    </SectionCard>
  );
}
