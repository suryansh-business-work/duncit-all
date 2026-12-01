import { useCallback, useState } from 'react';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import { logs } from '@duncit/logs';
import { firstGraphQLError, parseApiError } from '@duncit/utils';

/**
 * Runs one thing the person asked for, and says how it went: a toast either
 * way, and the server's own reason when it refused. Returns what the work
 * returned, or null when it failed, so a caller can go on only when it worked.
 */
export function useSimulatorAction(component: string) {
  const [busy, setBusy] = useState(false);
  const run = useCallback(
    async <T,>(operation: string, work: () => Promise<T>, done?: string): Promise<T | null> => {
      setBusy(true);
      try {
        const result = await work();
        if (done) notifySuccess(done);
        return result;
      } catch (error) {
        logs.portal.tech.error(component, operation, { error, code: firstGraphQLError(error)?.extensions?.code });
        notifyError(parseApiError(error));
      } finally {
        setBusy(false);
      }
      return null;
    },
    [component],
  );
  return { busy, run };
}
