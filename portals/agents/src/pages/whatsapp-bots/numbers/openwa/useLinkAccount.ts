import { useEffect, useRef } from 'react';
import { useQuery } from '@apollo/client/react';
import { WA_POLL_MS } from '@duncit/utils';
import { AGENTS_WA_QR, AGENTS_WA_STATUS } from '../../queries';

/**
 * The account being linked, read from the gateway every WA_POLL_MS until it is connected, and its QR
 * while its session waits for a scan. `onLinked` runs once, when the number is connected.
 */
export function useLinkAccount(accountId: string | null, onLinked: () => void) {
  const id = accountId ?? '';
  const statusQuery = useQuery(AGENTS_WA_STATUS, { variables: { account_id: id }, skip: !accountId, fetchPolicy: 'network-only', pollInterval: WA_POLL_MS });
  const account = statusQuery.data?.waStatus;
  const status = account?.status ?? '';
  const connecting = status === 'CONNECTING';
  const linked = status === 'CONNECTED';
  const qrQuery = useQuery(AGENTS_WA_QR, { variables: { account_id: id }, skip: !connecting, fetchPolicy: 'network-only', pollInterval: WA_POLL_MS });
  const qr = connecting ? (qrQuery.data?.waQr.qr_code ?? null) : null;

  const { stopPolling } = statusQuery;
  const done = useRef(onLinked);
  done.current = onLinked;
  useEffect(() => {
    if (!linked) return;
    stopPolling();
    done.current();
  }, [linked, stopPolling]);

  return { status, connecting, qr, lastError: account?.last_error ?? null, loading: statusQuery.loading && !account, error: account ? undefined : statusQuery.error };
}
