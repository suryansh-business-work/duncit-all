import { Stack, Typography } from '@mui/material';
import DeleteOutlinedIcon from '@mui/icons-material/DeleteOutlined';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import HistoryIcon from '@mui/icons-material/History';
import ToggleOffOutlinedIcon from '@mui/icons-material/ToggleOffOutlined';
import ToggleOnIcon from '@mui/icons-material/ToggleOn';
import { EM_DASH, rowMenuColumn, type DuncitColumn, type RowMenuItem } from '@duncit/table';
import { StatusChip } from '@duncit/ui';
import type { Translate } from '@duncit/shell';
import { formatCount } from '../../lib/format';
import type { Schedule } from '../../lib/types';
import { whenText } from './cron';

export interface ScheduleActions {
  onEdit: (row: Schedule) => void;
  onToggle: (row: Schedule) => void;
  onLastRun: (row: Schedule) => void;
  onDelete: (row: Schedule) => void;
}

interface Options {
  t: Translate;
  locale: string;
  formatDateTime: (date: Date) => string;
  actions: ScheduleActions;
}

const menuOf = (row: Schedule, t: Translate, actions: ScheduleActions): RowMenuItem[] => [
  { key: 'edit', label: t('workflows.schedule.edit'), icon: <EditOutlinedIcon fontSize="small" />, onClick: () => actions.onEdit(row) },
  row.enabled
    ? { key: 'off', label: t('workflows.schedule.disable'), icon: <ToggleOffOutlinedIcon fontSize="small" />, onClick: () => actions.onToggle(row) }
    : { key: 'on', label: t('workflows.schedule.enable'), icon: <ToggleOnIcon fontSize="small" />, onClick: () => actions.onToggle(row) },
  { key: 'last', label: t('workflows.schedule.lastRun'), icon: <HistoryIcon fontSize="small" />, onClick: () => actions.onLastRun(row), disabled: !row.last_run_id },
  { key: 'delete', label: t('workflows.common.delete'), icon: <DeleteOutlinedIcon fontSize="small" />, onClick: () => actions.onDelete(row), destructive: true },
];

/** Switched on, and whether its workflow is active too: without that it starts nothing. */
function EnabledCell({ row, t }: Readonly<{ row: Schedule; t: Translate }>) {
  const idle = row.enabled && row.workflow_status !== 'ACTIVE';
  return (
    <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', height: '100%' }}>
      <StatusChip status={row.enabled ? 'ON' : 'OFF'} colorMap={{ ON: idle ? 'warning' : 'success', OFF: 'default' }} label={t(row.enabled ? 'workflows.schedule.on' : 'workflows.schedule.off')} />
      {idle ? (
        <Typography variant="caption" noWrap title={t('workflows.schedule.notActive')}>
          {t('workflows.schedule.notActive')}
        </Typography>
      ) : null}
    </Stack>
  );
}

/** Sort and filter flags follow what the server's table config answers. */
export function buildScheduleColumns({ t, locale, formatDateTime, actions }: Options): DuncitColumn<Schedule>[] {
  const moment = (iso: string | null) => (iso ? formatDateTime(new Date(iso)) : EM_DASH);
  return [
    { field: 'workflow_name', headerName: t('workflows.schedule.colWorkflow'), type: 'text', flex: 1, minWidth: 200, sortable: false, filterable: false },
    { field: 'name', headerName: t('workflows.schedule.colName'), type: 'text', width: 180, filterable: false, valueGetter: (row) => row.name || EM_DASH },
    { field: 'cron', headerName: t('workflows.schedule.colWhen'), type: 'text', width: 240, filterable: false, valueGetter: (row) => `${whenText(row.cron, t)} (${row.timezone})` },
    { field: 'enabled', headerName: t('workflows.schedule.colEnabled'), type: 'boolean', width: 170, cellRenderer: (row) => <EnabledCell row={row} t={t} /> },
    { field: 'next_run_at', headerName: t('workflows.schedule.colNext'), type: 'date', width: 180, valueGetter: (row) => moment(row.next_run_at) },
    { field: 'last_run_at', headerName: t('workflows.schedule.colLast'), type: 'date', width: 180, valueGetter: (row) => moment(row.last_run_at) },
    { field: 'run_count', headerName: t('workflows.schedule.colRuns'), type: 'number', width: 100, valueGetter: (row) => formatCount(row.run_count, locale) },
    { field: 'last_note', headerName: t('workflows.schedule.colNote'), type: 'text', width: 220, sortable: false, filterable: false, valueGetter: (row) => row.last_note || EM_DASH },
    rowMenuColumn<Schedule>({ ariaLabel: (row) => `${t('workflows.common.more')}: ${row.workflow_name}`, items: (row) => menuOf(row, t, actions) }),
  ];
}
