import { AppState, type AppStateStatus } from 'react-native';
import { act } from '@testing-library/react-native';
import { VENUE_LIVE_EVENT, type VenueLiveState, type VenueLiveWatchAnswer } from '@duncit/utils';

type Handler = (...args: unknown[]) => void;

/** Where the fake camera phone answers on the venue's Wi-Fi. */
export const LAN = { host: '192.168.1.7', port: 5050, key: 'ab' };

/** Three bytes as the picture Duncit passes on, and as the image shows them. */
export const JPEG = [1, 2, 3];
export const JPEG_URI = 'data:image/jpeg;base64,AQID';

/**
 * socket.io-client's stand-in for the live view: it remembers where it was
 * opened and with what session, what was asked of it, and lets a test speak as
 * Duncit's server. Use it with
 * `jest.mock('socket.io-client', () => jest.requireActual('<path>/liveSocket'))`.
 */
export class FakeSocket {
  connected = false;
  closed = false;
  asked: [string, ...unknown[]][] = [];
  private readonly handlers = new Map<string, Set<Handler>>();

  constructor(
    readonly url: string,
    readonly options: object,
  ) {}

  on(event: string, handler: Handler) {
    this.handlers.set(event, new Set(this.handlers.get(event)).add(handler));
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

  /** The camera ids of every "watch" asked so far. */
  watches() {
    return this.asked
      .filter(([event]) => event === VENUE_LIVE_EVENT.WATCH)
      .map(([, what]) => (what as { camera_id: string }).camera_id);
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
  watching(cameraId: string, over: Partial<VenueLiveState> = {}) {
    this.connect();
    this.answer({
      ok: true,
      state: { camera_id: cameraId, online: true, relay_allowed: true, lan: LAN, ...over },
    });
  }

  picture(cameraId: string, bytes: readonly number[] = JPEG) {
    this.say(VENUE_LIVE_EVENT.FRAME, cameraId, new Uint8Array(bytes).buffer);
  }
}

/** Every live connection a test opened, oldest first. */
export const liveSockets: FakeSocket[] = [];

export const io = (url: string, options: object) => {
  const socket = new FakeSocket(url, options);
  liveSockets.push(socket);
  return socket;
};

/** The one live connection that is open now, once the sign-in was read. */
export const openSocket = async (): Promise<FakeSocket> => {
  await act(async () => undefined);
  const open = liveSockets.filter((socket) => !socket.closed);
  expect(open).toHaveLength(1);
  return open[0] as FakeSocket;
};

const listeners = new Set<(state: AppStateStatus) => void>();

/** Opens the app in front; `moveApp` then sends it away and back. */
export function appInFront() {
  listeners.clear();
  liveSockets.length = 0;
  Object.defineProperty(AppState, 'currentState', { configurable: true, value: 'active' });
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_event, listener) => {
    listeners.add(listener as (state: AppStateStatus) => void);
    return { remove: () => listeners.delete(listener as (state: AppStateStatus) => void) };
  });
}

export const moveApp = (state: AppStateStatus) =>
  act(() => listeners.forEach((listener) => listener(state)));
