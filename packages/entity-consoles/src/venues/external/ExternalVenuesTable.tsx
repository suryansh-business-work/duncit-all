import { useMemo } from 'react';
import { Link as RouterLink } from 'react-router';
import { Box, Chip, Link, Typography } from '@mui/material';
import { DuncitTable, type DuncitColumn, type TableFetch } from '@duncit/table';
import { useTranslation } from '@duncit/shell';
import { fmtWhen } from '../../pods/monitoring/queries';
import { STATUS_TONE, statusLabels } from '../../pods/host-venue-reviews/values';
import type { ExternalVenueRow } from './queries';

const getRowId = (row: ExternalVenueRow) => row.id;

/** The place's name, opening its record, over the address its host typed. */
const renderVenue = (row: ExternalVenueRow) => (
  <Box sx={{ lineHeight: 1.2 }}>
    <Link component={RouterLink} to={`/external-venues/${row.id}`} variant="body2" sx={{ fontWeight: 600 }}>
      {row.name}
    </Link>
    <Typography variant="caption" component="div" noWrap sx={{ color: 'text.secondary' }}>
      {row.address}
    </Typography>
  </Box>
);

/** Joined or totalled per page, so the server cannot order or match on it. */
const DERIVED = { sortable: false, filterable: false } as const;

/** One row per place, most recently used first. */
export default function ExternalVenuesTable({
  fetchRows,
  onOpen,
}: Readonly<{ fetchRows: TableFetch<ExternalVenueRow>; onOpen: (row: ExternalVenueRow) => void }>) {
  const { t } = useTranslation();
  const columns = useMemo<DuncitColumn<ExternalVenueRow>[]>(() => {
    const statuses = statusLabels(t);
    const renderStatus = (row: ExternalVenueRow) => (
      <Chip size="small" label={statuses[row.latest_status]} color={STATUS_TONE[row.latest_status]} />
    );
    const options = (Object.keys(statuses) as ExternalVenueRow['latest_status'][]).map((value) => ({ value, label: statuses[value] }));
    return [
      { field: 'venue_name', headerName: t('admin.externalVenues.colVenue'), type: 'text', flex: 1, minWidth: 220, cellRenderer: renderVenue, valueGetter: (row) => row.name },
      { field: 'city_name', headerName: t('admin.externalVenues.colCity'), type: 'text', ...DERIVED, width: 130, valueGetter: (row) => row.city_name || '—' },
      { field: 'pods_count', headerName: t('admin.externalVenues.colPods'), type: 'number', width: 110, valueGetter: (row) => row.pods_count },
      { field: 'hosts_count', headerName: t('admin.externalVenues.colHosts'), type: 'number', filterable: false, width: 110, valueGetter: (row) => row.hosts_count },
      { field: 'booked_seats', headerName: t('admin.externalVenues.colBooked'), type: 'number', ...DERIVED, width: 110, valueGetter: (row) => row.booked_seats },
      { field: 'attended_seats', headerName: t('admin.externalVenues.colAttended'), type: 'number', ...DERIVED, width: 120, valueGetter: (row) => row.attended_seats },
      { field: 'review_status', headerName: t('admin.externalVenues.colReview'), type: 'enum', options, sortable: false, width: 170, cellRenderer: renderStatus, valueGetter: (row) => statuses[row.latest_status] },
      { field: 'last_used_at', headerName: t('admin.externalVenues.colLastUsed'), type: 'date', width: 180, valueGetter: (row) => fmtWhen(row.last_used_at) },
    ];
  }, [t]);

  return (
    <DuncitTable<ExternalVenueRow>
      ariaLabel={t('admin.externalVenues.title')}
      tableId="external-venues"
      columns={columns}
      fetchRows={fetchRows}
      getRowId={getRowId}
      onRowClick={onOpen}
      emptyText={t('admin.externalVenues.empty')}
      searchPlaceholder={t('admin.externalVenues.search')}
      defaultSort={{ field: 'last_used_at', dir: 'desc' }}
    />
  );
}
