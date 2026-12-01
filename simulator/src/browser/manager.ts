import { randomUUID } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { mkdir, rm } from 'node:fs/promises';
import path from 'node:path';
import type { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { WorkerError, conflict, notFound } from '../errors.ts';
import { log } from '../log.ts';
import type { MediaTools } from '../recording/ffmpeg.ts';
import { Recorder, type RecordingInfo, type RecordingSpec } from '../recording/recorder.ts';
import { BrowserSession, type SessionDeps } from './session.ts';
import type { SessionSpec } from './spec.ts';

/**
 * Every open browser, the recording each one has, and the limits that keep them
 * from becoming the machine's whole day. The API server's own clock closes
 * sessions too; this one is what holds when that server is gone.
 */

export interface ManagerOptions extends SessionDeps {
  maxSessions: number;
  workDir: string;
  tools: MediaTools;
  open?: typeof BrowserSession.open;
}

const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;
const FILE_NAME = /^[\w .()-]{1,120}$/;
/** How long a finished recording waits to be collected. */
const KEEP_RECORDING_MS = 60 * 60 * 1000;

interface Held {
  recorder: Recorder;
  sessionId: string;
  closedAt: number | null;
}

export class SessionManager {
  private readonly options: ManagerOptions;
  private readonly sessions = new Map<string, BrowserSession>();
  private readonly opening = new Set<string>();
  private readonly recordings = new Map<string, Held>();
  /** Sessions whose recording is being started; a second request in that moment is refused too. */
  private readonly starting = new Set<string>();
  private readonly files = new Map<string, { sessionId: string; file: string }>();

  constructor(options: ManagerOptions) {
    this.options = options;
  }

  get count(): number {
    return this.sessions.size + this.opening.size;
  }

  async open(spec: SessionSpec): Promise<BrowserSession> {
    if (this.sessions.has(spec.id) || this.opening.has(spec.id)) throw conflict('SESSION_EXISTS', 'This session is already open');
    if (this.count >= this.options.maxSessions) throw new WorkerError('AT_CAPACITY', 'Every simulator is in use', 429);
    this.opening.add(spec.id);
    try {
      const session = await (this.options.open ?? BrowserSession.open)(spec, this.options);
      this.sessions.set(spec.id, session);
      log.info('session.open', { session: spec.id, browser: spec.browser });
      return session;
    } finally {
      this.opening.delete(spec.id);
    }
  }

  get(id: string): BrowserSession {
    const session = this.sessions.get(id);
    if (!session) throw notFound('Session');
    return session;
  }

  list(): BrowserSession[] {
    return [...this.sessions.values()];
  }

  /** Closes the browser. A running recording is finished first, so what was captured is not lost. */
  async close(id: string, reason: string): Promise<void> {
    const session = this.get(id);
    this.sessions.delete(id);
    const held = this.recordingOf(id);
    if (held) await held.recorder.stop();
    await session.close(reason);
    await this.dropFiles(id);
    log.info('session.close', { session: id, reason });
  }

  async record(id: string, spec: RecordingSpec): Promise<RecordingInfo> {
    const session = this.get(id);
    if (this.starting.has(id) || this.recordingOf(id)) throw conflict('ALREADY_RECORDING', 'This session is already being recorded');
    if (this.recordings.has(spec.id)) throw conflict('RECORDING_EXISTS', 'This recording already exists');
    const recorder = new Recorder(session, spec, this.options.tools, this.options.workDir);
    this.starting.add(id);
    try {
      await recorder.start();
    } finally {
      this.starting.delete(id);
    }
    this.recordings.set(spec.id, { recorder, sessionId: id, closedAt: null });
    return recorder.info();
  }

  recording(id: string): Recorder {
    const held = this.recordings.get(id);
    if (!held) throw notFound('Recording');
    return held.recorder;
  }

  async dropRecording(id: string): Promise<void> {
    const recorder = this.recording(id);
    this.recordings.delete(id);
    await recorder.discard();
  }

  /** The recording of a session that is still being made. */
  private recordingOf(sessionId: string): Held | undefined {
    return [...this.recordings.values()].find(
      (held) => held.sessionId === sessionId && (held.recorder.info().state === 'RECORDING' || held.recorder.info().state === 'PAUSED'),
    );
  }

  /** Spools a file the API server already authorized, for one UPLOAD step of this session. */
  async addFile(sessionId: string, name: string, body: Readable): Promise<string> {
    this.get(sessionId);
    if (!FILE_NAME.test(name) || name.startsWith('.')) throw new WorkerError('INVALID_FILE_NAME', 'That file name is not accepted');
    const id = randomUUID();
    const dir = path.join(this.options.workDir, 'files', sessionId, id);
    await mkdir(dir, { recursive: true });
    const file = path.join(dir, name);
    let size = 0;
    const limit = async function* (chunks: AsyncIterable<Buffer>): AsyncGenerator<Buffer> {
      for await (const chunk of chunks) {
        size += chunk.length;
        if (size > MAX_UPLOAD_BYTES) throw new WorkerError('FILE_TOO_LARGE', 'The file is larger than 50 MB', 413);
        yield chunk;
      }
    };
    await pipeline(body, limit, createWriteStream(file));
    this.files.set(id, { sessionId, file });
    return id;
  }

  fileOf(sessionId: string, id: string): string {
    const entry = this.files.get(id);
    if (entry?.sessionId !== sessionId) throw notFound('File');
    return entry.file;
  }

  private async dropFiles(sessionId: string): Promise<void> {
    for (const [id, entry] of this.files) if (entry.sessionId === sessionId) this.files.delete(id);
    await rm(path.join(this.options.workDir, 'files', sessionId), { recursive: true, force: true });
  }

  /** Closes what sat idle or ran too long, and drops recordings nobody collected. */
  async sweep(now: number = Date.now()): Promise<void> {
    for (const session of this.list()) {
      const { idle_ms, max_ms } = session.spec.limits;
      const reason = reasonToClose(session, now, idle_ms, max_ms);
      if (reason) await this.close(session.id, reason);
    }
    for (const [id, held] of this.recordings) {
      const { state } = held.recorder.info();
      if (state !== 'READY' && state !== 'FAILED') continue;
      held.closedAt ??= now;
      if (now - held.closedAt > KEEP_RECORDING_MS) await this.dropRecording(id);
    }
  }

  async shutdown(): Promise<void> {
    for (const session of this.list()) await this.close(session.id, 'SHUTDOWN');
  }
}

function reasonToClose(session: BrowserSession, now: number, idleMs: number, maxMs: number): string {
  if (!session.isOpen) return 'BROWSER_GONE';
  if (now - session.startedAt > maxMs) return 'MAX_DURATION';
  return now - session.lastActivityAt > idleMs ? 'IDLE' : '';
}
