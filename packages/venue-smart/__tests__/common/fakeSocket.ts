import { act } from '@testing-library/react';
import { VENUE_LIVE_EVENT, type VenueLiveWatchAnswer } from '@duncit/utils';

type Handler = (...args: unknown[]) => void;

/**
 * socket.io-client's stand-in for the live camera picture: it remembers where
 * it was opened and with what session, what was asked of it, and lets a test
 * speak as Duncit's server.
 */
export class FakeSocket {
  connected = false;
  closed = false;
  asked: [string, ...unknown[]][] = [];
  private readonly handlers = new Map<string, Set<Handler>>();

  constructor(
    readonly url: string,
    readonly options: { path: string; auth: { token: string }; forceNew: boolean },
  ) {}

  on(event: string, handler: Handler) {
    this.handlers.set(event, (this.handlers.get(event) ?? new Set()).add(handler));
  }

  off(event: string, handler: Handler) {
    this.handlers.get(event)?.delete(handler);
  }

  emit(event: string, ...args: unknown[]) {
    this.asked.push([event, ...args]);
  }

  disconnect() {
    this.closed = true;
  }

  /** The server says this. */
  say(event: string, ...args: unknown[]) {
    act(() => this.handlers.get(event)?.forEach((handler) => handler(...args)));
  }

  connect() {
    this.connected = true;
    this.say('connect');
  }

  /** The server's answer to the newest "watch". */
  answer(answer: VenueLiveWatchAnswer) {
    const last = this.asked.filter(([event]) => event === VENUE_LIVE_EVENT.WATCH).at(-1);
    act(() => (last?.[2] as (sent: VenueLiveWatchAnswer) => void)(answer));
  }

  /** Connected, and the camera runs; pictures may come through Duncit. */
  watching(cameraId: string, relay_allowed = true) {
    this.connect();
    this.answer({ ok: true, state: { camera_id: cameraId, online: true, relay_allowed, lan: { host: '192.168.1.7', port: 5050, key: 'ab' } } });
  }

  picture(cameraId: string, bytes: number[]) {
    this.say(VENUE_LIVE_EVENT.FRAME, cameraId, new Uint8Array(bytes).buffer);
  }
}

export const liveSockets: FakeSocket[] = [];

/** The newest live connection that is still open. */
export const openSocket = () => {
  const socket = liveSockets.filter((item) => !item.closed).at(-1);
  if (!socket) throw new Error('no live connection is open');
  return socket;
};

export const io = (url: string, options: FakeSocket['options']) => {
  const socket = new FakeSocket(url, options);
  liveSockets.push(socket);
  return socket;
};
