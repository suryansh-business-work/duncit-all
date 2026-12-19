import { NativeModules } from 'react-native';

import { chunkBytes, tcpSockets } from '../tcp';

describe('the native TCP sockets', () => {
  afterEach(() => {
    delete NativeModules.TcpSockets;
  });

  it('are missing in a build without them', () => {
    expect(tcpSockets()).toBeNull();
  });

  it('open and listen with the real library, whose functions are on the module itself', () => {
    NativeModules.TcpSockets = { addListener: jest.fn(), removeListeners: jest.fn() };
    const tcp = tcpSockets();
    expect(typeof tcp?.createConnection).toBe('function');
    expect(typeof tcp?.createServer).toBe('function');
  });

  it('hand over bytes, or text turned into bytes', () => {
    const bytes = Uint8Array.from([1, 250]);
    expect(chunkBytes(bytes)).toBe(bytes);
    expect(Array.from(chunkBytes('\u0001ú'))).toEqual([1, 250]);
  });
});
