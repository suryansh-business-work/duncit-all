import { useCallback } from 'react';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import { useVenueSmartCopy } from '../pos/shared/copy';
import { posErrorMessage } from '../pos/shared/errors';

/**
 * One settings write: a plain sentence when it saved, the server's reason when
 * it did not. Resolves true only when it saved, so the dialog stays open to try
 * again after a failure.
 */
export function useSettingsWrite() {
  const { t } = useVenueSmartCopy();
  return useCallback(
    async (call: () => Promise<unknown>, done: string): Promise<boolean> => {
      try {
        await call();
        notifySuccess(done);
        return true;
      } catch (error) {
        notifyError(posErrorMessage(t, error));
        return false;
      }
    },
    [t],
  );
}
