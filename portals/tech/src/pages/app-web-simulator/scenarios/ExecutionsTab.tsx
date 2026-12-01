import { useCallback, useMemo } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { DuncitTable, EM_DASH, useApolloTableFetch, type DuncitColumn, type Translate } from '@duncit/table';
import { StatusChip } from '@duncit/ui';
import { formatDateTime, useTranslation } from '@duncit/app-settings';
import { ACTOR_KEY, labelOf, optionsOf } from '../shared/labels';
import { RUN_STATUS_COLOR, RUN_STATUS_KEY } from './labels';
import { EXECUTIONS_TABLE, type RunRow } from './runQueries';

const getRowId = (row: RunRow) => row.id;

function buildRunColumns(t: Translate): DuncitColumn<RunRow>[] {
  return [
    { field: 'scenario_name', headerName: t('simulatorStudio.runs.scenario'), flex: 1, minWidth: 200, type: 'text', filterable: false },
    { field: 'version', headerName: t('simulatorStudio.scenarios.version'), width: 100, type: 'number', sortable: false, filterable: false },
    {
      field: 'status',
      headerName: t('shell.common.status'),
      width: 130,
      type: 'enum',
      options: optionsOf(RUN_STATUS_KEY, t),
      cellRenderer: (row) => (
        <StatusChip status={row.status} colorMap={RUN_STATUS_COLOR} label={labelOf(RUN_STATUS_KEY, row.status, t)} />
      ),
    },
    {
      field: 'done_steps',
      headerName: t('simulatorStudio.runs.steps'),
      width: 110,
      type: 'text',
      sortable: false,
      filterable: false,
      valueGetter: (row) => t('simulatorStudio.runs.stepsOf', { vars: { done: row.done_steps, total: row.total_steps } }),
    },
    {
      field: 'started_by',
      headerName: t('simulatorStudio.runs.startedBy'),
      width: 130,
      type: 'enum',
      options: optionsOf(ACTOR_KEY, t),
      sortable: false,
      valueGetter: (row) => labelOf(ACTOR_KEY, row.started_by, t),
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
      field: 'started_at',
      headerName: t('simulatorStudio.runs.startedAt'),
      width: 180,
      type: 'date',
      valueGetter: (row) => formatDateTime(row.started_at),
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

/** Every run this person may see, newest first. A row opens its steps. */
export default function ExecutionsTab({ onOpen }: Readonly<{ onOpen: (runId: string) => void }>) {
  const { t } = useTranslation();
  const client = useApolloClient();
  const fetchRows = useApolloTableFetch<RunRow>(client, EXECUTIONS_TABLE, 'simulatorExecutionsTable');
  const columns = useMemo(() => buildRunColumns(t), [t]);
  const openRow = useCallback((row: RunRow) => onOpen(row.id), [onOpen]);
  return (
    <DuncitTable<RunRow>
      ariaLabel={t('simulatorStudio.scenarios.tabRuns')}
      tableId="tech-simulator-executions"
      columns={columns}
      fetchRows={fetchRows}
      getRowId={getRowId}
      onRowClick={openRow}
      emptyText={t('simulatorStudio.runs.empty')}
      defaultSort={{ field: 'started_at', dir: 'desc' }}
      searchPlaceholder={t('simulatorStudio.runs.search')}
    />
  );
}
