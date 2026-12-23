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

export interface ErrorBody {
  error: { code: string; message: string; fields?: { path: string; message: string }[] };
}

export interface Answer<T> {
  status: number;
  body: T;
}

export interface TestApp {
  base: string;
  call: (path: string, init?: RequestInit) => Promise<Response>;
  json: <T = ErrorBody>(path: string, init?: RequestInit) => Promise<Answer<T>>;
}

/** The worker's own server with these routes on loopback, and a client that knows the secret. */
export async function serve(routes: readonly Route[]): Promise<TestApp> {
  const server = createApp(routes, SECRET);
  running.push(server);
  server.on('connection', (socket: net.Socket) => {
    open.add(socket);
    socket.once('close', () => open.delete(socket));
  });
  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', resolve);
  });
  const base = `http://127.0.0.1:${(server.address() as net.AddressInfo).port}`;
  const call: TestApp['call'] = (path, init = {}) => fetch(`${base}${path}`, { ...init, headers: { authorization: `Bearer ${SECRET}`, ...init.headers } });
  const json = async <T>(path: string, init?: RequestInit): Promise<Answer<T>> => {
    const answer = await call(path, init);
    return { status: answer.status, body: (await answer.json()) as T };
  };
  return { base, call, json };
}
