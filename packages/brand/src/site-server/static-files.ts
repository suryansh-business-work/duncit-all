import { createReadStream, existsSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { createGzip, gzipSync } from 'node:zlib';
import { pipeline } from 'node:stream';
import type { IncomingMessage, ServerResponse } from 'node:http';

/**
 * The static half of a website's Node HTML server (duncit.com's and the
 * partner site's server/main.ts). Every cache rule here is the one
 * deploy/nginx/spa.conf applied before these processes replaced nginx.
 */
const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.eot': 'application/vnd.ms-fontobject',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml',
  '.map': 'application/json',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
};

const COMPRESSIBLE = new Set([
  'text/javascript',
  'text/css',
  'application/json',
  'application/manifest+json',
  'image/svg+xml',
  'text/plain; charset=utf-8',
  'application/xml',
]);

/** Content-hashed Astro bundles never change under their name. */
const cacheControl = (urlPath: string, contentType: string): string => {
  if (urlPath.startsWith('/_astro/')) return 'public, max-age=31536000, immutable';
  // A page names this build's bundles: kept for a month, a visitor would run the old ones for a month.
  return contentType.startsWith('text/html') ? 'no-cache' : 'public, max-age=2592000';
};

/**
 * The security headers spa.conf sends on every response; see the reasoning
 * there. A campaign preview is the one page another Duncit surface frames: it
 * names who may, stays out of search engines and is never kept.
 */
export function setSecurityHeaders(res: ServerResponse, previewFrameAncestors: string | null = null): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Strict-Transport-Security', 'max-age=31536000');
  if (previewFrameAncestors === null) {
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    return;
  }
  res.setHeader('Content-Security-Policy', previewFrameAncestors);
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  res.setHeader('Cache-Control', 'no-store');
}

/** Says how long an answer may be kept, unless it was already said that it may not be. */
export function setCacheControl(res: ServerResponse, value: string): void {
  if (!res.hasHeader('Cache-Control')) res.setHeader('Cache-Control', value);
}

export const acceptsGzip = (req: IncomingMessage): boolean =>
  (req.headers['accept-encoding'] ?? '').includes('gzip');

/** The dist file behind a URL path, or null when there is none. Astro builds
 * one directory per page, so `/about` is `about/index.html`. */
export function resolveDistFile(distDir: string, urlPath: string): string | null {
  const relative = normalize(urlPath).replaceAll('\\', '/');
  if (relative.includes('..') || relative.includes('\0')) return null;
  const root = resolve(distDir);
  const target = resolve(join(distDir, relative));
  if (target !== root && !target.startsWith(root + sep)) return null;
  if (existsSync(target) && statSync(target).isFile()) return target;
  if (extname(target)) return null;
  const indexFile = join(target, 'index.html');
  return existsSync(indexFile) ? indexFile : null;
}

export function sendFile(
  req: IncomingMessage,
  res: ServerResponse,
  filePath: string,
  urlPath: string
): void {
  const contentType = MIME_TYPES[extname(filePath).toLowerCase()] ?? 'application/octet-stream';
  const gzip = COMPRESSIBLE.has(contentType) && acceptsGzip(req);
  res.setHeader('Content-Type', contentType);
  setCacheControl(res, cacheControl(urlPath, contentType));
  res.setHeader('Vary', 'Accept-Encoding');
  if (gzip) res.setHeader('Content-Encoding', 'gzip');
  else res.setHeader('Content-Length', statSync(filePath).size);
  res.writeHead(200);
  if (req.method === 'HEAD') {
    res.end();
    return;
  }
  const source = createReadStream(filePath);
  const done = (error: NodeJS.ErrnoException | null): void => {
    if (error) res.destroy();
  };
  if (gzip) pipeline(source, createGzip(), res, done);
  else pipeline(source, res, done);
}

/**
 * A page put together in memory (a built page with live data filled in, or
 * with lines taken out): gzipped when the visitor takes it, and never kept
 * without asking again, so the next request sees what is live by then.
 */
export function sendPage(req: IncomingMessage, res: ServerResponse, html: string, contentType = 'text/html; charset=utf-8'): void {
  const gzip = acceptsGzip(req);
  res.setHeader('Content-Type', contentType);
  setCacheControl(res, 'no-cache');
  res.setHeader('Vary', 'Accept-Encoding');
  if (gzip) res.setHeader('Content-Encoding', 'gzip');
  res.writeHead(200);
  if (req.method === 'HEAD') {
    res.end();
    return;
  }
  res.end(gzip ? gzipSync(Buffer.from(html)) : html);
}
