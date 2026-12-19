import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { getIo, initSocketServer } from '@realtime/io';
import { io as connect, type Socket as ClientSocket } from '../../../../../../packages/venue-smart/node_modules/socket.io-client';
import { VENUE_LIVE_NAMESPACE, VENUE_LIVE_RECHECK_MS } from '../venueLive.constants';
import { attachVenueLiveHandlers } from '../venueLive.socket';

/** The live view's real socket server on localhost, and real clients that remember what they were sent. */

export type Message = [event: string, ...args: unknown[]];

const GIVE_UP_MS = 4_000;

/** Waits for something another connection causes, looking (and doing `look` again) every few milliseconds. */
export async function eventually<T>(look: () => T | undefined | false | null, everyMs = 5): Promise<T> {
  const giveUpAt = Date.now() + GIVE_UP_MS;
  for (;;) {
    const found = look();
    if (found) return found;
    if (Date.now() > giveUpAt) throw new Error('It did not happen');
    await new Promise((resolve) => setTimeout(resolve, everyMs));
  }
}

export class LiveClient {
  private inbox: Message[] = [];

  constructor(readonly socket: ClientSocket) {
    socket.onAny((...message: Message) => this.inbox.push(message));
  }

  /** The next message of this kind; the ones before it are dropped. */
  async next(event: string): Promise<unknown> {
    const at = await eventually(() => this.inbox.findIndex(([name]) => name === event) + 1);
    return this.inbox.splice(0, at)[at - 1].slice(1)[0];
  }

  /** What has arrived and was not asked for yet. */
  waiting(): Message[] {
    return this.inbox;
  }

  ask(event: string, payload: unknown): Promise<unknown> {
    return this.socket.emitWithAck(event, payload);
  }

  say(event: string, ...args: unknown[]) {
    this.socket.emit(event, ...args);
  }

  /** Everything said before this has been handled: a connection's asks are taken one after the other. */
  async handled() {
    await this.ask('watch', null);
  }
}

export function liveServer() {
  const clients: ClientSocket[] = [];
  let origin = '';
  const dial = (auth: Record<string, unknown>) => {
    const socket = connect(`${origin}${VENUE_LIVE_NAMESPACE}`, { auth, transports: ['websocket'], reconnection: false, forceNew: true });
    clients.push(socket);
    return socket;
  };
  const sockets = () => getIo().of(VENUE_LIVE_NAMESPACE).sockets;
  return {
    async start() {
      const server = http.createServer();
      initSocketServer(server);
      attachVenueLiveHandlers();
      await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
      origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    },
    stop: () => getIo().close(),
    dial,
    /** Connected, or the reason it was refused. */
    open: (auth: Record<string, unknown>) =>
      new Promise<LiveClient>((resolve, reject) => {
        const socket = dial(auth);
        const client = new LiveClient(socket);
        socket.on('connect', () => resolve(client));
        socket.on('connect_error', reject);
      }),
    /** Whether the server still counts this connection as open. */
    holds: (id: string) => sockets().has(id),
    async hangUp() {
      for (const socket of clients.splice(0)) socket.disconnect();
      await eventually(() => sockets().size === 0);
    },
  };
}

type Timers = { mock: { calls: unknown[][]; results: { value: unknown }[] } };

/** The half-minute checks the server started, in the order the connections came. */
export const recheckTimers = (setIntervalSpy: Timers) =>
  setIntervalSpy.mock.calls.flatMap(([run, every], at) =>
    every === VENUE_LIVE_RECHECK_MS ? [{ run: run as () => void, timer: setIntervalSpy.mock.results[at].value }] : []
  );
