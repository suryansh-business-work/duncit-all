import { openAsBlob } from 'node:fs';
import { retry, type BackoffOptions } from './backoff.js';
import { t } from './copy.js';
import { HttpError, isTransient, requestJson } from './http.js';
import type { Identity } from './identity.js';
import type { Progress } from './progress.js';
import { list, messageOf, record, text, type Json, type Log } from './util.js';
import { VERSION } from './version.js';

/** The server side of the bridge: server/src/modules/ai/videoGen/bridge.router.ts. */

/** The server no longer knows this computer: it was removed, or the secret is wrong. */
export class Unpaired extends Error {
  constructor() {
    super(t('gpuBridge.error.unpaired'));
    this.name = 'Unpaired';
  }
}

/** The job is not this computer's any more: finished, cancelled, or given back to the queue. */
export class JobGone extends Error {
  constructor(
    /** True when it was cancelled, so what is rendering is to be stopped rather than left to finish. */
    readonly cancelled = false
  ) {
    super(t('gpuBridge.error.gone'));
    this.name = 'JobGone';
  }
}

/** A sync is held for up to 20 s when there is nothing to do; past this the connection is dead. */
const SYNC_MS = 45_000;
const UPLOAD_MS = 10 * 60_000;
const BASE = '/video-gen/bridge';

export interface SyncAnswer {
  job: unknown;
  reasons: string[];
}

/** Spend a pairing code. A wrong, used or late one is an HttpError 404 with the server's words. */
export async function pair(server: string, code: string, name: string): Promise<{ device_id: string; secret: string }> {
  const answer = record(
    await retry(() => requestJson(`${server}${BASE}/pair`, { method: 'POST', body: { code, name, version: VERSION } }), {
      attempts: 4,
      shouldRetry: isTransient,
    })
  );
  const paired = { device_id: text(answer.device_id), secret: text(answer.secret) };
  if (!paired.device_id || !paired.secret) throw new Error(t('gpuBridge.error.pairAnswer'));
  return paired;
}

function refused(error: unknown): never {
  if (error instanceof HttpError && error.status === 401) throw new Unpaired();
  if (error instanceof HttpError && error.status === 410) throw new JobGone(error.body.reason === 'CANCELLED');
  throw error;
}

/** A clip goes only to Duncit: the server this bridge is paired with, or another Duncit host over https. */
export function trustedUpload(url: string, server: string): boolean {
  const target = new URL(url);
  if (target.origin === new URL(server).origin) return true;
  return target.protocol === 'https:' && (target.hostname === 'duncit.com' || target.hostname.endsWith('.duncit.com'));
}

export class DuncitClient {
  constructor(
    private readonly identity: Pick<Identity, 'server' | 'device_id' | 'secret'>,
    private readonly log: Log,
    private readonly backoff: BackoffOptions = {}
  ) {}

  private async once(path: string, body: Json, timeoutMs: number, signal?: AbortSignal): Promise<Json> {
    try {
      return record(
        await requestJson(`${this.identity.server}${BASE}${path}`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${this.identity.secret}`, 'X-Device-Id': this.identity.device_id },
          body,
          timeoutMs,
          signal,
        })
      );
    } catch (error) {
      return refused(error);
    }
  }

  /** A step that must get there: asked again until the server answers or the bridge is stopped. */
  private lasting(path: string, body: Json, signal?: AbortSignal): Promise<Json> {
    return retry(() => this.once(path, body, 20_000, signal), {
      ...this.backoff,
      signal,
      shouldRetry: isTransient,
      onRetry: (error, delay) => this.log(t('gpuBridge.log.noAnswer', { reason: messageOf(error), delay })),
    });
  }

  /** Say what this computer is, and take the next job. One try: the caller's loop is the retry. */
  async sync(report: object, busy: boolean, signal?: AbortSignal): Promise<SyncAnswer> {
    const answer = await this.once('/sync', { ...report, version: VERSION, busy }, SYNC_MS, signal);
    return { job: answer.job ?? null, reasons: list(answer.reasons).map(text).filter(Boolean) };
  }

  /** One try: the next report says it all again. Answers whether the clip was cancelled. */
  async progress(jobId: string, progress: Progress, signal?: AbortSignal): Promise<boolean> {
    const { preview, ...rest } = progress;
    const body = { ...rest, ...(preview ? { preview: preview.toString('base64') } : {}) };
    const answer = await this.once(`/jobs/${jobId}/progress`, body, 15_000, signal);
    return answer.cancel === true;
  }

  async openUpload(jobId: string, fileName: string, signal?: AbortSignal): Promise<{ id: string; url: string }> {
    const answer = await this.lasting(`/jobs/${jobId}/upload`, { file_name: fileName }, signal);
    const link = { id: text(answer.upload_id), url: text(answer.upload_url) };
    if (!link.id || !trustedUpload(link.url, this.identity.server)) throw new Error(t('gpuBridge.error.uploadLink'));
    return link;
  }

  /** The clip itself, to a one-time link. The secret does not go with it. */
  async upload(url: string, file: string, fileName: string, signal?: AbortSignal): Promise<void> {
    const form = new FormData();
    // Read from disk as it is sent: this computer may have no memory to hold it.
    form.append('file', await openAsBlob(file, { type: 'video/mp4' }), fileName);
    await requestJson(url, { method: 'POST', body: form, timeoutMs: UPLOAD_MS, signal });
  }

  async complete(jobId: string, uploadId: string, renderMs: number, signal?: AbortSignal): Promise<void> {
    await this.lasting(`/jobs/${jobId}/complete`, { upload_id: uploadId, render_ms: renderMs }, signal);
  }

  async fail(jobId: string, code: string, message: string, signal?: AbortSignal): Promise<void> {
    await this.lasting(`/jobs/${jobId}/fail`, { code, message }, signal);
  }

  /** Give this computer's access up. One already removed has nothing left to give up. */
  async unpair(signal?: AbortSignal): Promise<void> {
    await this.once('/unpair', {}, 15_000, signal).catch((error: unknown) => {
      if (!(error instanceof Unpaired)) throw error;
    });
  }
}
