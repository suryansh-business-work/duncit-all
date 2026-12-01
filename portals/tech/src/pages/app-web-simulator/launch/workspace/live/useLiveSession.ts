import { useCallback, useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import { socketOrigin } from '@duncit/shell';
import { urlConfigs } from '../../../../../config/url-configs';
import { getToken } from '../../../../../lib/session';
import type { LiveInfo } from '../queries';
import type { InputEvent } from './input';

/** One line of what is happening in the browser, as the worker writes it. */
export interface LiveEvent {
  seq: number;
  at: string;
  category: string;
  type: string;
  actor: string;
  data: Record<string, string | number | boolean>;
}

/** CONNECTING, LIVE, OFFLINE (no connection), REFUSED (not theirs to watch) or STOPPED (the picture ended). */
export type Connection = 'CONNECTING' | 'LIVE' | 'OFFLINE' | 'REFUSED' | 'STOPPED';

interface EventsMessage {
  session_id: string;
  events: LiveEvent[];
  info: LiveInfo;
}

type Answer = { ok: boolean; code: string };

const KEEP_EVENTS = 400;
const ANSWER_MS = 10_000;

interface Options {
  sessionId: string;
  /** Nothing is opened for a session that has ended. */
  live: boolean;
  onFrame: (frame: ArrayBuffer) => void;
  onInfo: (info: LiveInfo) => void;
}

/** The live picture and events of one session, over one socket while the page is open. */
export function useLiveSession({ sessionId, live, onFrame, onInfo }: Options) {
  const [connection, setConnection] = useState<Connection>('CONNECTING');
  const [events, setEvents] = useState<LiveEvent[]>([]);
  const socketRef = useRef<Socket | null>(null);
  const handlers = useRef({ onFrame, onInfo });
  handlers.current = { onFrame, onInfo };

  const watch = useCallback(() => {
    setConnection('CONNECTING');
    socketRef.current?.emit('simulator:watch', { session_id: sessionId }, (answer: Answer) => {
      const refused = answer.code === 'SESSION_ENDED' ? 'STOPPED' : 'REFUSED';
      setConnection(answer.ok ? 'LIVE' : refused);
    });
  }, [sessionId]);

  useEffect(() => {
    if (!live) return undefined;
    const origin = socketOrigin(urlConfigs.graphqlUrl);
    const token = getToken();
    if (!token || !origin) {
      setConnection('OFFLINE');
      return undefined;
    }
    const socket = io(origin, { path: '/socket.io', auth: { token }, transports: ['websocket', 'polling'] });
    socketRef.current = socket;
    setEvents([]);
    // A reconnect is a new socket to the server, so it asks to watch again.
    socket.on('connect', watch);
    socket.on('connect_error', () => setConnection('OFFLINE'));
    socket.on('disconnect', () => setConnection('OFFLINE'));
    socket.on('simulator:frame', (message: { session_id: string; frame: ArrayBuffer }) => handlers.current.onFrame(message.frame));
    socket.on('simulator:events', (message: EventsMessage) => {
      handlers.current.onInfo(message.info);
      setEvents((seen) => [...seen, ...message.events].slice(-KEEP_EVENTS));
    });
    socket.on('simulator:ended', () => setConnection('STOPPED'));
    return () => {
      socket.emit('simulator:unwatch', { session_id: sessionId });
      socket.disconnect();
      socketRef.current = null;
    };
  }, [live, sessionId, watch]);

  /** Sends what a hand did; the code says whether it was taken. */
  const send = useCallback(
    (input: InputEvent[]): Promise<string> =>
      new Promise((resolve) => {
        const socket = socketRef.current;
        if (!socket) {
          resolve('OFFLINE');
          return;
        }
        socket.timeout(ANSWER_MS).emit('simulator:input', { session_id: sessionId, events: input }, (error: Error | null, answer: Answer) => resolve(error ? 'TIMEOUT' : answer.code));
      }),
    [sessionId],
  );

  return { connection, events, send, watch };
}
