import { useCallback, useState } from 'react';
import { logs } from '@duncit/logs';
import { notify } from '@duncit/dialogs';
import { parseApiError } from '@duncit/utils';

export interface Action {
  busy: boolean;
  /** Run it, say how it went, and answer whether it worked. */
  run: (what: string, work: () => Promise<unknown>, done: string) => Promise<boolean>;
}

/** One press of a button that asks the server for something: a toast either way, and what failed in the log. */
export function useAction(): Action {
  const [busy, setBusy] = useState(false);
  const run = useCallback(async (what: string, work: () => Promise<unknown>, done: string) => {
    setBusy(true);
    let worked = true;
    try {
      await work();
      notify(done, 'success');
    } catch (error) {
      worked = false;
      logs.portal.marketing.error('competitors', what, { error });
      notify(parseApiError(error), 'error');
    }
    setBusy(false);
    return worked;
  }, []);
  return { busy, run };
}
