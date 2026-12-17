import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, request, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createSiteHandler, siteServerConfig } from './site-server';

const HOME = [
  '<html><body><h1>Partners</h1><article><h3>Venue Studio</h3>',
  '<ul data-venue-smart-group class="mt-3">',
  '<li data-venue-smart="venue_smart_pos">Take orders at the counter</li>',
  '<li data-venue-smart="venue_smart_footfall">Count visitors at the door</li>',
  '</ul></article></body></html>',
].join('');

let dist: string;
let server: Server;
/** The flags the stand-in for the live list holds: none until a test sets them. */
let flagsOn: string[] = [];
const filter = vi.fn((html: string) => {
  const off = ['venue_smart_pos', 'venue_smart_footfall'].filter((flag) => !flagsOn.includes(flag));
  return off.reduce((page, flag) => page.replace(new RegExp(`<li data-venue-smart="${flag}">[^<]*</li>`), ''), html);
});

const write = (file: string, body: string) => {
  const target = join(dist, file);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, body);
};

interface Answer {
  status: number;
  headers: IncomingMessage['headers'];
  body: string;
}

const ask = (path: string, method = 'GET') =>
  new Promise<Answer>((resolve, reject) => {
    const port = (server.address() as AddressInfo).port;
    const req = request({ host: '127.0.0.1', port, path, method }, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (chunk: string) => (body += chunk));
      res.on('end', () => resolve({ status: res.statusCode ?? 0, headers: res.headers, body }));
    });
    req.on('error', reject);
    req.end();
  });

beforeAll(async () => {
  dist = mkdtempSync(join(tmpdir(), 'partners-site-'));
  write('index.html', HOME);
  write('campaign/index.html', '<h1>Campaign</h1>');
  write('occasion/index.html', '<h1>Occasion</h1>');
  write('404.html', '<h1>No such page</h1>');
  write('_astro/app.1.js', 'boot()');
  write('sitemap.xml', '<urlset/>');
  server = createServer(createSiteHandler({ distDir: dist, production: true, venueSmart: { filter } }));
  await new Promise<void>((resolve) => server.listen(0, resolve));
});

afterAll(() => {
  server.close();
  rmSync(dist, { recursive: true, force: true });
});

describe('siteServerConfig', () => {
  it('reads the port and the mode the Docker runner sets', () => {
    expect(siteServerConfig({ PORT: '9090', NODE_ENV: 'production' })).toEqual({ port: 9090, production: true });
  });

  it('listens on 8080 outside production when nothing is set', () => {
    expect(siteServerConfig({})).toEqual({ port: 8080, production: false });
  });
});

describe('the partner site server', () => {
  it('sends the home page with only the Venue Smart lines switched on, as a page that is never kept', async () => {
    flagsOn = ['venue_smart_pos'];
    const { status, headers, body } = await ask('/');
    expect(status).toBe(200);
    expect(headers['content-type']).toBe('text/html; charset=utf-8');
    expect(headers['cache-control']).toBe('no-cache');
    expect(headers['x-frame-options']).toBe('SAMEORIGIN');
    expect(body).toContain('Take orders at the counter');
    expect(body).not.toContain('Count visitors at the door');
  });

  it('follows the live list on every request', async () => {
    flagsOn = ['venue_smart_footfall'];
    const { body } = await ask('/');
    expect(body).toContain('Count visitors at the door');
    expect(body).not.toContain('Take orders at the counter');
  });

  it('streams a file without markers as built, never asking the filter', async () => {
    filter.mockClear();
    const { status, headers, body } = await ask('/_astro/app.1.js');
    expect(status).toBe(200);
    expect(headers['cache-control']).toBe('public, max-age=31536000, immutable');
    expect(body).toBe('boot()');
    expect(filter).not.toHaveBeenCalled();
  });

  it('draws every campaign and occasion address with the page built for it', async () => {
    expect((await ask('/campaign/diwali-offer')).body).toBe('<h1>Campaign</h1>');
    expect((await ask('/occasion/holi?x=1')).body).toBe('<h1>Occasion</h1>');
    expect((await ask('/campaign')).body).toBe('<h1>Campaign</h1>');
  });

  it('lets only the Marketing console frame a preview, and keeps it out of search engines and caches', async () => {
    const { headers } = await ask('/campaign/diwali-offer?wx_preview=token');
    expect(headers['content-security-policy']).toBe("frame-ancestors 'self' https://marketing.duncit.com https://staging.marketing.duncit.com");
    expect(headers['x-robots-tag']).toBe('noindex, nofollow');
    expect(headers['cache-control']).toBe('no-store');
    expect(headers['x-frame-options']).toBeUndefined();
  });

  it('answers an unknown address, and one that cannot be decoded, with the site 404 page', async () => {
    for (const path of ['/nope', '/%E0%A4%A']) {
      const { status, body } = await ask(path);
      expect([path, status, body]).toEqual([path, 404, '<h1>No such page</h1>']);
    }
  });

  it('answers HEAD with headers only, for a page and for a 404', async () => {
    expect(await ask('/', 'HEAD')).toMatchObject({ status: 200, body: '' });
    expect(await ask('/nope', 'HEAD')).toMatchObject({ status: 404, body: '' });
  });

  it('refuses any other method', async () => {
    const { status, headers } = await ask('/', 'POST');
    expect(status).toBe(405);
    expect(headers.allow).toBe('GET, HEAD');
  });

  it('answers a plain 404 when the build has no 404 page', async () => {
    rmSync(join(dist, '404.html'));
    const { status, headers, body } = await ask('/nope');
    expect(status).toBe(404);
    expect(headers['content-type']).toBe('text/plain; charset=utf-8');
    expect(body).toBe('Not found');
    write('404.html', '<h1>No such page</h1>');
  });

  it('reads the root address when a request carries none', () => {
    flagsOn = [];
    const headers = new Map<string, unknown>();
    let sent = '';
    const res = {
      setHeader: (name: string, value: unknown) => headers.set(name.toLowerCase(), value),
      hasHeader: (name: string) => headers.has(name.toLowerCase()),
      writeHead: vi.fn(),
      end: (body?: string) => {
        sent = body ?? '';
      },
    } as unknown as ServerResponse;
    createSiteHandler({ distDir: dist, production: false, venueSmart: { filter } })({ method: 'GET', headers: {} } as IncomingMessage, res);
    expect(sent).toContain('<h1>Partners</h1>');
    expect(sent).not.toContain('data-venue-smart="');
  });
});
