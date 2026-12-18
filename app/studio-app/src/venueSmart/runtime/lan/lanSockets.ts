import { NativeModules } from 'react-native';

import { takeResponse } from './rtsp';
import { WS_DISCOVERY_ADDRESS, WS_DISCOVERY_PORT } from './wsDiscovery';

/**
 * The two native sockets the network-camera tools need, loaded only when used
 * (they are not in Expo Go or a test run): UDP for the ONVIF probe
 * (react-native-jsi-udp) and TCP for the RTSP check (react-native-tcp-socket).
 */

/** True when this build has both native socket modules. */
export const lanSocketsAvailable = (): boolean =>
  Boolean(NativeModules.JsiUdp) && Boolean(NativeModules.TcpSockets);

/**
 * Sends `probe` to the WS-Discovery group from a fresh port and collects every
 * answer for `waitMs`. A socket error ends the wait early with what arrived.
 */
export async function multicastProbe(probe: string, waitMs: number): Promise<string[]> {
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- lazy native-only module
  const { createSocket }: typeof import('react-native-jsi-udp') = require('react-native-jsi-udp');
  const socket = createSocket({ type: 'udp4', reuseAddr: true });
  const answers: string[] = [];
  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      socket.close();
      resolve(answers);
    };
    const timer = setTimeout(finish, waitMs);
    socket.on('message', (data: { toString: (encoding: 'utf8') => string }) => {
      answers.push(data.toString('utf8'));
    });
    socket.on('error', finish);
    socket.bind(0, () =>
      socket.send(probe, undefined, undefined, WS_DISCOVERY_PORT, WS_DISCOVERY_ADDRESS),
    );
  });
}

/** One RTSP conversation over TCP: send a request, wait for its whole response. */
export interface RtspConnection {
  exchange: (request: string) => Promise<string>;
  close: () => void;
}

/** Opens a TCP connection to the camera; every exchange (and the connect) gives up after `timeoutMs`. */
export async function openRtsp(
  host: string,
  port: number,
  timeoutMs: number,
): Promise<RtspConnection> {
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- lazy native-only module
  const tcp: typeof import('react-native-tcp-socket') = require('react-native-tcp-socket');
  const TcpSocket = tcp.default;
  let received = '';
  let waiting: { resolve: (text: string) => void; reject: (error: Error) => void } | null = null;
  const settle = (outcome: { text: string } | { error: Error }) => {
    const pending = waiting;
    waiting = null;
    if (!pending) return;
    if ('text' in outcome) pending.resolve(outcome.text);
    else pending.reject(outcome.error);
  };
  const socket = await new Promise<ReturnType<typeof TcpSocket.createConnection>>(
    (resolve, reject) => {
      const created = TcpSocket.createConnection({ host, port }, () => {
        clearTimeout(timer);
        resolve(created);
      });
      const timer = setTimeout(() => {
        created.destroy();
        reject(new Error('connect timeout'));
      }, timeoutMs);
      created.on('error', (error: Error) => {
        clearTimeout(timer);
        reject(error);
        settle({ error });
      });
      created.on('data', (chunk: string | { toString: (encoding: 'utf8') => string }) => {
        received += typeof chunk === 'string' ? chunk : chunk.toString('utf8');
        const whole = takeResponse(received);
        if (!whole) return;
        received = whole.rest;
        settle({ text: whole.response });
      });
    },
  );
  return {
    exchange: (request) =>
      new Promise<string>((resolve, reject) => {
        const timer = setTimeout(() => settle({ error: new Error('response timeout') }), timeoutMs);
        waiting = {
          resolve: (text) => {
            clearTimeout(timer);
            resolve(text);
          },
          reject: (error) => {
            clearTimeout(timer);
            reject(error);
          },
        };
        socket.write(request);
      }),
    close: () => socket.destroy(),
  };
}
