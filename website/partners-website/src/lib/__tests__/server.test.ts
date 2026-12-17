/**
 * The partner site as its running HTML server answers it: server/main.ts is
 * started on a free port, against a stand-in GraphQL API whose flag answer
 * the test holds back, and a small built site, and asked over HTTP.
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { Server, createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { SiteHandlerOptions } from '../site-server';

/** Where the built site is, and whether the next request fails inside the handler (before or after it answered). */
const control = vi.hoisted(() => ({ dir: '', options: null as SiteHandlerOptions | null, fail: null as 'before' | 'after' | null }));

// The server serves `../dist` beside itself; here it serves the small site below.
vi.mock('../site-server', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../site-server')>();
  return {
    ...actual,
    createSiteHandler: (options: SiteHandlerOptions) => {
      control.options = options;
      const real = actual.createSiteHandler({ ...options, distDir: control.dir });
      return (req: IncomingMessage, res: ServerResponse) => {
        if (control.fail === 'after') res.writeHead(200);
        if (control.fail) throw new Error('the handler broke');
        real(req, res);
      };
    },
  };
});

const HOME = [
  '<html><body><article><h3>Venue Studio</h3><ul data-venue-smart-group>',
  '<li data-venue-smart="venue_smart_pos">Take orders at the counter</li>',
  '<li data-venue-smart="venue_smart_table_qr">A QR code on every table</li>',
  '</ul><a href="https://play.example/venue">Google Play</a></article></body></html>',
].join('');

let release: () => void = () => undefined;
const flagsReady = new Promise<void>((resolve) => {
  release = resolve;
});

const api = createServer((req, res) => {
  let body = '';
  req.on('data', (chunk) => {
    body += chunk;
  });
  req.on('end', () => {
    const { query } = JSON.parse(body || '{}') as { query?: string };
    const answer = (data: unknown) => {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ data }));
    };
    if (!query?.includes('publicFeatureFlags')) return answer(null);
    flagsReady.then(() => answer({ publicFeatureFlags: [{ key: 'venue_smart_table_qr', enabled: true }] }));
  });
});

const listening = (server: Server) => new Promise<void>((resolve) => (server.listening ? resolve() : server.once('listening', () => resolve())));
const portOf = (server: Server) => (server.address() as AddressInfo).port;

let site: Server;
const get = (path: string) => fetch(`http://127.0.0.1:${portOf(site)}${path}`);
const log = vi.hoisted(() => ({ error: vi.fn(), warn: vi.fn(), started: [] as string[] }));

beforeAll(async () => {
  control.dir = mkdtempSync(join(tmpdir(), 'partners-server-'));
  const write = (file: string, body: string) => {
    mkdirSync(dirname(join(control.dir, file)), { recursive: true });
    writeFileSync(join(control.dir, file), body);
  };
  write('index.html', HOME);
  write('about/index.html', '<h1>About</h1>');
  write('404.html', '<h1>No such page</h1>');

  api.listen(0);
  await listening(api);
  vi.stubEnv('PORT', '0');
  vi.stubEnv('NODE_ENV', 'production');
  vi.stubEnv('GRAPHQL_URL', `http://127.0.0.1:${portOf(api)}/graphql`);
  const stdout = vi.spyOn(process.stdout, 'write');
  vi.spyOn(console, 'warn').mockImplementation(log.warn);
  vi.spyOn(console, 'error').mockImplementation(log.error);

  const listen = vi.spyOn(Server.prototype, 'listen');
  await import('../../../server/main');
  site = listen.mock.contexts.at(-1) as Server;
  listen.mockRestore();
  await listening(site);
  // The listen callback runs on the tick after the server starts listening.
  await new Promise((resolve) => setImmediate(resolve));
  log.started = stdout.mock.calls.map(([chunk]) => String(chunk));
  stdout.mockRestore();
});

afterAll(() => {
  release();
  site.close();
  api.close();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  rmSync(control.dir, { recursive: true, force: true });
});

describe('partners.duncit.com on its HTML server', () => {
  it('starts in production mode on the port it is given, and says so', () => {
    expect(control.options?.production).toBe(true);
    expect(log.started).toContain('partners.duncit.com html server listening on :0\n');
  });

  it('lists no Venue Smart feature, and drops the empty list, before the flags have been read', async () => {
    const html = await (await get('/')).text();
    expect(html).toContain('Google Play');
    expect(html).not.toContain('data-venue-smart');
  });

  it('lists only the features switched on once the flags arrive', async () => {
    release();
    await vi.waitFor(async () => expect(await (await get('/')).text()).toContain('A QR code on every table'));
    const response = await get('/');
    const html = await response.text();
    expect(response.headers.get('cache-control')).toBe('no-cache');
    expect(html).toContain('<ul data-venue-smart-group>');
    expect(html).not.toContain('Take orders at the counter');
  });

  it('serves every other page as built', async () => {
    const response = await get('/about/');
    expect(response.status).toBe(200);
    expect(await response.text()).toBe('<h1>About</h1>');
  });

  it('answers 500 and logs it when a request breaks the handler', async () => {
    control.fail = 'before';
    const response = await get('/');
    control.fail = null;
    expect(response.status).toBe(500);
    expect(log.error).toHaveBeenCalledWith('[partners.duncit.com] request failed', { url: '/', error: 'Error: the handler broke' });
  });

  it('ends a response that had already started when the handler breaks', async () => {
    control.fail = 'after';
    const response = await get('/about/');
    control.fail = null;
    expect(response.status).toBe(200);
    expect(await response.text()).toBe('');
  });
});
