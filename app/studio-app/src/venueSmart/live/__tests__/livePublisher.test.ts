import NetInfo from '@react-native-community/netinfo';
import { logs } from '@duncit/logs';
import { VENUE_LIVE_EVENT, VENUE_LIVE_LIMITS, type VenueLiveWatchAnswer } from '@duncit/utils';

import { openLiveSocket } from '../../../../../mobile-app/src/venueSmart/live/liveConnection';
import { startLanServer } from '../lanServer';
import { createLivePublisher } from '../livePublisher';

jest.mock('../../../../../mobile-app/src/venueSmart/live/liveConnection', () => ({
  openLiveSocket: jest.fn(),
}));
jest.mock('../lanSeal', () => ({
  newLanKey: () => 'k'.repeat(64),
  lanSealOf: jest.fn(async (key: string) => ({ key })),
}));
jest.mock('../lanServer', () => ({ startLanServer: jest.fn() }));
jest.mock('@react-native-community/netinfo', () => ({
  __esModule: true,
  default: { addEventListener: jest.fn() },
}));

type Handler = (...args: unknown[]) => void;
const KEY = 'k'.repeat(64);
const JPEG = Uint8Array.from([1, 2, 3]);

const handlers = new Map<string, Handler>();
const emit = jest.fn();
const volatileEmit = jest.fn();
const socket = {
  connected: true,
  on: (event: string, handler: Handler) => handlers.set(event, handler),
  emit,
  volatile: { emit: volatileEmit },
  disconnect: jest.fn(),
};
const server = { port: 4_100, viewers: jest.fn(() => 0), send: jest.fn(), close: jest.fn() };
const start = jest.mocked(startLanServer);
const unfollow = jest.fn();
const onLink = jest.fn();
const onDemand = jest.fn();
let network: (state: { type: string; details: unknown }) => void = () => undefined;
let warn: jest.SpyInstance;
let info: jest.SpyInstance;

const hear = (event: string, ...args: unknown[]) => handlers.get(event)?.(...args);
const settle = async () => {
  for (let i = 0; i < 10; i += 1) await Promise.resolve();
};
/** What the phone last told Duncit about one camera, and Duncit's answer to it. */
const published = (cameraId = 'c1') => {
  const call = emit.mock.calls
    .filter(([event, said]) => event === VENUE_LIVE_EVENT.PUBLISH && said.camera_id === cameraId)
    .at(-1);
  return { said: call?.[1], answer: call?.[2] as (answer: VenueLiveWatchAnswer) => void };
};
const OK = { ok: true } as VenueLiveWatchAnswer;

beforeEach(() => {
  jest.clearAllMocks();
  handlers.clear();
  socket.connected = true;
  server.viewers.mockReturnValue(0);
  start.mockResolvedValue(server);
  jest.mocked(openLiveSocket).mockReturnValue(socket as never);
  jest.mocked(NetInfo.addEventListener).mockImplementation((listener) => {
    network = listener as typeof network;
    return unfollow;
  });
  warn = jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
  info = jest.spyOn(logs.mobileApp, 'info').mockImplementation(() => undefined);
});
afterEach(() => {
  warn.mockRestore();
  info.mockRestore();
});

describe('the camera phone in the live view', () => {
  it('signs in as the paired device and says which camera runs here and where it is on the Wi-Fi', async () => {
    const phone = createLivePublisher('device-token', onLink);
    expect(openLiveSocket).toHaveBeenCalledWith({ deviceSession: 'device-token' });
    phone.add('c1', onDemand);
    expect(published().said).toEqual({ camera_id: 'c1', lan: null });
    published().answer(OK);
    expect(onLink).toHaveBeenLastCalledWith('server');

    await settle();
    network({ type: 'wifi', details: { ipAddress: '10.0.0.5' } });
    expect(published().said).toEqual({
      camera_id: 'c1',
      lan: { host: '10.0.0.5', port: 4_100, key: KEY },
    });
    published().answer(OK);
    expect(onLink).toHaveBeenLastCalledWith('lan');
  });

  it('tells Duncit again only when its address changes, and has none on mobile data', async () => {
    const phone = createLivePublisher('device-token', onLink);
    phone.add('c1', onDemand);
    await settle();
    network({ type: 'ethernet', details: { ipAddress: '10.0.0.5' } });
    const told = emit.mock.calls.length;
    network({ type: 'wifi', details: { ipAddress: '10.0.0.5' } });
    expect(emit).toHaveBeenCalledTimes(told);
    for (const details of [{ ipAddress: '10.9.9.9' }, null, {}, { ipAddress: '' }]) {
      network({ type: 'wifi', details: { ipAddress: '10.0.0.6' } });
      network({ type: details === null || !details.ipAddress ? 'wifi' : 'cellular', details });
      expect(published().said.lan).toBeNull();
    }
  });

  it('says why it cannot be watched when Duncit refuses', () => {
    const phone = createLivePublisher('device-token', onLink);
    phone.add('c1', onDemand);
    published().answer({ ok: false, reason: 'off' });
    expect(onLink).toHaveBeenLastCalledWith('off');
    published().answer({ ok: false, reason: 'refused' });
    expect(onLink).toHaveBeenLastCalledWith('none');
    expect(warn).toHaveBeenLastCalledWith('venue-smart', 'livePublish', {
      cameraId: 'c1',
      reason: 'refused',
    });
  });

  it('waits for the connection, offers its cameras again after a break, and stops filming for nobody', () => {
    socket.connected = false;
    const phone = createLivePublisher('device-token', onLink);
    phone.add('c1', onDemand);
    expect(emit).not.toHaveBeenCalled();
    socket.connected = true;
    hear('connect');
    expect(published().said.camera_id).toBe('c1');
    hear(VENUE_LIVE_EVENT.DEMAND, { camera_id: 'c1', watching: 2, relay: true });
    expect(onDemand).toHaveBeenLastCalledWith({ watching: 2, fps: VENUE_LIVE_LIMITS.relayFps });
    hear('disconnect');
    expect(onLink).toHaveBeenLastCalledWith('none');
    expect(onDemand).toHaveBeenLastCalledWith({ watching: 0, fps: 0 });
  });

  it('makes pictures only as fast as somebody needs them: faster on the Wi-Fi, none while nobody watches', async () => {
    const phone = createLivePublisher('device-token', onLink);
    phone.add('c1', onDemand);
    await settle();
    const changed = start.mock.calls[0]![1];
    server.viewers.mockReturnValue(1);
    changed();
    expect(onDemand).toHaveBeenLastCalledWith({ watching: 1, fps: VENUE_LIVE_LIMITS.lanFps });
    server.viewers.mockReturnValue(0);
    hear(VENUE_LIVE_EVENT.DEMAND, { camera_id: 'c1', watching: 1, relay: false });
    expect(onDemand).toHaveBeenLastCalledWith({ watching: 1, fps: 0 });
    hear(VENUE_LIVE_EVENT.DEMAND, { camera_id: 'c1', watching: 1, relay: true });
    hear(VENUE_LIVE_EVENT.STOPPED, { camera_id: 'c1' });
    expect(onDemand).toHaveBeenLastCalledWith({ watching: 0, fps: 0 });
    const said = onDemand.mock.calls.length;
    hear(VENUE_LIVE_EVENT.DEMAND, { camera_id: 'other', watching: 1, relay: true });
    expect(onDemand).toHaveBeenCalledTimes(said);
  });

  it('hands a picture to the Wi-Fi each time, and through Duncit at its own slower rate', async () => {
    const now = jest.spyOn(Date, 'now').mockReturnValue(10_000);
    const phone = createLivePublisher('device-token', onLink);
    phone.add('c1', onDemand);
    phone.picture('c1', JPEG);
    expect(server.send).not.toHaveBeenCalled();
    await settle();
    phone.picture('c1', JPEG);
    expect(server.send).toHaveBeenCalledWith('c1', JPEG);
    expect(volatileEmit).not.toHaveBeenCalled();

    hear(VENUE_LIVE_EVENT.DEMAND, { camera_id: 'c1', watching: 1, relay: true });
    phone.picture('c1', JPEG);
    now.mockReturnValue(10_100);
    phone.picture('c1', JPEG);
    expect(volatileEmit).toHaveBeenCalledTimes(1);
    expect(volatileEmit).toHaveBeenCalledWith(VENUE_LIVE_EVENT.FRAME, 'c1', JPEG);
    now.mockReturnValue(10_250);
    phone.picture('c1', JPEG);
    expect(volatileEmit).toHaveBeenCalledTimes(2);

    server.send.mockClear();
    phone.picture('c9', JPEG);
    phone.picture('c1', new Uint8Array(VENUE_LIVE_LIMITS.maxFrameBytes + 1));
    expect(server.send).not.toHaveBeenCalled();
    now.mockRestore();
  });

  it('takes a camera off once, and not the one that replaced it', () => {
    const phone = createLivePublisher('device-token', onLink);
    const removeOld = phone.add('c1', onDemand);
    const remove = phone.add('c1', onDemand);
    removeOld();
    expect(emit).not.toHaveBeenCalledWith(VENUE_LIVE_EVENT.UNPUBLISH, expect.anything());
    remove();
    expect(emit).toHaveBeenCalledWith(VENUE_LIVE_EVENT.UNPUBLISH, { camera_id: 'c1' });
  });

  it('still works through Duncit when the phone has no local sockets or they fail', async () => {
    start.mockResolvedValueOnce(null);
    createLivePublisher('device-token', onLink);
    await settle();
    expect(info).toHaveBeenCalledWith('venue-smart', 'liveLan', { port: null });
    start.mockRejectedValueOnce(new Error('no port'));
    const phone = createLivePublisher('device-token', onLink);
    await settle();
    expect(warn).toHaveBeenCalledWith('venue-smart', 'liveLan', { message: 'no port' });
    phone.add('c1', onDemand);
    network({ type: 'wifi', details: { ipAddress: '10.0.0.5' } });
    expect(published().said.lan).toBeNull();
  });

  it('closes everything when the camera screen closes, even while it was still opening', async () => {
    const phone = createLivePublisher('device-token', onLink);
    await settle();
    phone.stop();
    expect(server.close).toHaveBeenCalledTimes(1);
    expect(unfollow).toHaveBeenCalledTimes(1);
    expect(socket.disconnect).toHaveBeenCalledTimes(1);

    createLivePublisher('device-token', onLink).stop();
    await settle();
    expect(server.close).toHaveBeenCalledTimes(2);
    start.mockResolvedValueOnce(null);
    createLivePublisher('device-token', onLink).stop();
    await settle();
    expect(server.close).toHaveBeenCalledTimes(2);
  });
});
