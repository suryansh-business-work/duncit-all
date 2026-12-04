import { useCallback, useMemo, useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { Chip, Dialog, DialogTitle, Stack } from '@mui/material';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { notifySuccess } from '@duncit/dialogs';
import { EM_DASH, rowMenuColumn, type DuncitColumn } from '@duncit/table';
import { reportFailure } from '../common/notify';
import QueryState from '../common/QueryState';
import RowsTable from '../common/RowsTable';
import { useReasonPrompt } from '../common/useReasonPrompt';
import { jobMenu, scheduleText, type JobAction } from './job-actions';
import { JobForm, toJobInput, toJobValues, type JobValues } from './job-form';
import { CLICKSTREAM_JOBS, MANAGE_CLICKSTREAM_JOB, RUN_CLICKSTREAM_JOB, type ClickstreamJob } from './queries';
import { run } from '../common/run';

const searchOf = (row: ClickstreamJob) => `${row.label} ${row.key} ${row.description}`;

/** Scheduled Jobs: every Clickstream background job, its schedule and state, and changing or running it. */
export default function JobsTab({ canManage }: Readonly<{ canManage: boolean }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  const { data, loading, error, refetch } = useQuery(CLICKSTREAM_JOBS);
  const [manage, managing] = useMutation(MANAGE_CLICKSTREAM_JOB);
  const [runJob] = useMutation(RUN_CLICKSTREAM_JOB);
  const [editing, setEditing] = useState<ClickstreamJob | null>(null);
  const { ask, dialog } = useReasonPrompt();
  const jobs = data?.listClickstreamSchedulerJobs;

  const act = useCallback(
    (job: ClickstreamJob, action: JobAction) => {
      if (action === 'EDIT') {
        setEditing(job);
        return;
      }
      if (action === 'RUN' || action === 'DRY_RUN') {
        runJob({ variables: { job_key: job.key, dry_run: action === 'DRY_RUN' } })
          .then(() => notifySuccess(t(action === 'DRY_RUN' ? 'analytics.clickstream.jobs.dryRunStarted' : 'analytics.clickstream.jobs.runStarted', { vars: { job: job.label } })))
          .then(() => refetch())
          .catch(reportFailure(t));
        return;
      }
      ask({
        title: t('analytics.clickstream.jobs.changeTitle', { vars: { job: job.label } }),
        confirmLabel: t('analytics.clickstream.action.save'),
        onReason: async (reason) => {
          try {
            await manage({ variables: { input: { key: job.key, action, reason } } });
            notifySuccess(t('analytics.clickstream.state.saved'));
            await refetch();
            return true;
          } catch (failure) {
            reportFailure(t)(failure);
            return false;
          }
        },
      });
    },
    [ask, manage, refetch, runJob, t]
  );

  const save = async (values: JobValues) => {
    if (!editing) return;
    try {
      await manage({ variables: { input: toJobInput(editing.key, values) } });
      notifySuccess(t('analytics.clickstream.state.saved'));
      setEditing(null);
      await refetch();
    } catch (failure) {
      reportFailure(t)(failure);
    }
  };

  const columns = useMemo<Array<DuncitColumn<ClickstreamJob>>>(() => {
    const base: Array<DuncitColumn<ClickstreamJob>> = [
      { field: 'label', headerName: t('analytics.clickstream.jobs.job'), type: 'text', flex: 1, minWidth: 180 },
      { field: 'schedule', headerName: t('analytics.clickstream.jobs.schedule'), type: 'text', flex: 1, minWidth: 200, sortable: false, filterable: false, cellRenderer: (row) => scheduleText(row, t) },
      {
        field: 'enabled',
        headerName: t('analytics.clickstream.col.status'),
        type: 'boolean',
        width: 150,
        cellRenderer: (row) => {
          if (row.running) return <Chip size="small" color="info" label={t('analytics.clickstream.jobs.running')} />;
          if (!row.enabled) return <Chip size="small" label={t('analytics.clickstream.jobs.disabled')} />;
          if (row.paused) return <Chip size="small" color="warning" label={t('analytics.clickstream.jobs.paused')} />;
          return <Chip size="small" color="success" label={t('analytics.clickstream.jobs.active')} />;
        },
      },
      { field: 'next_run_at', headerName: t('analytics.clickstream.jobs.nextRun'), type: 'text', width: 170, cellRenderer: (row) => (row.next_run_at ? formatDateTime(row.next_run_at) : EM_DASH) },
      { field: 'last_status', headerName: t('analytics.clickstream.jobs.lastStatus'), type: 'text', width: 130, cellRenderer: (row) => row.last_status ?? EM_DASH },
      { field: 'feature', headerName: t('analytics.clickstream.jobs.feature'), type: 'text', width: 160, cellRenderer: (row) => row.feature ?? EM_DASH },
    ];
    return canManage ? [...base, rowMenuColumn<ClickstreamJob>({ ariaLabel: (row) => t('analytics.clickstream.jobs.menu', { vars: { job: row.label } }), items: (row) => jobMenu(row, t, act) })] : base;
  }, [t, formatDateTime, canManage, act]);

  return (
    <QueryState loading={loading && !jobs} error={error} onRetry={() => run(refetch(), 'JobsTab')} testId="clickstream-jobs">
      <Stack spacing={2} data-testid="clickstream-jobs">
        <RowsTable tableId="clickstream-jobs" rows={jobs ?? []} columns={columns} getRowId={(row) => row.key} searchOf={searchOf} ariaLabel={t('analytics.clickstream.scheduler.tabJobs')} />
        <Dialog open={editing !== null} onClose={() => setEditing(null)} fullWidth maxWidth="md" aria-labelledby="clickstream-job-title">
          {editing && (
            <>
              <DialogTitle id="clickstream-job-title">{t('analytics.clickstream.jobs.editTitle', { vars: { job: editing.label } })}</DialogTitle>
              <JobForm defaultValues={toJobValues(editing)} busy={managing.loading} onCancel={() => setEditing(null)} onSubmit={save} />
            </>
          )}
        </Dialog>
        {dialog}
      </Stack>
    </QueryState>
  );
}
