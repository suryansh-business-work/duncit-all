import { useEffect } from 'react';
import { fireAndForget, logs } from '@duncit/logs';

/** Read something again every `everyMs` while `active`; a failed read is logged and the next one still runs. */
export function usePoll(
  work: () => Promise<unknown>,
  everyMs: number,
  active: boolean,
  scope: string,
) {
  useEffect(() => {
    if (!active) return undefined;
    const timer = setInterval(() => fireAndForget(work(), logs.crmApp, scope, 'poll'), everyMs);
    return () => clearInterval(timer);
  }, [work, everyMs, active, scope]);
}
