import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  canWatchVenueCameraAgain,
  firstLiveCamera,
  isVenueLiveWaiting,
  VENUE_LIVE_EVENT,
  VENUE_LIVE_LIMITS,
  VENUE_LIVE_STATUS_KEY,
  type VenueLiveState,
  type VenueLiveStatus,
  type VenueLiveWatchAnswer,
} from '../src/venue-live';
import { type ConnectVenueLan, type VenueLanHandlers, venueLivePictureUri, watchVenueCamera } from '../src/venue-live-viewer';

const CAMERA = 'cam-1';
const LAN = { host: '192.168.1.7', port: 5050, key: 'k1' };
const stateOf = (over: Partial<VenueLiveState> = {}): VenueLiveState => ({ camera_id: CAMERA, online: true, relay_allowed: true, lan: LAN, ...over });

/** A viewer on a socket and a Wi-Fi the test plays the other side of. */
function viewer({ wifi = true, connected = true }: { wifi?: boolean; connected?: boolean } = {}) {
  const handlers = new Map<string, Set<(...args: unknown[]) => void>>();
  const socket = {
    connected,
    on: (event: string, handler: (...args: unknown[]) => void) => handlers.set(event, new Set(handlers.get(event)).add(handler)),
    off: (event: string, handler: (...args: unknown[]) => void) => handlers.get(event)?.delete(handler),
    emit: vi.fn(),
  };
  const lans: { key: string; handlers: VenueLanHandlers<string>; close: ReturnType<typeof vi.fn> }[] = [];
  const connectLan: ConnectVenueLan<string> = vi.fn((_id, target, lanHandlers) => {
    const close = vi.fn();
    lans.push({ key: target.key, handlers: lanHandlers, close });
    return close;
  });
  const seen: string[] = [];
  const pictures: string[] = [];
  const watch = watchVenueCamera<string>({
    socket,
    cameraId: CAMERA,
    connectLan: wifi ? connectLan : null,
    read: (data) => (typeof data === 'string' ? data : null),
    onView: (view) => seen.push(view.path ? `${view.status}:${view.path}` : view.status),
    onFrame: (picture) => pictures.push(picture),
  });
  const say = (event: string, ...args: unknown[]) => handlers.get(event)?.forEach((handler) => handler(...args));
  const asked = (event: string) => socket.emit.mock.calls.filter(([name]) => name === event).map(([, what]) => what);
  const answer = (reply: VenueLiveWatchAnswer) => {
    const calls = socket.emit.mock.calls.filter(([name]) => name === VENUE_LIVE_EVENT.WATCH);
    (calls[calls.length - 1]?.[2] as (reply: VenueLiveWatchAnswer) => void)(reply);
  };
  const start = (over: Partial<VenueLiveState> = {}) => answer({ ok: true, state: stateOf(over) });
  return {
    socket,
    lans,
    seen,
    pictures,
    watch,
    say,
    asked,
    answer,
    start,
    last: () => seen[seen.length - 1],
    listening: () => [...handlers.values()].reduce((sum, set) => sum + set.size, 0),
  };
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe('over the venue’s Wi-Fi', () => {
  it('goes to the camera’s phone first, and asks Duncit for no pictures', () => {
    const v = viewer();
    expect(v.asked(VENUE_LIVE_EVENT.WATCH)).toEqual([{ camera_id: CAMERA }]);
    v.start();
    expect(v.last()).toBe('loading:LAN');
    v.lans[0]?.handlers.onOpen();
    v.lans[0]?.handlers.onFrame('p1');
    v.lans[0]?.handlers.onFrame('p2');
    expect(v.seen).toEqual(['loading:LAN', 'live:LAN']);
    expect(v.pictures).toEqual(['p1', 'p2']);
    expect(v.asked(VENUE_LIVE_EVENT.RELAY)).toEqual([]);
  });

  it('moves to Duncit when the Wi-Fi does not answer in time, and ignores its late answer', () => {
    const v = viewer();
    v.start();
    vi.advanceTimersByTime(VENUE_LIVE_LIMITS.lanWaitMs);
    expect(v.last()).toBe('loading:SERVER');
    expect(v.lans[0]?.close).toHaveBeenCalledTimes(1);
    expect(v.asked(VENUE_LIVE_EVENT.RELAY)).toEqual([{ camera_id: CAMERA, on: true }]);
    v.lans[0]?.handlers.onOpen();
    v.lans[0]?.handlers.onFrame('late');
    v.lans[0]?.handlers.onClose();
    expect(v.pictures).toEqual([]);
    v.say(VENUE_LIVE_EVENT.FRAME, CAMERA, 'p1');
    expect(v.last()).toBe('live:SERVER');
    expect(v.pictures).toEqual(['p1']);
  });

  it('moves to Duncit when it opened but sent nothing, or went quiet after a picture', () => {
    const silent = viewer();
    silent.start();
    silent.lans[0]?.handlers.onOpen();
    vi.advanceTimersByTime(VENUE_LIVE_LIMITS.staleMs);
    expect(silent.last()).toBe('loading:SERVER');

    const quiet = viewer();
    quiet.start();
    quiet.lans[0]?.handlers.onFrame('p1');
    vi.advanceTimersByTime(VENUE_LIVE_LIMITS.staleMs);
    expect(quiet.seen).toEqual(['loading:LAN', 'live:LAN', 'loading:SERVER']);
  });

  it('closes a connection that failed before it could say how to close it', () => {
    const close = vi.fn();
    const emit = vi.fn();
    const views: string[] = [];
    watchVenueCamera<string>({
      socket: { connected: true, on: () => undefined, off: () => undefined, emit },
      cameraId: CAMERA,
      connectLan: (_id, _target, handlers) => {
        handlers.onClose();
        return close;
      },
      read: () => null,
      onView: (view) => views.push(`${view.status}:${view.path}`),
      onFrame: () => undefined,
    });
    (emit.mock.calls[0]?.[2] as (answer: VenueLiveWatchAnswer) => void)({ ok: true, state: stateOf() });
    expect(close).toHaveBeenCalledTimes(1);
    expect(views).toEqual(['loading:LAN', 'loading:SERVER']);
  });

  it('does not try an unreachable phone again until it starts anew with another key', () => {
    const v = viewer();
    v.start();
    v.lans[0]?.handlers.onClose();
    v.say(VENUE_LIVE_EVENT.STATE, stateOf({ online: false }));
    v.say(VENUE_LIVE_EVENT.STATE, stateOf());
    expect(v.lans).toHaveLength(1);
    expect(v.last()).toBe('loading:SERVER');
    v.say(VENUE_LIVE_EVENT.STATE, stateOf({ lan: { ...LAN, key: 'k2' } }));
    expect(v.lans.map((lan) => lan.key)).toEqual(['k1', 'k2']);
    expect(v.last()).toBe('loading:LAN');
    expect(v.asked(VENUE_LIVE_EVENT.RELAY).slice(-1)).toEqual([{ camera_id: CAMERA, on: false }]);
  });

  it('says the Wi-Fi is needed when the venue allows nothing else, and asks again on request', () => {
    const v = viewer({ wifi: false });
    v.start({ relay_allowed: false });
    expect(v.last()).toBe('needsWifi');
    expect(v.asked(VENUE_LIVE_EVENT.RELAY)).toEqual([]);
    v.watch.again();
    expect(v.last()).toBe('connecting');
    expect(v.asked(VENUE_LIVE_EVENT.WATCH)).toHaveLength(2);
  });
});

describe('through Duncit', () => {
  it('goes straight there without Wi-Fi, and shows only this camera’s own pictures', () => {
    const v = viewer({ wifi: false });
    v.start();
    v.say(VENUE_LIVE_EVENT.FRAME, 'other', 'x');
    v.say(VENUE_LIVE_EVENT.FRAME, CAMERA, 42);
    expect(v.pictures).toEqual([]);
    v.say(VENUE_LIVE_EVENT.FRAME, CAMERA, 'p1');
    expect(v.pictures).toEqual(['p1']);
    vi.advanceTimersByTime(VENUE_LIVE_LIMITS.staleMs);
    expect(v.last()).toBe('loading:SERVER');
  });

  it('follows the camera going off and on, and leaves a state that changes nothing alone', () => {
    const v = viewer({ wifi: false });
    v.start();
    v.say(VENUE_LIVE_EVENT.FRAME, CAMERA, 'p1');
    v.say(VENUE_LIVE_EVENT.STATE, stateOf());
    v.say(VENUE_LIVE_EVENT.STATE, stateOf({ camera_id: 'other', online: false }));
    expect(v.last()).toBe('live:SERVER');
    v.say(VENUE_LIVE_EVENT.STATE, stateOf({ online: false }));
    expect(v.last()).toBe('cameraOff');
    v.say(VENUE_LIVE_EVENT.FRAME, CAMERA, 'late');
    expect(v.pictures).toEqual(['p1']);
    v.say(VENUE_LIVE_EVENT.STATE, stateOf());
    expect(v.last()).toBe('loading:SERVER');
  });
});

describe('the connection and the end of watching', () => {
  it('starts when the socket connects, says so when it drops, and starts again by itself', () => {
    const v = viewer({ connected: false });
    expect(v.asked(VENUE_LIVE_EVENT.WATCH)).toHaveLength(0);
    v.watch.again();
    expect(v.asked(VENUE_LIVE_EVENT.WATCH)).toHaveLength(0);
    v.say('connect_error');
    expect(v.last()).toBe('offline');
    v.say('connect');
    v.start();
    v.lans[0]?.handlers.onFrame('p1');
    v.say('disconnect');
    expect(v.last()).toBe('offline');
    expect(v.lans[0]?.close).toHaveBeenCalled();
    v.say('connect');
    v.start();
    expect(v.lans).toHaveLength(2);
  });

  it('shows why it was refused or ended, and takes no late state for it', () => {
    const refused = viewer();
    refused.answer({ ok: false, reason: 'refused' });
    expect(refused.last()).toBe('refused');

    const v = viewer();
    v.start();
    v.say(VENUE_LIVE_EVENT.STOPPED, { camera_id: 'other', reason: 'gone' });
    expect(v.last()).toBe('loading:LAN');
    v.say(VENUE_LIVE_EVENT.STOPPED, { camera_id: CAMERA, reason: 'timeUp' });
    expect(v.last()).toBe('timeUp');
    v.say(VENUE_LIVE_EVENT.STATE, stateOf());
    expect(v.last()).toBe('timeUp');
  });

  it('leaves nothing behind when it stops, not even for an answer still on its way', () => {
    const v = viewer();
    v.watch.stop();
    expect(v.asked(VENUE_LIVE_EVENT.UNWATCH)).toEqual([{ camera_id: CAMERA }]);
    expect(v.listening()).toBe(0);
    v.start();
    expect(v.lans).toHaveLength(0);
    expect(v.seen).toEqual([]);
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('what the screen needs', () => {
  it('turns binary pictures into an image source, whatever the length, and nothing else', () => {
    const uri = (text: string) => `data:image/jpeg;base64,${Buffer.from(text).toString('base64')}`;
    for (const text of ['', 'a', 'ab', 'abc', 'abcd', '\u00ff\u00fe?>']) {
      const bytes = new Uint8Array(Buffer.from(text));
      expect(venueLivePictureUri(bytes)).toBe(uri(text));
      expect(venueLivePictureUri(bytes.slice().buffer)).toBe(uri(text));
    }
    // A view on a part of a bigger buffer, as a socket hands it out.
    expect(venueLivePictureUri(new Uint8Array(new TextEncoder().encode('xxabcxx').buffer, 2, 3))).toBe(uri('abc'));
    expect(venueLivePictureUri('abc')).toBeNull();
  });

  it('opens on a camera that runs, else on the first one', () => {
    const off = { id: 'a', status: 'OFFLINE' };
    const on = { id: 'b', status: 'ONLINE' };
    expect(firstLiveCamera([off, on])).toBe(on);
    expect(firstLiveCamera([off])).toBe(off);
    expect(firstLiveCamera([])).toBeUndefined();
  });

  it('offers "Watch again" only where asking again can help, and a spinner only while something is coming', () => {
    const all = Object.keys(VENUE_LIVE_STATUS_KEY) as VenueLiveStatus[];
    expect(all.filter(canWatchVenueCameraAgain)).toEqual(['needsWifi', 'off', 'refused', 'busy', 'timeUp']);
    expect(all.filter(isVenueLiveWaiting)).toEqual(['connecting', 'loading']);
  });
});
