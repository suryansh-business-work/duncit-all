import mongoose, { type Model } from 'mongoose';
import { BACKGROUND_TIMEOUT_MS, searchClient } from './search.config';
import { SearchFailureModel } from './search.model';
import { indexProjection, toIndexDocument, type StoredRecord } from './search.mapping';
import { SEARCH_ENTITIES } from './search.registry';

/** Waits before each replay of a refused record: 30 s, then doubling. */
const RETRY_BASE_MS = 30_000;
export const MAX_ATTEMPTS = 8;
const STALE_VERSION = 409;
const NOT_FOUND = 404;
/** The node is full, overloaded or failing: nothing is wrong with the record. */
const nodeRefused = (status: number): boolean => status === 403 || status === 429 || status >= 500;
/** Room for the operations one second can hold, inside what a JavaScript number keeps exactly. */
const PER_SECOND = 1_000_000;

interface ClusterTime {
  getHighBits(): number;
  getLowBitsUnsigned(): number;
}

/** A MongoDB cluster time as an index version: a later write always wins, whatever order they arrive in. */
export const versionOf = (time: ClusterTime): number =>
  time.getHighBits() * PER_SECOND + Math.min(time.getLowBitsUnsigned(), PER_SECOND - 1);

/** The version of a read made now: MongoDB's own clock, not this server's. */
export async function currentVersion(): Promise<number> {
  const answer = await mongoose.connection.db?.command({ ping: 1 });
  const time = answer?.operationTime as ClusterTime | undefined;
  // A standalone MongoDB (tests, a laptop) has no cluster time.
  return time ? versionOf(time) : Math.floor(Date.now() / 1000) * PER_SECOND;
}

/** The registered entities whose model this process has loaded. */
export const searchableEntities = (): string[] => {
  const loaded = new Set(mongoose.modelNames());
  return Object.keys(SEARCH_ENTITIES).filter((entity) => loaded.has(entity));
};

export const modelOf = (entity: string): Model<StoredRecord> => mongoose.model<StoredRecord>(entity);

/** The records as they are stored now: raw, so a default or a hidden field never differs from what a filter sees. */
export function readRecords(entity: string, filter: Record<string, unknown>, limit: number): Promise<StoredRecord[]> {
  return modelOf(entity)
    .collection.find(filter, { projection: indexProjection(SEARCH_ENTITIES[entity]) })
    .sort({ _id: 1 })
    .limit(limit)
    .toArray() as unknown as Promise<StoredRecord[]>;
}

interface ItemResult {
  _id: string;
  status: number;
  error?: { type?: string; reason?: string };
}

async function recordFailures(entity: string, refused: readonly { recordId: unknown; error: string }[]): Promise<void> {
  if (refused.length === 0) return;
  await SearchFailureModel.bulkWrite(
    refused.map(({ recordId, error }) => ({
      updateOne: {
        filter: { entity, record_id: recordId },
        update: { $set: { error, next_attempt_at: new Date(Date.now() + RETRY_BASE_MS) }, $setOnInsert: { attempts: 0 } },
        upsert: true,
      },
    }))
  );
}

/**
 * Put these records into the given indexes as MongoDB holds them now, and take
 * out the ones it no longer has. Repeating it changes nothing, and an older
 * version is refused by OpenSearch. Throws only when the cluster itself did not
 * answer; a single refused record is kept in `search_failures` and returned.
 */
export async function writeRecords(
  entity: string,
  indexes: readonly string[],
  records: readonly StoredRecord[],
  missing: readonly unknown[],
  version: number
): Promise<number> {
  const ids = [...records.map((record) => record._id), ...missing];
  if (ids.length === 0 || indexes.length === 0) return 0;
  const target = (index: string, id: unknown) => ({ _index: index, _id: String(id), version, version_type: 'external_gte' });
  const body = indexes.flatMap((index) => [
    ...records.flatMap((record) => [{ index: target(index, record._id) }, toIndexDocument(SEARCH_ENTITIES[entity], record)]),
    ...missing.map((id) => ({ delete: target(index, id) })),
  ]);
  const answer = await searchClient().bulk({ body } as never, { requestTimeout: BACKGROUND_TIMEOUT_MS });
  const items = (answer.body as unknown as { items: Record<string, ItemResult>[] }).items.map((item) => Object.values(item)[0]);
  const refused = new Map<string, string>();
  const node = items.find((item) => nodeRefused(item.status));
  if (node) throw new Error(`OpenSearch took no writes: ${node.error?.reason ?? node.status}`);
  for (const item of items) {
    if (item.status < 300 || item.status === STALE_VERSION || item.status === NOT_FOUND) continue;
    refused.set(item._id, `${item.error?.type ?? item.status}: ${item.error?.reason ?? 'refused'}`.slice(0, 500));
  }
  await recordFailures(
    entity,
    ids.filter((id) => refused.has(String(id))).map((id) => ({ recordId: id, error: refused.get(String(id)) as string }))
  );
  return refused.size;
}

/** Read these records again and write what is there now. */
export async function syncRecords(entity: string, indexes: readonly string[], ids: readonly unknown[], version: number): Promise<number> {
  const records = await readRecords(entity, { _id: { $in: ids } }, ids.length);
  const found = new Set(records.map((record) => String(record._id)));
  return writeRecords(entity, indexes, records, ids.filter((id) => !found.has(String(id))), version);
}

/** Try the refused records whose wait is over again. One that keeps failing stops at MAX_ATTEMPTS and stays listed. */
export async function replayFailures(indexesOf: (entity: string) => readonly string[], now = new Date()): Promise<number> {
  const due = await SearchFailureModel.find({ next_attempt_at: { $lte: now }, attempts: { $lt: MAX_ATTEMPTS } }).limit(200).lean();
  let cleared = 0;
  for (const failure of due) {
    const refused = await syncRecords(failure.entity, indexesOf(failure.entity), [failure.record_id], await currentVersion());
    if (refused === 0) {
      await SearchFailureModel.deleteOne({ _id: failure._id });
      cleared += 1;
      continue;
    }
    await SearchFailureModel.updateOne(
      { _id: failure._id },
      { $inc: { attempts: 1 }, $set: { next_attempt_at: new Date(now.getTime() + RETRY_BASE_MS * 2 ** (failure.attempts + 1)) } }
    );
  }
  return cleared;
}
