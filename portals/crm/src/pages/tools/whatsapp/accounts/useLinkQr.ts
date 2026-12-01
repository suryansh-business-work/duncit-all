import { useEffect, useRef } from 'react';
import { useQuery } from '@apollo/client/react';
import type { QueryWaQrArgs, WaQr } from '@duncit/gql-types';
import { WA_POLL_MS, WA_STUCK_RESTART_MS } from '@duncit/utils';
import { WA_QR, type WaAccount } from '../../../../components/wa-shared/waAccounts.gql';

/**
 * The QR of the account being linked, read while its session starts. A session with no QR after
 * WA_STUCK_RESTART_MS is restarted once (`onStuck`).
 */
export function useLinkQr(account: WaAccount, onStuck: () => void): string | undefined {
  const connecting = account.status === 'CONNECTING';
  const { data } = useQuery<{ waQr: WaQr }, QueryWaQrArgs>(WA_QR, {
    variables: { account_id: account.id },
    fetchPolicy: 'network-only',
    pollInterval: connecting ? WA_POLL_MS : 0,
    skip: !connecting,
  });
  const qr = connecting ? (data?.waQr.qr_code ?? undefined) : undefined;

  // A ref, so a new callback each render does not start the timer over.
  const stuck = useRef(onStuck);
  stuck.current = onStuck;
  const restarted = useRef(false);
  useEffect(() => {
    if (!connecting || qr || restarted.current) return undefined;
    const timer = setTimeout(() => {
      restarted.current = true;
      stuck.current();
    }, WA_STUCK_RESTART_MS);
    return () => clearTimeout(timer);
  }, [connecting, qr]);

  return qr;
}
