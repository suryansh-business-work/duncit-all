import { createContext, useContext, type ReactNode } from 'react';
import { io, type Socket } from 'socket.io-client';
import { VENUE_LIVE_NAMESPACE } from '@duncit/utils';

/** Where the host's Duncit server answers, and the signed-in owner's session. */
export interface VenueLiveServer {
  /** The server's origin, as the host's other sockets use it. */
  origin: string;
  token: () => string | null;
}

const ServerContext = createContext<VenueLiveServer | null>(null);

/** Hands the host's live server to every camera part. */
export function LiveServer({ server, children }: Readonly<{ server: VenueLiveServer; children: ReactNode }>) {
  return <ServerContext.Provider value={server}>{children}</ServerContext.Provider>;
}

/** The mounting app's live server; a part rendered outside its tool is a programming error. */
export function useLiveServer(): VenueLiveServer {
  const server = useContext(ServerContext);
  if (!server) throw new Error('useLiveServer: a live camera part was rendered outside its tool (LiveServer is missing).');
  return server;
}

/** The live view's own connection: closing it never closes another socket that shares the address. */
export const openLiveSocket = ({ origin, token }: VenueLiveServer): Socket =>
  io(`${origin}${VENUE_LIVE_NAMESPACE}`, { path: '/socket.io', auth: { token: token() ?? '' }, transports: ['websocket', 'polling'], forceNew: true });
