import fs from 'node:fs';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { GraphQLError } from 'graphql';
import { logs } from '@observability/log';
import { isFetchable } from '@utils/open-graph';
import { humanFetchReason } from '@utils/outboundFetch';

/**
 * Downloading a file from a link a person (or an AI client) gave, to disk — a
 * server-side fetch of an address somebody else chose, so SSRF by definition.
 *
 * The same rules as the Media Library's image copy (mediaAsset.download.ts),
 * widened to any file type and streamed to disk because a video can be hundreds
 * of megabytes: https only, no credentials in the address, every redirect hop
 * checked against the private ranges by name AND by what it resolves to
 * (`isFetchable`), a hard timeout, and the body counted as it arrives so a
 * lying Content-Length cannot run past the cap.
 */

const MAX_HOPS = 3;
const USER_AGENT = 'DuncitUploads/1.0';
export const DOWNLOAD_TIMEOUT_MS = 120_000;

const refuse = (message: string) => new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT', field: 'url' } });

/** The link as an https URL with no credentials, or a refusal. */
export function publicHttpsUrl(raw: string): URL {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    throw refuse('Give an https link to a file.');
  }
  if (url.protocol !== 'https:' || url.username || url.password) throw refuse('Give an https link to a file.');
  return url;
}

const tooLarge = (maxBytes: number) =>
  refuse(`The file is larger than ${Math.floor(maxBytes / (1024 * 1024))} MB, the most this upload may take.`);

/** One hop, then the next: each address is checked before it is requested. */
async function follow(url: URL, signal: AbortSignal, hop: number): Promise<{ res: Response; at: URL }> {
  if (hop > MAX_HOPS) throw refuse('The link redirects too many times.');
  if (url.protocol !== 'https:' || !(await isFetchable(url))) {
    throw refuse('That link points somewhere the server may not download from.');
  }
  const res = await fetch(url, { signal, redirect: 'manual', headers: { 'user-agent': USER_AGENT } });
  const location = res.headers.get('location');
  if (res.status >= 300 && res.status < 400 && location) {
    await res.body?.cancel();
    return follow(new URL(location, url), signal, hop + 1);
  }
  return { res, at: url };
}

function failure(error: unknown, url: URL): GraphQLError {
  if (error instanceof GraphQLError) return error;
  logs.server.warn('uploads', 'download', { error, host: url.hostname, msg: 'a file link could not be downloaded' });
  const reason =
    error instanceof Error && error.name === 'AbortError' ? 'did not answer in time' : (humanFetchReason(error) ?? 'could not be reached');
  return refuse(`The file could not be downloaded: the site ${reason}.`);
}

export interface DownloadedFile {
  bytes: number;
  /** The type the site sent, without parameters; '' when it sent none. */
  contentType: string;
  /** The last address in the redirect chain — where the bytes came from. */
  finalUrl: URL;
}

/**
 * Write the file behind a public https link to `destPath`. The cap is asked
 * for once the response names its type (`capFor`), because what a file may
 * weigh depends on what it is — a video's Upload Settings cap is not an
 * image's. The caller owns `destPath` and removes it either way.
 */
export async function downloadToFile(
  url: URL,
  opts: { destPath: string; capFor: (contentType: string) => Promise<number> | number; timeoutMs?: number }
): Promise<DownloadedFile> {
  const abort = new AbortController();
  const timer = globalThis.setTimeout(() => abort.abort(), opts.timeoutMs ?? DOWNLOAD_TIMEOUT_MS);
  try {
    const { res, at } = await follow(url, abort.signal, 0);
    if (!res.ok || !res.body) {
      await res.body?.cancel();
      throw refuse(`The link answered ${res.status}, not a file.`);
    }
    const contentType = (res.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
    const maxBytes = await opts.capFor(contentType);
    if (Number(res.headers.get('content-length') ?? 0) > maxBytes) {
      await res.body.cancel();
      throw tooLarge(maxBytes);
    }
    let total = 0;
    const counter = new Transform({
      transform(chunk: Buffer, _encoding, done) {
        total += chunk.length;
        if (total > maxBytes) done(tooLarge(maxBytes));
        else done(null, chunk);
      },
    });
    await pipeline(Readable.from(res.body), counter, fs.createWriteStream(opts.destPath));
    return { bytes: total, contentType, finalUrl: at };
  } catch (error) {
    throw failure(error, url);
  } finally {
    globalThis.clearTimeout(timer);
  }
}
