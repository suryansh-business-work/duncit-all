import { useCallback, useEffect, useState } from 'react';
import { logs } from '@duncit/logs';

import { LiveTicketDocument, LiveTicketStatusDocument } from '@/graphql/live-roles';
import { EventTicketStatus, type MobileLiveTicketQuery } from '@/generated/graphql/graphql';
import { graphqlRequest } from '@/services/graphql.client';

export type LiveTicket = NonNullable<MobileLiveTicketQuery['myEventTicketForPod']>;

/** While the QR is on screen the door may scan it at any moment. */
export const TICKET_POLL_MS = 5_000;

interface Loaded {
  podId: string;
  ticket: LiveTicket | null;
  failed: boolean;
}

const logFailure = (error: unknown) => logs.mobileApp.warn('home', 'liveTicket', { error });

/**
 * The caller's ticket for one live pod, watched until the door has scanned it,
 * so the sheet turns over by itself. Only the status is read again: the QR
 * picture does not change. mWeb twin: live-roles/useLiveTicket.
 */
export function useLiveTicket(podId: string) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);

  const load = useCallback(async () => {
    setLoaded(null);
    try {
      const data = await graphqlRequest(LiveTicketDocument, { podId }, { auth: true });
      setLoaded({ podId, ticket: data.myEventTicketForPod ?? null, failed: false });
    } catch (error) {
      logFailure(error);
      setLoaded({ podId, ticket: null, failed: true });
    }
  }, [podId]);

  // Another pod's ticket is never shown while this one's is being read.
  const current = loaded?.podId === podId ? loaded : null;
  const checkedIn = current?.ticket?.status === EventTicketStatus.CheckedIn;
  const watching = !!current?.ticket && !checkedIn;

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!watching) return undefined;
    const timer = setInterval(async () => {
      try {
        const data = await graphqlRequest(LiveTicketStatusDocument, { podId }, { auth: true });
        const status = data.myEventTicketForPod?.status;
        if (!status) return;
        // A late answer for the pod shown before must not mark this one.
        setLoaded((last) =>
          last?.podId === podId && last.ticket
            ? { ...last, ticket: { ...last.ticket, status } }
            : last,
        );
      } catch (error) {
        // The QR on screen stays: it still gets the member in.
        logFailure(error);
      }
    }, TICKET_POLL_MS);
    return () => clearInterval(timer);
  }, [watching, podId]);

  return {
    ticket: current?.ticket ?? null,
    isLoading: !current,
    failed: !!current?.failed,
    checkedIn,
    retry: load,
  };
}
