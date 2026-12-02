import { useMemo } from 'react';
import { useQuery } from '@apollo/client/react';
import { Stack } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import type { ClickstreamFilterInput, ClickstreamScreenDropoff } from '@duncit/gql-types';
import type { DuncitColumn } from '@duncit/table';
import { DistributionCard, SectionCard } from '@duncit/ui';
import { asCount, asShare, type Translate } from '../common/format';
import KpiGrid from '../common/KpiGrid';
import QueryState from '../common/QueryState';
import RowsTable from '../common/RowsTable';
import { CLICKSTREAM_DROPOFF } from './queries';
import { run } from '../common/run';

const searchOf = (row: ClickstreamScreenDropoff) => row.screen_name;

const columns = (t: Translate): Array<DuncitColumn<ClickstreamScreenDropoff>> => [
  { field: 'screen_name', headerName: t('analytics.clickstream.col.screen'), type: 'text', flex: 1, minWidth: 180 },
  { field: 'sessions', headerName: t('analytics.clickstream.col.sessions'), type: 'number', width: 120, cellRenderer: (row) => asCount(row.sessions) },
  { field: 'exits', headerName: t('analytics.clickstream.col.exits'), type: 'number', width: 110, cellRenderer: (row) => asCount(row.exits) },
  { field: 'exit_rate', headerName: t('analytics.clickstream.col.exitRate'), type: 'number', width: 120, cellRenderer: (row) => asShare(row.exit_rate) },
];

/** Where sessions end, and bookings started on the device that never became a joined pod. */
export default function DropoffTab({ filter }: Readonly<{ filter: ClickstreamFilterInput }>) {
  const { t } = useTranslation();
  const { data, loading, error, refetch } = useQuery(CLICKSTREAM_DROPOFF, { variables: { filter } });
  const dropoff = data?.getClickstreamDropoffAnalysis;
  const cols = useMemo(() => columns(t), [t]);
  return (
    <QueryState loading={loading && !dropoff} error={error} onRetry={() => run(refetch(), 'DropoffTab')} testId="clickstream-dropoff">
      {dropoff && (
        <Stack spacing={2} data-testid="clickstream-dropoff">
          <KpiGrid
            testId="clickstream-booking-kpis"
            tiles={[
              { id: 'started', label: t('analytics.clickstream.dropoff.started'), value: asCount(dropoff.booking.started) },
              { id: 'completed', label: t('analytics.clickstream.dropoff.completed'), value: asCount(dropoff.booking.completed) },
              { id: 'abandoned', label: t('analytics.clickstream.dropoff.abandoned'), value: asCount(dropoff.booking.abandoned), hint: t('analytics.clickstream.dropoff.abandonedHint') },
            ]}
          />
          <Stack direction={{ xs: 'column', lg: 'row' }} spacing={2}>
            <SectionCard title={t('analytics.clickstream.dropoff.screens')}>
              <RowsTable tableId="clickstream-dropoff-screens" rows={dropoff.screens} columns={cols} getRowId={(row) => row.screen_name} searchOf={searchOf} ariaLabel={t('analytics.clickstream.dropoff.screens')} />
            </SectionCard>
            <DistributionCard title={t('analytics.clickstream.dropoff.bookingExits')} buckets={dropoff.booking.by_exit_screen} emptyText={t('analytics.clickstream.state.empty')} />
          </Stack>
        </Stack>
      )}
    </QueryState>
  );
}
