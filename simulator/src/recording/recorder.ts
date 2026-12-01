import { mkdir, rm, rename } from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';
import type { EventActor, WorkerEvent } from '../browser/events.ts';
import type { BrowserSession } from '../browser/session.ts';
import { WorkerError, conflict, firstLine } from '../errors.ts';
import type { MediaFacts, MediaTools, SegmentWriter } from './ffmpeg.ts';

/**
 * A real recording: the frames the browser painted, written at a steady rate
 * while recording, into one file per stretch between pauses. Stopping joins the
 * stretches without re-encoding, then measures the result — a file ffprobe
 * cannot read is a FAILED recording, never a successful empty one.
 *
 * The picture only ever comes from `FrameCapture`, which holds frames back
 * while the privacy guard is not answering. A short gap freezes the last safe
 * frame; a longer one pauses the recording until the guard is back.
 */

export const recordingSpecSchema = z.object({
  id: z.string().regex(/^[a-f0-9]{24}$/),
  width: z.number().int().min(320).max(3840).multipleOf(2),
  height: z.number().int().min(320).max(3840).multipleOf(2),
  fps: z.union([z.literal(24), z.literal(30), z.literal(60)]),
  crf: z.number().int().min(16).max(30).default(21),
  max_ms: z.number().int().min(5_000).max(3_600_000),
});

export type RecordingSpec = z.infer<typeof recordingSpecSchema>;

export type RecordingState = 'RECORDING' | 'PAUSED' | 'FINALIZING' | 'READY' | 'FAILED';

/** A moment in the recording's own time. */
export interface TimedInteraction {
  at_ms: number;
  type: string;
  actor: EventActor;
  x: number;
  y: number;
  label: string;
}

export interface RecordingInfo {
  id: string;
  state: RecordingState;
  duration_ms: number;
  segments: number;
  pause_reason: string;
  code: string;
  message: string;
  facts: MediaFacts | null;
  checksum: string;
  markers: { at_ms: number; label: string }[];
  interactions: TimedInteraction[];
  idle: { start_ms: number; end_ms: number }[];
}

const IDLE_AFTER_MS = 2_000;
const GUARD_GRACE_MS = 3_000;
const MAX_BACKLOG = 64 * 1024 * 1024;
const MAX_INTERACTIONS = 2_000;
const POSTER_WIDTH = 720;

interface Segment {
  writer: SegmentWriter;
  file: string;
  startedAt: number;
  written: number;
}

export class Recorder {
  readonly spec: RecordingSpec;
  readonly file: string;
  readonly poster: string;
  private readonly session: BrowserSession;
  private readonly tools: MediaTools;
  private readonly dir: string;
  private state: RecordingState = 'RECORDING';
  private pauseReason = '';
  private code = '';
  private message = '';
  private facts: MediaFacts | null = null;
  private checksum = '';
  private readonly markers: RecordingInfo['markers'] = [];
  private readonly interactions: TimedInteraction[] = [];
  private readonly idle: RecordingInfo['idle'] = [];
  private idleSince: number | null = null;
  private segment: Segment | null = null;
  /** The stretches being closed. Stopping waits for them: a pause is not over when it is asked for. */
  private closing: Promise<void> = Promise.resolve();
  private readonly kept: string[] = [];
  private opened = 0;
  private doneFrames = 0;
  private timer: NodeJS.Timeout | null = null;
  private guardLostAt: number | null = null;
  private readonly release: (() => void)[] = [];
  private finishing: Promise<RecordingInfo> | null = null;

  constructor(session: BrowserSession, spec: RecordingSpec, tools: MediaTools, workDir: string) {
    this.session = session;
    this.spec = spec;
    this.tools = tools;
    this.dir = path.join(workDir, 'recordings', spec.id);
    this.file = path.join(this.dir, 'recording.mp4');
    this.poster = path.join(this.dir, 'poster.jpg');
  }

  async start(): Promise<void> {
    if (!this.session.guarded || !this.session.capture.latest) throw conflict('PRIVACY_GUARD', 'The privacy guard is not ready on this page yet');
    await mkdir(this.dir, { recursive: true });
    this.release.push(
      this.session.events.subscribe((event) => this.onEvent(event)),
      this.session.onGuard((ok) => {
        this.guardLostAt = ok ? null : (this.guardLostAt ?? Date.now());
      }),
    );
    this.openSegment();
    this.timer = setInterval(() => this.tick(), 1000 / this.spec.fps);
    this.log('STARTED', { width: this.spec.width, height: this.spec.height, fps: this.spec.fps });
  }

  async pause(reason = 'REQUESTED'): Promise<void> {
    if (this.state !== 'RECORDING') throw conflict('NOT_RECORDING', 'The recording is not running');
    this.state = 'PAUSED';
    this.pauseReason = reason;
    await this.closeSegment();
    this.log('PAUSED', { reason, at_ms: this.recordedMs() });
  }

  resume(): void {
    if (this.state !== 'PAUSED') throw conflict('NOT_PAUSED', 'The recording is not paused');
    if (!this.session.guarded) throw conflict('PRIVACY_GUARD', 'The privacy guard is not ready on this page yet');
    this.openSegment();
    this.state = 'RECORDING';
    this.pauseReason = '';
    this.log('RESUMED', { at_ms: this.recordedMs() });
  }

  marker(label: string): { at_ms: number; label: string } {
    if (this.state !== 'RECORDING' && this.state !== 'PAUSED') throw conflict('NOT_RECORDING', 'The recording is not running');
    const marker = { at_ms: this.recordedMs(), label };
    this.markers.push(marker);
    this.log('MARKER', marker);
    return marker;
  }

  /** Finishes the file. Asking twice gives the same answer. */
  stop(): Promise<RecordingInfo> {
    this.finishing ??= this.finish();
    return this.finishing;
  }

  info(): RecordingInfo {
    return {
      id: this.spec.id,
      state: this.state,
      duration_ms: this.facts?.duration_ms ?? this.recordedMs(),
      segments: this.opened,
      pause_reason: this.pauseReason,
      code: this.code,
      message: this.message,
      facts: this.facts,
      checksum: this.checksum,
      markers: [...this.markers],
      interactions: [...this.interactions],
      idle: [...this.idle],
    };
  }

  /** Removes everything on disk. The API server has its own copy by now, or never will. */
  async discard(): Promise<void> {
    this.stopClock();
    await this.segment?.writer.end();
    this.segment = null;
    await rm(this.dir, { recursive: true, force: true });
  }

  private log(type: string, data: Record<string, string | number | boolean> = {}): void {
    this.session.events.add('RECORDING', type, this.session.actor, { recording: this.spec.id, ...data });
  }

  private msOf(frames: number): number {
    return Math.round((frames / this.spec.fps) * 1000);
  }

  private recordedMs(): number {
    return this.msOf(this.doneFrames + (this.segment?.written ?? 0));
  }

  private openSegment(): void {
    this.opened += 1;
    const file = path.join(this.dir, `segment-${String(this.opened).padStart(3, '0')}.mp4`);
    this.segment = { file, writer: this.tools.segment(file, this.spec), startedAt: Date.now(), written: 0 };
  }

  private closeSegment(): Promise<void> {
    const { segment } = this;
    if (segment) {
      // While the segment is still counted: an idle stretch ends at the time it was seen to.
      this.endIdle();
      this.segment = null;
      this.doneFrames += segment.written;
      this.closing = this.keep(segment, this.closing);
    }
    return this.closing;
  }

  /** Keeps a stretch once its file is whole, after the ones before it. */
  private async keep(segment: Segment, before: Promise<void>): Promise<void> {
    const [code] = await Promise.all([segment.writer.end(), before]);
    if (code === 0 && segment.written > 0) this.kept.push(segment.file);
    else {
      this.doneFrames -= segment.written;
      this.log('SEGMENT_LOST', { code });
    }
  }

  private tick(): void {
    const { segment } = this;
    const frame = this.session.capture.latest;
    if (!segment || !frame) return;
    if (this.guardLostAt !== null && Date.now() - this.guardLostAt > GUARD_GRACE_MS) {
      this.guardPause();
      return;
    }
    const due = Math.floor(((Date.now() - segment.startedAt) * this.spec.fps) / 1000);
    while (segment.written < due && segment.writer.backlog() < MAX_BACKLOG) {
      segment.writer.write(frame);
      segment.written += 1;
    }
    this.trackIdle();
    if (this.recordedMs() >= this.spec.max_ms || !this.session.isOpen) {
      this.log('LIMIT_REACHED', { at_ms: this.recordedMs() });
      this.finishing ??= this.finish();
    }
  }

  private guardPause(): void {
    this.pause('PRIVACY_GUARD')
      .then(() => {
        const answered = (ok: boolean): void => {
          if (!ok) return;
          off();
          if (this.state === 'PAUSED' && this.pauseReason === 'PRIVACY_GUARD') this.resume();
        };
        const off = this.session.onGuard(answered);
        this.release.push(off);
        // It may have come back while the stretch was still being closed.
        answered(this.session.guarded);
      })
      .catch(() => undefined);
  }

  private trackIdle(): void {
    const still = Date.now() - this.session.capture.lastChangeAt;
    if (still < IDLE_AFTER_MS) this.endIdle();
    // Never from before this stretch: the time a pause took was not recorded, and is not idle time.
    else this.idleSince ??= Math.max(this.msOf(this.doneFrames), this.recordedMs() - still);
  }

  private endIdle(): void {
    if (this.idleSince === null) return;
    this.idle.push({ start_ms: this.idleSince, end_ms: this.recordedMs() });
    this.idleSince = null;
  }

  private onEvent(event: WorkerEvent): void {
    if (event.category !== 'INTERACTION' || this.state !== 'RECORDING' || this.interactions.length >= MAX_INTERACTIONS) return;
    const { x, y, role, name } = event.data;
    if (typeof x !== 'number' || typeof y !== 'number') return;
    this.interactions.push({ at_ms: this.recordedMs(), type: event.type, actor: event.actor, x, y, label: [role, name].filter(Boolean).join(' ') });
  }

  private stopClock(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    for (const off of this.release.splice(0)) off();
  }

  private async finish(): Promise<RecordingInfo> {
    this.state = 'FINALIZING';
    this.stopClock();
    try {
      await this.closeSegment();
      await this.join();
      this.facts = await this.tools.probe(this.file);
      this.checksum = await this.tools.sha256(this.file);
      await this.tools.still(this.file, Math.min(1_000, this.facts.duration_ms / 2), this.poster, POSTER_WIDTH);
      this.state = 'READY';
      this.log('READY', { duration_ms: this.facts.duration_ms, size_bytes: this.facts.size_bytes });
    } catch (error) {
      this.state = 'FAILED';
      this.code = error instanceof WorkerError ? error.code : 'FINALIZE_FAILED';
      this.message = firstLine(error);
      this.log('FAILED', { code: this.code });
    }
    return this.info();
  }

  private async join(): Promise<void> {
    const [first] = this.kept;
    if (!first) throw new WorkerError('NOTHING_RECORDED', 'No frame was recorded', 422);
    if (this.kept.length === 1) await rename(first, this.file);
    else await this.tools.concat(this.kept, path.join(this.dir, 'segments.txt'), this.file);
  }
}
