import { Stack } from '@mui/material';
import { EM_DASH, type DuncitColumn } from '@duncit/table';
import { StatusChip } from '@duncit/ui';
import type { Translate } from '@duncit/shell';
import { formatCount, formatDuration } from '../../lib/format';
import { MODE_KEYS, optionsFrom, RUN_STATUS_COLORS, RUN_STATUS_KEYS, TRIGGER_KEYS } from '../../lib/labels';
import type { RunRow } from '../../lib/types';

interface Options {
  t: Translate;
  locale: string;
  formatDateTime: (date: Date) => string;
}

/** Sort and filter flags follow what the server's table config answers. */
export function buildRunColumns({ t, locale, formatDateTime }: Options): DuncitColumn<RunRow>[] {
  const moment = (iso: string | null) => (iso ? formatDateTime(new Date(iso)) : EM_DASH);
  return [
    { field: 'workflow_name', headerName: t('workflows.runs.colWorkflow'), type: 'text', flex: 1, minWidth: 220, filterable: false },
    {
      field: 'status',
      headerName: t('workflows.runs.colStatus'),
      type: 'enum',
      options: optionsFrom(RUN_STATUS_KEYS, t),
      width: 130,
      valueGetter: (row) => t(RUN_STATUS_KEYS[row.status]),
      cellRenderer: (row) => <StatusChip status={row.status} colorMap={RUN_STATUS_COLORS} label={t(RUN_STATUS_KEYS[row.status])} />,
    },
    {
      field: 'no_output',
      headerName: t('workflows.runs.noOutput'),
      type: 'boolean',
      width: 120,
      sortable: false,
      valueGetter: (row) => t(row.no_output ? 'workflows.common.yes' : 'workflows.common.no'),
      cellRenderer: (row) => (
        <Stack sx={{ height: '100%', justifyContent: 'center', alignItems: 'flex-start' }}>{row.no_output ? <StatusChip status="EMPTY" colorMap={{ EMPTY: 'warning' }} variant="outlined" label={t('workflows.runs.noOutput')} /> : EM_DASH}</Stack>
      ),
    },
    { field: 'mode', headerName: t('workflows.runs.colMode'), type: 'enum', options: optionsFrom(MODE_KEYS, t), width: 100, sortable: false, valueGetter: (row) => t(MODE_KEYS[row.mode]) },
    {
      field: 'trigger',
      headerName: t('workflows.runs.colTrigger'),
      type: 'enum',
      options: optionsFrom(TRIGGER_KEYS, t),
      width: 200,
      sortable: false,
      valueGetter: (row) => [t(TRIGGER_KEYS[row.trigger] ?? row.trigger), row.started_by_name].filter(Boolean).join(', '),
    },
    { field: 'active_ms', headerName: t('workflows.runs.colTime'), type: 'number', width: 120, valueGetter: (row) => formatDuration(row.active_ms, t) },
    { field: 'changes', headerName: t('workflows.runs.colChanges'), type: 'number', width: 110, valueGetter: (row) => formatCount(row.changes, locale) },
    { field: 'tokens_used', headerName: t('workflows.runs.colTokens'), type: 'number', width: 120, valueGetter: (row) => formatCount(row.tokens_used, locale) },
    { field: 'created_at', headerName: t('workflows.runs.colStarted'), type: 'date', width: 180, valueGetter: (row) => moment(row.created_at) },
    { field: 'finished_at', headerName: t('workflows.runs.colEnded'), type: 'date', width: 180, valueGetter: (row) => moment(row.finished_at) },
  ];
}
