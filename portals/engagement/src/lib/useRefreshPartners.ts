import { useCallback } from 'react';
import { useMutation } from '@apollo/client/react';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import { logs } from '@duncit/logs';
import { useTranslation } from '@duncit/shell';
import { REFRESH_ENGAGEMENT_PARTNERS, type RefreshData } from './queries';

/**
 * Re-reads every partner's numbers now instead of waiting for the 30-minute
 * job, then runs `onDone` so the screen reads the fresh numbers.
 */
export function useRefreshPartners(onDone: () => void) {
  const { t } = useTranslation();
  const [run, { loading }] = useMutation<RefreshData>(REFRESH_ENGAGEMENT_PARTNERS);

  const refresh = useCallback(async () => {
    try {
      const { data } = await run();
      if (!data) throw new Error('refreshEngagementPartners answered without a count');
      notifySuccess(t('engagement.refreshed', { vars: { count: data.refreshEngagementPartners } }));
      onDone();
    } catch (error) {
      logs.portal.engagement.error('useRefreshPartners', 'refresh', { error });
      notifyError(t('engagement.refreshFailed'));
    }
  }, [run, onDone, t]);

  return { refresh, refreshing: loading };
}
