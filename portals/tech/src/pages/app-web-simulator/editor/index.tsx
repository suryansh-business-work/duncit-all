import { useCallback, useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { useApolloClient, useMutation } from '@apollo/client/react';
import { Stack } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { DuncitButton } from '@duncit/buttons';
import { DuncitTable, useApolloTableFetch, type DuncitColumn, type Translate } from '@duncit/table';
import { PageHeader } from '@duncit/ui';
import { formatDateTime, useTranslation } from '@duncit/app-settings';
import { videoPath } from '../shared/paths';
import { useSimulatorAccess } from '../shared/access';
import { useSimulatorAction } from '../shared/useSimulatorAction';
import { CreateVideoFormBody, toProjectInput, type CreateVideoForm } from './create-video';
import EditorDialog from './EditorDialog';
import { CREATE_VIDEO, VIDEOS_TABLE, type VideoRow } from './queries';

const getRowId = (row: VideoRow) => row.id;

const columnsFor = (t: Translate, onOpen: (row: VideoRow) => void): DuncitColumn<VideoRow>[] => [
  { field: 'name', headerName: t('shell.common.name'), type: 'text', flex: 2, minWidth: 200 },
  { field: 'owner_name', headerName: t('simulatorEditor.videos.owner'), type: 'text', sortable: false, filterable: false, flex: 1, minWidth: 140 },
  { field: 'recordings', headerName: t('simulatorEditor.videos.recordings'), type: 'number', sortable: false, filterable: false, width: 120 },
  {
    field: 'shared',
    headerName: t('simulatorEditor.videos.shared'),
    type: 'boolean',
    sortable: false,
    width: 120,
    valueGetter: (row) => (row.shared ? t('simulatorEditor.videos.sharedYes') : t('simulatorEditor.videos.sharedNo')),
  },
  { field: 'updated_at', headerName: t('simulatorEditor.videos.updated'), type: 'date', width: 190, valueGetter: (row) => formatDateTime(row.updated_at) },
  {
    field: 'actions',
    headerName: t('shell.common.actions'),
    type: 'actions',
    width: 110,
    cellRenderer: (row) => (
      <DuncitButton size="small" onClick={() => onOpen(row)} aria-label={t('simulatorEditor.videos.openNamed', { vars: { name: row.name } })} data-testid={`simulator-open-${row.id}`}>
        {t('simulatorEditor.videos.open')}
      </DuncitButton>
    ),
  },
];

/** The videos a person may edit, and a new one from what was recorded. */
export default function VideosPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const client = useApolloClient();
  const { can } = useSimulatorAccess();
  const [creating, setCreating] = useState(false);
  const [createVideo] = useMutation(CREATE_VIDEO);
  const { run, busy } = useSimulatorAction('SimulatorVideos');
  const fetchRows = useApolloTableFetch<VideoRow>(client, VIDEOS_TABLE, 'simulatorVideoProjectsTable');
  const open = useCallback((row: Pick<VideoRow, 'id'>) => navigate(videoPath(row.id)), [navigate]);
  const columns = useMemo(() => columnsFor(t, open), [open, t]);
  const close = () => setCreating(false);

  const create = async (values: CreateVideoForm) => {
    const result = await run('create', () => createVideo({ variables: { input: toProjectInput(values) } }), t('simulatorEditor.create.done'));
    const project = result?.data?.createSimulatorVideoProject;
    if (project) open(project);
  };

  // A video is made of recordings, so making one needs to see them.
  const toolbarActions = can('simulator.recordings.view') ? (
    <DuncitButton size="small" variant="contained" startIcon={<AddIcon />} onClick={() => setCreating(true)} data-testid="simulator-new-video">
      {t('simulatorEditor.videos.create')}
    </DuncitButton>
  ) : undefined;

  return (
    <Stack spacing={3}>
      <PageHeader title={t('simulator.nav.editor')} subtitle={t('simulatorEditor.videos.subtitle')} />
      <DuncitTable<VideoRow>
        ariaLabel={t('simulator.nav.editor')}
        tableId="tech-simulator-videos"
        columns={columns}
        fetchRows={fetchRows}
        getRowId={getRowId}
        onRowClick={open}
        toolbarActions={toolbarActions}
        defaultSort={{ field: 'updated_at', dir: 'desc' }}
        emptyText={t('simulatorEditor.videos.empty')}
        searchPlaceholder={t('simulatorEditor.videos.search')}
      />
      {creating && (
        <EditorDialog wide title={t('simulatorEditor.create.title')} onClose={close}>
          <CreateVideoFormBody busy={busy} onSubmit={create} onCancel={close} />
        </EditorDialog>
      )}
    </Stack>
  );
}
