import { GraphQLError } from 'graphql';
import { logs } from '@observability/log';
import { isFetchable } from '@utils/open-graph';
import { humanFetchReason } from '@utils/outboundFetch';
import { badField } from './mediaAsset.errors';
import { MEDIA_FORMATS, MEDIA_LIMITS } from './mediaAsset.types';

/**
 * Downloading an image from a link a person (or an AI client) gave — a
 * server-side fetch of an address somebody else chose, so SSRF by definition.
 * Kept boring on purpose: https only, no credentials in the address, every
 * redirect hop checked against the private ranges by name and by what it
 * resolves to (the same isFetchable the link previews use), a hard timeout,
 * and the body read with a byte cap so a lying Content-Length cannot fill
 * the server's memory.
 */
const MAX_HOPS = 3;
const TIMEOUT_MS = 8000;
const USER_AGENT = 'DuncitMediaLibrary/1.0';

export interface Download {
  bytes: Buffer;
  content_type: string;
}

/** The link as an https URL, or a refusal naming the field. */
export function httpsUrl(raw: string): URL {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    throw badField('url', 'Give an https link to an image.');
  }
  if (url.protocol !== 'https:' || url.username || url.password) throw badField('url', 'Give an https link to an image.');
  return url;
}

const tooBig = () => badField('url', `The image is larger than ${MEDIA_LIMITS.bytes / (1024 * 1024)} MB.`);

async function readCapped(res: Response, max: number): Promise<Buffer> {
  if (Number(res.headers.get('content-length') ?? 0) > max) throw tooBig();
  const chunks: Buffer[] = [];
  let total = 0;
  if (!res.body) return Buffer.alloc(0);
  for await (const chunk of res.body) {
    total += chunk.byteLength;
    if (total > max) throw tooBig();
    chunks.push(Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

/** One hop, then the next: each address is checked before it is requested. */
async function follow(url: URL, signal: AbortSignal, hop: number): Promise<Response> {
  if (hop > MAX_HOPS) throw badField('url', 'The link redirects too many times.');
  if (url.protocol !== 'https:' || !(await isFetchable(url))) throw badField('url', 'That link points somewhere the server may not download from.');
  const res = await fetch(url, { signal, redirect: 'manual', headers: { accept: 'image/*', 'user-agent': USER_AGENT } });
  const location = res.headers.get('location');
  if (res.status >= 300 && res.status < 400 && location) {
    await res.body?.cancel();
    return follow(new URL(location, url), signal, hop + 1);
  }
  return res;
}

const ALLOWED_TYPES = new Set(Object.values(MEDIA_FORMATS));

function failure(error: unknown, url: URL): GraphQLError {
  if (error instanceof GraphQLError) return error;
  logs.server.warn('media-library', 'download', { error, host: url.hostname, msg: 'an image link could not be downloaded' });
  const reason = error instanceof Error && error.name === 'AbortError' ? 'did not answer in time' : (humanFetchReason(error) ?? 'could not be reached');
  return badField('url', `The image could not be downloaded: the site ${reason}.`);
}

/** The image behind a public https link, or a refusal saying what was wrong with it. */
export async function downloadPublicImage(url: URL): Promise<Download> {
  const abort = new AbortController();
  const timer = globalThis.setTimeout(() => abort.abort(), TIMEOUT_MS);
  try {
    const res = await follow(url, abort.signal, 0);
    const contentType = (res.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
    if (!res.ok || !ALLOWED_TYPES.has(contentType)) {
      await res.body?.cancel();
      throw badField('url', res.ok ? 'The link is not a PNG, JPEG, WebP or GIF image.' : `The link answered ${res.status}, not an image.`);
    }
    return { bytes: await readCapped(res, MEDIA_LIMITS.bytes), content_type: contentType };
  } catch (error) {
    throw failure(error, url);
  } finally {
    globalThis.clearTimeout(timer);
  }
}
