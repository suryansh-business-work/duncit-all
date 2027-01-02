import { useQuery } from '@apollo/client/react';
import type { EventTicket } from '@duncit/gql-types';
import { LIVE_TICKET, LIVE_TICKET_STATUS } from './queries';

/** How often the ticket is read again while its QR is on screen, so the scan shows up. */
export const LIVE_TICKET_POLL_MS = 5_000;

export type LiveTicket = Pick<EventTicket, 'id' | 'membership_id' | 'ticket_code' | 'status' | 'venue_address' | 'qr_token_image'>;

/** The member's ticket for a live pod, watched until the door has scanned it. */
export function useLiveTicket(podId: string) {
  const { data, loading, error, refetch } = useQuery<{ myEventTicketForPod: LiveTicket | null }>(LIVE_TICKET, {
    variables: { podId },
    fetchPolicy: 'cache-and-network',
  });
  const ticket = data?.myEventTicketForPod ?? null;
  const checkedIn = ticket?.status === 'CHECKED_IN';
  // The answer lands on the same cached ticket, so the read above sees the scan.
  useQuery(LIVE_TICKET_STATUS, {
    variables: { podId },
    skip: !ticket || checkedIn,
    pollInterval: LIVE_TICKET_POLL_MS,
    skipPollAttempt: () => document.hidden,
    fetchPolicy: 'network-only',
  });
  const retry = () => {
    // A failed retry is the same error state the sheet is already showing.
    refetch().catch(() => undefined);
  };
  return { ticket, checkedIn, isLoading: loading && !ticket, failed: !!error && !ticket, retry };
}
