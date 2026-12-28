import mongoose from 'mongoose';
import { logs } from '@observability/log';
import { isSchedulerLeader } from '@utils/schedulerLeader';
import { searchConfigured } from './search.config';
import { indexesOf, loadTargets, maintainIndexes, requestRebuild } from './search.indexer';
import { SEARCH_SETTINGS_ID, SearchSettingsModel } from './search.model';
import { refreshSearchState } from './search.state';
import { modelOf, replayFailures, searchableEntities, syncRecords, versionOf } from './search.write';

const TICK_MS = 5_000;
const MAINTAIN_MS = 60_000;
/** Most changes written together. */
const BATCH = 500;
/** How long the stream waits for a first change before checking whether it should still run. */
const WAIT_MS = 500;
/** How often the place reached is saved while nothing changes. */
const SAVE_IDLE_MS = 10_000;
const MAX_BACKOFF_MS = 30_000;
/** MongoDB no longer has the history to resume from. */
const HISTORY_LOST = new Set([136, 280, 286]);

interface Change {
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

const collections = () => new Map(searchableEntities().map((entity) => [modelOf(entity).collection.collectionName, entity]));

async function openStream(): Promise<OpenedStream> {
  const settings = await SearchSettingsModel.findById(SEARCH_SETTINGS_ID).select('resume_token').lean();
  const db = mongoose.connection.db;
  if (!db) throw new Error('MongoDB is not connected');
  const names = [...collections().keys()];
  const stream = db.watch(
    [
      { $match: { $or: [{ 'ns.coll': { $in: names } }, { operationType: { $in: ['dropDatabase', 'invalidate'] } }] } },
      // Which record changed is all that is used; it is read again when it is written.
      { $project: { operationType: 1, ns: 1, documentKey: 1, clusterTime: 1 } },
    ],
    { maxAwaitTimeMS: WAIT_MS, batchSize: BATCH, ...(settings?.resume_token ? { resumeAfter: settings.resume_token } : {}) }
  );
  return { stream: stream as unknown as ChangeSource, resumed: Boolean(settings?.resume_token) };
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

/** Write one batch of changes to the indexes. */
export async function applyChanges(batch: readonly Change[]): Promise<void> {
  const byName = collections();
  const changed = new Map<string, { ids: Map<string, unknown>; version: number }>();
  const emptied = new Set<string>();
  for (const change of batch) {
    const entity = byName.get(change.ns?.coll ?? '');
    if (!change.documentKey) {
      // The collection was dropped, renamed or refilled whole (a data clone does this).
      for (const name of entity ? [entity] : searchableEntities()) emptied.add(name);
      continue;
    }
    if (!entity || !change.clusterTime) continue;
    const group = changed.get(entity) ?? { ids: new Map<string, unknown>(), version: 0 };
    group.ids.set(String(change.documentKey._id), change.documentKey._id);
    group.version = Math.max(group.version, versionOf(change.clusterTime));
    changed.set(entity, group);
  }
  for (const [entity, { ids, version }] of changed) await syncRecords(entity, indexesOf(entity), [...ids.values()], version);
  if (emptied.size > 0) await requestRebuild([...emptied]);
}

const saveToken = (token: unknown) =>
  SearchSettingsModel.updateOne({ _id: SEARCH_SETTINGS_ID }, { $set: { resume_token: token, synced_at: new Date() } }, { upsert: true });

/**
 * Follow every change to the indexed collections until told to stop.
 *
 * The change stream is MongoDB's own durable log, so it is the queue: the place
 * reached is saved only after a batch is written, and a crash or an OpenSearch
 * outage repeats that batch instead of losing it. `onFollowing` is called once
 * changes are being caught, which is when an index may start to be built.
 */
export async function followChanges(
  keepGoing: () => boolean,
  onFollowing: () => void = () => undefined,
  open: () => Promise<OpenedStream> = openStream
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
        if (batch.length > 0) await applyChanges(batch);
        // Every index is older than a stream that starts from now.
        if (savedAt === 0 && !opened.resumed) await requestRebuild(searchableEntities());
        if (stream.resumeToken && (batch.length > 0 || Date.now() - savedAt > SAVE_IDLE_MS)) {
          await saveToken(stream.resumeToken);
          savedAt = Date.now();
        }
        onFollowing();
        backoff = 1_000;
      }
    } catch (error) {
      logs.server.warn('search', 'sync', { error, retry_ms: backoff, msg: 'search sync stopped; trying again' });
      if (HISTORY_LOST.has((error as { code?: number }).code ?? 0)) {
        await SearchSettingsModel.updateOne({ _id: SEARCH_SETTINGS_ID }, { $set: { resume_token: null } });
      }
      await new Promise((resolve) => setTimeout(resolve, backoff));
      backoff = Math.min(backoff * 2, MAX_BACKOFF_MS);
    } finally {
      await stream?.close().catch(() => undefined);
    }
  }
}

/** Run `job` again `everyMs` after it ends, for as long as `keepGoing` says. */
async function repeat(job: () => Promise<unknown>, everyMs: number, keepGoing: () => boolean): Promise<void> {
  while (keepGoing()) {
    await job().catch((error: unknown) => logs.server.error('search', 'maintain', { error, msg: 'search maintenance failed' }));
    await new Promise((resolve) => setTimeout(resolve, everyMs));
  }
}

/**
 * Start search on this process: every process keeps its routing up to date, and
 * the scheduler leader alone builds and syncs the indexes. Returns a stop function.
 */
export function startSearch(): () => void {
  if (process.env.NODE_ENV === 'test' || !searchConfigured()) return () => undefined;
  let stopped = false;
  let leading = false;
  const keepGoing = () => !stopped && isSchedulerLeader();

  const lead = async () => {
    leading = true;
    try {
      await loadTargets();
      let following: Promise<void> = Promise.resolve();
      await new Promise<void>((resolve) => {
        following = followChanges(keepGoing, resolve).finally(resolve);
      });
      const maintaining = repeat(async () => {
        await maintainIndexes(keepGoing);
        await replayFailures(indexesOf);
      }, MAINTAIN_MS, keepGoing);
      await Promise.all([following, maintaining]);
    } finally {
      leading = false;
    }
  };

  const tick = () => {
    refreshSearchState().catch((error) => logs.server.warn('search', 'state', { error }));
    if (!leading && keepGoing()) lead().catch((error) => logs.server.error('search', 'lead', { error, msg: 'search sync could not start' }));
  };
  tick();
  const timer = setInterval(tick, TICK_MS);
  timer.unref?.();
  return () => {
    stopped = true;
    clearInterval(timer);
  };
}
