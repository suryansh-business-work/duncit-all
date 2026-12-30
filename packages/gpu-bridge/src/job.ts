import { randomUUID } from 'node:crypto';
import { rmSync } from 'node:fs';
import path from 'node:path';
import { RefusedWorkflow } from './allowlist.js';
import { Stopped, delayFor, sleep } from './backoff.js';
import type { ToolCall } from './call.js';
import { JobGone, Unpaired, type DuncitClient } from './client.js';
import type { Comfy, ComfyFile } from './comfy.js';
import { t, type CopyKey } from './copy.js';
import { ensureDir } from './files.js';
import { frameName, framesRunId, type FrameSaver } from './frames.js';
import { HttpError, NetworkError } from './http.js';
import type { Journal, Rendered } from './journal.js';
import type { Progress } from './progress.js';
import { Reporter } from './reporter.js';
import { RunFailed, runWorkflow } from './run.js';
import type { Timings } from './timings.js';
import { messageOf, type Log } from './util.js';

/**
 * One clip for the portal, from the job to the stored file. Each step is in the
 * journal before it is done, so this can be called again after any interruption
 * and carries on: a rendered clip is sent, not rendered; a sent one is completed.
 */

export interface JobDeps {
  client: DuncitClient;
  comfy: () => Promise<Comfy | null>;
  clientId: string;
  journal: Journal;
  frames: FrameSaver;
  /** The server should go on hearing from this computer while it renders. */
  heartbeat: () => Promise<void>;
  /** The bridge is being stopped: leave the clip as it is, to carry on later. */
  stop: AbortSignal;
  freeRamMb: () => number;
  /** Where a clip waits between ComfyUI and the server. */
  tempDir: string;
  timings: Timings;
  log: Log;
}

export type Outcome = 'DONE' | 'FAILED' | 'CANCELLED' | 'DROPPED' | 'UNPAIRED';
type Ending = 'CANCELLED' | 'DROPPED' | 'UNPAIRED';

const goneAs = (gone: JobGone): Ending => (gone.cancelled ? 'CANCELLED' : 'DROPPED');

const MAX_SENDS = 5;
const QUEUED: Progress = { phase: 'QUEUED', step: 0, steps: 0, queue_position: 0, preview: null };
/** Answers to an upload that asking again cannot change. */
const FINAL: Readonly<Record<number, { code: string; copy: CopyKey }>> = {
  413: { code: 'CLIP_TOO_LARGE', copy: 'gpuBridge.error.tooLarge' },
  507: { code: 'STORAGE_FULL', copy: 'gpuBridge.error.full' },
};

class PortalJob {
  private readonly work = new AbortController();
  private ending: Ending | null = null;
  private reporter: Reporter | null = null;
  private last: Progress = QUEUED;

  constructor(
    private readonly call: ToolCall,
    private readonly deps: JobDeps
  ) {}

  private end(ending: Ending): void {
    this.ending ??= ending;
    this.work.abort();
    // Nothing more to report; the one report that may be under way ends with the loop.
    this.reporter?.close().catch(() => undefined);
  }

  private report(progress: Progress): void {
    this.last = progress;
    this.reporter?.update(progress);
  }

  /** The finished clip on this disk, rendering it first unless that is already done. */
  private async render(): Promise<Rendered> {
    const { journal, frames, timings, log, comfy, clientId, freeRamMb } = this.deps;
    const entry = journal.begin(this.call);
    if (entry.files.length > 0) return { files: entry.files, fps: entry.fps, renderMs: entry.render_ms };
    return runWorkflow(this.call.request, {
      comfy,
      clientId,
      journal,
      frames,
      signal: this.work.signal,
      freeRamMb,
      timings,
      log,
      onProgress: (progress) => this.report(progress),
    });
  }

  private async fetchFile(file: ComfyFile, target: string): Promise<void> {
    for (let attempt = 0; ; attempt += 1) {
      const comfy = await this.deps.comfy();
      try {
        if (!comfy) throw new NetworkError(t('gpuBridge.error.comfyDown'));
        await comfy.download(file, target, this.work.signal);
        return;
      } catch (error) {
        if (this.work.signal.aborted) throw new Stopped();
        if (error instanceof HttpError) throw new RunFailed('NO_OUTPUT', t('gpuBridge.error.fileGone'));
        if (attempt >= MAX_SENDS) throw new RunFailed('COMFY_UNREACHABLE', t('gpuBridge.error.comfyQuiet'));
        this.deps.log(t('gpuBridge.log.reading', { reason: messageOf(error) }));
        await sleep(delayFor(attempt, this.deps.timings.backoff), this.work.signal);
      }
    }
  }

  /** Frames, made into the clip they are of. */
  private async encode({ files, fps }: Rendered, target: string): Promise<void> {
    const dir = `${target}.frames`;
    ensureDir(dir);
    try {
      // Every download has ended before the folder is removed: one still writing would bring it back, or stop its removal.
      const fetched = await Promise.allSettled(files.map((file, index) => this.fetchFile(file, path.join(dir, frameName(index)))));
      const lost = fetched.find((result) => result.status === 'rejected');
      if (lost) throw lost.reason;
      await this.deps.frames.encoder.encode(dir, fps, target, this.work.signal);
    } catch (error) {
      if (this.work.signal.aborted) throw new Stopped();
      if (error instanceof RunFailed) throw error;
      throw new RunFailed('SAVE_FAILED', t('gpuBridge.error.encode', { reason: messageOf(error) }).slice(0, 450));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }

  private async fetchClip(rendered: Rendered, target: string): Promise<void> {
    const [file] = rendered.files;
    if (rendered.fps > 0 || !file) await this.encode(rendered, target);
    else await this.fetchFile(file, target);
  }

  /** True once the server has it. An upload whose answer was lost may have landed, so completing is tried either way. */
  private async sendOnce(target: string, renderMs: number): Promise<boolean> {
    const { client, log } = this.deps;
    const name = `${this.call.request.run_id}.mp4`;
    const link = await client.openUpload(this.call.id, name, this.work.signal);
    try {
      await client.upload(link.url, target, name, this.work.signal);
    } catch (error) {
      if (this.work.signal.aborted) throw new Stopped();
      const final = error instanceof HttpError ? FINAL[error.status] : undefined;
      if (final) throw new RunFailed(final.code, t(final.copy));
      log(t('gpuBridge.log.sending', { reason: messageOf(error) }));
      if (error instanceof HttpError) return false;
    }
    try {
      await client.complete(this.call.id, link.id, renderMs, this.work.signal);
      return true;
    } catch (error) {
      if (!(error instanceof HttpError)) throw error;
      log(t('gpuBridge.log.notThere', { reason: error.message }));
      return false;
    }
  }

  private async deliver(rendered: Rendered): Promise<void> {
    this.report({ ...this.last, phase: 'UPLOADING', preview: null });
    ensureDir(this.deps.tempDir);
    const target = path.join(this.deps.tempDir, `${randomUUID()}.mp4`);
    try {
      await this.fetchClip(rendered, target);
      for (let attempt = 0; attempt < MAX_SENDS; attempt += 1) {
        if (await this.sendOnce(target, rendered.renderMs)) return;
        await sleep(delayFor(attempt, this.deps.timings.backoff), this.work.signal);
      }
      throw new RunFailed('UPLOAD_FAILED', t('gpuBridge.error.upload'));
    } finally {
      rmSync(target, { force: true });
    }
  }

  /** What is left to say or undo once the clip is not going to be finished here. */
  private async finishAs(ending: Ending): Promise<Outcome> {
    const { client, journal, log } = this.deps;
    const runs = [this.call.request.run_id, framesRunId(this.call.request.run_id)];
    const comfy = await this.deps.comfy().catch(() => null);
    const quiet = (error: unknown) => log(t('gpuBridge.log.stopping', { reason: messageOf(error) }));
    // A job given back to the queue comes here again under the same run id: what is rendering is left to finish.
    if (comfy) await Promise.all(runs.map((run) => (ending === 'DROPPED' ? comfy.unqueue(run) : comfy.cancel(run)))).catch(quiet);
    if (ending === 'CANCELLED') await this.tell('CANCELLED', t('gpuBridge.error.cancelled'), client);
    if (ending === 'DROPPED') journal.release();
    else journal.clear();
    return ending;
  }

  /** Tell the server a clip will not come. It may already know, which is as good. */
  private async tell(code: string, message: string, client: DuncitClient): Promise<void> {
    try {
      await client.fail(this.call.id, code, message, this.deps.stop);
    } catch (error) {
      if (error instanceof Stopped) throw error;
      this.deps.log(t('gpuBridge.log.reason', { reason: messageOf(error) }));
    }
  }

  private async failed(error: unknown): Promise<Outcome> {
    if (this.ending) return this.finishAs(this.ending);
    if (error instanceof JobGone) return this.finishAs(goneAs(error));
    if (error instanceof Unpaired) return this.finishAs('UNPAIRED');
    if (error instanceof Stopped) throw error;
    const refused = error instanceof RefusedWorkflow;
    const known = error instanceof RunFailed;
    const code = refused ? 'REFUSED_WORKFLOW' : 'BRIDGE_ERROR';
    this.deps.log(t('gpuBridge.log.failed', { reason: messageOf(error) }));
    await this.tell(known ? error.code : code, messageOf(error), this.deps.client);
    this.deps.journal.clear();
    return known && error.code === 'CANCELLED' ? 'CANCELLED' : 'FAILED';
  }

  async run(): Promise<Outcome> {
    const { client, journal, timings, log, stop } = this.deps;
    const onStop = () => this.work.abort();
    stop.addEventListener('abort', onStop, { once: true });
    const reporter = new Reporter({
      send: (progress) => client.progress(this.call.id, progress, this.work.signal),
      onCancel: () => this.end('CANCELLED'),
      onGone: (gone) => this.end(goneAs(gone)),
      onUnpaired: () => this.end('UNPAIRED'),
      timings,
      log,
    });
    this.reporter = reporter;
    reporter.start(this.last);
    const beat = setInterval(() => {
      this.deps.heartbeat().catch((error: unknown) => log(t('gpuBridge.log.heartbeat', { reason: messageOf(error) })));
    }, timings.heartbeatMs);
    try {
      await this.deliver(await this.render());
      journal.clear();
      return 'DONE';
    } catch (error) {
      return await this.failed(error);
    } finally {
      clearInterval(beat);
      stop.removeEventListener('abort', onStop);
      await reporter.close();
    }
  }
}

/** Render and deliver one clip. Throws Stopped when the bridge is stopped; the journal then holds it. */
export const runJob = (call: ToolCall, deps: JobDeps): Promise<Outcome> => new PortalJob(call, deps).run();
