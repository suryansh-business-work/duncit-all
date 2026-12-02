import { useEffect, useMemo } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { Alert, Chip, LinearProgress, List, ListItem, ListItemText, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { notify } from '@duncit/dialogs';
import type { ClickstreamDeletionReportRow } from '@duncit/gql-types';
import type { DuncitColumn } from '@duncit/table';
import { SectionCard } from '@duncit/ui';
import { asBytes, asCount, type Translate } from '../common/format';
import { reportFailure } from '../common/notify';
import QueryState from '../common/QueryState';
import RowsTable from '../common/RowsTable';
import { CLICKSTREAM_CANCEL_DELETION, CLICKSTREAM_DELETION_STATUS } from './queries';
import { run } from '../common/run';

/** How often a running deletion is read again. */
export const DELETION_POLL_MS = 3000;

const STATUS_COLOR: Record<string, 'info' | 'success' | 'error' | 'default'> = { RUNNING: 'info', COMPLETED: 'success', FAILED: 'error', CANCELLED: 'default' };
const STATUS_LABEL: Record<string, string> = {
  RUNNING: 'analytics.clickstream.delete.statusRunning',
  COMPLETED: 'analytics.clickstream.delete.statusCompleted',
  FAILED: 'analytics.clickstream.delete.statusFailed',
  CANCELLED: 'analytics.clickstream.delete.statusCancelled',
};

const searchOf = (row: ClickstreamDeletionReportRow) => row.data_type;
const columns = (t: Translate): Array<DuncitColumn<ClickstreamDeletionReportRow>> => [
  { field: 'data_type', headerName: t('analytics.clickstream.data.type'), type: 'text', flex: 1, minWidth: 170 },
  { field: 'rows', headerName: t('analytics.clickstream.delete.rows'), type: 'number', width: 120, cellRenderer: (row) => asCount(row.rows) },
  { field: 'files', headerName: t('analytics.clickstream.storage.files'), type: 'number', width: 100, cellRenderer: (row) => asCount(row.files) },
  { field: 'bytes', headerName: t('analytics.clickstream.col.bytes'), type: 'number', width: 120, cellRenderer: (row) => asBytes(row.bytes) },
];

interface Props {
  jobId: string;
  canCancel: boolean;
  pollMs?: number;
}

/** A deletion running in the background: read every few seconds until it ends, then its report. */
export default function DeletionProgress({ jobId, canCancel, pollMs = DELETION_POLL_MS }: Readonly<Props>) {
  const { t } = useTranslation();
  const { data, loading, error, stopPolling } = useQuery(CLICKSTREAM_DELETION_STATUS, {
    variables: { job_id: jobId },
    pollInterval: pollMs,
    fetchPolicy: 'network-only',
  });
  const [cancel, cancelling] = useMutation(CLICKSTREAM_CANCEL_DELETION);
  const status = data?.getClickstreamDeletionStatus;
  const finished = Boolean(status && status.status !== 'RUNNING');
  useEffect(() => {
    if (finished) stopPolling();
  }, [finished, stopPolling]);
  const cols = useMemo(() => columns(t), [t]);
  const share = status && status.total > 0 ? Math.min(100, (status.processed / status.total) * 100) : 0;
  const stop = () =>
    cancel({ variables: { job_id: jobId } })
      .then(() => notify(t('analytics.clickstream.delete.cancelAsked')))
      .catch(reportFailure(t));
  return (
    <SectionCard title={t('analytics.clickstream.delete.progressTitle')}>
      <QueryState loading={loading && !status} error={error} testId="clickstream-deletion">
        {status && (
          <Stack spacing={1.5} data-testid="clickstream-deletion">
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
              <Chip color={STATUS_COLOR[status.status] ?? 'default'} label={t(STATUS_LABEL[status.status] ?? status.status)} data-testid="clickstream-deletion-status" />
              {status.current_type && status.status === 'RUNNING' && <Typography variant="body2">{status.current_type}</Typography>}
            </Stack>
            <LinearProgress variant="determinate" value={share} aria-label={t('analytics.clickstream.delete.progressTitle')} />
            <Typography variant="body2">{t('analytics.clickstream.delete.progress', { vars: { done: asCount(status.processed), total: asCount(status.total) } })}</Typography>
            {status.failed > 0 && (
              <Alert severity="warning">
                {t('analytics.clickstream.delete.failures', { vars: { count: status.failed } })}
                <List dense>
                  {status.failures.map((failure) => (
                    <ListItem key={failure} disableGutters>
                      <ListItemText primary={failure} />
                    </ListItem>
                  ))}
                </List>
              </Alert>
            )}
            {status.error && <Alert severity="error">{status.error}</Alert>}
            {finished && status.report.length > 0 && (
              <RowsTable tableId="clickstream-deletion-report" rows={status.report} columns={cols} getRowId={(row) => row.data_type} searchOf={searchOf} ariaLabel={t('analytics.clickstream.delete.report')} />
            )}
            {status.status === 'RUNNING' && canCancel && (
              <DuncitButton color="error" variant="outlined" loading={cancelling.loading} onClick={() => run(stop(), 'DeletionProgress')} sx={{ alignSelf: 'flex-start' }} data-testid="clickstream-deletion-cancel">
                {t('analytics.clickstream.delete.cancel')}
              </DuncitButton>
            )}
          </Stack>
        )}
      </QueryState>
    </SectionCard>
  );
}
