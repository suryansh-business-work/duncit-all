import { EM_DASH, type DuncitColumn, type Translate } from '@duncit/table';
import { formatDateTime } from '@duncit/app-settings';
import { clock, fileSize, pixels } from '../shared/format';
import { optionsOf } from '../shared/labels';
import { RENDER_STATUS_KEY } from './labels';
import type { RenderRow } from './queries';
import RenderProgress from './RenderProgress';

const renderStatus = (row: RenderRow) => <RenderProgress render={row} />;

/** Only what the server can sort and filter on is offered to sort and filter. */
export function buildRenderColumns(t: Translate): DuncitColumn<RenderRow>[] {
  return [
    { field: 'project_name', headerName: t('simulatorStudio.renders.video'), flex: 1, minWidth: 220, type: 'text' },
    {
      field: 'status',
      headerName: t('shell.common.status'),
      width: 260,
      type: 'enum',
      options: optionsOf(RENDER_STATUS_KEY, t),
      cellRenderer: renderStatus,
    },
    {
      field: 'revision',
      headerName: t('simulatorStudio.scenarios.version'),
      width: 110,
      type: 'number',
      sortable: false,
      filterable: false,
    },
    {
      field: 'width',
      headerName: t('simulatorStudio.recordings.size'),
      width: 140,
      type: 'text',
      sortable: false,
      filterable: false,
      valueGetter: (row) => pixels(row.width, row.height),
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
      width: 120,
      type: 'number',
      filterable: false,
      valueGetter: (row) => (row.size_bytes > 0 ? fileSize(row.size_bytes) : EM_DASH),
    },
    {
      field: 'attempts',
      headerName: t('simulatorStudio.renders.attempts'),
      width: 100,
      type: 'number',
      sortable: false,
      filterable: false,
    },
    {
      field: 'error_code',
      headerName: t('simulatorStudio.runs.error'),
      width: 170,
      type: 'text',
      sortable: false,
      filterable: false,
      valueGetter: (row) => row.error_code || EM_DASH,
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
    {
      field: 'finished_at',
      headerName: t('simulatorStudio.runs.finishedAt'),
      width: 180,
      type: 'date',
      filterable: false,
      valueGetter: (row) => (row.finished_at ? formatDateTime(row.finished_at) : EM_DASH),
    },
  ];
}
