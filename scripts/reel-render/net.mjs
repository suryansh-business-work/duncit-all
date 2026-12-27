// The render runner's network side (render.mjs): every request has a time limit,
// and one lost to the network is tried again with a fresh request. A refusal the
// server meant (any 4xx but 408 and 429) is final.
import fs from 'node:fs';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { setTimeout as sleep } from 'node:timers/promises';

export const RETRIES = 4;
/** The first wait before a retry; it doubles each time (2, 4, 8, 16 s). */
const BACKOFF_MS = 2000;
export const TIMEOUTS = { call: 30_000, download: 5 * 60_000, upload: 10 * 60_000 };

/** An answer that was not a success. */
export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/** True for a failure the network or a struggling server caused: the same request may work next time. */
export function isNetworkError(error) {
  if (error instanceof HttpError) return error.status === 408 || error.status === 429 || error.status >= 500;
  // undici: "fetch failed" and "terminated" are TypeErrors that carry the socket's error as their cause.
  return error?.name === 'TimeoutError' || error?.name === 'AbortError' || (error instanceof TypeError && Boolean(error.cause));
}

/** The message with what really happened under it: `fetch failed (ECONNRESET: socket hang up)`. */
export function describeError(error) {
  if (!(error instanceof Error)) return String(error);
  const { cause } = error;
  if (!cause) return error.message;
  const detail = [cause.code, cause.message].filter(Boolean).join(': ');
  return detail ? `${error.message} (${detail})` : error.message;
}

/** Run `attempt(tries so far)`, again after each network failure, up to RETRIES more times. */
export async function withRetry(label, attempt, options = {}, done = 0) {
  const { delayMs = BACKOFF_MS } = options;
  try {
    return await attempt(done);
  } catch (error) {
    if (done >= RETRIES || !isNetworkError(error)) throw error;
    const wait = delayMs * 2 ** done;
    console.warn(`${label}: ${describeError(error)}; retry ${done + 1} of ${RETRIES} in ${wait} ms`);
    await sleep(wait);
    return withRetry(label, attempt, options, done + 1);
  }
}

/** The JSON of an answer, `{}` when it is not JSON; a success that is not is left to the caller's fields. */
async function jsonOf(res) {
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    return {};
  }
}

/** The runner's side of one export: the server's render routes, asset downloads and the file upload. */
export function renderClient({ base, token, delayMs, timeouts = TIMEOUTS }) {
  const auth = { Authorization: `Bearer ${token}` };
  const retrying = (label, attempt) => withRetry(label, attempt, { delayMs });

  async function once(method, step, body) {
    const res = await fetch(`${base}/${step}`, {
      method,
      headers: body ? { ...auth, 'Content-Type': 'application/json' } : auth,
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(timeouts.call),
    });
    const json = await jsonOf(res);
    if (!res.ok) throw new HttpError(res.status, json.message || `The server answered ${res.status} to ${step}.`);
    return json;
  }

  const call = (method, step, body) => retrying(`${method} ${step}`, () => once(method, step, body));

  return {
    call,

    /** A retried `complete` answered 404 means an earlier one already closed the export (or it was cancelled). */
    complete: () =>
      retrying('POST complete', async (done) => {
        try {
          return await once('POST', 'complete');
        } catch (error) {
          if (done === 0 || error.status !== 404) throw error;
          console.warn('The server no longer holds this export open: an earlier complete reached it, or it was cancelled.');
          return {};
        }
      }),

    /** Fetch one file to `destination`, from the start on every try. */
    download: (url, destination, label) =>
      retrying(`download ${label}`, async () => {
        const res = await fetch(url, { signal: AbortSignal.timeout(timeouts.download) });
        if (!res.ok || !res.body) throw new HttpError(res.status, `Could not download “${label}” (${res.status}).`);
        const name = destination(res.headers.get('content-type'));
        await pipeline(Readable.fromWeb(res.body), fs.createWriteStream(name.path));
        return name.file;
      }),

    /** Post the rendered file; every try asks for its own upload ticket, which works once. */
    upload: (file, name) =>
      retrying('upload', async () => {
        const { size } = fs.statSync(file);
        const target = await once('POST', 'upload', { size_bytes: size });
        const form = new FormData();
        form.append('file', await fs.openAsBlob(file, { type: 'video/mp4' }), name);
        const url = `${target.upload_url}?ticket=${encodeURIComponent(target.ticket)}&fileName=${encodeURIComponent(name)}`;
        const res = await fetch(url, { method: 'POST', body: form, signal: AbortSignal.timeout(timeouts.upload) });
        const json = await jsonOf(res);
        if (!res.ok) throw new HttpError(res.status, json.message || `The upload answered ${res.status}.`);
        return size;
      }),
  };
}
