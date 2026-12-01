import { useMemo } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { useNavigate, useSearchParams } from 'react-router';
import { Stack } from '@mui/material';
import { useDateFormat } from '@duncit/app-settings';
import { useTranslation } from '@duncit/shell';
import { DuncitTable, useApolloTableFetch, type TableFilterValue } from '@duncit/table';
import { PageHeader } from '@duncit/ui';
import { RUNS_TABLE } from '../../graphql/operations';
import type { RunRow } from '../../lib/types';
import { buildRunColumns } from './runColumns';

const getRowId = (row: RunRow) => row.id;

/** The history of every run, of one workflow with `?workflow=`. Route: /runs */
export default function RunsPage() {
  const { t, locale } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const navigate = useNavigate();
  const client = useApolloClient();
  const [params] = useSearchParams();
  const workflowId = params.get('workflow');
  const fetchRows = useApolloTableFetch<RunRow>(client, RUNS_TABLE, 'workflowRunsTable');
  const columns = useMemo(() => buildRunColumns({ t, locale, formatDateTime }), [t, locale, formatDateTime]);
  const filters = useMemo<TableFilterValue[]>(() => (workflowId ? [{ field: 'workflow_id', op: 'eq', value: workflowId }] : []), [workflowId]);
  return (
    <Stack spacing={2}>
      <PageHeader title={t('workflows.runs.title')} subtitle={t('workflows.runs.subtitle')} />
      <DuncitTable<RunRow>
        tableId="workflows-runs"
        ariaLabel={t('workflows.runs.tableLabel')}
        columns={columns}
        fetchRows={fetchRows}
        getRowId={getRowId}
        onRowClick={(row) => navigate(`/runs/${row.id}`)}
        externalFilters={filters}
        defaultSort={{ field: 'created_at', dir: 'desc' }}
        searchPlaceholder={t('workflows.runs.search')}
        emptyText={t('workflows.runs.empty')}
      />
    </Stack>
  );
}
