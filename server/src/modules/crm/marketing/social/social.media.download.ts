import fs from 'node:fs';
import { GraphQLError } from 'graphql';
import { isFetchable } from '@utils/open-graph';
import { outboundFetch } from '@utils/outboundFetch';
import type { SocialMediaType } from './social.types';

/**
 * Downloading a published post's picture or video from Meta's CDN, and from
 * nowhere else.
 *
 * The links come from the Graph API, but they are still addresses this server
 * is asked to fetch, so the fetch is kept narrow: HTTPS only, a host on Meta's
 * own CDN domains, every name resolving to public addresses (the shared SSRF
 * rule in open-graph.ts), every redirect hop checked the same way before it is
 * followed, a hard timeout, a byte cap counted while reading (a missing or
 * false Content-Length cannot get round it) and only picture or video types.
 */

/** Meta's media CDNs. Code-reviewed on purpose: widening this list widens what the server will download. */
export const META_CDN_DOMAINS = ['fbcdn.net', 'cdninstagram.com', 'fbsbx.com'] as const;

interface DownloadLimits {
  maxBytes: number;
  timeoutMs: number;
  types: readonly string[];
}

export const DOWNLOAD_LIMITS: Record<SocialMediaType, DownloadLimits> = {
  // A network's own picture limit is well under this; it only stops a wrong link being read whole.
  IMAGE: { maxBytes: 15 * 1024 * 1024, timeoutMs: 20_000, types: ['image/jpeg', 'image/png', 'image/webp', 'image/gif'] },
  // A 90-second reel is tens of MB; a long Facebook video past this is refused rather than half-read.
  VIDEO: { maxBytes: 200 * 1024 * 1024, timeoutMs: 120_000, types: ['video/mp4', 'video/quicktime'] },
};

const MAX_REDIRECTS = 3;
const SERVICE = 'Meta CDN';
const GONE_STATUSES = new Set([403, 404, 410]);

export type MediaDownloadCode = 'MEDIA_HOST_NOT_ALLOWED' | 'MEDIA_URL_EXPIRED' | 'MEDIA_FETCH_FAILED' | 'MEDIA_TOO_LARGE' | 'UNSUPPORTED_MEDIA_TYPE' | 'MEDIA_TIMEOUT';

export class MediaDownloadError extends Error {
  constructor(
    readonly code: MediaDownloadCode,
    message: string
  ) {
    super(message);
    this.name = 'MediaDownloadError';
  }
}

const onMetaCdn = (host: string) => META_CDN_DOMAINS.some((domain) => host === domain || host.endsWith(`.${domain}`));

/** The link as a URL this module may request, or a refusal saying why not. */
export function metaCdnUrl(raw: string, base?: URL): URL {
  let url: URL;
  try {
    url = new URL(raw, base);
  } catch {
    throw new MediaDownloadError('MEDIA_HOST_NOT_ALLOWED', 'The media link is not a valid URL.');
  }
  const host = url.hostname.toLowerCase();
  if (url.protocol !== 'https:' || url.username || url.password || url.port || !onMetaCdn(host)) {
    throw new MediaDownloadError('MEDIA_HOST_NOT_ALLOWED', `Media is only downloaded from Meta's CDN over HTTPS; ${host || 'this link'} is not one of its hosts.`);
  }
  return url;
}

const mimeOf = (res: Response) => (res.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();

const tooLarge = (maxBytes: number) => new MediaDownloadError('MEDIA_TOO_LARGE', `The media is larger than ${Math.round(maxBytes / (1024 * 1024))} MB.`);

/** A timeout mid-body throws the abort itself; one before the headers arrives wrapped by outboundFetch, the abort in `reason`. */
const isTimeout = (error: unknown) =>
  (error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError')) ||
  (error instanceof GraphQLError && /abort|timeout/i.test(String(error.extensions?.reason ?? '')));

function failureOf(error: unknown): MediaDownloadError {
  if (error instanceof MediaDownloadError) return error;
  if (isTimeout(error)) return new MediaDownloadError('MEDIA_TIMEOUT', "Meta's CDN did not send the media in time.");
  if (error instanceof GraphQLError) return new MediaDownloadError('MEDIA_FETCH_FAILED', error.message);
  return new MediaDownloadError('MEDIA_FETCH_FAILED', "The media could not be read from Meta's CDN.");
}

/** Why the CDN's final (non-redirect) answer cannot be used as the media, or null when it can. */
function refusalOf(res: Response, type: SocialMediaType): MediaDownloadError | null {
  const limits = DOWNLOAD_LIMITS[type];
  if (GONE_STATUSES.has(res.status)) {
    return new MediaDownloadError('MEDIA_URL_EXPIRED', `Meta's CDN refused the link (HTTP ${res.status}): it has expired or the media was removed.`);
  }
  if (!res.ok) return new MediaDownloadError('MEDIA_FETCH_FAILED', `Meta's CDN answered HTTP ${res.status}.`);
  const mime = mimeOf(res);
  if (!limits.types.includes(mime)) {
    return new MediaDownloadError('UNSUPPORTED_MEDIA_TYPE', `Expected ${type === 'IMAGE' ? 'a picture' : 'a video'}, got ${mime || 'no content type'}.`);
  }
  if (Number(res.headers.get('content-length') ?? 0) > limits.maxBytes) return tooLarge(limits.maxBytes);
  return null;
}

/** The response for the media itself, after following (and checking) any redirects. */
async function openMedia(raw: string, type: SocialMediaType, signal: AbortSignal): Promise<Response> {
  const accept = DOWNLOAD_LIMITS[type].types.join(', ');
  let url = metaCdnUrl(raw);
  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    if (!(await isFetchable(url))) {
      throw new MediaDownloadError('MEDIA_HOST_NOT_ALLOWED', `${url.hostname} does not resolve to a public address.`);
    }
    const res = await outboundFetch(SERVICE, url.toString(), { redirect: 'manual', signal, headers: { accept } });
    const location = res.headers.get('location');
    if (res.status >= 300 && res.status < 400 && location) {
      await res.body?.cancel();
      url = metaCdnUrl(location, url);
      continue;
    }
    const refusal = refusalOf(res, type);
    if (refusal) {
      await res.body?.cancel();
      throw refusal;
    }
    return res;
  }
  throw new MediaDownloadError('MEDIA_FETCH_FAILED', "Meta's CDN redirected too many times.");
}

/** Every chunk of the body to `sink`, stopping the moment the total passes the cap. */
async function readCapped(res: Response, maxBytes: number, sink: (chunk: Uint8Array) => Promise<void> | void): Promise<number> {
  const reader = res.body?.getReader();
  if (!reader) throw new MediaDownloadError('MEDIA_FETCH_FAILED', "Meta's CDN sent an empty answer.");
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return total;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw tooLarge(maxBytes);
    }
    await sink(value);
  }
}

export interface DownloadedMedia {
  bytes: Buffer;
  contentType: string;
}

/** A picture, whole, in memory (at most 15 MB). */
export async function downloadMedia(url: string, type: SocialMediaType): Promise<DownloadedMedia> {
  const limits = DOWNLOAD_LIMITS[type];
  try {
    const res = await openMedia(url, type, AbortSignal.timeout(limits.timeoutMs));
    const chunks: Uint8Array[] = [];
    await readCapped(res, limits.maxBytes, (chunk) => {
      chunks.push(chunk);
    });
    return { bytes: Buffer.concat(chunks), contentType: mimeOf(res) };
  } catch (error) {
    throw failureOf(error);
  }
}

/** A video, streamed to `path` (at most 200 MB) without holding it in memory. */
export async function downloadMediaToFile(url: string, type: SocialMediaType, path: string): Promise<{ bytes: number; contentType: string }> {
  const limits = DOWNLOAD_LIMITS[type];
  try {
    const res = await openMedia(url, type, AbortSignal.timeout(limits.timeoutMs));
    const file = await fs.promises.open(path, 'w');
    try {
      const bytes = await readCapped(res, limits.maxBytes, async (chunk) => {
        await file.write(chunk);
      });
      return { bytes, contentType: mimeOf(res) };
    } finally {
      await file.close();
    }
  } catch (error) {
    throw failureOf(error);
  }
}
