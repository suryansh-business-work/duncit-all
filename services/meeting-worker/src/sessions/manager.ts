import { mkdir, rm, statfs } from 'node:fs/promises';
import path from 'node:path';
import { WorkerError, conflict, notFound } from '../errors.ts';
import { log } from '../log.ts';
import { MeetingSession, type SessionDeps } from './session.ts';
import type { SessionSpec } from './spec.ts';

/**
 * Every notetaker session on this worker, and the limits that keep them from
 * taking the machine: a slot count, a disk floor, and a janitor that removes
 * what the API server never collected.
 */

export interface ManagerOptions {
  maxSessions: number;
  workDir: string;
  minFreeMb: number;
  ttlMs: number;
  deps: SessionDeps;
  /** Bytes free where recordings are written. */
  freeBytes?: (dir: string) => Promise<number>;
}

const MB = 1024 * 1024;

export async function freeBytesOf(dir: string): Promise<number> {
  const disk = await statfs(dir);
  return disk.bavail * disk.bsize;
}

export class SessionManager {
  private readonly options: ManagerOptions;
  private readonly sessions = new Map<string, MeetingSession>();

  constructor(options: ManagerOptions) {
    this.options = options;
  }

  /** Sessions still joining or in a call; finished ones waiting to be collected do not count. */
  get active(): number {
    return [...this.sessions.values()].filter((session) => !session.finished).length;
  }

  get max(): number {
    return this.options.maxSessions;
  }

  async create(spec: SessionSpec): Promise<MeetingSession> {
    const free = await (this.options.freeBytes ?? freeBytesOf)(this.options.workDir);
    // Checked after the only wait, so two requests at once cannot both pass.
    if (this.sessions.has(spec.id)) throw conflict('DUPLICATE', 'A session with this id already exists');
    if (this.active >= this.options.maxSessions) throw new WorkerError('AT_CAPACITY', 'Every notetaker slot on this worker is in use', 429);
    if (free < this.options.minFreeMb * MB) throw new WorkerError('DISK_FULL', 'The worker does not have enough free disk to record', 507);
    const session = new MeetingSession(spec, path.join(this.options.workDir, 'sessions', spec.id), this.options.deps);
    this.sessions.set(spec.id, session);
    try {
      await mkdir(session.dir, { recursive: true });
    } catch (error) {
      this.sessions.delete(spec.id);
      throw error;
    }
    session.start();
    log.info('session.created', { session: spec.id });
    return session;
  }

  get(id: string): MeetingSession {
    const session = this.sessions.get(id);
    if (!session) throw notFound('Session');
    return session;
  }

  async leave(id: string): Promise<MeetingSession> {
    const session = this.get(id);
    await session.leave();
    return session;
  }

  /** Leaves if needed, then drops the session and every file it recorded. */
  async remove(id: string): Promise<void> {
    const session = this.get(id);
    await session.leave();
    this.sessions.delete(id);
    await rm(session.dir, { recursive: true, force: true });
    log.info('session.removed', { session: id });
  }

  /** Removes sessions that ended longer ago than the TTL, with their files. */
  async sweep(now: number = this.options.deps.now()): Promise<void> {
    for (const session of [...this.sessions.values()]) {
      const ended = session.endedAt;
      if (ended !== null && now - ended > this.options.ttlMs) await this.remove(session.id);
    }
  }

  async shutdown(): Promise<void> {
    await Promise.all([...this.sessions.values()].map((session) => session.leave()));
  }
}
