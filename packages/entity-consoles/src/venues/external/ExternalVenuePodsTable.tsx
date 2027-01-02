import { useMemo } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { Box, Chip, Stack, Typography } from '@mui/material';
import { DuncitTable, useApolloTableFetch, type DuncitColumn } from '@duncit/table';
import { useTranslation } from '@duncit/shell';
import { fmtWhen } from '../../pods/monitoring/queries';
import { STATUS_TONE, statusLabels } from '../../pods/host-venue-reviews/values';
import { EXTERNAL_VENUE_PODS_TABLE, type ExternalVenuePodRow } from './queries';

const getRowId = (row: ExternalVenuePodRow) => row.id;

const renderPod = (row: ExternalVenuePodRow) => (
  <Box sx={{ lineHeight: 1.2 }}>
    <Typography variant="body2">{row.pod_title}</Typography>
    <Typography variant="caption" component="div" sx={{ color: 'text.secondary' }}>
      {row.pod_code}
    </Typography>
  </Box>
);

const DERIVED = { sortable: false, filterable: false } as const;

/** Every pod held at one external venue, cancelled ones marked. */
export default function ExternalVenuePodsTable({ venueId }: Readonly<{ venueId: string }>) {
  const { t } = useTranslation();
  const client = useApolloClient();
  const fetchRows = useApolloTableFetch<ExternalVenuePodRow>(
    client,
    EXTERNAL_VENUE_PODS_TABLE,
    'externalVenuePodsTable',
    { extraVariables: { id: venueId } },
    [venueId]
  );
  const columns = useMemo<DuncitColumn<ExternalVenuePodRow>[]>(() => {
    const statuses = statusLabels(t);
    const options = (Object.keys(statuses) as ExternalVenuePodRow['review_status'][]).map((value) => ({ value, label: statuses[value] }));
    const renderStatus = (row: ExternalVenuePodRow) => (
      <Stack direction="row" spacing={0.5}>
        <Chip size="small" label={statuses[row.review_status]} color={STATUS_TONE[row.review_status]} />
        {row.cancelled ? <Chip size="small" variant="outlined" label={t('admin.externalVenues.cancelled')} /> : null}
      </Stack>
    );
    return [
      { field: 'pod_title', headerName: t('admin.externalVenues.colPod'), type: 'text', flex: 1, minWidth: 180, cellRenderer: renderPod, valueGetter: (row) => row.pod_title },
      { field: 'pod_date_time', headerName: t('admin.externalVenues.colPodDate'), type: 'date', width: 180, valueGetter: (row) => fmtWhen(row.pod_date_time) },
      { field: 'host_name', headerName: t('admin.externalVenues.colHost'), type: 'text', ...DERIVED, minWidth: 140, valueGetter: (row) => row.host_name || '—' },
      { field: 'club_name', headerName: t('admin.externalVenues.colClub'), type: 'text', ...DERIVED, minWidth: 140, valueGetter: (row) => row.club_name || '—' },
      { field: 'club_admin_names', headerName: t('admin.externalVenues.colClubAdmin'), type: 'text', ...DERIVED, minWidth: 160, valueGetter: (row) => row.club_admin_names.join(', ') || '—' },
      { field: 'booked_seats', headerName: t('admin.externalVenues.colBooked'), type: 'number', ...DERIVED, width: 110, valueGetter: (row) => row.booked_seats },
      { field: 'attended_seats', headerName: t('admin.externalVenues.colAttended'), type: 'number', ...DERIVED, width: 120, valueGetter: (row) => row.attended_seats },
      { field: 'review_status', headerName: t('admin.externalVenues.colPodReview'), type: 'enum', options, sortable: false, width: 260, cellRenderer: renderStatus, valueGetter: (row) => statuses[row.review_status] },
    ];
  }, [t]);

  return (
    <DuncitTable<ExternalVenuePodRow>
      ariaLabel={t('admin.externalVenues.podsTitle')}
      tableId="external-venue-pods"
      columns={columns}
      fetchRows={fetchRows}
      getRowId={getRowId}
      emptyText={t('admin.externalVenues.podsEmpty')}
      searchPlaceholder={t('admin.externalVenues.podsSearch')}
      defaultSort={{ field: 'pod_date_time', dir: 'desc' }}
    />
  );
}
