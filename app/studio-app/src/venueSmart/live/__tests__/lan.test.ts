import { NativeModules } from 'react-native';
import { logs } from '@duncit/logs';
import { VENUE_LIVE_LIMITS } from '@duncit/utils';

import { FakeWifi } from '../__fixtures__/wifi';
import { lanSealOf, newLanKey } from '../lanSeal';
import { HELLO_WAIT_MS, startLanServer, type LanServer } from '../lanServer';
import { connectVenueLan } from '../lanViewer';
import { packed } from '../packets';

let mockWifi = new FakeWifi();
jest.mock('react-native-tcp-socket', () => ({
  createServer: (...args: Parameters<FakeWifi['createServer']>) => mockWifi.createServer(...args),
  createConnection: (...args: Parameters<FakeWifi['createConnection']>) =>
    mockWifi.createConnection(...args),
}));
jest.mock(
  'expo-crypto',
  () => jest.requireActual<typeof import('../__fixtures__/aes')>('../__fixtures__/aes').nodeAes,
);

const KEY = newLanKey();
const JPEG = Uint8Array.from({ length: 5_000 }, (_, i) => (i * 31) % 256);
const uriOf = (jpeg: Uint8Array) =>
  `data:image/jpeg;base64,${Buffer.from(jpeg).toString('base64')}`;
/** Everything already on its way (sealing, opening, connecting) has happened. */
const settle = async () => {
  for (let i = 0; i < 12; i += 1) await new Promise((next) => setImmediate(next));
};

const onChange = jest.fn();
let warn: jest.SpyInstance;
const serve = async () => (await startLanServer(await lanSealOf(KEY), onChange)) as LanServer;
const watch = (cameraId = 'c1', target = {}) => {
  const seen = { onOpen: jest.fn(), onFrame: jest.fn(), onClose: jest.fn() };
  const leave = connectVenueLan(
    cameraId,
    { host: '10.0.0.5', port: mockWifi.port, key: KEY, ...target },
    seen,
  );
  return { ...seen, leave };
};

beforeEach(() => {
  jest.useFakeTimers({ doNotFake: ['queueMicrotask', 'setImmediate', 'nextTick'] });
  onChange.mockReset();
  mockWifi = new FakeWifi();
  NativeModules.TcpSockets = {};
  warn = jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
});
afterEach(() => {
  delete NativeModules.TcpSockets;
  warn.mockRestore();
  jest.useRealTimers();
});

describe('a camera watched over the venue’s Wi-Fi', () => {
  it('uses a fresh 256-bit key each time', () => {
    expect(KEY).toMatch(/^[\da-f]{64}$/);
    expect(newLanKey()).not.toBe(KEY);
  });

  it('gives its pictures to whoever asked for that camera, locked on the way', async () => {
    const server = await serve();
    expect(server.port).toBe(mockWifi.port);
    const door = watch('c1');
    const bar = watch('c2');
    await settle();
    expect(door.onOpen).toHaveBeenCalledTimes(1);
    expect([server.viewers('c1'), server.viewers('c2'), server.viewers('c3')]).toEqual([1, 1, 0]);
    expect(onChange).toHaveBeenCalledTimes(2);

    const wire = jest.spyOn(mockWifi.cameraSide[0]!, 'write');
    server.send('c1', JPEG);
    server.send('c3', JPEG);
    await settle();
    expect(door.onFrame).toHaveBeenCalledWith(uriOf(JPEG));
    expect(bar.onFrame).not.toHaveBeenCalled();
    const sent = Buffer.from(wire.mock.calls[0]![0]);
    expect(sent.includes(Buffer.from(JPEG.slice(100, 120)))).toBe(false);
  });

  it('skips pictures for a phone that has not taken the last one yet', async () => {
    const server = await serve();
    const viewer = watch();
    await settle();
    const [camera] = mockWifi.cameraSide;
    camera!.slow = true;
    server.send('c1', JPEG);
    await settle();
    server.send('c1', JPEG);
    await settle();
    expect(viewer.onFrame).toHaveBeenCalledTimes(1);
    camera!.waiting.shift()?.();
    server.send('c1', JPEG);
    await settle();
    expect(viewer.onFrame).toHaveBeenCalledTimes(2);
  });

  it('turns away someone without the key, on both sides', async () => {
    const server = await serve();
    const stranger = watch('c1', { key: newLanKey() });
    await settle();
    expect(stranger.onOpen).not.toHaveBeenCalled();
    expect(stranger.onClose).toHaveBeenCalledTimes(1);
    expect(server.viewers('c1')).toBe(0);
    expect(mockWifi.cameraSide[0]!.destroyed).toBe(true);
  });

  it('never shows a picture that was changed on the way', async () => {
    await serve();
    const viewer = watch();
    await settle();
    const seal = await lanSealOf(KEY);
    const forged = await seal.seal(JPEG);
    forged[40] = forged[40]! ^ 1;
    mockWifi.cameraSide[0]!.write(packed(forged));
    await settle();
    expect(viewer.onFrame).not.toHaveBeenCalled();
    expect(viewer.onClose).toHaveBeenCalledTimes(1);
  });

  it('closes a connection that says nothing, breaks, or talks too much', async () => {
    await serve();
    const connect = async () => {
      const raw = mockWifi.createConnection({ host: '', port: mockWifi.port }, () => undefined);
      await settle();
      return raw;
    };
    const silent = await connect();
    jest.advanceTimersByTime(HELLO_WAIT_MS);
    expect(silent.destroyed).toBe(true);

    const broken = await connect();
    mockWifi.cameraSide.at(-1)!.emit('error', new Error('ECONNRESET'));
    expect(broken.destroyed).toBe(true);

    const scanner = await connect();
    scanner.write(Uint8Array.from(Buffer.from('GET / HTTP/1.1\r\n\r\n')));
    expect(scanner.destroyed).toBe(true);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('takes one hello per connection', async () => {
    const server = await serve();
    const viewer = watch();
    await settle();
    const seal = await lanSealOf(KEY);
    mockWifi.viewerSide[0]!.write(packed(await seal.sealText('c2')));
    await settle();
    expect([server.viewers('c1'), server.viewers('c2')]).toEqual([1, 0]);
    expect(viewer.onClose).not.toHaveBeenCalled();
  });

  it('lets in as many phones as Duncit does, and not one that already left', async () => {
    const server = await serve();
    const viewers = Array.from({ length: VENUE_LIVE_LIMITS.maxViewers }, () => watch());
    await settle();
    const extra = watch();
    await settle();
    expect(viewers.every((viewer) => viewer.onOpen.mock.calls.length === 1)).toBe(true);
    expect(extra.onClose).toHaveBeenCalledTimes(1);

    viewers[0]!.leave();
    expect(server.viewers('c1')).toBe(VENUE_LIVE_LIMITS.maxViewers - 1);
    // Leaving on purpose is not a lost connection.
    expect(viewers[0]!.onClose).not.toHaveBeenCalled();
  });

  it('is over for everyone when the camera stops', async () => {
    const server = await serve();
    const viewer = watch();
    await settle();
    server.close();
    expect(mockWifi.server?.closed).toBe(true);
    expect(viewer.onClose).toHaveBeenCalledTimes(1);
    expect(server.viewers('c1')).toBe(0);
  });

  it('has no local path in a build without sockets, and says why when the port will not open', async () => {
    mockWifi.noAddress = true;
    await expect(serve()).resolves.toBeNull();
    mockWifi.broken = 'EACCES';
    await expect(serve()).resolves.toBeNull();
    expect(warn).toHaveBeenCalledWith('venue-smart', 'lanServer', { message: 'EACCES' });
    delete NativeModules.TcpSockets;
    await expect(serve()).resolves.toBeNull();
    const viewer = watch();
    await settle();
    expect(viewer.onClose).toHaveBeenCalledTimes(1);
  });
});

describe('the watching phone', () => {
  it('says so when the camera phone cannot be reached', async () => {
    const viewer = watch('c1', { port: 1 });
    await settle();
    expect(viewer.onClose).toHaveBeenCalledTimes(1);
  });

  it('connects to nobody when the screen closed first', async () => {
    const viewer = watch();
    viewer.leave();
    await settle();
    expect(mockWifi.viewerSide).toHaveLength(0);
    expect(viewer.onClose).not.toHaveBeenCalled();
  });

  it('never says it is connected when the screen closed while the camera answered', async () => {
    await serve();
    const viewer = watch();
    onChange.mockImplementationOnce(() => viewer.leave());
    await settle();
    expect(onChange).toHaveBeenCalled();
    expect(viewer.onOpen).not.toHaveBeenCalled();
    expect(viewer.onClose).not.toHaveBeenCalled();
  });

  it('hangs up on something that is not a camera phone', async () => {
    await serve();
    const viewer = watch();
    await settle();
    mockWifi.cameraSide[0]!.write(Uint8Array.from([255, 255, 255, 255, 1]));
    expect(viewer.onClose).toHaveBeenCalledTimes(1);
  });

  it('shows nothing more once it left, whatever was still on its way', async () => {
    const server = await serve();
    const early = watch();
    await settle();
    server.send('c1', JPEG);
    early.leave();
    await settle();
    expect(early.onFrame).not.toHaveBeenCalled();
  });
});
