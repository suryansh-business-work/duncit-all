import { useCallback } from 'react';
import { useMutation } from '@apollo/client/react';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '../i18n';
import { AUTOMATION_RUNS, CANCEL_RUN } from '../queries';
import type { AutomationRun } from '../types';

/** The run-history query a flow's panel reads — shared so a cancel refreshes exactly it. */
export const runsVariables = (flowId: string) => ({ flow_id: flowId, limit: 100 });

/**
 * Cancel one open run, with a toast either way. Given a flow, its run history
 * is fetched again afterwards; the cancelled run itself comes back in the
 * answer and replaces the cached one.
 */
export function useCancelRun(flowId?: string) {
  const { t } = useTranslation();
  const [cancel, { loading: cancelling }] = useMutation<{ cancelAutomationRun: AutomationRun }>(CANCEL_RUN, {
    refetchQueries: flowId ? [{ query: AUTOMATION_RUNS, variables: runsVariables(flowId) }] : [],
  });

  const cancelRun = useCallback(
    async (run: AutomationRun) => {
      try {
        await cancel({ variables: { id: run.id } });
        notifySuccess(t('ai.automation.runs.cancelled'));
      } catch (caught) {
        notifyError(parseApiError(caught, t('ai.automation.runs.cancelFailed')));
      }
    },
    [cancel, t]
  );

  return { cancelRun, cancelling };
}
