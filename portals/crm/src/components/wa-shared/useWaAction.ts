import { useCallback } from 'react';
import { logs } from '@duncit/logs';
import { useActionRunner } from '../../lib/useActionRunner';

/**
 * `useActionRunner` for the WhatsApp screens: one change at a time, its error kept for the page to
 * show, and the failure written to the CRM log under the screen and the action it came from.
 */
export function useWaAction(page: string) {
  const { run: runRaw, saving, error, clearError } = useActionRunner();
  const run = useCallback(
    (action: string, work: () => Promise<unknown>): Promise<boolean> =>
      runRaw(async () => {
        try {
          await work();
        } catch (err) {
          logs.portal.crm.error(page, action, { error: err });
          throw err;
        }
      }),
    [page, runRaw],
  );
  return { run, saving, error, clearError };
}
