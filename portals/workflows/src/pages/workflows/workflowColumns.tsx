import { Rating, Stack, Typography } from '@mui/material';
import ArchiveOutlinedIcon from '@mui/icons-material/ArchiveOutlined';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import DeleteOutlinedIcon from '@mui/icons-material/DeleteOutlined';
import PauseIcon from '@mui/icons-material/Pause';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import PowerSettingsNewIcon from '@mui/icons-material/PowerSettingsNew';
import { dateColumn, EM_DASH, rowMenuColumn, type DuncitColumn, type RowMenuItem } from '@duncit/table';
import { StatusChip } from '@duncit/ui';
import type { Translate } from '@duncit/shell';
import { formatCount, formatDuration, formatRate } from '../../lib/format';
import { optionsFrom, RUN_STATUS_COLORS, RUN_STATUS_KEYS, SOURCE_KEYS, WORKFLOW_STATUS_COLORS, WORKFLOW_STATUS_KEYS } from '../../lib/labels';
import type { WorkflowRow, WorkflowStatus } from '../../lib/types';

export interface RowActions {
  onRun: (row: WorkflowRow) => void;
  onStatus: (row: WorkflowRow, status: WorkflowStatus) => void;
  onDuplicate: (row: WorkflowRow) => void;
  onDelete: (row: WorkflowRow) => void;
}

interface Options {
  t: Translate;
  locale: string;
  formatDateTime: (date: Date) => string;
  actions: RowActions;
}

const menuOf = (row: WorkflowRow, t: Translate, actions: RowActions): RowMenuItem[] => {
  const active = row.status === 'ACTIVE';
  return [
    { key: 'run', label: t('workflows.list.run'), icon: <PlayArrowIcon fontSize="small" />, onClick: () => actions.onRun(row), disabled: row.status === 'ARCHIVED' || row.status === 'PAUSED' },
    active
      ? { key: 'pause', label: t('workflows.list.pause'), icon: <PauseIcon fontSize="small" />, onClick: () => actions.onStatus(row, 'PAUSED') }
      : { key: 'activate', label: t('workflows.list.activate'), icon: <PowerSettingsNewIcon fontSize="small" />, onClick: () => actions.onStatus(row, 'ACTIVE') },
    { key: 'duplicate', label: t('workflows.list.duplicate'), icon: <ContentCopyIcon fontSize="small" />, onClick: () => actions.onDuplicate(row) },
    { key: 'archive', label: t('workflows.list.archive'), icon: <ArchiveOutlinedIcon fontSize="small" />, onClick: () => actions.onStatus(row, 'ARCHIVED'), disabled: row.status === 'ARCHIVED' },
    { key: 'delete', label: t('workflows.common.delete'), icon: <DeleteOutlinedIcon fontSize="small" />, onClick: () => actions.onDelete(row), destructive: true },
  ];
};

function RatingCell({ row, t }: Readonly<{ row: WorkflowRow; t: Translate }>) {
  if (row.rating === null) return <span>{EM_DASH}</span>;
  const label = t('workflows.list.ratingCount', { vars: { stars: row.rating.toFixed(1), count: row.rating_count } });
  return (
    <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', height: '100%' }}>
      <Rating size="small" readOnly precision={0.5} value={row.rating} aria-label={label} />
      <Typography variant="caption">{label}</Typography>
    </Stack>
  );
}

/** Sort and filter flags follow what the server's table config answers. */
export function buildWorkflowColumns({ t, locale, formatDateTime, actions }: Options): DuncitColumn<WorkflowRow>[] {
  const moment = (iso: string | null) => (iso ? formatDateTime(new Date(iso)) : EM_DASH);
  return [
    { field: 'name', headerName: t('workflows.list.colName'), type: 'text', flex: 1, minWidth: 240 },
    {
      field: 'status',
      headerName: t('workflows.list.colStatus'),
      type: 'enum',
      options: optionsFrom(WORKFLOW_STATUS_KEYS, t),
      width: 120,
      valueGetter: (row) => t(WORKFLOW_STATUS_KEYS[row.status]),
      cellRenderer: (row) => <StatusChip status={row.status} colorMap={WORKFLOW_STATUS_COLORS} label={t(WORKFLOW_STATUS_KEYS[row.status])} />,
    },
    { field: 'run_count', headerName: t('workflows.list.colRuns'), type: 'number', width: 100, valueGetter: (row) => formatCount(row.run_count, locale) },
    { field: 'success_rate', headerName: t('workflows.list.colSuccess'), type: 'number', width: 120, sortable: false, filterable: false, valueGetter: (row) => formatRate(row.success_rate, t) },
    {
      field: 'effectiveness',
      headerName: t('workflows.list.colEffect'),
      type: 'number',
      width: 140,
      sortable: false,
      filterable: false,
      valueGetter: (row) => (row.effectiveness === null ? t('workflows.common.notMeasured') : Math.round(row.effectiveness)),
    },
    { field: 'rating', headerName: t('workflows.list.colRating'), type: 'number', width: 190, sortable: false, filterable: false, cellRenderer: (row) => <RatingCell row={row} t={t} /> },
    { field: 'average_ms', headerName: t('workflows.list.colTime'), type: 'number', width: 130, sortable: false, filterable: false, valueGetter: (row) => formatDuration(row.average_ms, t) },
    { field: 'next_run_at', headerName: t('workflows.list.colNext'), type: 'date', width: 180, sortable: false, filterable: false, valueGetter: (row) => moment(row.next_run_at) },
    {
      field: 'last_run_at',
      headerName: t('workflows.list.colLast'),
      type: 'date',
      width: 180,
      valueGetter: (row) => moment(row.last_run_at),
    },
    {
      field: 'last_status',
      headerName: t('workflows.runs.colStatus'),
      type: 'enum',
      options: optionsFrom(RUN_STATUS_KEYS, t),
      width: 120,
      hide: true,
      sortable: false,
      valueGetter: (row) => (row.last_status ? t(RUN_STATUS_KEYS[row.last_status]) : EM_DASH),
      cellRenderer: (row) => (row.last_status ? <StatusChip status={row.last_status} colorMap={RUN_STATUS_COLORS} label={t(RUN_STATUS_KEYS[row.last_status])} /> : EM_DASH),
    },
    { field: 'owner_name', headerName: t('workflows.list.colOwner'), type: 'text', width: 150, hide: true, sortable: false, filterable: false },
    { field: 'source', headerName: t('workflows.list.colSource'), type: 'enum', options: optionsFrom(SOURCE_KEYS, t), width: 150, hide: true, sortable: false, valueGetter: (row) => t(SOURCE_KEYS[row.source] ?? row.source) },
    dateColumn<WorkflowRow>({ field: 'updated_at', headerName: t('workflows.list.colUpdated'), hide: false }),
    rowMenuColumn<WorkflowRow>({ ariaLabel: (row) => `${t('workflows.common.more')}: ${row.name}`, items: (row) => menuOf(row, t, actions) }),
  ];
}
