import { useMemo, useRef } from 'react';
import { useApolloClient, useMutation } from '@apollo/client/react';
import { Chip } from '@mui/material';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { notifySuccess } from '@duncit/dialogs';
import { dateColumn, DuncitTable, EM_DASH, useApolloTableFetch, type DuncitColumn } from '@duncit/table';
import { asBytes, asCount, asDuration } from '../common/format';
import { reportFailure } from '../common/notify';
import { pagedVariables } from '../common/paged';
import { CANCEL_CLICKSTREAM_RUN, CLICKSTREAM_JOB_HISTORY, type ClickstreamJobRun } from './queries';
import { run } from '../common/run';

const STATUS_COLOR: Record<string, 'info' | 'success' | 'error' | 'warning' | 'default'> = { RUNNING: 'info', SUCCEEDED: 'success', FAILED: 'error', SKIPPED: 'warning', CANCELLED: 'default' };
const fixed = { sortable: false, filterable: false } as const;

interface Props {
  /** FAILED for the Failed Jobs tab; every run when left out. */
  status?: string;
  canManage: boolean;
}

/** Execution History (or only the failed runs): what each run did, how long it took, and cancelling one still running. */
export default function RunsTab({ status, canManage }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  const client = useApolloClient();
  const reload = useRef<(() => void) | null>(null);
  const [cancel] = useMutation(CANCEL_CLICKSTREAM_RUN);
  const fetchRows = useApolloTableFetch<ClickstreamJobRun>(client, CLICKSTREAM_JOB_HISTORY, 'getClickstreamJobHistory', { buildVariables: (q) => ({ ...pagedVariables(q), status: status ?? null }) }, [status]);
  const columns = useMemo<Array<DuncitColumn<ClickstreamJobRun>>>(() => {
    const stop = (run: ClickstreamJobRun) =>
      cancel({ variables: { run_id: run.id } })
        .then(() => {
          notifySuccess(t('analytics.clickstream.jobs.cancelAsked'));
          reload.current?.();
        })
        .catch(reportFailure(t));
    const base: Array<DuncitColumn<ClickstreamJobRun>> = [
      dateColumn<ClickstreamJobRun>({ field: 'started_at', headerName: t('analytics.clickstream.col.started'), hide: false, width: 180, formatDate: formatDateTime, ...fixed }),
      { field: 'job_key', headerName: t('analytics.clickstream.jobs.job'), type: 'text', flex: 1, minWidth: 160, ...fixed },
      { field: 'status', headerName: t('analytics.clickstream.col.status'), type: 'text', width: 130, ...fixed, cellRenderer: (row) => <Chip size="small" color={STATUS_COLOR[row.status] ?? 'default'} label={row.status} /> },
      { field: 'trigger', headerName: t('analytics.clickstream.recordings.trigger'), type: 'text', width: 110, ...fixed, cellRenderer: (row) => (row.dry_run ? t('analytics.clickstream.jobs.dryRunTrigger', { vars: { trigger: row.trigger } }) : row.trigger) },
      { field: 'duration_ms', headerName: t('analytics.clickstream.col.duration'), type: 'number', width: 110, ...fixed, cellRenderer: (row) => asDuration(row.duration_ms) },
      { field: 'processed', headerName: t('analytics.clickstream.jobs.processed'), type: 'number', width: 110, ...fixed, cellRenderer: (row) => asCount(row.processed) },
      { field: 'deleted', headerName: t('analytics.clickstream.jobs.deleted'), type: 'number', width: 110, ...fixed, cellRenderer: (row) => asCount(row.deleted) },
      { field: 'bytes_recovered', headerName: t('analytics.clickstream.jobs.recovered'), type: 'number', width: 120, ...fixed, cellRenderer: (row) => asBytes(row.bytes_recovered) },
      { field: 'error', headerName: t('analytics.clickstream.jobs.error'), type: 'text', flex: 1, minWidth: 180, ...fixed, cellRenderer: (row) => row.error || EM_DASH },
    ];
    if (!canManage) return base;
    return [
      ...base,
      {
        field: 'cancel',
        headerName: t('analytics.clickstream.action.cancel'),
        type: 'actions',
        width: 120,
        cellRenderer: (row) =>
          row.status === 'RUNNING' ? (
            <DuncitButton size="small" color="error" onClick={() => run(stop(row), 'RunsTab')} data-testid={`clickstream-run-cancel-${row.id}`}>
              {t('analytics.clickstream.action.cancel')}
            </DuncitButton>
          ) : null,
      },
    ];
  }, [t, formatDateTime, canManage, cancel]);
  return (
    <DuncitTable
      tableId={status ? `clickstream-runs-${status.toLowerCase()}` : 'clickstream-runs'}
      columns={columns}
      fetchRows={fetchRows}
      getRowId={(row) => row.id}
      refetchRef={reload}
      emptyText={t('analytics.clickstream.state.empty')}
      ariaLabel={t(status ? 'analytics.clickstream.scheduler.tabFailed' : 'analytics.clickstream.scheduler.tabHistory')}
    />
  );
}
