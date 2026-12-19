import { NativeModules } from 'react-native';

import { lanSocketsAvailable, multicastProbe, openRtsp } from '../lan/lanSockets';

type Handler = (...args: never[]) => void;

/** A stand-in for one native socket: records what the code sends and lets the test play the network. */
function fakeSocket() {
  const handlers = new Map<string, Handler>();
  return {
    handlers,
    emit: (event: string, ...args: unknown[]) =>
      (handlers.get(event) as ((...values: unknown[]) => void) | undefined)?.(...args),
    on: jest.fn((event: string, handler: Handler) => handlers.set(event, handler)),
    bind: jest.fn((_port: number, ready: () => void) => ready()),
    send: jest.fn(),
    close: jest.fn(),
    write: jest.fn(),
    destroy: jest.fn(),
  };
}

let mockUdp = fakeSocket();
let mockTcp = fakeSocket();
let mockConnect: () => void = () => undefined;
jest.mock('react-native-jsi-udp', () => ({ createSocket: jest.fn(() => mockUdp) }));
jest.mock('react-native-tcp-socket', () => ({
  createConnection: jest.fn((_options: unknown, onConnect: () => void) => {
    mockConnect = onConnect;
    return mockTcp;
  }),
}));

const OK = 'RTSP/1.0 200 OK\r\nCSeq: 1\r\nPublic: OPTIONS, DESCRIBE\r\n\r\n';
const bytes = (text: string) => ({ toString: () => text });

beforeEach(() => {
  jest.useFakeTimers();
  mockUdp = fakeSocket();
  mockTcp = fakeSocket();
});
afterEach(() => jest.useRealTimers());

describe('lanSocketsAvailable', () => {
  afterEach(() => {
    delete NativeModules.JsiUdp;
    delete NativeModules.TcpSockets;
  });

  it('is true only when both native socket modules are in the build', () => {
    expect(lanSocketsAvailable()).toBe(false);
    NativeModules.JsiUdp = {};
    expect(lanSocketsAvailable()).toBe(false);
    NativeModules.TcpSockets = {};
    expect(lanSocketsAvailable()).toBe(true);
  });
});

describe('multicastProbe', () => {
  it('sends the probe to the WS-Discovery group and collects every answer until the wait ends', async () => {
    const answers = multicastProbe('<probe/>', 3000);
    await jest.advanceTimersByTimeAsync(0);
    expect(mockUdp.bind).toHaveBeenCalledWith(0, expect.any(Function));
    expect(mockUdp.send).toHaveBeenCalledWith(
      '<probe/>',
      undefined,
      undefined,
      3702,
      '239.255.255.250',
    );
    mockUdp.emit('message', bytes('<match one/>'));
    mockUdp.emit('message', bytes('<match two/>'));
    await jest.advanceTimersByTimeAsync(3000);
    await expect(answers).resolves.toEqual(['<match one/>', '<match two/>']);
    expect(mockUdp.close).toHaveBeenCalledTimes(1);
  });

  it('stops early on a socket error, keeping what arrived, and closes once', async () => {
    const answers = multicastProbe('<probe/>', 3000);
    await jest.advanceTimersByTimeAsync(0);
    mockUdp.emit('message', bytes('<match/>'));
    mockUdp.emit('error', new Error('EADDRINUSE'));
    mockUdp.emit('error', new Error('socket closed'));
    await expect(answers).resolves.toEqual(['<match/>']);
    await jest.advanceTimersByTimeAsync(3000);
    expect(mockUdp.close).toHaveBeenCalledTimes(1);
  });
});

describe('openRtsp', () => {
  beforeEach(() => {
    NativeModules.TcpSockets = {};
  });
  afterEach(() => {
    delete NativeModules.TcpSockets;
  });

  it('says so in a build without local sockets', async () => {
    delete NativeModules.TcpSockets;
    await expect(openRtsp('192.168.1.64', 554, 5000)).rejects.toThrow('no local sockets');
  });

  async function opened() {
    const pending = openRtsp('192.168.1.64', 554, 5000);
    await jest.advanceTimersByTimeAsync(0);
    mockConnect();
    return pending;
  }

  it('sends a request and answers with the whole response, however the bytes arrive', async () => {
    const connection = await opened();
    const reply = connection.exchange(
      'OPTIONS rtsp://192.168.1.64:554/ RTSP/1.0\r\nCSeq: 1\r\n\r\n',
    );
    expect(mockTcp.write).toHaveBeenCalledWith(
      'OPTIONS rtsp://192.168.1.64:554/ RTSP/1.0\r\nCSeq: 1\r\n\r\n',
    );
    mockTcp.emit('data', OK.slice(0, 20));
    mockTcp.emit('data', bytes(OK.slice(20)));
    await expect(reply).resolves.toBe('RTSP/1.0 200 OK\r\nCSeq: 1\r\nPublic: OPTIONS, DESCRIBE');
    connection.close();
    expect(mockTcp.destroy).toHaveBeenCalled();
  });

  it('gives up on a silent camera, and never takes its late answer for the next one', async () => {
    const connection = await opened();
    const first = connection.exchange('OPTIONS');
    const failed = expect(first).rejects.toThrow('response timeout');
    await jest.advanceTimersByTimeAsync(5000);
    await failed;
    mockTcp.emit('data', OK);
    const second = connection.exchange('DESCRIBE');
    mockTcp.emit('data', 'RTSP/1.0 401 Unauthorized\r\nCSeq: 2\r\n\r\n');
    await expect(second).resolves.toBe('RTSP/1.0 401 Unauthorized\r\nCSeq: 2');
  });

  it('fails a request when the connection breaks', async () => {
    const connection = await opened();
    const reply = connection.exchange('OPTIONS');
    mockTcp.emit('error', new Error('ECONNRESET'));
    await expect(reply).rejects.toThrow('ECONNRESET');
  });

  it('fails to open an address that refuses or never answers', async () => {
    const refused = openRtsp('192.168.1.64', 554, 5000);
    await jest.advanceTimersByTimeAsync(0);
    mockTcp.emit('error', new Error('ECONNREFUSED'));
    await expect(refused).rejects.toThrow('ECONNREFUSED');

    mockTcp = fakeSocket();
    const silent = openRtsp('192.168.1.99', 554, 5000);
    const timedOut = expect(silent).rejects.toThrow('connect timeout');
    await jest.advanceTimersByTimeAsync(5000);
    await timedOut;
    expect(mockTcp.destroy).toHaveBeenCalled();
  });
});
