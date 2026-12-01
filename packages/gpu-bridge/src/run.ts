import { checkWorkflow, type Graph } from './allowlist.js';
import { Stopped, sleep } from './backoff.js';
import type { RunRequest } from './call.js';
import type { Comfy, RunState } from './comfy.js';
import { t } from './copy.js';
import { framesGraph, framesRunId, type FrameSaver } from './frames.js';
import { HttpError } from './http.js';
import type { Journal, Rendered } from './journal.js';
import { RunProgress, type Progress } from './progress.js';
import { listen, type RunSocket } from './socket.js';
import type { Timings } from './timings.js';
import { messageOf, record, type Log } from './util.js';

/**
 * One workflow, rendered once. The portal's jobs and a chat client's MCP call
 * both come through here.
 *
 * It is a loop over one question, "where is this run in ComfyUI?", asked of
 * `/queue` and `/history`. The run carries its own id, so every answer is
 * enough to act on: absent is submitted, rendering is followed, finished is
 * read. Whatever was lost in between (a reply, the socket, ComfyUI, this
 * program) the next answer puts right, and nothing is rendered a second time.
 */

export class RunFailed extends Error {
  constructor(
    readonly code: string,
    message: string,
    /** How long ComfyUI was at it. */
    readonly ranMs = 0
  ) {
    super(message);
    this.name = 'RunFailed';
  }
}

export interface RunContext {
  /** ComfyUI where it is now; null while it is not running. */
  comfy: () => Promise<Comfy | null>;
  clientId: string;
  journal: Journal;
  frames: FrameSaver;
  onProgress: (progress: Progress) => void;
  signal: AbortSignal;
  freeRamMb: () => number;
  timings: Timings;
  log: Log;
  now?: () => number;
}

/** What is handed to ComfyUI for a clip: the graph it came with, or that graph up to its frames. */
interface Target {
  runId: string;
  graph: Graph;
  /** 0 for a graph that saves its own clip. */
  fps: number;
}

/** A run ComfyUI lost is given to it again this often, the first time included. */
const MAX_SUBMITS = 3;
/** Absent this often in a row, once it was submitted, is lost rather than between two lists. */
const LOST_AFTER = 2;

/** What ComfyUI said is wrong with a workflow it would not take. */
function invalid(error: HttpError): RunFailed {
  const reason = record(error.body.error);
  const nodes = Object.keys(record(error.body.node_errors));
  const said = typeof reason.message === 'string' ? reason.message : error.message;
  const message = nodes.length > 0 ? t('gpuBridge.error.invalidNodes', { said, nodes: nodes.join(', ') }) : t('gpuBridge.error.invalid', { said });
  return new RunFailed('INVALID_WORKFLOW', message.slice(0, 450));
}

class Run {
  private socket: RunSocket | null = null;
  private socketUrl = '';
  private absences = 0;
  private goneSince = 0;
  private shortOfMemory = false;

  constructor(
    private readonly request: RunRequest,
    private readonly target: Target,
    private readonly context: RunContext,
    private readonly progress: RunProgress
  ) {}

  close(): void {
    this.socket?.close();
  }

  private now(): number {
    return (this.context.now ?? Date.now)();
  }

  /** The live messages of the ComfyUI there is now; a restart can move it to another port. */
  private follow(comfy: Comfy): void {
    const url = comfy.socketUrl(this.context.clientId);
    if (this.socketUrl === url) return;
    this.socket?.close();
    this.socketUrl = url;
    this.socket = listen(url, this.target.runId, this.progress, this.context.timings.backoff);
  }

  private gone(reason: string): void {
    if (this.goneSince === 0) this.context.log(t('gpuBridge.log.waitingComfy', { reason }));
    this.goneSince ||= this.now();
    if (this.now() - this.goneSince > this.context.timings.comfyGoneMs) throw new RunFailed('COMFY_UNREACHABLE', t('gpuBridge.error.comfyGone'));
  }

  private async where(): Promise<{ comfy: Comfy; state: RunState } | null> {
    const comfy = await this.context.comfy();
    if (!comfy) {
      this.gone(t('gpuBridge.error.comfyDown'));
      return null;
    }
    this.follow(comfy);
    try {
      const state = await comfy.find(this.target.runId, this.request.output_node, this.target.fps > 0 ? 'FRAMES' : 'CLIP');
      this.goneSince = 0;
      return { comfy, state };
    } catch (error) {
      this.gone(messageOf(error));
      return null;
    }
  }

  /** Give the run to ComfyUI, unless it was only just given or this computer is short of memory. */
  private async submit(comfy: Comfy): Promise<void> {
    const { journal, freeRamMb, log } = this.context;
    const submits = journal.entry?.submits ?? 0;
    this.absences += 1;
    if (submits > 0 && this.absences < LOST_AFTER) return;
    if (submits >= MAX_SUBMITS) throw new RunFailed('COMFY_RESTARTED', t('gpuBridge.error.comfyLost'));
    if (freeRamMb() < this.request.min_free_ram_mb) {
      this.progress.phase('WAITING_MEMORY');
      if (!this.shortOfMemory) log(t('gpuBridge.log.memory', { free: freeRamMb(), needed: this.request.min_free_ram_mb }));
      this.shortOfMemory = true;
      return;
    }
    this.shortOfMemory = false;
    this.absences = 0;
    journal.submitting();
    try {
      await comfy.submit(this.target.graph, this.target.runId, this.context.clientId);
      this.progress.phase('QUEUED');
    } catch (error) {
      if (error instanceof HttpError && error.status < 500) throw invalid(error);
      // It may have been taken all the same; the next look finds it there or asks again.
      log(t('gpuBridge.log.handing', { reason: messageOf(error) }));
    }
  }

  private async failed(comfy: Comfy, { code, message, ranMs }: Extract<RunState, { state: 'failed' }>): Promise<never> {
    if (code === 'OUT_OF_MEMORY') {
      await comfy.free().catch((error: unknown) => this.context.log(t('gpuBridge.log.freeing', { reason: messageOf(error) })));
    }
    throw new RunFailed(code, message, ranMs);
  }

  /** One look; the clip once it is rendered. */
  async look(): Promise<Rendered | null> {
    const found = await this.where();
    if (!found) return null;
    const { comfy, state } = found;
    if (state.state === 'absent') {
      await this.submit(comfy);
      return null;
    }
    this.absences = 0;
    if (state.state === 'pending') this.progress.queued(state.position);
    if (state.state === 'running') this.progress.running();
    if (state.state === 'failed') return this.failed(comfy, state);
    return state.state === 'done' ? { files: state.files, fps: this.target.fps, renderMs: state.renderMs } : null;
  }
}

async function follow(request: RunRequest, target: Target, context: RunContext): Promise<Rendered> {
  const run = new Run(request, target, context, new RunProgress(target.graph, request.sampler_node, context.onProgress));
  try {
    for (;;) {
      if (context.signal.aborted) throw new Stopped();
      const rendered = await run.look();
      if (rendered) return rendered;
      await sleep(context.timings.pollMs, context.signal);
    }
  } finally {
    run.close();
  }
}

/** From here on as frames, or the reason that is not possible on this computer either. */
async function saveFrames(error: unknown, { frames, journal, log }: RunContext): Promise<number> {
  if (!(error instanceof RunFailed) || error.code !== 'SAVE_FAILED') throw error;
  if (!(await frames.encoder.available())) throw new RunFailed(error.code, t('gpuBridge.error.noEncoder', { reason: error.message }));
  log(t('gpuBridge.log.frames', { reason: error.message }));
  frames.on = true;
  journal.again();
  return error.ranMs;
}

/** Render it, or throw: RefusedWorkflow, RunFailed, or Stopped when the signal says so. */
export async function runWorkflow(request: RunRequest, context: RunContext): Promise<Rendered> {
  const graph = checkWorkflow(request.workflow, request.run_id, request.output_node);
  const clip: Target = { runId: request.run_id, graph, fps: 0 };
  const parts = framesGraph(graph, request.output_node);
  const asFrames = parts ? { runId: framesRunId(request.run_id), ...parts } : null;
  const first = asFrames && context.frames.on ? asFrames : clip;
  let spentMs = 0;
  const rendered = await follow(request, first, context).catch(async (error: unknown) => {
    if (!asFrames || first === asFrames) throw error;
    spentMs = await saveFrames(error, context);
    return follow(request, asFrames, context);
  });
  const whole = { ...rendered, renderMs: rendered.renderMs + spentMs };
  context.journal.rendered(whole);
  return whole;
}
