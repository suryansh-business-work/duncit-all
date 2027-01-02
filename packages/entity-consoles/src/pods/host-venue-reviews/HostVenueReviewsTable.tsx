import { useMemo } from 'react';
import { Link as RouterLink } from 'react-router';
import { Box, Chip, Link, Typography } from '@mui/material';
import { DuncitTable, type DuncitColumn, type TableFetch } from '@duncit/table';
import { useTranslation } from '@duncit/shell';
import { fmtWhen } from '../monitoring/queries';
import type { HostVenueReviewRow } from './queries';
import { GOOGLE_TONE, STATUS_TONE, confidenceText, googleLabel, googleLabels, statusLabels } from './values';

const getRowId = (row: HostVenueReviewRow) => row.id;

/** The venue's name, opening its review, over the address the host gave. */
const renderVenue = (row: HostVenueReviewRow) => (
  <Box sx={{ lineHeight: 1.2 }}>
    <Link component={RouterLink} to={`/host-venue-reviews/${row.id}`} variant="body2" sx={{ fontWeight: 600 }}>
      {row.venue_name}
    </Link>
    <Typography variant="caption" component="div" noWrap sx={{ color: 'text.secondary' }}>
      {row.venue_address}
    </Typography>
  </Box>
);

const renderPod = (row: HostVenueReviewRow) => (
  <Box sx={{ lineHeight: 1.2 }}>
    <Link component={RouterLink} to={`/pods/${row.id}`} variant="body2">
      {row.pod_title}
    </Link>
    <Typography variant="caption" component="div" sx={{ color: 'text.secondary' }}>
      {row.pod_code}
    </Typography>
  </Box>
);

/** A column the server cannot order or match on: its value is joined or derived per row. */
const DERIVED = { sortable: false, filterable: false } as const;

/** Every pod held at a host's own venue, newest submission first. */
export default function HostVenueReviewsTable({ fetchRows }: Readonly<{ fetchRows: TableFetch<HostVenueReviewRow> }>) {
  const { t } = useTranslation();
  const columns = useMemo<DuncitColumn<HostVenueReviewRow>[]>(() => {
    const statuses = statusLabels(t);
    const google = googleLabels(t);
    const options = <K extends string>(labels: Record<K, string>) =>
      (Object.keys(labels) as K[]).map((value) => ({ value, label: labels[value] }));
    const renderStatus = (row: HostVenueReviewRow) => (
      <Chip size="small" label={statuses[row.review_status]} color={STATUS_TONE[row.review_status]} />
    );
    const renderGoogle = (row: HostVenueReviewRow) => (
      <Chip
        size="small"
        variant="outlined"
        label={googleLabel(row.google_status, t)}
        color={row.google_status ? GOOGLE_TONE[row.google_status] : 'default'}
      />
    );
    return [
      { field: 'venue_name', headerName: t('admin.hostVenueReviews.colVenue'), type: 'text', flex: 1, minWidth: 220, cellRenderer: renderVenue, valueGetter: (row) => row.venue_name },
      { field: 'pod_title', headerName: t('admin.hostVenueReviews.colPod'), type: 'text', flex: 1, minWidth: 180, cellRenderer: renderPod, valueGetter: (row) => row.pod_title },
      { field: 'host_name', headerName: t('admin.hostVenueReviews.colHost'), type: 'text', ...DERIVED, minWidth: 150, valueGetter: (row) => row.host_name || '—' },
      { field: 'city_name', headerName: t('admin.hostVenueReviews.colCity'), type: 'text', ...DERIVED, width: 130, valueGetter: (row) => row.city_name || '—' },
      { field: 'ai_confidence', headerName: t('admin.hostVenueReviews.colAi'), type: 'number', filterable: false, width: 150, valueGetter: (row) => confidenceText(row.ai_confidence, t) },
      { field: 'google_status', headerName: t('admin.hostVenueReviews.colGoogle'), type: 'enum', options: options(google), sortable: false, width: 160, cellRenderer: renderGoogle, valueGetter: (row) => googleLabel(row.google_status, t) },
      { field: 'review_status', headerName: t('shell.common.status'), type: 'enum', options: options(statuses), sortable: false, width: 140, cellRenderer: renderStatus, valueGetter: (row) => statuses[row.review_status] },
      { field: 'pod_date_time', headerName: t('admin.hostVenueReviews.colPodDate'), type: 'date', width: 170, valueGetter: (row) => fmtWhen(row.pod_date_time) },
      { field: 'submitted_at', headerName: t('admin.hostVenueReviews.colSubmitted'), type: 'date', filterable: false, width: 170, valueGetter: (row) => fmtWhen(row.submitted_at) },
    ];
  }, [t]);

  return (
    <DuncitTable<HostVenueReviewRow>
      ariaLabel={t('admin.hostVenueReviews.title')}
      tableId="host-venue-reviews"
      columns={columns}
      fetchRows={fetchRows}
      getRowId={getRowId}
      emptyText={t('admin.hostVenueReviews.empty')}
      searchPlaceholder={t('admin.hostVenueReviews.search')}
      defaultSort={{ field: 'submitted_at', dir: 'desc' }}
    />
  );
}
