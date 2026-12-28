import mongoose from 'mongoose';
import { logs } from '@observability/log';
import { isSchedulerLeader } from './schedulerLeader';

/**
 * Keep something in step with MongoDB: the search indexes, the copy in PostgreSQL.
 *
 * The change stream is MongoDB's own durable log, so it is the queue: the place
 * reached is saved only after a batch is written, and a crash or an outage on
 * the other side repeats that batch instead of losing it.
 */
const TICK_MS = 5_000;
/** Most changes written together. */
const BATCH = 500;
/** How long the stream waits for a first change before checking whether it should still run. */
const WAIT_MS = 500;
/** How often the place reached is saved while nothing changes. */
const SAVE_IDLE_MS = 10_000;
const MAX_BACKOFF_MS = 30_000;
/** MongoDB no longer has the history to resume from. */
const HISTORY_LOST = new Set([136, 280, 286]);

type LogName = 'search' | 'financeDb';

export interface Change {
  _id: unknown;
  operationType: string;
  ns?: { coll?: string };
  documentKey?: { _id: unknown };
  clusterTime?: { getHighBits(): number; getLowBitsUnsigned(): number };
}

export interface ChangeSource {
  tryNext(): Promise<unknown>;
  close(): Promise<void>;
  readonly resumeToken: unknown;
}

export interface OpenedStream {
  stream: ChangeSource;
  /** False when it starts from now, so what changed before it is unknown. */
  resumed: boolean;
}

export interface Follower {
  /** Whose log lines these are. */
  name: LogName;
  collections: () => string[];
  /** The place reached, or nothing yet. */
  readToken: () => Promise<unknown>;
  /** null forgets it: the next stream starts from now. */
  saveToken: (token: unknown) => Promise<unknown>;
  apply: (batch: readonly Change[]) => Promise<void>;
  /** The stream starts from now: everything copied before it is out of date. */
  onFreshStart: () => Promise<unknown>;
}

export async function openStream({ collections, readToken }: Pick<Follower, 'collections' | 'readToken'>): Promise<OpenedStream> {
  const token = await readToken();
  const db = mongoose.connection.db;
  if (!db) throw new Error('MongoDB is not connected');
  const stream = db.watch(
    [
      { $match: { $or: [{ 'ns.coll': { $in: collections() } }, { operationType: { $in: ['dropDatabase', 'invalidate'] } }] } },
      // Which record changed is all that is used; it is read again when it is written.
      { $project: { operationType: 1, ns: 1, documentKey: 1, clusterTime: 1 } },
    ],
    { maxAwaitTimeMS: WAIT_MS, batchSize: BATCH, ...(token ? { resumeAfter: token } : {}) }
  );
  return { stream: stream as unknown as ChangeSource, resumed: Boolean(token) };
}

/** The next changes: as many as arrive in one short wait, so a steady trickle is never held back. */
async function nextBatch(stream: ChangeSource): Promise<Change[]> {
  const batch: Change[] = [];
  const until = Date.now() + WAIT_MS;
  do {
    const change = (await stream.tryNext()) as Change | null;
    if (!change) break;
    batch.push(change);
  } while (batch.length < BATCH && Date.now() < until);
  return batch;
}

/**
 * Follow every change until told to stop. `onFollowing` is called once changes
 * are being caught, which is when a full copy may start: nothing that changes
 * while it runs is missed.
 */
export async function followCollections(
  follower: Follower,
  keepGoing: () => boolean,
  onFollowing: () => void = () => undefined,
  open: () => Promise<OpenedStream> = () => openStream(follower)
): Promise<void> {
  let backoff = 1_000;
  while (keepGoing()) {
    let stream: ChangeSource | undefined;
    try {
      const opened = await open();
      stream = opened.stream;
      let savedAt = 0;
      while (keepGoing()) {
        const batch = await nextBatch(stream);
        if (batch.length > 0) await follower.apply(batch);
        if (savedAt === 0 && !opened.resumed) await follower.onFreshStart();
        if (stream.resumeToken && (batch.length > 0 || Date.now() - savedAt > SAVE_IDLE_MS)) {
          await follower.saveToken(stream.resumeToken);
          savedAt = Date.now();
        }
        onFollowing();
        backoff = 1_000;
      }
    } catch (error) {
      logs.server.warn(follower.name, 'sync', { error, retry_ms: backoff, msg: `${follower.name} sync stopped; trying again` });
      if (HISTORY_LOST.has((error as { code?: number }).code ?? 0)) await follower.saveToken(null);
      await new Promise((resolve) => setTimeout(resolve, backoff));
      backoff = Math.min(backoff * 2, MAX_BACKOFF_MS);
    } finally {
      await stream?.close().catch(() => undefined);
    }
  }
}

/** Run `job` again `everyMs` after it ends, for as long as `keepGoing` says. */
async function repeat(name: LogName, job: () => Promise<unknown>, everyMs: number, keepGoing: () => boolean): Promise<void> {
  while (keepGoing()) {
    await job().catch((error: unknown) => logs.server.error(name, 'maintain', { error, msg: `${name} maintenance failed` }));
    await new Promise((resolve) => setTimeout(resolve, everyMs));
  }
}

export interface LeaderWork {
  name: LogName;
  /** Before anything else, each time this process becomes the leader. */
  prepare: () => Promise<unknown>;
  follow: (keepGoing: () => boolean, onFollowing: () => void) => Promise<void>;
  /** Runs again and again once changes are being caught. */
  maintain: (keepGoing: () => boolean) => Promise<unknown>;
  maintainEveryMs: number;
  /** On every process, leader or not. */
  onTick?: () => Promise<unknown>;
}

/** Follow and maintain for as long as this process is the scheduler leader. Returns a stop function. */
export function startLeaderWork(work: LeaderWork): () => void {
  let stopped = false;
  let leading = false;
  const keepGoing = () => !stopped && isSchedulerLeader();

  const lead = async () => {
    leading = true;
    try {
      await work.prepare();
      let following: Promise<void> = Promise.resolve();
      await new Promise<void>((resolve) => {
        following = work.follow(keepGoing, resolve).finally(resolve);
      });
      await Promise.all([following, repeat(work.name, () => work.maintain(keepGoing), work.maintainEveryMs, keepGoing)]);
    } finally {
      leading = false;
    }
  };

  const tick = () => {
    work.onTick?.().catch((error) => logs.server.warn(work.name, 'state', { error }));
    if (!leading && keepGoing()) lead().catch((error) => logs.server.error(work.name, 'lead', { error, msg: `${work.name} sync could not start` }));
  };
  tick();
  const timer = setInterval(tick, TICK_MS);
  timer.unref?.();
  return () => {
    stopped = true;
    clearInterval(timer);
  };
}
