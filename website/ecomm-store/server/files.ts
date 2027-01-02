import { existsSync, readFileSync, statSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { extname, resolve, sep } from 'node:path';
import { gzipSync } from 'node:zlib';

import { DIST_DIR } from './config';

/** Content types for what a Vite build emits, keyed without the dot. */
const TYPES = new Map<string, string>([
  ['js', 'text/javascript; charset=utf-8'],
  ['css', 'text/css; charset=utf-8'],
  ['html', 'text/html; charset=utf-8'],
  ['svg', 'image/svg+xml'],
  ['png', 'image/png'],
  ['webp', 'image/webp'],
  ['jpg', 'image/jpeg'],
  ['jpeg', 'image/jpeg'],
  ['ico', 'image/x-icon'],
  ['woff2', 'font/woff2'],
  ['woff', 'font/woff'],
  ['json', 'application/json'],
  ['webmanifest', 'application/manifest+json'],
  ['mp4', 'video/mp4'],
  ['webm', 'video/webm'],
  ['txt', 'text/plain; charset=utf-8'],
  ['map', 'application/json'],
]);

/** Text is worth compressing; images and fonts already are. */
const TEXTUAL = /^(text\/|application\/(json|manifest)|image\/svg)/;

/** The same response hardening nginx gives the other Duncit sites (deploy/nginx/static-site.conf). */
const SECURITY_HEADERS: Readonly<Record<string, string>> = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'SAMEORIGIN',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Strict-Transport-Security': 'max-age=31536000',
};

const root = resolve(DIST_DIR);

/** The dist file for a URL path. Never resolves to anything outside dist. */
export function distFile(urlPath: string): string | null {
  const target = resolve(root, `.${urlPath}`);
  if (!target.startsWith(root + sep)) return null;
  return existsSync(target) && statSync(target).isFile() ? target : null;
}

export const wantsGzip = (req: IncomingMessage): boolean => /\bgzip\b/.test(String(req.headers['accept-encoding'] ?? ''));

/** Write a body with its type, compressing text when the client accepts gzip. */
export function sendBody(
  req: IncomingMessage,
  res: ServerResponse,
  body: Buffer | string,
  type: string,
  cache: string,
  extraHeaders: Readonly<Record<string, string>> = {},
  status = 200,
): void {
  const raw = typeof body === 'string' ? Buffer.from(body) : body;
  const gzip = TEXTUAL.test(type) && wantsGzip(req);
  const payload = gzip ? gzipSync(raw) : raw;
  res.writeHead(status, {
    ...SECURITY_HEADERS,
    ...extraHeaders,
    'Content-Type': type,
    'Cache-Control': cache,
    'Content-Length': payload.length,
    Vary: 'Accept-Encoding',
    ...(gzip ? { 'Content-Encoding': 'gzip' } : {}),
  });
  res.end(req.method === 'HEAD' ? undefined : payload);
}

/**
 * The service worker: always revalidated, so a new deploy's worker is picked
 * up on the next visit, and allowed to control the whole site.
 */
export function sendServiceWorker(req: IncomingMessage, res: ServerResponse, file: string): void {
  sendBody(req, res, readFileSync(file), 'text/javascript; charset=utf-8', 'no-cache', { 'Service-Worker-Allowed': '/' });
}

/** The bytes a `Range: bytes=from-to` header asks for; null for none, or one this file cannot satisfy. */
export function byteRange(header: string | undefined, size: number): { from: number; to: number } | null {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header ?? '');
  if (!match || (!match[1] && !match[2])) return null;
  const from = match[1] ? Number(match[1]) : Math.max(size - Number(match[2]), 0);
  const to = match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  return from <= to ? { from, to } : null;
}

/** A film, in the pieces a player asks for: iOS plays nothing from a server that ignores ranges. */
function sendVideo(req: IncomingMessage, res: ServerResponse, file: Buffer, type: string, cache: string): void {
  const range = byteRange(req.headers.range, file.length);
  if (!range) return sendBody(req, res, file, type, cache, { 'Accept-Ranges': 'bytes' });
  const { from, to } = range;
  return sendBody(req, res, file.subarray(from, to + 1), type, cache, { 'Accept-Ranges': 'bytes', 'Content-Range': ['bytes', `${from}-${to}/${file.length}`].join(' ') }, 206);
}

/**
 * How long a browser keeps a file. Hashed /assets/* never change under their
 * name; the store's own pictures a day, then used while they are checked again;
 * everything else an hour.
 */
function cacheOf(urlPath: string): string {
  if (urlPath.startsWith('/assets/')) return 'public, max-age=31536000, immutable';
  if (urlPath.startsWith('/store-art/')) return 'public, max-age=86400, stale-while-revalidate=604800';
  return 'public, max-age=3600';
}

/** A built asset. */
export function sendStatic(req: IncomingMessage, res: ServerResponse, file: string, urlPath: string): void {
  const type = TYPES.get(extname(file).slice(1).toLowerCase()) ?? 'application/octet-stream';
  const cache = cacheOf(urlPath);
  const body = readFileSync(file);
  if (type.startsWith('video/')) return sendVideo(req, res, body, type, cache);
  return sendBody(req, res, body, type, cache);
}

let shell: string | null = null;

/** The SPA's index.html, read once. */
export function indexHtml(): string {
  shell ??= readFileSync(resolve(root, 'index.html'), 'utf8');
  return shell;
}
