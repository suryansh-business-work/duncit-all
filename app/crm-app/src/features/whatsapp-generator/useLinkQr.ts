import { useEffect, useRef, useState } from 'react';
import { WA_POLL_MS, WA_STUCK_RESTART_MS } from '@duncit/utils';
import { fireAndForget, logs } from '@duncit/logs';

import type { WaAccount } from '@/features/wa/types';
import { CrmAppWhatsappQrDocument } from '@/graphql/whatsappGenerator';
import { gqlRequest } from '@/services/graphql.client';

const SCOPE = 'crm-app/WhatsAppLink';

/** An account's QR, read again WA_POLL_MS after each answer while its session starts. */
function useQr(id: string, connecting: boolean): string | undefined {
  const [qr, setQr] = useState<string>();
  useEffect(() => {
    if (!connecting) return undefined;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const read = async () => {
      try {
        const { waQr } = await gqlRequest(CrmAppWhatsappQrDocument, { account_id: id });
        if (!stopped) setQr(waQr.qr_code ?? undefined);
      } catch (error) {
        logs.crmApp.warn(SCOPE, 'readQr', { error });
      }
      if (!stopped)
        timer = setTimeout(() => fireAndForget(read(), logs.crmApp, SCOPE, 'pollQr'), WA_POLL_MS);
    };
    fireAndForget(read(), logs.crmApp, SCOPE, 'qr');
    return () => {
      stopped = true;
      clearTimeout(timer);
      // The QR of an earlier start no longer links anything.
      setQr(undefined);
    };
  }, [id, connecting]);
  return qr;
}

/**
 * The QR of the account being linked. A session with no QR after WA_STUCK_RESTART_MS is restarted
 * once (`onStuck`) — the portal's useLinkQr.
 */
export function useLinkQr(account: WaAccount, onStuck: () => void): string | undefined {
  const connecting = account.status === 'CONNECTING';
  const qr = useQr(account.id, connecting);

  // A ref, so a new callback each render does not start the timer over.
  const stuck = useRef(onStuck);
  useEffect(() => {
    stuck.current = onStuck;
  }, [onStuck]);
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
