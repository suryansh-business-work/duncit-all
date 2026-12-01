import type http from 'node:http';
import type net from 'node:net';
import { afterEach } from 'vitest';
import { createApp, type Route } from '../../src/http/app.ts';

export const SECRET = 'a-shared-secret-of-at-least-32-characters';

const running: net.Server[] = [];
const open = new Set<net.Socket>();

afterEach(async () => {
  for (const socket of open) socket.destroy();
  for (const server of running.splice(0)) {
    await new Promise<void>((resolve) => {
      server.close(() => resolve());
    });
  }
});

/** Listens on loopback, on a port of the kernel's choosing; closed when the test ends. */
export async function listen(server: net.Server): Promise<number> {
  running.push(server);
  server.on('connection', (socket: net.Socket) => {
    open.add(socket);
    socket.once('close', () => open.delete(socket));
  });
  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', resolve);
  });
  return (server.address() as net.AddressInfo).port;
}

export interface Answer<T> {
  status: number;
  body: T;
}

export interface ErrorBody {
  error: { code: string; message: string };
}

export interface TestApp {
  base: string;
  /** A request with the shared secret. */
  call: (path: string, init?: RequestInit) => Promise<Response>;
  json: <T = ErrorBody>(path: string, init?: RequestInit) => Promise<Answer<T>>;
  post: <T = ErrorBody>(path: string, body?: unknown) => Promise<Answer<T>>;
}

/** The worker's own server with these routes, and a client that knows the secret. */
export async function serve(routes: readonly Route[]): Promise<TestApp> {
  const base = `http://127.0.0.1:${await listen(createApp(routes, SECRET))}`;
  const call: TestApp['call'] = (path, init = {}) => fetch(`${base}${path}`, { ...init, headers: { authorization: `Bearer ${SECRET}` } });
  const json = async <T>(path: string, init?: RequestInit): Promise<Answer<T>> => {
    const answer = await call(path, init);
    return { status: answer.status, body: (await answer.json()) as T };
  };
  return { base, call, json, post: (path, body = {}) => json(path, { method: 'POST', body: JSON.stringify(body) }) };
}
