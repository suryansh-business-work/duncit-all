import net from 'node:net';
import { afterEach } from 'vitest';
import { EgressProxy, type EgressDecision, type EgressOptions } from '../../src/net/egressProxy.ts';

export const LOCAL = 'local.duncit.test';

const proxies: EgressProxy[] = [];
const sockets: net.Socket[] = [];

afterEach(async () => {
  for (const socket of sockets.splice(0)) socket.destroy();
  for (const proxy of proxies.splice(0)) await proxy.close();
});

export interface RunningProxy {
  proxy: EgressProxy;
  port: number;
  decisions: EgressDecision[];
}

/** A proxy on loopback whose one allowed name, LOCAL, is this machine. */
export async function startProxy(options: Partial<EgressOptions> = {}): Promise<RunningProxy> {
  const decisions: EgressDecision[] = [];
  const proxy = new EgressProxy({
    hosts: [LOCAL],
    allowPrivateNetwork: true,
    onDecision: (decision) => decisions.push(decision),
    lookup: async () => [{ address: '127.0.0.1' }],
    ...options,
  });
  proxies.push(proxy);
  const { port } = new URL(await proxy.start());
  return { proxy, port: Number(port), decisions };
}

/** A raw connection, closed when the test ends. What the other side does to it is the test's business. */
export function dial(port: number): net.Socket {
  const socket = net.connect({ host: '127.0.0.1', port });
  socket.on('error', () => undefined);
  sockets.push(socket);
  return socket;
}

export const closed = (socket: net.Socket): Promise<void> =>
  new Promise((resolve) => {
    if (socket.destroyed) resolve();
    else socket.once('close', () => resolve());
  });

/** Reads until the text so far passes; what was read. */
export const readUntil = (socket: net.Socket, done: (text: string) => boolean): Promise<string> =>
  new Promise((resolve, reject) => {
    let text = '';
    const onData = (chunk: Buffer): void => {
      text += chunk.toString('latin1');
      if (!done(text)) return;
      socket.off('data', onData);
      socket.off('close', onClose);
      resolve(text);
    };
    const onClose = (): void => reject(new Error(`Closed after: ${text}`));
    socket.on('data', onData);
    socket.once('close', onClose);
    socket.resume();
  });

/** Everything until the other side closes. */
export const readAll = (socket: net.Socket): Promise<string> =>
  new Promise((resolve) => {
    let text = '';
    socket.on('data', (chunk: Buffer) => {
      text += chunk.toString('latin1');
    });
    socket.once('close', () => resolve(text));
    socket.resume();
  });

export const connectRequest = (target: string): string => `CONNECT ${target} HTTP/1.1\r\nHost: ${target}\r\n\r\n`;

const GRANTED = 'HTTP/1.1 200 Connection Established\r\n\r\n';

/** A tunnel through the proxy, once it has been granted; nothing sent through it has been read. */
export async function tunnel(proxyPort: number, target: string): Promise<net.Socket> {
  const socket = dial(proxyPort);
  socket.write(connectRequest(target));
  const answer = await readUntil(socket, (text) => text.length >= GRANTED.length);
  if (!answer.startsWith(GRANTED)) throw new Error(`Refused: ${answer}`);
  socket.pause();
  socket.unshift(Buffer.from(answer.slice(GRANTED.length), 'latin1'));
  return socket;
}
