import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, request, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { previewFrameAncestors } from '../../src/experience/preview-flag';
import { acceptsGzip, resolveDistFile, sendFile, sendPage, setCacheControl, setSecurityHeaders } from '../../src/site-server/static-files';

let dist: string;
let server: Server;
/** What the test server does with each request. */
let answer: (req: IncomingMessage, res: ServerResponse) => void = () => undefined;

interface Answer {
  status: number;
  header: (name: string) => string | null;
  body: Buffer;
}

/** A raw HTTP request, so a gzipped body arrives as the bytes that were sent. */
const ask = (path: string, init: { method?: string; gzip?: boolean } = {}) =>
  new Promise<Answer>((resolve, reject) => {
    const port = (server.address() as AddressInfo).port;
    const req = request({ host: '127.0.0.1', port, path, method: init.method ?? 'GET', headers: { 'accept-encoding': init.gzip ? 'gzip' : 'identity' } }, (res) => {
      const chunks: Buffer[] = [];
      res.on('data', (chunk: Buffer) => chunks.push(chunk));
      res.on('error', reject);
      res.on('end', () => {
        const header = (name: string) => {
          const value = res.headers[name.toLowerCase()];
          return value === undefined ? null : String(value);
        };
        resolve({ status: res.statusCode ?? 0, header, body: Buffer.concat(chunks) });
      });
    });
    req.on('error', reject);
    req.end();
  });

beforeAll(async () => {
  dist = mkdtempSync(join(tmpdir(), 'site-static-'));
  mkdirSync(join(dist, 'about'));
  mkdirSync(join(dist, 'empty'));
  mkdirSync(join(dist, '_astro'));
  writeFileSync(join(dist, 'about', 'index.html'), '<h1>About</h1>');
  writeFileSync(join(dist, '_astro', 'app.123.js'), 'console.log(1)');
  writeFileSync(join(dist, 'logo.png'), 'png');
  writeFileSync(join(dist, 'data.bin'), 'bin');
  server = createServer((req, res) => answer(req, res));
  await new Promise<void>((resolve) => server.listen(0, resolve));
});

afterAll(() => {
  server.close();
  rmSync(dist, { recursive: true, force: true });
});

describe('resolveDistFile', () => {
  it('finds a file, and a directory by its index.html', () => {
    expect(resolveDistFile(dist, '/logo.png')).toBe(join(dist, 'logo.png'));
    expect(resolveDistFile(dist, '/about')).toBe(join(dist, 'about', 'index.html'));
    expect(resolveDistFile(dist, '/about/')).toBe(join(dist, 'about', 'index.html'));
  });

  it('is null for a missing file, a directory with no page, and anything outside the build', () => {
    expect(resolveDistFile(dist, '/missing.png')).toBeNull();
    expect(resolveDistFile(dist, '/empty')).toBeNull();
    expect(resolveDistFile(dist, '/../secret')).toBeNull();
    expect(resolveDistFile(dist, '/a\0b')).toBeNull();
  });
});

describe('resolveDistFile outside a build folder', () => {
  it('refuses every address when the build folder is the filesystem root itself', () => {
    expect(resolveDistFile('/', '/etc/hosts')).toBeNull();
  });
});

describe('acceptsGzip', () => {
  it('reads the request accept-encoding header', () => {
    expect(acceptsGzip({ headers: { 'accept-encoding': 'gzip, br' } } as IncomingMessage)).toBe(true);
    expect(acceptsGzip({ headers: {} } as IncomingMessage)).toBe(false);
  });
});

describe('security and cache headers', () => {
  const headersOf = (preview: string | null, cache: string) => {
    const headers = new Map<string, string>();
    const res = { setHeader: (name: string, value: string) => headers.set(name, value), hasHeader: (name: string) => headers.has(name) } as unknown as ServerResponse;
    setSecurityHeaders(res, preview);
    setCacheControl(res, cache);
    return Object.fromEntries(headers);
  };

  it('keeps every page in its own frame by default', () => {
    expect(headersOf(null, 'no-cache')).toEqual({
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'SAMEORIGIN',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'Strict-Transport-Security': 'max-age=31536000',
      'Cache-Control': 'no-cache',
    });
  });

  it('lets the Marketing console frame a preview, which is never indexed or kept', () => {
    expect(headersOf(previewFrameAncestors(true), 'public, max-age=2592000')).toMatchObject({
      'Content-Security-Policy': previewFrameAncestors(true),
      'X-Robots-Tag': 'noindex, nofollow',
      'Cache-Control': 'no-store',
    });
  });

  it('frames from the security headers default when called with no preview', () => {
    const headers = new Map<string, string>();
    setSecurityHeaders({ setHeader: (name: string, value: string) => headers.set(name, value) } as unknown as ServerResponse);
    expect(headers.get('X-Frame-Options')).toBe('SAMEORIGIN');
  });
});

describe('sendFile', () => {
  const serve = (urlPath: string, file: string) => {
    answer = (req, res) => sendFile(req, res, join(dist, file), urlPath);
  };

  it('keeps a page no longer than one visit, with its exact length when not zipped', async () => {
    serve('/about/', 'about/index.html');
    const { header, status, body } = await ask('/about/');
    expect(header('content-type')).toBe('text/html; charset=utf-8');
    expect(header('cache-control')).toBe('no-cache');
    expect(header('content-length')).toBe('14');
    expect(body.toString()).toBe('<h1>About</h1>');
  });

  it('keeps a hashed bundle for good and zips it for a visitor that takes gzip', async () => {
    serve('/_astro/app.123.js', '_astro/app.123.js');
    const { header, status, body } = await ask('/_astro/app.123.js', { gzip: true });
    expect(header('cache-control')).toBe('public, max-age=31536000, immutable');
    expect(header('content-encoding')).toBe('gzip');
    expect(gunzipSync(body).toString()).toBe('console.log(1)');
  });

  it('keeps any other file for a month, unzipped when its type does not shrink', async () => {
    serve('/logo.png', 'logo.png');
    const { header } = await ask('/logo.png', { gzip: true });
    expect(header('cache-control')).toBe('public, max-age=2592000');
    expect(header('content-type')).toBe('image/png');
    expect(header('content-encoding')).toBeNull();
  });

  it('sends a file of an unknown kind as plain bytes', async () => {
    serve('/data.bin', 'data.bin');
    const { header } = await ask('/data.bin');
    expect(header('content-type')).toBe('application/octet-stream');
  });

  it('answers a HEAD request with the headers and no body', async () => {
    serve('/about/', 'about/index.html');
    const { header, status, body } = await ask('/about/', { method: 'HEAD' });
    expect(status).toBe(200);
    expect(body).toHaveLength(0);
  });

  it('drops the connection when the file cannot be read while streaming', async () => {
    serve('/gone.js', 'gone.js');
    await expect(ask('/gone.js', { gzip: true })).rejects.toThrow();
  });
});

describe('sendPage', () => {
  it('sends a page made in memory as one that is never kept without asking again', async () => {
    answer = (req, res) => sendPage(req, res, '<p>Live</p>');
    const { header, status, body } = await ask('/');
    expect(header('content-type')).toBe('text/html; charset=utf-8');
    expect(header('cache-control')).toBe('no-cache');
    expect(header('vary')).toBe('Accept-Encoding');
    expect(body.toString()).toBe('<p>Live</p>');
  });

  it('zips it for a visitor that takes gzip, under the type it is given', async () => {
    answer = (req, res) => sendPage(req, res, '<urlset/>', 'application/xml');
    const { header, status, body } = await ask('/sitemap.xml', { gzip: true });
    expect(header('content-type')).toBe('application/xml');
    expect(header('content-encoding')).toBe('gzip');
    expect(gunzipSync(body).toString()).toBe('<urlset/>');
  });

  it('keeps a cache rule said before it, and sends no body for HEAD', async () => {
    answer = (req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      sendPage(req, res, '<p>Preview</p>');
    };
    const { header, status, body } = await ask('/', { method: 'HEAD' });
    expect(header('cache-control')).toBe('no-store');
    expect(body).toHaveLength(0);
  });
});
