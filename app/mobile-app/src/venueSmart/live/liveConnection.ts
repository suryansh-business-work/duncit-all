import { io, type Socket } from 'socket.io-client';
import { VENUE_LIVE_NAMESPACE, type ConnectVenueLan } from '@duncit/utils';

import { config } from '@/constants/config';
import { getAuthToken } from '@/services/auth-token';

/** How this app watches a camera: the socket to Duncit and, where the app can, the way over the venue's own Wi-Fi. */
export interface LiveConnection {
  socket: Socket;
  connectLan: ConnectVenueLan<string> | null;
}

/** Opens the live view's own socket with whatever session the app has. */
export const openLiveSocket = (auth: Readonly<Record<string, string>>): Socket =>
  io(`${config.apiUrl}${VENUE_LIVE_NAMESPACE}`, {
    path: '/socket.io',
    auth,
    transports: ['websocket', 'polling'],
    // Its own connection: closing the live view never closes a chat that shares the address.
    forceNew: true,
  });

/**
 * The Duncit app watches with the owner's sign-in, always through Duncit: it
 * has no local sockets. Venue Studio swaps this specifier
 * (`@/venueSmart/live/liveConnection`) for its own, which tries the venue's
 * Wi-Fi first (metro, jest and tsconfig agree).
 */
export async function openLiveConnection(): Promise<LiveConnection> {
  const token = await getAuthToken();
  return { socket: openLiveSocket({ token: token ?? '' }), connectLan: null };
}
