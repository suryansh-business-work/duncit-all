/**
 * URL shaping the whole server shares.
 *
 * Every base here is admin-configured and almost every mail body pastes a path
 * onto one, so "the base, minus its trailing slashes" is asked for in two dozen
 * places. Most of them match it with `/\/+$/`, which backtracks super-linearly
 * on a pathological input (Sonar S8786) — and three separate files had already
 * hand-written the walked version to avoid exactly that, each with its own name
 * and its own comment explaining the same thing. This is that helper, once
 * (rule 40).
 */
export function trimTrailingSlash(url: string): string {
  let end = url.length;
  while (end > 0 && url[end - 1] === '/') end -= 1;
  return url.slice(0, end);
}

/** A configured base with `path` under it, with exactly one slash between. */
export function joinUrl(base: string, path: string): string {
  const root = trimTrailingSlash(base);
  if (!path) return root;
  return path.startsWith('/') ? `${root}${path}` : `${root}/${path}`;
}

/**
 * The media hosts the server will fetch from on someone's say-so: our CDN and
 * the two stock libraries the media picker imports from. Anything else is a
 * request the server could be pointed at its own network with (SSRF).
 */
const TRUSTED_MEDIA_HOSTS = [/(^|\.)pexels\.com$/i, /(^|\.)imagekit\.io$/i, /(^|\.)unsplash\.com$/i];

export const isTrustedMediaHost = (hostname: string): boolean => TRUSTED_MEDIA_HOSTS.some((re) => re.test(hostname));

/**
 * Stock libraries whose files are COPIED into the media store and never played
 * from their own CDN: Pixabay does not allow hotlinking, and neither it nor
 * Jamendo promises the CORS headers the in-browser reel exporter needs. Kept
 * apart from TRUSTED_MEDIA_HOSTS so an address on them is never accepted as
 * something the media store itself served.
 */
const STOCK_LIBRARY_HOSTS = [/(^|\.)pixabay\.com$/i, /(^|\.)jamendo\.com$/i];

export const isStockLibraryHost = (hostname: string): boolean => STOCK_LIBRARY_HOSTS.some((re) => re.test(hostname));

/** An https address on a stock library the media store imports from. */
export function isStockLibraryUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' && isStockLibraryHost(parsed.hostname);
  } catch {
    return false;
  }
}

/** The path this server's VPS media store is served under (nginx `/media/`). */
export const OWN_MEDIA_PATH = '/media/';

/**
 * Origins of this server's own public URL. Files over ImageKit's 20 MiB ceiling
 * are kept on the VPS and served from `<serverUrl>/media/…`, so an address there
 * is as much "from the media store" as an ImageKit one.
 *
 * Kept synchronous for the many callers that vet a URL inline: the deploy writes
 * SERVER_URL into the server's environment, and the media store registers the
 * configured server URL every time it hands out an address (rememberOwnMediaOrigin).
 */
const ownMediaOrigins = new Set<string>();

function originOf(url: string): string | null {
  try {
    return new URL(url).origin.toLowerCase();
  } catch {
    return null;
  }
}

/** Remember the configured server URL as one whose `/media/` path is the media store. */
export function rememberOwnMediaOrigin(serverUrl: string): void {
  const origin = originOf(serverUrl);
  if (origin && origin !== 'null') ownMediaOrigins.add(origin);
}

/** Test seam — the remembered origins are process state. */
export function forgetOwnMediaOrigins(): void {
  ownMediaOrigins.clear();
}

/** An address of a file the VPS media store serves: this server's own origin, under `/media/`. */
export function isOwnMediaUrl(url: string): boolean {
  if (process.env.SERVER_URL) rememberOwnMediaOrigin(process.env.SERVER_URL);
  try {
    const parsed = new URL(url);
    return ownMediaOrigins.has(parsed.origin.toLowerCase()) && parsed.pathname.startsWith(OWN_MEDIA_PATH);
  } catch {
    return false;
  }
}

/** An https address on a trusted media host, or a file this server's VPS media store serves. */
export function isTrustedMediaUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return (parsed.protocol === 'https:' && isTrustedMediaHost(parsed.hostname)) || isOwnMediaUrl(url);
  } catch {
    return false;
  }
}

const VIDEO_PATH = /\.(mp4|mov|m4v|webm|mkv|avi)$/i;

/**
 * A photo someone uploaded from their own device: https on our ImageKit CDN,
 * not a video. Stock-library imports (Pexels, Unsplash) live on their own hosts,
 * so they never pass.
 */
export function isUploadedPhotoUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' && /(^|\.)imagekit\.io$/i.test(parsed.hostname) && !VIDEO_PATH.test(parsed.pathname);
  } catch {
    return false;
  }
}

/** An address served by our ImageKit CDN — nothing else is rewritten. */
const IMAGEKIT_URL = /^https?:\/\/([^/?#]*\.)?imagekit\.io(:\d+)?[/?#]/i;

/**
 * The URL to fetch a stored video from.
 *
 * ImageKit re-encodes a video on delivery unless the request asks for the
 * original, and that re-encode is metered: once the account's video
 * transformation allowance is spent every plain video URL answers
 * `403 ELIMIT`, and the compression pass downloads nothing. Our videos are
 * already encoded by that pass, so the second encode buys nothing —
 * `tr=orig-true` asks for the stored file untouched, which is not a
 * transformation and so never runs out.
 *
 * The client half of this lives in `@duncit/utils` (`videoSourceUrl`); the
 * server keeps its own copy because `server/src` imports no `@duncit/*`.
 */
export function videoSourceUrl(url: string): string {
  return withImageKitTr(url, 'orig-true');
}

/**
 * The URL of a stored image as a JPEG — Instagram's publishing API refuses
 * anything else, and ImageKit converts on delivery; a picture on our own VPS
 * store is converted by this server. Any other address, or one already
 * carrying a transformation, is returned untouched.
 */
export function jpegSourceUrl(url: string): string {
  const own = ownJpegUrl(url.trim());
  return own ?? withImageKitTr(url, 'f-jpg');
}

/** The route that answers a VPS-stored picture as a JPEG (routes/upload.files.ts). */
export const OWN_JPEG_PATH = '/upload/jpeg/';

const CONVERTIBLE_PICTURE = /\.(png|webp|avif|gif|bmp)$/i;

/** A VPS-stored picture that is not a JPEG yet, as the address that serves it as one; null for anything else. */
function ownJpegUrl(url: string): string | null {
  if (!isOwnMediaUrl(url)) return null;
  const { origin, pathname } = new URL(url);
  if (!CONVERTIBLE_PICTURE.test(pathname)) return null;
  return `${origin}${OWN_JPEG_PATH}${pathname.slice(OWN_MEDIA_PATH.length)}`;
}

function withImageKitTr(url: string, tr: string): string {
  const raw = url.trim();
  if (!IMAGEKIT_URL.test(raw)) return raw;
  const hashAt = raw.indexOf('#');
  const address = hashAt === -1 ? raw : raw.slice(0, hashAt);
  const hash = hashAt === -1 ? '' : raw.slice(hashAt);
  // An explicit transformation is somebody's deliberate choice — leave it.
  if (/[?&]tr=/i.test(address)) return raw;
  const separator = address.includes('?') ? '&' : '?';
  return `${address}${separator}tr=${tr}${hash}`;
}

/**
 * A link a client may safely act on: an in-app or same-site path (`/earn`) or
 * an http(s) address. Never `javascript:`, `data:`, `intent:` or another
 * scheme a browser or the native app could be talked into running.
 */
export const isPathOrWebLink = (link: string): boolean => link.startsWith('/') || /^https?:\/\/\S+$/i.test(link);
