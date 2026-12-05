import { useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import { socketOrigin } from '@duncit/shell';
import { createLogger } from '@duncit/logs';
import { urlConfigs } from '../../config/url-configs';
import { getToken } from '../../lib/session';

const LOGGER = createLogger('portal');

export const LIVE_WATCH = 'live_users:watch';
export const LIVE_UNWATCH = 'live_users:unwatch';
export const LIVE_CHANGED = 'live_users:changed';

/** LIVE: watching the server's signal. RECONNECTING: the socket dropped and socket.io is retrying. POLLING: no socket to watch. */
export type LiveSignalState = 'LIVE' | 'RECONNECTING' | 'POLLING';

/**
 * The server's "figures changed" signal for signed-in staff (it never carries a
 * figure, only the moment). socket.io reconnects on its own; every connect —
 * the first and each one after a drop — asks to watch again, because the room
 * is lost with the socket. Without a session, or when the server refuses the
 * watch, the board polls instead.
 */
export function useLiveSignal(onChange: () => void, enabled = true): LiveSignalState {
  const handler = useRef(onChange);
  handler.current = onChange;
  const [state, setState] = useState<LiveSignalState>('POLLING');

  useEffect(() => {
    const token = getToken();
    const origin = socketOrigin(urlConfigs.graphqlUrl);
    if (!enabled || !token || !origin) {
      setState('POLLING');
      return undefined;
    }
    const socket: Socket = io(origin, { path: '/socket.io', auth: { token }, transports: ['websocket', 'polling'] });
    let reconnect = false;
    socket.on('connect', () => {
      socket.emit(LIVE_WATCH, {}, (ack: { ok: boolean; error?: string } | undefined) => {
        if (ack?.ok) {
          setState('LIVE');
          // Anything missed while the socket was down is read now; the first connect already has a fresh reading.
          if (reconnect) handler.current();
          reconnect = true;
          return;
        }
        LOGGER.warn('live-users', 'watch.refused', { error: ack?.error });
        setState('POLLING');
      });
    });
    socket.on('disconnect', () => setState('RECONNECTING'));
    socket.on(LIVE_CHANGED, () => handler.current());
    return () => {
      socket.emit(LIVE_UNWATCH, {});
      socket.disconnect();
    };
  }, [enabled]);

  return state;
}
