import { useState } from 'react';
import { useApolloClient, useMutation, useQuery } from '@apollo/client/react';
import { Dialog, DialogTitle, Stack } from '@mui/material';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import type { ClickstreamDeletionPreview } from '@duncit/gql-types';
import { SectionCard } from '@duncit/ui';
import { asBytes, asCount } from '../common/format';
import { reportFailure } from '../common/notify';
import QueryState from '../common/QueryState';
import { DeleteConfirmForm, type DeleteConfirmValues } from './delete-confirm';
import { DeleteScopeForm, emptyDeleteScope, toDeletionInput, type DeleteScopeValues } from './delete-scope';
import DeletePreview from './DeletePreview';
import DeletionProgress from './DeletionProgress';
import { CLICKSTREAM_BULK_DELETE, CLICKSTREAM_DATA_TYPES, CLICKSTREAM_DELETE_PREVIEW } from './queries';
import { run } from '../common/run';

interface Props {
  canExecute: boolean;
  pollMs?: number;
}

/**
 * Bulk Delete: choose the scope, preview exactly what would go (a dry run),
 * confirm by typing DELETE with a reason, then follow the background job to
 * its report. Nothing is deleted before the confirmation.
 */
export default function BulkDeleteTab({ canExecute, pollMs }: Readonly<Props>) {
  const { t } = useTranslation();
  const { timeZone } = useDateFormat({ timeZoneAware: true });
  const client = useApolloClient();
  const types = useQuery(CLICKSTREAM_DATA_TYPES);
  const [scope, setScope] = useState<DeleteScopeValues>(() => emptyDeleteScope(timeZone));
  const [preview, setPreview] = useState<ClickstreamDeletionPreview | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [jobId, setJobId] = useState<string | null>(null);
  const [start, starting] = useMutation(CLICKSTREAM_BULK_DELETE);

  const runPreview = async (values: DeleteScopeValues) => {
    setScope(values);
    setPreviewing(true);
    try {
      const { data } = await client.query({ query: CLICKSTREAM_DELETE_PREVIEW, variables: { input: toDeletionInput(values) }, fetchPolicy: 'network-only' });
      setPreview(data?.previewClickstreamDelete ?? null);
    } catch (error) {
      reportFailure(t)(error);
    } finally {
      setPreviewing(false);
    }
  };

  const confirm = async ({ reason }: DeleteConfirmValues) => {
    if (!preview) return;
    try {
      const { data } = await start({ variables: { preview_id: preview.preview_id, confirm: true, reason: reason.trim() } });
      if (data) {
        setJobId(data.bulkClickstreamDelete.job_id);
        setConfirming(false);
      }
    } catch (error) {
      // The dialog stays open so the person can read the reason and try again.
      reportFailure(t)(error);
    }
  };

  if (jobId) {
    return (
      <Stack spacing={2}>
        <DeletionProgress jobId={jobId} canCancel={canExecute} pollMs={pollMs} />
      </Stack>
    );
  }

  return (
    <Stack spacing={2} data-testid="clickstream-bulk-delete">
      <QueryState loading={types.loading && !types.data} error={types.error} onRetry={() => run(types.refetch(), 'BulkDeleteTab')} testId="clickstream-delete-types">
        {preview ? (
          <DeletePreview preview={preview} canExecute={canExecute} onDelete={() => setConfirming(true)} onBack={() => setPreview(null)} />
        ) : (
          <SectionCard title={t('analytics.clickstream.delete.scopeTitle')} subtitle={t('analytics.clickstream.delete.scopeSubtitle')}>
            <DeleteScopeForm defaultValues={scope} dataTypes={(types.data?.listClickstreamDataTypes ?? []).map((type) => type.key)} busy={previewing} onPreview={(values) => run(runPreview(values), 'BulkDeleteTab')} />
          </SectionCard>
        )}
      </QueryState>
      <Dialog open={confirming && preview !== null} onClose={() => {
          if (!starting.loading) setConfirming(false);
        }} fullWidth maxWidth="sm" aria-labelledby="clickstream-delete-confirm-title">
        <DialogTitle id="clickstream-delete-confirm-title">{t('analytics.clickstream.delete.confirmTitle')}</DialogTitle>
        {preview && (
          <DeleteConfirmForm
            summary={t('analytics.clickstream.delete.confirmSummary', {
              vars: { rows: asCount(preview.total_rows), files: asCount(preview.total_files), bytes: asBytes(preview.recoverable_bytes), environment: preview.environment },
            })}
            busy={starting.loading}
            onCancel={() => setConfirming(false)}
            onConfirm={confirm}
          />
        )}
      </Dialog>
    </Stack>
  );
}
