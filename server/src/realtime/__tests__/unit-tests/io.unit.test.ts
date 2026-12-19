/**
 * The socket server's two doors, over localhost with a real client: how often
 * an address may open a socket (limitSocketOpens, shared by every namespace)
 * and the session the default namespace asks for.
 */
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import jwt from 'jsonwebtoken';
import type { Socket } from 'socket.io';
import { lockAccount, unlockAccount } from '@modules/access/accountDeletion/accountDeletion.lock';
import { socketAllowed } from '@modules/platform/rateLimit/rateLimit.guard';
import { io as connect, type Socket as ClientSocket } from '../../../../../packages/venue-smart/node_modules/socket.io-client';
import { getIo, initSocketServer, limitSocketOpens, socketServerReady, userRoom } from '../../io';

jest.mock('@modules/platform/rateLimit/rateLimit.guard', () => ({ socketAllowed: jest.fn() }));

const allowed = socketAllowed as jest.MockedFunction<typeof socketAllowed>;
const decision = (value: boolean) => ({ allowed: value }) as Awaited<ReturnType<typeof socketAllowed>>;

const signed = (claims: object) => jwt.sign(claims, process.env.JWT_SECRET || 'dev-secret');

const opens = (handshake: Record<string, unknown>) =>
  new Promise<Error | undefined>((resolve) => {
    limitSocketOpens({ handshake: { address: '203.0.113.9', headers: {}, ...handshake } } as unknown as Socket, resolve);
  });

beforeEach(() => {
  allowed.mockResolvedValue(decision(true));
});

describe('limitSocketOpens', () => {
  it('asks with who opens the socket and from which app', async () => {
    const headers = { 'x-duncit-surface': 'APP', 'x-duncit-app': 'studio', 'user-agent': 'okhttp' };
    expect(await opens({ auth: { token: 'from-auth' }, query: { token: 'from-query' }, headers })).toBeUndefined();
    expect(allowed).toHaveBeenCalledWith({ address: '203.0.113.9', token: 'from-auth', surface: 'APP', app: 'studio', userAgent: 'okhttp' });
  });

  it('reads the token from the query, and goes on without one (a camera phone has only its device session)', async () => {
    await opens({ auth: {}, query: { token: 'from-query' } });
    await opens({ auth: { deviceSession: 'device' }, query: {} });
    await opens({});
    expect(allowed.mock.calls.map(([asked]) => asked.token)).toEqual(['from-query', '', '']);
  });

  it('refuses an address over its limit, and lets it in when the limiter cannot answer', async () => {
    allowed.mockResolvedValueOnce(decision(false));
    expect((await opens({}))?.message).toBe('RATE_LIMITED');
    allowed.mockRejectedValueOnce(new Error('database down'));
    expect(await opens({})).toBeUndefined();
  });
});

describe('the default namespace', () => {
  let server: http.Server;
  let origin: string;
  const clients: ClientSocket[] = [];

  const open = (options: Record<string, unknown>) =>
    new Promise<string>((resolve) => {
      const client = connect(origin, { transports: ['websocket'], reconnection: false, forceNew: true, ...options });
      clients.push(client);
      client.on('connect', () => resolve('connected'));
      client.on('connect_error', (error: Error) => resolve(error.message));
    });

  beforeAll(async () => {
    expect(socketServerReady()).toBe(false);
    expect(() => getIo()).toThrow('Socket server not initialised');
    server = http.createServer();
    initSocketServer(server);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  afterEach(() => {
    for (const client of clients.splice(0)) client.disconnect();
  });

  afterAll(async () => {
    await getIo().close();
  });

  it('is set up once', () => {
    expect(socketServerReady()).toBe(true);
    expect(initSocketServer(server)).toBe(getIo());
  });

  it('lets a signed-in person in and seats them in their own room', async () => {
    const id = '64b7f0c2a1e4c9d3f0a1b2c9';
    expect(await open({ auth: { token: signed({ id, roles: ['USER'] }) } })).toBe('connected');
    expect(await getIo().in(userRoom(id)).fetchSockets()).toHaveLength(1);
    // Read from the query, and without a role list: an older client's token.
    expect(await open({ query: { token: signed({ id }) } })).toBe('connected');
    expect(await getIo().in(userRoom(id)).fetchSockets()).toHaveLength(2);
  });

  it('refuses no token, a bad one, a console sign-in not verified yet, and an account being deleted', async () => {
    expect(await open({})).toBe('UNAUTHENTICATED');
    expect(await open({ auth: { token: 'nonsense' } })).toBe('UNAUTHENTICATED');
    const id = '64b7f0c2a1e4c9d3f0a1b2ca';
    const pending = signed({ id, psv: { portal: 'tech', verified: false } });
    expect(await open({ auth: { token: pending } })).toBe('UNAUTHENTICATED');
    lockAccount(id);
    try {
      expect(await open({ auth: { token: signed({ id, roles: ['USER'] }) } })).toBe('UNAUTHENTICATED');
    } finally {
      unlockAccount(id);
    }
  });

  it('runs the open limit before it looks at the session', async () => {
    allowed.mockResolvedValueOnce(decision(false));
    expect(await open({})).toBe('RATE_LIMITED');
  });
});
