import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Duplex } from 'node:stream';
import { ALLOWED_NODES } from '../../src/allowlist.js';
import { LoopbackServer, parse, sendJson } from './server.js';
import { accept, type FakeSocket } from './socket.js';

interface Queued {
  number: number;
  id: string;
  graph: Record<string, unknown>;
  extra: Record<string, unknown>;
}

/** The endpoints of ComfyUI the bridge uses, with a queue and a history that behave as ComfyUI's do. */
export class FakeComfy extends LoopbackServer {
  running: Queued[] = [];
  pending: Queued[] = [];
  history: Record<string, unknown> = {};
  sockets: FakeSocket[] = [];
  /** Every prompt handed over, by run. */
  submits: Queued[] = [];
  clientIds: string[] = [];
  interrupts: unknown[] = [];
  deletes: unknown[] = [];
  frees: unknown[] = [];
  clip = Buffer.from('a rendered clip');
  models: Record<string, string[]> = { diffusion_models: ['wan2.2_ti2v_5B_fp16.safetensors'], vae: ['sub\\wan2.2_vae.safetensors'], text_encoders: [], checkpoints: [], loras: [] };
  nodes = new Set<string>(ALLOWED_NODES);
  device = { name: 'cuda:0 NVIDIA GeForce RTX 5060 Ti : cudaMallocAsync', type: 'cuda', vram_total: 17_103_323_136, vram_free: 14_000_000_000 };
  /** What the next hand-overs answer instead of being queued. */
  refuse: { status: number; body: unknown }[] = [];
  /** Queue the next hand-over but cut the connection before answering it. */
  loseNextAnswer = false;
  asked: string[] = [];
  /** Files that are no longer in the folder. */
  missing = new Set<string>();
  /** Frames whose second half comes only after a while, and those that were then sent whole. */
  slow = new Set<string>();
  sentSlowly: string[] = [];
  private next = 0;

  /** ComfyUI starts again: everything it held in memory is gone, its files are not. */
  async restart(): Promise<void> {
    await this.stop();
    this.running = [];
    this.pending = [];
    this.history = {};
    this.sockets = [];
    await this.start();
  }

  /** Move a waiting run to the GPU. */
  begin(id: string): void {
    const found = this.pending.find((item) => item.id === id);
    if (!found) throw new Error(`${id} is not waiting`);
    this.pending = this.pending.filter((item) => item !== found);
    this.running.push(found);
  }

  private end(id: string, entry: unknown): void {
    this.running = this.running.filter((item) => item.id !== id);
    this.pending = this.pending.filter((item) => item.id !== id);
    this.history[id] = entry;
  }

  finish(id: string, file: Record<string, unknown> = { filename: `${id}_00001_.mp4`, subfolder: 'duncit', type: 'output' }, ms = 4200): void {
    this.end(id, {
      outputs: { save: { images: [file], animated: [true] } },
      status: {
        status_str: 'success',
        completed: true,
        messages: [
          ['execution_start', { prompt_id: id, timestamp: 1000 }],
          ['execution_success', { prompt_id: id, timestamp: 1000 + ms }],
        ],
      },
    });
  }

  /** A run that ended in its frames, as PreviewImage leaves them. */
  finishFrames(id: string, images: readonly Record<string, unknown>[], ms = 4200): void {
    this.finish(id, undefined, ms);
    (this.history[id] as { outputs: unknown }).outputs = { save: { images } };
  }

  fail(id: string, data: Record<string, unknown>, startedAt = 0): void {
    const start = ['execution_start', { prompt_id: id, timestamp: startedAt }];
    this.end(id, { outputs: {}, status: { status_str: 'error', completed: false, messages: [start, ['execution_error', { prompt_id: id, ...data }]] } });
  }

  interrupted(id: string): void {
    this.end(id, { outputs: {}, status: { status_str: 'error', completed: false, messages: [['execution_interrupted', { prompt_id: id }]] } });
  }

  say(type: string, data: Record<string, unknown>): void {
    for (const socket of this.sockets) socket.json({ type, data });
  }

  /** Cut every socket, as a sleeping computer or a crash does. */
  dropSockets(): void {
    for (const socket of this.sockets) socket.drop();
    this.sockets = [];
  }

  protected override upgrade(request: IncomingMessage, stream: Duplex): void {
    const socket = accept(request, stream);
    this.clientIds.push(socket.clientId);
    this.sockets.push(socket);
    stream.on('close', () => {
      this.sockets = this.sockets.filter((item) => item !== socket);
    });
  }

  private takePrompt(body: Record<string, unknown>, request: IncomingMessage, response: ServerResponse): void {
    const refusal = this.refuse.shift();
    if (refusal) {
      sendJson(response, refusal.body, refusal.status);
      return;
    }
    this.next += 1;
    const item: Queued = { number: this.next, id: String(body.prompt_id), graph: body.prompt as Record<string, unknown>, extra: { ...(body.extra_data as object), client_id: body.client_id } };
    this.submits.push(item);
    this.pending.push(item);
    if (this.loseNextAnswer) {
      this.loseNextAnswer = false;
      request.socket.destroy();
      return;
    }
    sendJson(response, { prompt_id: item.id, number: item.number, node_errors: {} });
  }

  private post(path: string, body: Record<string, unknown>, request: IncomingMessage, response: ServerResponse): void {
    if (path === '/prompt') {
      this.takePrompt(body, request, response);
      return;
    }
    if (path === '/interrupt') {
      this.interrupts.push(body.prompt_id);
      if (this.running.some((item) => item.id === body.prompt_id)) this.interrupted(String(body.prompt_id));
    }
    if (path === '/queue') {
      const ids = body.delete as string[];
      this.deletes.push(...ids);
      this.pending = this.pending.filter((item) => !ids.includes(item.id));
    }
    if (path === '/free') this.frees.push(body);
    response.writeHead(200).end();
  }

  private asList = (items: readonly Queued[]) => items.map((item) => [item.number, item.id, item.graph, item.extra, []]);

  private get(url: URL, response: ServerResponse): void {
    const [, first = '', second = ''] = url.pathname.split('/');
    if (first === 'system_stats') sendJson(response, { system: { comfyui_version: '0.42.1' }, devices: [this.device] });
    else if (first === 'queue') sendJson(response, { queue_running: this.asList(this.running), queue_pending: this.asList(this.pending) });
    else if (first === 'history') sendJson(response, second in this.history ? { [second]: this.history[second] } : {});
    else if (first === 'models') sendJson(response, this.models[second] ?? []);
    else if (first === 'object_info') sendJson(response, this.nodes.has(second) ? { [second]: { input: {} } } : {});
    else if (first === 'view') this.view(url, response);
    else response.writeHead(404).end();
  }

  private view(url: URL, response: ServerResponse): void {
    const name = `${url.searchParams.get('subfolder') ?? ''}/${url.searchParams.get('filename') ?? ''}`;
    const file = url.searchParams.get('filename') ?? '';
    if (this.slow.has(file)) {
      response.writeHead(200, { 'Content-Type': 'image/png' }).write(file);
      setTimeout(() => {
        this.sentSlowly.push(file);
        response.end(file);
      }, 100);
    } else if (url.searchParams.get('type') === 'temp' && !this.missing.has(file)) response.writeHead(200, { 'Content-Type': 'image/png' }).end(file);
    else if (name.startsWith('duncit/') && url.searchParams.get('type') === 'output') response.writeHead(200, { 'Content-Type': 'video/mp4' }).end(this.clip);
    else response.writeHead(404).end();
  }

  protected handle(request: IncomingMessage, response: ServerResponse, body: Buffer): void {
    const url = new URL(request.url ?? '/', this.url);
    this.asked.push(`${request.method ?? ''} ${url.pathname}`);
    if (request.method === 'POST') this.post(url.pathname, parse(body), request, response);
    else this.get(url, response);
  }
}

export const RUN = '96e099c2-ba84-4e48-9e01-d4bf3f0dd47d';

/** A clip as the server's workflow.build.ts writes one for Wan 2.1. */
export function workflow(runId = RUN): Record<string, { class_type: string; inputs: Record<string, unknown> }> {
  return {
    model: { class_type: 'UNETLoader', inputs: { unet_name: 'wan2.1_t2v_1.3B_fp16.safetensors', weight_dtype: 'default' } },
    shift: { class_type: 'ModelSamplingSD3', inputs: { model: ['model', 0], shift: 8 } },
    clip: { class_type: 'CLIPLoader', inputs: { clip_name: 'umt5_xxl_fp8_e4m3fn_scaled.safetensors', type: 'wan', device: 'default' } },
    vae: { class_type: 'VAELoader', inputs: { vae_name: 'wan_2.1_vae.safetensors' } },
    positive: { class_type: 'CLIPTextEncode', inputs: { text: 'a dog on a beach', clip: ['clip', 0] } },
    negative: { class_type: 'CLIPTextEncode', inputs: { text: '', clip: ['clip', 0] } },
    latent: { class_type: 'EmptyHunyuanLatentVideo', inputs: { width: 480, height: 832, length: 81, batch_size: 1 } },
    sampler: { class_type: 'KSampler', inputs: { model: ['shift', 0], seed: 7, steps: 30, cfg: 6, sampler_name: 'uni_pc', scheduler: 'simple', positive: ['positive', 0], negative: ['negative', 0], latent_image: ['latent', 0], denoise: 1 } },
    decode: { class_type: 'VAEDecode', inputs: { samples: ['sampler', 0], vae: ['vae', 0] } },
    video: { class_type: 'CreateVideo', inputs: { images: ['decode', 0], fps: 16 } },
    save: { class_type: 'SaveVideo', inputs: { video: ['video', 0], filename_prefix: `duncit/${runId}`, format: 'auto', 'format.codec': 'auto' } },
  };
}

/** A preview message as ComfyUI sends one. */
export function previewMessage(image: Buffer, kind: 'plain' | 'metadata' = 'plain', promptId = RUN, code = 1): Buffer {
  const head = Buffer.alloc(8);
  if (kind === 'plain') {
    head.writeUInt32BE(1, 0);
    head.writeUInt32BE(code, 4);
    return Buffer.concat([head, image]);
  }
  const metadata = Buffer.from(JSON.stringify({ prompt_id: promptId, image_type: 'image/jpeg' }));
  head.writeUInt32BE(4, 0);
  head.writeUInt32BE(metadata.length, 4);
  return Buffer.concat([head, metadata, image]);
}

export const jpeg = (size = 200): Buffer => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(size - 4, 1)]);
