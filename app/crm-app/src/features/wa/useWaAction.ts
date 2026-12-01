import { useCallback, useState } from 'react';
import { logs } from '@duncit/logs';

import { useTranslation } from '@/hooks/useTranslation';
import { haptics } from '@/services/haptics';
import { errorMessage } from '@/utils/errors';

/**
 * One change at a time on a WhatsApp screen: which action is running, its
 * worded error for the screen to show, and the failure in the app's log under
 * the screen and the action it came from. `run` answers whether it worked;
 * `failed` is what it says when the failure brings no words of its own.
 */
export function useWaAction(scope: string) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const run = useCallback(
    async (action: string, work: () => Promise<void>, failed?: string): Promise<boolean> => {
      setBusy(action);
      setError(null);
      try {
        await work();
        return true;
      } catch (err) {
        logs.crmApp.warn(`crm-app/${scope}`, action, { error: err });
        setError(errorMessage(err, failed ?? t('crmApp.common.saveFailed')));
        haptics.error();
        return false;
      } finally {
        setBusy(null);
      }
    },
    [scope, t],
  );
  const clearError = useCallback(() => setError(null), []);
  return { run, busy, error, clearError };
}
