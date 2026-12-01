import { mkdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';
import { WorkerError, conflict, firstLine, notFound } from '../errors.ts';
import { log } from '../log.ts';
import type { MediaFacts, MediaTools } from '../recording/ffmpeg.ts';

/**
 * One render at a time. Waiting, retrying and deciding who goes first is the
 * API server's queue; this only takes a job when it is free and answers for it.
 */

export const renderSpecSchema = z.object({
  id: z.string().regex(/^[a-f0-9]{24}$/),
  /** The composition's input: the timeline and the links of the media it uses. */
  props: z.record(z.string(), z.unknown()),
  crf: z.number().int().min(14).max(30).default(19),
  normalize_audio: z.boolean().default(true),
  /** What the file must measure, or the render is a failure. */
  expect: z.object({ width: z.number().int(), height: z.number().int(), duration_ms: z.number().int().positive() }),
});

export type RenderSpec = z.infer<typeof renderSpecSchema>;

export type RenderPhase = 'PREPARING' | 'RENDERING' | 'FINISHING' | 'VALIDATING' | 'READY' | 'FAILED' | 'CANCELLED';

export interface RenderInfo {
  id: string;
  phase: RenderPhase;
  progress: number;
  code: string;
  message: string;
  facts: MediaFacts | null;
  checksum: string;
}

/** The part that is Remotion (src/render/remotion.ts); everything here works without it. */
export interface VideoRenderer {
  render: (input: {
    props: Record<string, unknown>;
    crf: number;
    out: string;
    onProgress: (fraction: number) => void;
    signal: AbortSignal;
  }) => Promise<void>;
}

interface Job {
  info: RenderInfo;
  file: string;
  poster: string;
  dir: string;
  abort: AbortController;
  finishedAt: number | null;
}

const ACTIVE: ReadonlySet<RenderPhase> = new Set(['PREPARING', 'RENDERING', 'FINISHING', 'VALIDATING']);
const DURATION_TOLERANCE_MS = 1_500;
const KEEP_MS = 60 * 60 * 1000;
const POSTER_WIDTH = 1280;

export class RenderManager {
  private readonly renderer: VideoRenderer;
  private readonly tools: MediaTools;
  private readonly workDir: string;
  private readonly jobs = new Map<string, Job>();

  constructor(renderer: VideoRenderer, tools: MediaTools, workDir: string) {
    this.renderer = renderer;
    this.tools = tools;
    this.workDir = workDir;
  }

  get busy(): boolean {
    return [...this.jobs.values()].some((job) => ACTIVE.has(job.info.phase));
  }

  start(spec: RenderSpec): RenderInfo {
    const existing = this.jobs.get(spec.id);
    // The same job asked for twice (a retried request) is the same job.
    if (existing && existing.info.phase !== 'FAILED' && existing.info.phase !== 'CANCELLED') return existing.info;
    if (this.busy) throw new WorkerError('AT_CAPACITY', 'A render is already running', 429);
    const dir = path.join(this.workDir, 'renders', spec.id);
    const job: Job = {
      info: { id: spec.id, phase: 'PREPARING', progress: 0, code: '', message: '', facts: null, checksum: '' },
      dir,
      file: path.join(dir, 'video.mp4'),
      poster: path.join(dir, 'poster.jpg'),
      abort: new AbortController(),
      finishedAt: null,
    };
    this.jobs.set(spec.id, job);
    this.run(job, spec).catch(() => undefined);
    return job.info;
  }

  get(id: string): Job {
    const job = this.jobs.get(id);
    if (!job) throw notFound('Render');
    return job;
  }

  cancel(id: string): RenderInfo {
    const { info, abort } = this.get(id);
    if (!ACTIVE.has(info.phase)) throw conflict('NOT_RUNNING', 'This render is not running');
    info.phase = 'CANCELLED';
    abort.abort();
    return info;
  }

  async drop(id: string): Promise<void> {
    const job = this.get(id);
    job.abort.abort();
    this.jobs.delete(id);
    await rm(job.dir, { recursive: true, force: true });
  }

  async sweep(now: number = Date.now()): Promise<void> {
    for (const [id, job] of this.jobs) {
      if (ACTIVE.has(job.info.phase)) continue;
      job.finishedAt ??= now;
      if (now - job.finishedAt > KEEP_MS) await this.drop(id);
    }
  }

  private async run(job: Job, spec: RenderSpec): Promise<void> {
    const { info } = job;
    const enter = (phase: RenderPhase, progress: number): void => {
      if (info.phase === 'CANCELLED') throw new WorkerError('CANCELLED', 'The render was cancelled');
      info.phase = phase;
      info.progress = progress;
    };
    try {
      // In here, so that a folder that cannot be made ends the job instead of leaving the worker busy with it.
      await mkdir(job.dir, { recursive: true });
      const raw = path.join(job.dir, 'raw.mp4');
      enter('RENDERING', 1);
      await this.renderer.render({
        props: spec.props,
        crf: spec.crf,
        out: raw,
        signal: job.abort.signal,
        onProgress: (fraction) => {
          if (info.phase === 'RENDERING') info.progress = Math.max(info.progress, Math.round(fraction * 88));
        },
      });
      enter('FINISHING', 90);
      const measured = await this.tools.probe(raw);
      const source = spec.normalize_audio && measured.has_audio ? job.file : raw;
      if (source === job.file) await this.tools.loudness(raw, job.file);
      job.file = source;
      enter('VALIDATING', 96);
      info.facts = await this.tools.probe(job.file);
      assertExpected(info.facts, spec.expect);
      info.checksum = await this.tools.sha256(job.file);
      await this.tools.still(job.file, Math.min(1_500, info.facts.duration_ms / 2), job.poster, POSTER_WIDTH);
      enter('READY', 100);
      log.info('render.ready', { render: info.id, duration_ms: info.facts.duration_ms });
    } catch (error) {
      if (this.get(info.id).info.phase === 'CANCELLED') return;
      info.phase = 'FAILED';
      info.code = error instanceof WorkerError ? error.code : 'RENDER_FAILED';
      info.message = firstLine(error);
      log.warn('render.failed', { render: info.id, code: info.code });
    }
  }
}

/** A render of the wrong size or length is a failure, however playable it is. */
function assertExpected(facts: MediaFacts, expect: RenderSpec['expect']): void {
  const sameSize = facts.width === expect.width && facts.height === expect.height;
  if (!sameSize || facts.codec !== 'h264') throw new WorkerError('UNEXPECTED_OUTPUT', 'The rendered video is not the requested size or format', 422);
  if (Math.abs(facts.duration_ms - expect.duration_ms) > DURATION_TOLERANCE_MS) {
    throw new WorkerError('UNEXPECTED_LENGTH', 'The rendered video is not the requested length', 422);
  }
}
