import { fireAndForget, logs } from '@duncit/logs';

import { CrmAppWaOpsStatusDocument } from '@/graphql/waOps';
import { useGqlQuery } from '@/hooks/useGqlQuery';
import { usePoll } from '@/hooks/usePoll';
import { useReturnFocus } from '@/hooks/useReturnFocus';

const NO_VARS = {};
const NO_REASONS: readonly string[] = [];
const SCOPE = 'crm-app/WaOps';
/** How often the header re-reads the number's health and the open logs. */
export const WA_HEADER_POLL_MS = 60_000;

/**
 * The linked number's health and how many gateway logs are open, read again
 * every minute and whenever the screen comes back into view (from Sending
 * limits or Logs).
 */
export function useWaOps() {
  const status = useGqlQuery(CrmAppWaOpsStatusDocument, NO_VARS);
  const { refetch } = status;
  usePoll(refetch, WA_HEADER_POLL_MS, true, SCOPE);
  useReturnFocus(() => fireAndForget(refetch(), logs.crmApp, SCOPE, 'focus'));
  const safety = status.data?.waSafety ?? null;
  const summary = status.data?.waLogSummary ?? null;
  return {
    health: safety?.health ?? null,
    reasons: safety?.reasons ?? NO_REASONS,
    stopped: safety?.health === 'STOP',
    openErrors: summary?.open_errors ?? 0,
    openLogs: (summary?.open_errors ?? 0) + (summary?.open_warnings ?? 0),
    refetch,
  };
}

export type WaOps = ReturnType<typeof useWaOps>;
