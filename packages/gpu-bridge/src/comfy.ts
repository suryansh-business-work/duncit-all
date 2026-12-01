import { createWriteStream } from 'node:fs';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { ReadableStream as WebReadableStream } from 'node:stream/web';
import { ALLOWED_NODES, prefixOf, type Graph } from './allowlist.js';
import { t } from './copy.js';
import { request, requestJson } from './http.js';
import { count, isRecord, list, record, text, type Json } from './util.js';

/** ComfyUI's own API, on this computer. Every call is to loopback (see detect.ts). */

/** The folders a model file can be in, as the server names them. */
export const MODEL_FOLDERS = ['diffusion_models', 'checkpoints', 'text_encoders', 'vae', 'loras'] as const;

export interface ComfyFile {
  filename: string;
  subfolder: string;
  type: string;
}

export type RunState =
  | { state: 'absent' }
  | { state: 'pending'; position: number }
  | { state: 'running' }
  | { state: 'done'; files: ComfyFile[]; renderMs: number }
  | { state: 'failed'; code: string; message: string; ranMs: number };

/** What a run leaves: the clip itself, or the frames of one ComfyUI could not save. */
export type Leaves = 'CLIP' | 'FRAMES';

const QUICK_MS = 5000;
const FETCH_MS = 10 * 60_000;
/** The nodes that only write what is already rendered. */
const SAVING = new Set(['CreateVideo', 'SaveVideo']);
/** A frame's name is ComfyUI's own; one with a path in it is not a frame. */
const PLAIN_NAME = /^[\w.-]+\.png$/;
const OUT_OF_MEMORY = /OutOfMemory|out of memory|not enough memory|Allocation on device/i;

const idOf = (item: unknown): string => text(list(item)[1]);
const numberOf = (item: unknown): number => count(list(item)[0]);

interface StatusMessage {
  name: string;
  data: Json;
}

const statusMessages = (entry: Json): StatusMessage[] =>
  list(record(entry.status).messages).map((item) => ({ name: text(list(item)[0]), data: record(list(item)[1]) }));

const at = (messages: readonly StatusMessage[], name: string): number => count(messages.find((item) => item.name === name)?.data.timestamp);

/** What a finished run left: the output node's own files, in the run's own place, and nothing else. */
function savedFiles(entry: Json, runId: string, outputNode: string, leaves: Leaves): ComfyFile[] {
  const output = record(record(entry.outputs)[outputNode]);
  const files = Object.values(output)
    .flatMap(list)
    .filter(isRecord)
    .map((file): ComfyFile => ({ filename: text(file.filename), subfolder: text(file.subfolder), type: text(file.type) }));
  if (leaves === 'FRAMES') return files.filter((file) => file.type === 'temp' && file.subfolder === '' && PLAIN_NAME.test(file.filename));
  const [folder] = prefixOf(runId).split('/');
  return files.filter((file) => file.subfolder === folder && file.filename.startsWith(`${runId}_`) && file.type === 'output').slice(0, 1);
}

function failure(messages: readonly StatusMessage[]): RunState {
  const failed = (code: string, message: string): RunState => ({
    state: 'failed',
    code,
    message: message.slice(0, 450),
    ranMs: Math.max(0, at(messages, 'execution_error') - at(messages, 'execution_start')),
  });
  if (messages.some((item) => item.name === 'execution_interrupted')) return failed('CANCELLED', t('gpuBridge.error.stopped'));
  const data = messages.find((item) => item.name === 'execution_error')?.data ?? {};
  const reason = `${text(data.exception_type)} ${text(data.exception_message)}`.trim();
  if (OUT_OF_MEMORY.test(reason)) return failed('OUT_OF_MEMORY', t('gpuBridge.error.memory'));
  const node = text(data.node_type);
  const why = reason || t('gpuBridge.error.noReason');
  const message = node ? t('gpuBridge.error.comfyStoppedIn', { node, reason: why }) : t('gpuBridge.error.comfyStopped', { reason: why });
  return failed(SAVING.has(node) ? 'SAVE_FAILED' : 'RENDER_FAILED', message);
}

/** A finished run as its history entry tells it. */
export function readEntry(entry: Json, runId: string, outputNode: string, leaves: Leaves = 'CLIP'): RunState {
  const messages = statusMessages(entry);
  if (text(record(entry.status).status_str) !== 'success') return failure(messages);
  const files = savedFiles(entry, runId, outputNode, leaves);
  const renderMs = Math.max(0, at(messages, 'execution_success') - at(messages, 'execution_start'));
  if (files.length === 0) return { state: 'failed', code: 'NO_OUTPUT', message: t('gpuBridge.error.noOutput'), ranMs: renderMs };
  return { state: 'done', files, renderMs };
}

/** A queue item, with what is ahead of it: the ones running, then the ones with a lower number. */
function positionIn(running: readonly unknown[], pending: readonly unknown[], runId: string): number {
  const own = pending.find((item) => idOf(item) === runId);
  return running.length + pending.filter((item) => numberOf(item) < numberOf(own)).length;
}

export class Comfy {
  constructor(readonly url: string) {}

  private json(path: string, options: { method?: string; body?: unknown; signal?: AbortSignal } = {}): Promise<unknown> {
    return requestJson(`${this.url}${path}`, { timeoutMs: QUICK_MS, ...options });
  }

  async stats(): Promise<Json> {
    return record(await this.json('/system_stats'));
  }

  async queueCounts(): Promise<{ running: number; pending: number }> {
    const queue = record(await this.json('/queue'));
    return { running: list(queue.queue_running).length, pending: list(queue.queue_pending).length };
  }

  /**
   * Where a run is. The queue is asked BEFORE the history: a run that finishes
   * between the two is then found in the history, never in neither.
   */
  async find(runId: string, outputNode: string, leaves: Leaves = 'CLIP'): Promise<RunState> {
    const queue = record(await this.json('/queue'));
    const running = list(queue.queue_running);
    const pending = list(queue.queue_pending);
    if (running.some((item) => idOf(item) === runId)) return { state: 'running' };
    if (pending.some((item) => idOf(item) === runId)) return { state: 'pending', position: positionIn(running, pending, runId) };
    const entry = record(await this.json(`/history/${runId}`))[runId];
    return isRecord(entry) ? readEntry(entry, runId, outputNode, leaves) : { state: 'absent' };
  }

  /** Queue a run under its own id, with live previews on for this run only. */
  async submit(graph: Graph, runId: string, clientId: string): Promise<void> {
    await this.json('/prompt', { method: 'POST', body: { prompt: graph, prompt_id: runId, client_id: clientId, extra_data: { preview_method: 'latent2rgb' } } });
  }

  /** Take a run that has not started out of the queue; one that is rendering is left alone. */
  async unqueue(runId: string): Promise<void> {
    await this.json('/queue', { method: 'POST', body: { delete: [runId] } });
  }

  /** Stop one run and no other: ComfyUI may be rendering somebody else's. */
  async cancel(runId: string): Promise<void> {
    await this.unqueue(runId);
    await this.json('/interrupt', { method: 'POST', body: { prompt_id: runId } });
  }

  /** Give the card's memory back after it ran out. */
  async free(): Promise<void> {
    await this.json('/free', { method: 'POST', body: { unload_models: true, free_memory: true } });
  }

  /** Every model file, written `folder/name`; a Windows sub-folder's `\` becomes `/`. */
  async models(): Promise<string[]> {
    const folders = await Promise.all(
      MODEL_FOLDERS.map(async (folder) => list(await this.json(`/models/${folder}`)).map((name) => `${folder}/${text(name).replaceAll('\\', '/')}`))
    );
    return folders.flat();
  }

  /** Which of the nodes this bridge may run are installed here. */
  async nodes(): Promise<string[]> {
    const found = await Promise.all(ALLOWED_NODES.map(async (name) => (Object.hasOwn(record(await this.json(`/object_info/${name}`)), name) ? name : '')));
    return found.filter(Boolean);
  }

  /** A finished clip, written to a file rather than held in memory. */
  async download(file: ComfyFile, target: string, signal?: AbortSignal): Promise<void> {
    const query = new URLSearchParams({ filename: file.filename, subfolder: file.subfolder, type: file.type });
    await request(`${this.url}/view?${query.toString()}`, { timeoutMs: FETCH_MS, signal }, async (response) => {
      if (!response.body) throw new Error(t('gpuBridge.error.emptyClip'));
      await pipeline(Readable.fromWeb(response.body as WebReadableStream<Uint8Array>), createWriteStream(target));
    });
  }

  socketUrl(clientId: string): string {
    return `${this.url.replace(/^http/, 'ws')}/ws?clientId=${encodeURIComponent(clientId)}`;
  }
}
