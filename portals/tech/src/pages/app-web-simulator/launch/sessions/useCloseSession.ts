import { useCallback } from 'react';
import { useMutation } from '@apollo/client/react';
import { useConfirm } from '@duncit/dialogs';
import { useTranslation } from '@duncit/app-settings';
import { useSimulatorAction } from '../../shared/useSimulatorAction';
import { CLOSE_SIMULATOR_SESSION } from './queries';

/** Asks first, then closes the browser. True when it was closed. */
export function useCloseSession() {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const [mutate] = useMutation(CLOSE_SIMULATOR_SESSION);
  const { run } = useSimulatorAction('SimulatorSession');

  return useCallback(
    async (sessionId: string): Promise<boolean> => {
      const agreed = await confirm({
        title: t('simulator.session.closeTitle'),
        message: t('simulator.session.closeBody'),
        confirmLabel: t('simulator.session.close'),
        cancelLabel: t('shell.common.cancel'),
        destructive: true,
      });
      if (!agreed) return false;
      const result = await run('close', () => mutate({ variables: { session_id: sessionId } }), t('simulator.session.closed'));
      return result !== null;
    },
    [confirm, mutate, run, t],
  );
}
