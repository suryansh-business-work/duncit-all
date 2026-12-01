import { useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router';
import { useApolloClient } from '@apollo/client/react';
import { Stack } from '@mui/material';
import { DuncitTable, useApolloTableFetch, type DuncitColumn, type Translate } from '@duncit/table';
import { PageHeader } from '@duncit/ui';
import { formatDateTime, useTranslation } from '@duncit/app-settings';
import { generationPath } from '../shared/paths';
import { GENERATION_TABLE, type VideoRow } from './queries';

const getRowId = (row: VideoRow) => row.id;

function buildVideoColumns(t: Translate): DuncitColumn<VideoRow>[] {
  return [
    { field: 'name', headerName: t('shell.common.name'), flex: 1, minWidth: 220, type: 'text' },
    {
      field: 'recordings',
      headerName: t('simulatorStudio.generation.recordings'),
      width: 130,
      type: 'number',
      sortable: false,
      filterable: false,
    },
    { field: 'revision', headerName: t('simulatorStudio.scenarios.version'), width: 110, type: 'number', filterable: false },
    {
      field: 'shared',
      headerName: t('simulatorStudio.recordings.shared'),
      width: 110,
      type: 'boolean',
      sortable: false,
      valueGetter: (row) => (row.shared ? t('shell.common.yes') : t('shell.common.no')),
    },
    {
      field: 'owner_name',
      headerName: t('simulatorStudio.scenarios.owner'),
      width: 160,
      type: 'text',
      sortable: false,
      filterable: false,
    },
    {
      field: 'created_at',
      headerName: t('shell.common.created'),
      width: 180,
      type: 'date',
      filterable: false,
      hide: true,
      valueGetter: (row) => formatDateTime(row.created_at),
    },
    {
      field: 'updated_at',
      headerName: t('shell.common.updated'),
      width: 180,
      type: 'date',
      valueGetter: (row) => formatDateTime(row.updated_at),
    },
  ];
}

/** Tech → App Web Simulator → Video Generation: pick a video to write its script, its voice and its captions. */
export default function GenerationListPage() {
  const { t } = useTranslation();
  const client = useApolloClient();
  const navigate = useNavigate();
  const fetchRows = useApolloTableFetch<VideoRow>(client, GENERATION_TABLE, 'simulatorVideoProjectsTable');
  const columns = useMemo(() => buildVideoColumns(t), [t]);
  const openRow = useCallback((row: VideoRow) => navigate(generationPath(row.id)), [navigate]);
  return (
    <Stack spacing={3}>
      <PageHeader title={t('simulator.nav.generation')} subtitle={t('simulatorStudio.generation.subtitle')} />
      <DuncitTable<VideoRow>
        ariaLabel={t('simulator.nav.generation')}
        tableId="tech-simulator-generation"
        columns={columns}
        fetchRows={fetchRows}
        getRowId={getRowId}
        onRowClick={openRow}
        emptyText={t('simulatorStudio.generation.empty')}
        defaultSort={{ field: 'updated_at', dir: 'desc' }}
        searchPlaceholder={t('simulatorStudio.generation.search')}
      />
    </Stack>
  );
}
