import { useMemo, type RefObject } from 'react';
import { useApolloClient, useMutation } from '@apollo/client/react';
import { Stack } from '@mui/material';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { useConfirm } from '@duncit/dialogs';
import { DuncitTable, useApolloTableFetch, type DuncitColumn } from '@duncit/table';
import { StatusChip } from '@duncit/ui';
import { CANCEL_TRANSCRIPTION, RETRY_TRANSCRIPTION, SPEECH_JOBS, type JobRow } from './queries';
import { isRunning, playTime, providerLabel, STATUS_COLORS, statusLabel, useAction, type Translate } from './shared';

const STATUSES = ['QUEUED', 'PREPROCESSING', 'TRANSCRIBING', 'DIARIZING', 'ANALYZING', 'COMPLETED', 'FAILED', 'CANCELLED'] as const;
const PROVIDERS = ['LOCAL_WHISPER', 'SARVAM', 'OPENAI'] as const;

interface RowActions {
  pending: string;
  cancel: (job: JobRow) => void;
  retry: (job: JobRow) => void;
  open?: (job: JobRow) => void;
}

function ActionsCell({ job, actions }: Readonly<{ job: JobRow; actions: RowActions }>) {
  const { t } = useTranslation();
  const busy = actions.pending === job.id;
  return (
    <Stack direction="row" spacing={1}>
      {actions.open && job.transcript_id ? (
        <DuncitButton size="small" variant="text" onClick={() => actions.open?.(job)}>
          {t('speech.studio.open')}
        </DuncitButton>
      ) : null}
      {isRunning(job.status) ? (
        <DuncitButton size="small" variant="text" color="error" loading={busy} onClick={() => actions.cancel(job)}>
          {t('speech.jobs.cancel')}
        </DuncitButton>
      ) : null}
      {job.status === 'FAILED' || job.status === 'CANCELLED' ? (
        <DuncitButton size="small" variant="text" loading={busy} onClick={() => actions.retry(job)}>
          {t('speech.jobs.retry')}
        </DuncitButton>
      ) : null}
    </Stack>
  );
}

function columnsFor(actions: RowActions, t: Translate, date: (value: string | null | undefined) => string): DuncitColumn<JobRow>[] {
  return [
    { field: 'status', headerName: t('speech.jobs.status'), type: 'enum', width: 150, options: STATUSES.map((value) => ({ value, label: statusLabel(value, t) })), cellRenderer: (job) => <StatusChip size="small" status={job.status} label={statusLabel(job.status, t)} colorMap={STATUS_COLORS} fallbackColor="warning" />, valueGetter: (job) => statusLabel(job.status, t) },
    { field: 'progress', headerName: t('speech.jobs.progress'), type: 'number', width: 110, sortable: false, filterable: false, valueGetter: (job) => t('speech.percent', { vars: { value: job.progress } }) },
    { field: 'integration', headerName: t('speech.jobs.feature'), type: 'text', flex: 1, minWidth: 180, filterable: false, valueGetter: (job) => job.integration_label },
    { field: 'portal', headerName: t('speech.jobs.portal'), type: 'text', width: 110, filterable: false, valueGetter: (job) => job.portal },
    { field: 'file_name', headerName: t('speech.jobs.file'), type: 'text', sortable: false, filterable: false, flex: 1, minWidth: 160, valueGetter: (job) => job.file_name },
    { field: 'requested_by', headerName: t('speech.jobs.requestedBy'), type: 'text', sortable: false, filterable: false, width: 160, valueGetter: (job) => job.requested_by_name },
    { field: 'duration_ms', headerName: t('speech.jobs.duration'), type: 'number', filterable: false, width: 110, valueGetter: (job) => playTime(job.duration_ms) },
    { field: 'detected_language', headerName: t('speech.jobs.language'), type: 'text', sortable: false, width: 110, valueGetter: (job) => job.detected_language || job.language },
    { field: 'provider', headerName: t('speech.jobs.provider'), type: 'enum', options: PROVIDERS.map((value) => ({ value, label: providerLabel(value, t) })), width: 200, valueGetter: (job) => providerLabel(job.provider, t) },
    { field: 'model', headerName: t('speech.jobs.model'), type: 'text', filterable: false, width: 110, valueGetter: (job) => job.model },
    { field: 'attempts', headerName: t('speech.jobs.attempts'), type: 'number', filterable: false, width: 90, valueGetter: (job) => job.attempts },
    { field: 'from_cache', headerName: t('speech.jobs.cached'), type: 'boolean', sortable: false, hide: true, width: 110, valueGetter: (job) => (job.from_cache ? t('speech.yes') : t('speech.no')) },
    { field: 'source_id', headerName: t('speech.jobs.source'), type: 'text', sortable: false, filterable: false, hide: true, width: 220, valueGetter: (job) => job.source_id },
    { field: 'id', headerName: t('speech.jobs.title'), type: 'text', sortable: false, filterable: false, hide: true, width: 220, valueGetter: (job) => job.id },
    { field: 'error_message', headerName: t('speech.jobs.error'), type: 'text', sortable: false, filterable: false, flex: 1, minWidth: 200, valueGetter: (job) => job.error_message },
    { field: 'created_at', headerName: t('speech.jobs.created'), type: 'date', width: 170, valueGetter: (job) => date(job.created_at) },
    { field: 'completed_at', headerName: t('speech.jobs.completed'), type: 'date', filterable: false, width: 170, valueGetter: (job) => date(job.completed_at) },
    { field: 'actions', headerName: t('speech.jobs.actions'), type: 'text', sortable: false, filterable: false, width: 220, cellRenderer: (job) => <ActionsCell job={job} actions={actions} /> },
  ];
}

interface Props {
  tableId: string;
  refetchRef: RefObject<(() => void) | null>;
  /** Only this feature's jobs. */
  integration?: string;
  onOpen?: (job: JobRow) => void;
}

/** Transcription jobs, without their words. */
export default function JobsTable({ tableId, refetchRef, integration, onOpen }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const client = useApolloClient();
  const confirm = useConfirm();
  const [cancelJob] = useMutation(CANCEL_TRANSCRIPTION);
  const [retryJob] = useMutation(RETRY_TRANSCRIPTION);
  const { run, pending } = useAction();
  const extraFilters = useMemo(() => (integration ? [{ field: 'integration', op: 'eq' as const, value: integration }] : []), [integration]);
  const fetchRows = useApolloTableFetch<JobRow>(client, SPEECH_JOBS, 'listTranscriptionJobs', { extraFilters }, [extraFilters]);
  const columns = useMemo(() => {
    const after = async (id: string, work: () => Promise<unknown>, done: string) => {
      await run(id, work, done);
      refetchRef.current?.();
    };
    const cancel = async (job: JobRow) => {
      const ok = await confirm({ title: t('speech.jobs.cancelTitle'), message: t('speech.jobs.cancelMessage'), confirmLabel: t('speech.jobs.cancel'), destructive: true });
      if (ok) await after(job.id, () => cancelJob({ variables: { job_id: job.id } }), t('speech.jobs.cancelled'));
    };
    const retry = (job: JobRow) => after(job.id, () => retryJob({ variables: { job_id: job.id } }), t('speech.jobs.retried'));
    return columnsFor({ pending, cancel, retry, open: onOpen }, t, (value) => (value ? formatDateTime(value) : ''));
  }, [pending, run, confirm, cancelJob, retryJob, onOpen, t, formatDateTime, refetchRef]);
  return (
    <DuncitTable<JobRow>
      ariaLabel={t('speech.jobs.title')}
      tableId={tableId}
      columns={columns}
      fetchRows={fetchRows}
      getRowId={rowId}
      emptyText={t('speech.jobs.empty')}
      defaultSort={{ field: 'created_at', dir: 'desc' }}
      refetchRef={refetchRef}
    />
  );
}

const rowId = (job: JobRow) => job.id;
