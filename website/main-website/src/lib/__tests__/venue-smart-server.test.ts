/**
 * The Venue Smart lines as the running site server sends them: server/main.ts
 * is started on a free port, against a stand-in GraphQL API whose flag answer
 * the test holds back, and a small built site, and asked over HTTP.
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { Server, createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const built = vi.hoisted(() => ({ dir: '' }));

// The server reads `../dist` beside itself; here it reads the small site below.
vi.mock('@duncit/brand/site-server/static-files', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@duncit/brand/site-server/static-files')>();
  return { ...actual, resolveDistFile: (_dist: string, urlPath: string) => actual.resolveDistFile(built.dir, urlPath) };
});

const VENUE_PAGE = [
  '<html><head><title>Venue Studio</title></head><body><ul>',
  '<li>Publish your space</li>',
  '<li data-venue-smart="venue_smart_pos">Take orders at the counter</li>',
  '<li data-venue-smart="venue_smart_footfall">Count visitors at the door</li>',
  '</ul></body></html>',
].join('');
const ABOUT_PAGE = '<h1>About</h1>';

/** The flag answer, held back until the test lets it through. */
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
    const answer = (data: Record<string, unknown>) => {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ data }));
    };
    const { query } = JSON.parse(body || '{}') as { query?: string };
    if (!query?.includes('publicFeatureFlags')) return answer({});
    flagsReady.then(() => answer({ publicFeatureFlags: [{ key: 'venue_smart_pos', enabled: true }] }));
  });
});

const listening = (server: Server) => new Promise<void>((resolve) => (server.listening ? resolve() : server.once('listening', () => resolve())));
const portOf = (server: Server) => (server.address() as AddressInfo).port;

let site: Server;
const get = (path: string, init?: RequestInit) => fetch(`http://127.0.0.1:${portOf(site)}${path}`, init);

const write = (file: string, body: string) => {
  const target = join(built.dir, file);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, body);
};

beforeAll(async () => {
  built.dir = mkdtempSync(join(tmpdir(), 'venue-smart-site-'));
  write('apps/venue-studio/index.html', VENUE_PAGE);
  write('about/index.html', ABOUT_PAGE);
  write('404.html', '<h1>No such page</h1>');

  api.listen(0);
  await listening(api);
  vi.stubEnv('PORT', '0');
  vi.stubEnv('GRAPHQL_URL', `http://127.0.0.1:${portOf(api)}/graphql`);
  vi.stubEnv('SITE_URL', 'https://site.example');
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);

  const listen = vi.spyOn(Server.prototype, 'listen');
  await import('../../../server/main');
  site = listen.mock.contexts.at(-1) as Server;
  listen.mockRestore();
  await listening(site);
});

afterAll(() => {
  release();
  site.close();
  api.close();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  rmSync(built.dir, { recursive: true, force: true });
});

describe('Venue Smart lines on the site server', () => {
  it('sends no Venue Smart line before the flags have been read', async () => {
    const html = await (await get('/apps/venue-studio/')).text();

    expect(html).toContain('Publish your space');
    expect(html).not.toContain('data-venue-smart');
  });

  it('sends only the lines switched on once the flags arrive, as a final page that is never kept', async () => {
    release();
    await vi.waitFor(async () => expect(await (await get('/apps/venue-studio/')).text()).toContain('Take orders at the counter'));

    const response = await get('/apps/venue-studio/', { headers: { 'accept-encoding': 'gzip' } });
    const html = await response.text();
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('text/html; charset=utf-8');
    expect(response.headers.get('cache-control')).toBe('no-cache');
    expect(response.headers.get('content-encoding')).toBe('gzip');
    expect(html).toContain('<li data-venue-smart="venue_smart_pos">Take orders at the counter</li>');
    expect(html).not.toContain('Count visitors at the door');
  });

  it('answers a HEAD request for a marked page with no body', async () => {
    const response = await get('/apps/venue-studio/', { method: 'HEAD' });

    expect(response.status).toBe(200);
    expect(await response.text()).toBe('');
  });

  it('streams a page without markers exactly as it was built', async () => {
    const response = await get('/about/');

    expect(response.status).toBe(200);
    expect(response.headers.get('content-length')).toBe(String(ABOUT_PAGE.length));
    expect(await response.text()).toBe(ABOUT_PAGE);
  });
});
