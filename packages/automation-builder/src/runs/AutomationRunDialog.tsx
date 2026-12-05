import { useQuery } from '@apollo/client/react';
import { Dialog, DialogActions, DialogContent, DialogTitle } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { QueryGuard } from '@duncit/ui';
import { useTranslation } from '../i18n';
import { AUTOMATION_RUN } from '../queries';
import type { AutomationRun } from '../types';
import RunDialog from './RunDialog';
import { useCancelRun } from './useCancelRun';

export interface AutomationRunDialogProps {
  /** The run to show; null keeps the dialog closed. */
  runId: string | null;
  onClose: () => void;
}

/**
 * One run's transcript and step trace by its id, for a host that lists runs
 * its own way (a bot's conversations, an inbox). An open run can be cancelled
 * here; the answer replaces the run in the cache, so the dialog updates.
 */
export default function AutomationRunDialog({ runId, onClose }: Readonly<AutomationRunDialogProps>) {
  const { t } = useTranslation();
  const { data, loading, error } = useQuery<{ automationRun: AutomationRun | null }>(AUTOMATION_RUN, {
    variables: { id: runId },
    skip: !runId,
    fetchPolicy: 'cache-and-network',
  });
  const { cancelRun, cancelling } = useCancelRun();
  const run = runId ? (data?.automationRun ?? null) : null;

  if (runId && !run) {
    return (
      <Dialog open onClose={onClose} fullWidth maxWidth="xs" aria-labelledby="automation-run-loading-title">
        <DialogTitle id="automation-run-loading-title">{t('ai.automation.runs.title')}</DialogTitle>
        <DialogContent>
          <QueryGuard loading={loading} error={error} notFound={!loading && !error} notFoundText={t('ai.automation.runs.notFound')} />
        </DialogContent>
        <DialogActions>
          <DuncitButton onClick={onClose}>{t('shell.common.close')}</DuncitButton>
        </DialogActions>
      </Dialog>
    );
  }
  return <RunDialog run={run} cancelling={cancelling} onCancel={cancelRun} onClose={onClose} />;
}
