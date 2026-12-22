import { useMutation } from '@apollo/client/react';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import { logs } from '@duncit/logs';
import { useTranslation } from '@duncit/shell';
import type { EngagementCallLogOutput } from '../../../forms/call-log';
import { LOG_ENGAGEMENT_CALL, START_ENGAGEMENT_CALL, type LogCallVars, type StartCallVars } from '../../../lib/queries';

/** After a call the partner's numbers and call list are read again. */
const REFETCH = ['EngagementPartner', 'EngagementPartnerCalls'];

/**
 * Logging a call made from the desk's own phone, and starting a recorded call
 * through Duncit's line. Both say how it went; `onChanged` lets the list
 * re-read the partner's row.
 */
export function usePartnerCalls(partnerId: string, onChanged: () => void) {
  const { t } = useTranslation();
  const [logCall] = useMutation<unknown, LogCallVars>(LOG_ENGAGEMENT_CALL, { refetchQueries: REFETCH });
  const [startCall, { loading: starting }] = useMutation<unknown, StartCallVars>(START_ENGAGEMENT_CALL, { refetchQueries: REFETCH });

  const log = async (values: EngagementCallLogOutput) => {
    try {
      await logCall({ variables: { input: { partner_id: partnerId, ...values } } });
      notifySuccess(t('engagement.call.saved'));
      onChanged();
      return true;
    } catch (error) {
      logs.portal.engagement.error('usePartnerCalls', 'log', { error });
      notifyError(t('engagement.call.failed'));
      return false;
    }
  };

  const startRecorded = async () => {
    try {
      await startCall({ variables: { partner_id: partnerId } });
      notifySuccess(t('engagement.detail.overview.recordedStarted'));
      onChanged();
    } catch (error) {
      logs.portal.engagement.error('usePartnerCalls', 'start', { error });
      notifyError(t('engagement.detail.overview.recordedFailed'));
    }
  };

  return { log, startRecorded, starting };
}
