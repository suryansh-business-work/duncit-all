import type http from 'node:http';
import net from 'node:net';
import { Duplex } from 'node:stream';
import { setTimeout as pause } from 'node:timers/promises';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EgressProxy } from '../../src/net/egressProxy.ts';
import { closed, connectRequest, dial, LOCAL, readAll, readUntil, startProxy, tunnel } from '../helpers/proxy.ts';
import { listen } from '../helpers/server.ts';

/** A server that remembers who connected. */
interface Upstream {
  port: number;
  connections: net.Socket[];
}

async function upstream(onConnection: (socket: net.Socket) => void): Promise<Upstream> {
  const connections: net.Socket[] = [];
  const server = net.createServer((socket) => {
    connections.push(socket);
    socket.on('error', () => undefined);
    onConnection(socket);
  });
  return { port: await listen(server), connections };
}

const echo = (): Promise<Upstream> => upstream((socket) => socket.pipe(socket));
const silent = (): Promise<Upstream> => upstream(() => undefined);

afterEach(() => {
  vi.restoreAllMocks();
});

describe('a tunnel', () => {
  it('carries bytes both ways', async () => {
    const target = await echo();
    const { port, decisions } = await startProxy();
    const socket = await tunnel(port, `${LOCAL}:${target.port}`);
    socket.write('ping');
    await expect(readUntil(socket, (text) => text.length >= 4)).resolves.toBe('ping');
    socket.write('pong');
    await expect(readUntil(socket, (text) => text.length >= 4)).resolves.toBe('pong');
    expect(decisions).toEqual([{ host: LOCAL, port: target.port, allowed: true, reason: 'ALLOWED' }]);
  });

  it('passes on what was sent together with the request', async () => {
    const target = await echo();
    const { port } = await startProxy();
    const socket = dial(port);
    socket.write(`${connectRequest(`${LOCAL}:${target.port}`)}early`);
    await expect(readUntil(socket, (text) => text.endsWith('early'))).resolves.toContain('200 Connection Established');
  });

  it.each([
    ['a host that is not allowed', 'evil.test:443', 'HOST'],
    ['a port that is not allowed', `${LOCAL}:8443`, 'PORT'],
    ['an address inside this network', `${LOCAL}:443`, 'PRIVATE_ADDRESS'],
  ])('is refused to %s, and the connection ends', async (_what, target, reason) => {
    const { port, decisions } = await startProxy({ allowPrivateNetwork: false });
    const socket = dial(port);
    socket.write(connectRequest(target));
    await expect(readAll(socket)).resolves.toBe('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
    expect(decisions.map((decision) => decision.reason)).toEqual([reason]);
  });

  it('is refused to a name DNS does not know', async () => {
    const { port, decisions } = await startProxy({ lookup: async () => Promise.reject(new Error('ENOTFOUND')) });
    const socket = dial(port);
    socket.write(connectRequest(`${LOCAL}:443`));
    await expect(readAll(socket)).resolves.toContain('403 Forbidden');
    expect(decisions.map((decision) => decision.reason)).toEqual(['DNS']);
  });

  it('is refused when the request names no port', async () => {
    const { port, decisions } = await startProxy();
    const socket = dial(port);
    socket.write(connectRequest(LOCAL));
    await expect(readAll(socket)).resolves.toContain('403 Forbidden');
    expect(decisions).toEqual([]);
  });

  it('ends when its port cannot be one', async () => {
    const { port } = await startProxy();
    const socket = dial(port);
    socket.write(connectRequest(`${LOCAL}:70000`));
    await expect(readAll(socket)).resolves.toBe('');
  });

  it('ends when nothing listens there', async () => {
    const gone = net.createServer();
    const target = await listen(gone);
    await new Promise<void>((resolve) => {
      gone.close(() => resolve());
    });
    const { port } = await startProxy();
    const socket = dial(port);
    socket.write(connectRequest(`${LOCAL}:${target}`));
    await expect(readAll(socket)).resolves.toBe('');
  });

  it('gives up when the other side does not answer in time', async () => {
    const { port } = await startProxy();
    const socket = dial(port);
    await new Promise<void>((resolve) => {
      socket.once('connect', resolve);
    });
    const never = new net.Socket();
    const connect = vi.spyOn(net, 'connect').mockReturnValueOnce(never);
    socket.write(connectRequest(`${LOCAL}:443`));
    await vi.waitFor(() => expect(connect).toHaveBeenCalledExactlyOnceWith({ host: '127.0.0.1', port: 443, timeout: 15_000 }));
    never.emit('timeout');
    await closed(socket);
    expect(never.destroyed).toBe(true);
  });

  it('is not closed for being quiet once it is open', async () => {
    const target = await echo();
    const { port } = await startProxy();
    const timeouts = vi.spyOn(net.Socket.prototype, 'setTimeout');
    await tunnel(port, `${LOCAL}:${target.port}`);
    expect(timeouts.mock.calls.at(-1)).toEqual([0]);
  });

  it('hangs up on the other side when the browser does', async () => {
    const target = await silent();
    const { port } = await startProxy();
    const socket = await tunnel(port, `${LOCAL}:${target.port}`);
    await vi.waitFor(() => expect(target.connections).toHaveLength(1));
    const [far] = target.connections;
    far?.resume();
    socket.destroy();
    await vi.waitFor(() => expect(far?.destroyed).toBe(true));
  });

  it('delivers everything the other side sent before it hung up, however slowly it is read', async () => {
    const payload = Buffer.alloc(3 * 1024 * 1024, 'x');
    const target = await upstream((socket) => socket.end(payload));
    const { port } = await startProxy();
    const socket = await tunnel(port, `${LOCAL}:${target.port}`);
    let received = 0;
    for await (const chunk of socket as AsyncIterable<Buffer>) {
      received += chunk.length;
      await pause(2);
    }
    expect(received).toBe(payload.length);
  });

  it('does not throw away what the browser has not taken yet when the other side hangs up', async () => {
    const target = await upstream((socket) => socket.end('the last words'));
    const { proxy } = await startProxy();
    let taken = '';
    // A browser that takes each write a little later than it is offered.
    const browser = new Duplex({
      read: () => undefined,
      write: (chunk: Buffer, _encoding, done) => {
        setTimeout(() => {
          taken += chunk.toString();
          done();
        }, 20);
      },
    });
    const server = Reflect.get(proxy, 'server') as http.Server;
    server.emit('connect', { url: `${LOCAL}:${target.port}` }, browser, Buffer.alloc(0));
    await vi.waitFor(() => expect(browser.destroyed).toBe(true));
    expect(taken).toMatch(/the last words$/);
  });

  it('is never opened once the session has closed, even when its name was still being looked up', async () => {
    const target = await silent();
    const answer = Promise.withResolvers<readonly { address: string }[]>();
    const lookup = vi.fn(() => answer.promise);
    const { proxy, port, decisions } = await startProxy({ lookup });
    const socket = dial(port);
    socket.write(connectRequest(`${LOCAL}:${target.port}`));
    await vi.waitFor(() => expect(lookup).toHaveBeenCalledOnce());
    const opened = vi.spyOn(net, 'connect');
    await proxy.close();
    await closed(socket);
    answer.resolve([{ address: '127.0.0.1' }]);
    await vi.waitFor(() => expect(decisions).toHaveLength(1));
    await Promise.resolve();
    expect(opened).not.toHaveBeenCalled();
    expect(target.connections).toEqual([]);
  });
});

describe('close', () => {
  it('destroys every live tunnel, on both sides, and stops listening', async () => {
    const target = await silent();
    const { proxy, port } = await startProxy();
    const first = await tunnel(port, `${LOCAL}:${target.port}`);
    const second = await tunnel(port, `${LOCAL}:${target.port}`);
    await vi.waitFor(() => expect(target.connections).toHaveLength(2));
    for (const far of target.connections) far.resume();
    await proxy.close();
    await Promise.all([closed(first), closed(second), ...target.connections.map(closed)]);
    const late = dial(port);
    const refused = await new Promise<string>((resolve) => {
      late.once('error', (error: NodeJS.ErrnoException) => resolve(String(error.code)));
    });
    expect(refused).toBe('ECONNREFUSED');
  });

  it('may be asked for before it ever started, and twice', async () => {
    const proxy = new EgressProxy({ hosts: [], allowPrivateNetwork: false, onDecision: () => undefined });
    await proxy.close();
    await expect(proxy.close()).resolves.toBeUndefined();
  });
});
