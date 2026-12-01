import { Chip, Stack, Typography } from '@mui/material';
import type { DuncitColumn, Translate } from '@duncit/table';
import { StatusChip } from '@duncit/ui';
import { formatDateTime } from '@duncit/app-settings';
import EnvironmentChip from '../shared/EnvironmentChip';
import { clock, fileSize, pixels } from '../shared/format';
import { ENVIRONMENT_KEY, labelOf, optionsOf } from '../shared/labels';
import { PRIVACY_COLOR, PRIVACY_KEY, RECORDING_STATUS_COLOR, RECORDING_STATUS_KEY } from './labels';
import type { RecordingRow } from './queries';

const renderEnvironment = (row: RecordingRow) => <EnvironmentChip environment={row.environment} />;

/** Only what the server can sort and filter on is offered to sort and filter. */
export function buildRecordingColumns(t: Translate): DuncitColumn<RecordingRow>[] {
  const yes = t('shell.common.yes');
  const no = t('shell.common.no');
  return [
    { field: 'title', headerName: t('simulatorStudio.recordings.title'), flex: 1, minWidth: 220, type: 'text' },
    {
      field: 'application_name',
      headerName: t('simulatorStudio.scenarios.application'),
      width: 160,
      type: 'text',
      filterable: false,
    },
    {
      field: 'environment',
      headerName: t('simulatorStudio.scenarios.environment'),
      width: 140,
      type: 'enum',
      options: optionsOf(ENVIRONMENT_KEY, t),
      cellRenderer: renderEnvironment,
    },
    { field: 'device_name', headerName: t('simulatorStudio.run.device'), width: 150, type: 'text', filterable: false },
    {
      field: 'status',
      headerName: t('shell.common.status'),
      width: 130,
      type: 'enum',
      options: optionsOf(RECORDING_STATUS_KEY, t),
      cellRenderer: (row) => (
        <StatusChip status={row.status} colorMap={RECORDING_STATUS_COLOR} label={labelOf(RECORDING_STATUS_KEY, row.status, t)} />
      ),
    },
    {
      field: 'privacy_status',
      headerName: t('simulatorStudio.recordings.privacy'),
      width: 150,
      type: 'enum',
      options: optionsOf(PRIVACY_KEY, t),
      cellRenderer: (row) => (
        <StatusChip status={row.privacy_status} colorMap={PRIVACY_COLOR} label={labelOf(PRIVACY_KEY, row.privacy_status, t)} />
      ),
    },
    {
      field: 'width',
      headerName: t('simulatorStudio.recordings.size'),
      width: 190,
      type: 'text',
      sortable: false,
      filterable: false,
      cellRenderer: (row) => (
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
          <Typography variant="body2">{pixels(row.width, row.height)}</Typography>
          {row.upscaled && <Chip size="small" variant="outlined" color="warning" label={t('simulatorStudio.recordings.upscaled')} />}
        </Stack>
      ),
    },
    {
      field: 'duration_ms',
      headerName: t('simulatorStudio.recordings.length'),
      width: 110,
      type: 'number',
      filterable: false,
      valueGetter: (row) => clock(row.duration_ms),
    },
    {
      field: 'size_bytes',
      headerName: t('simulatorStudio.recordings.fileSize'),
      width: 110,
      type: 'number',
      filterable: false,
      valueGetter: (row) => fileSize(row.size_bytes),
    },
    {
      field: 'shared',
      headerName: t('simulatorStudio.recordings.shared'),
      width: 110,
      type: 'boolean',
      sortable: false,
      valueGetter: (row) => (row.shared ? yes : no),
    },
    {
      field: 'owner_name',
      headerName: t('simulatorStudio.scenarios.owner'),
      width: 150,
      type: 'text',
      sortable: false,
      filterable: false,
    },
    {
      field: 'created_at',
      headerName: t('shell.common.created'),
      width: 180,
      type: 'date',
      valueGetter: (row) => formatDateTime(row.created_at),
    },
  ];
}
