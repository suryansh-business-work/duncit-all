import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Timings } from '../../src/timings.js';
import { workflow } from './comfy.js';
import { LoopbackServer, parse, sendJson } from './server.js';

type Body = Record<string, unknown>;

export const DEVICE = '64b000000000000000000001';
export const SECRET = 'a'.repeat(64);

/** A job as job.service.ts writes one: an MCP tools/call. */
export const toolCall = (id: string, runId: string, graph: unknown = workflow(runId)) => ({
  jsonrpc: '2.0',
  id,
  method: 'tools/call',
  params: { name: 'comfy_run_workflow', arguments: { run_id: runId, workflow: graph, output_node: 'save', sampler_node: 'sampler', min_free_ram_mb: 4000 } },
});

/** The bridge's routes, as bridge.router.ts answers them. */
export class FakeDuncit extends LoopbackServer {
  code = 'ABCDEFGHJK';
  secret = SECRET;
  waiting: unknown[] = [];
  reasons: string[] = [];
  held = new Set<string>();
  cancelled = new Set<string>();
  syncs: Body[] = [];
  progress: { id: string; body: Body }[] = [];
  completed: { id: string; body: Body }[] = [];
  failed: { id: string; body: Body }[] = [];
  /** Clips that landed, by upload id. */
  clips = new Map<string, Buffer>();
  links: string[] = [];
  /** Answers to give first, by the last word of the path, before the real one. */
  first: Record<string, number[]> = {};
  /** Take the next uploads' bytes but cut the connection instead of answering. */
  loseUploads = 0;
  uploadStatus: number[] = [];
  paired: Body[] = [];
  uploadHeaders: IncomingMessage['headers'][] = [];
  unpaired = 0;
  uploadHost: string | null = null;
  /** What `publicTranslations` answers, and with which status. */
  copy: unknown = [];
  copyStatus = 200;
  locales: unknown[] = [];

  private authorised(request: IncomingMessage): boolean {
    return request.headers['x-device-id'] === DEVICE && request.headers.authorization === `Bearer ${this.secret}`;
  }

  private sync(body: Body, response: ServerResponse): void {
    this.syncs.push(body);
    const job = body.busy !== true && this.reasons.length === 0 ? (this.waiting.shift() ?? null) : null;
    if (job) this.held.add(String((job as { id: string }).id));
    // The real one holds an empty answer for a while; a short one keeps the tests quick.
    setTimeout(() => sendJson(response, { job, reasons: this.reasons }), job || body.busy === true ? 0 : 10);
  }

  private complete(id: string, body: Body, response: ServerResponse): void {
    if (!this.clips.has(String(body.upload_id))) {
      sendJson(response, { message: 'The clip did not reach the server. Send it again.', code: 'BAD_USER_INPUT' }, 400);
      return;
    }
    this.completed.push({ id, body });
    this.held.delete(id);
    sendJson(response, { ok: true });
  }

  private onJob(id: string, step: string, body: Body, response: ServerResponse): void {
    if (!this.held.has(id)) {
      const reason = this.cancelled.has(id) ? 'CANCELLED' : 'REQUEUED';
      sendJson(response, { message: 'This clip is no longer waiting for this computer.', reason, cancel: reason === 'CANCELLED' }, 410);
      return;
    }
    if (step === 'progress') {
      this.progress.push({ id, body });
      sendJson(response, { cancel: this.cancelled.has(id) });
    } else if (step === 'upload') {
      const upload = `u${this.links.length + 1}`;
      this.links.push(upload);
      sendJson(response, { upload_id: upload, upload_url: `${this.uploadHost ?? this.url}/upload?ticket=${upload}` });
    } else if (step === 'complete') {
      this.complete(id, body, response);
    } else {
      this.failed.push({ id, body });
      this.held.delete(id);
      sendJson(response, { ok: true });
    }
  }

  private upload(url: URL, request: IncomingMessage, response: ServerResponse, body: Buffer): void {
    this.uploadHeaders.push(request.headers);
    const status = this.uploadStatus.shift();
    if (status) {
      sendJson(response, { message: 'refused' }, status);
      return;
    }
    const id = url.searchParams.get('ticket') ?? '';
    const start = body.indexOf('\r\n\r\n') + 4;
    this.clips.set(id, body.subarray(start, body.lastIndexOf('\r\n--')));
    if (!body.subarray(0, start).includes('name="file"')) this.clips.delete(id);
    if (this.loseUploads > 0) {
      this.loseUploads -= 1;
      request.socket.destroy();
      return;
    }
    sendJson(response, { id: 'file1' });
  }

  protected handle(request: IncomingMessage, response: ServerResponse, raw: Buffer): void {
    const url = new URL(request.url ?? '/', this.url);
    if (url.pathname === '/upload') {
      this.upload(url, request, response, raw);
      return;
    }
    if (url.pathname === '/graphql') {
      this.locales.push((parse(raw).variables as Body | undefined)?.locale);
      sendJson(response, { data: { publicTranslations: this.copy } }, this.copyStatus);
      return;
    }
    const parts = url.pathname.split('/').slice(3);
    const step = parts.at(-1) ?? '';
    const early = this.first[step]?.shift();
    const body = parse(raw);
    if (early) sendJson(response, { message: `answering ${early}` }, early);
    else if (step === 'pair') this.pair(body, response);
    else if (!this.authorised(request)) sendJson(response, { message: 'This computer is not paired.' }, 401);
    else if (step === 'sync') this.sync(body, response);
    else if (step === 'unpair') this.unpair(response);
    else this.onJob(parts[1] ?? '', step, body, response);
  }

  private unpair(response: ServerResponse): void {
    this.unpaired += 1;
    sendJson(response, { ok: true });
  }

  private pair(body: Body, response: ServerResponse): void {
    this.paired.push(body);
    if (body.code === this.code) sendJson(response, { device_id: DEVICE, secret: this.secret });
    else sendJson(response, { message: 'That code is wrong, used or out of date.' }, 404);
  }
}

/** Every wait, short. */
export const QUICK: Timings = {
  pollMs: 15,
  tickMs: 5,
  stepEveryMs: 20,
  keepAliveMs: 80,
  heartbeatMs: 60,
  comfyGoneMs: 400,
  lockedMs: 10,
  backoff: { baseMs: 5, maxMs: 20 },
};
