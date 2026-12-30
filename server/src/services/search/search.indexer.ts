import { logs } from '@observability/log';
import { BACKGROUND_TIMEOUT_MS, searchClient } from './search.config';
import { aliasOf, entitySignature, indexBody, newIndexName } from './search.mapping';
import { SearchIndexModel, type ISearchIndex } from './search.model';
import { SEARCH_ENTITIES } from './search.registry';
import { currentVersion, modelOf, readRecords, searchableEntities, writeRecords } from './search.write';

const BATCH = 1_000;
const RECONCILE_EVERY_MS = 6 * 60 * 60 * 1000;
const background = { requestTimeout: BACKGROUND_TIMEOUT_MS };

/** The indexes a change to each entity has to reach: the one in use and the one being built. */
const targets = new Map<string, string[]>();
export const indexesOf = (entity: string): readonly string[] => targets.get(entity) ?? [];

const remember = (row: Pick<ISearchIndex, '_id' | 'live' | 'building'>) =>
  targets.set(row._id, [row.live, row.building].filter((name): name is string => Boolean(name)));

export async function loadTargets(): Promise<void> {
  targets.clear();
  for (const row of await SearchIndexModel.find().select('live building').lean()) remember(row);
}

async function dropIndex(index: string | null | undefined): Promise<void> {
  if (index) await searchClient().indices.delete({ index, ignore_unavailable: true }, background);
}

export async function indexedCount(index: string): Promise<number> {
  await searchClient().indices.refresh({ index }, background);
  const { body } = await searchClient().count({ index }, background);
  return body.count;
}

/** Point the entity's name at `index` in one step: a search sees the old index or the new one, never neither. */
async function pointAlias(entity: string, index: string): Promise<void> {
  const alias = aliasOf(entity);
  await searchClient().indices.updateAliases(
    { body: { actions: [{ remove: { index: `${alias}-v*`, alias, must_exist: false } }, { add: { index, alias } }] } } as never,
    background
  );
}

/** Start a build, or pick up the one a restart interrupted. */
async function openBuild(entity: string, signature: string): Promise<ISearchIndex> {
  const row = await SearchIndexModel.findById(entity).lean();
  if (row?.building && row.signature === signature && !row.rebuild_requested) return row;
  await dropIndex(row?.building);
  const building = newIndexName(entity, signature);
  await searchClient().indices.create({ index: building, body: indexBody(SEARCH_ENTITIES[entity]) } as never, background);
  const opened = await SearchIndexModel.findByIdAndUpdate(
    entity,
    { $set: { status: 'BUILDING', signature, building, resume_after: null, rebuild_requested: false, indexed: 0, last_error: null } },
    { new: true, upsert: true }
  ).lean();
  return opened as ISearchIndex;
}

/** Write every stored record into `index`, oldest first. False when told to stop part way. */
async function fill(
  entity: string,
  index: string,
  from: unknown,
  keepGoing: () => boolean,
  onBatch: (after: unknown, written: number) => Promise<unknown>
): Promise<boolean> {
  let after = from;
  while (keepGoing()) {
    // Read before the records are: a change that lands in between must win over them.
    const version = await currentVersion();
    const records = await readRecords(entity, after ? { _id: { $gt: after } } : {}, BATCH);
    if (records.length === 0) return true;
    await writeRecords(entity, [index], records, [], version);
    after = records.at(-1)?._id;
    await onBatch(after, records.length);
  }
  return false;
}

/**
 * Build a fresh index for one entity from MongoDB and switch to it.
 *
 * Changes made meanwhile are written to both indexes by the sync, and versions
 * keep this older read from overwriting them. The index it replaces stays, as
 * the one to roll back to; the one before that is deleted.
 */
export async function buildIndex(entity: string, keepGoing: () => boolean = () => true): Promise<boolean> {
  const row = await openBuild(entity, entitySignature(SEARCH_ENTITIES[entity]));
  const building = row.building as string;
  remember(row);
  let indexed = row.indexed;
  const finished = await fill(entity, building, row.resume_after, keepGoing, async (after, written) => {
    indexed += written;
    await SearchIndexModel.updateOne({ _id: entity }, { $set: { resume_after: after, indexed } });
  });
  if (!finished) return false;
  const [count, stored] = await Promise.all([indexedCount(building), modelOf(entity).collection.countDocuments({})]);
  await pointAlias(entity, building);
  const now = new Date();
  await SearchIndexModel.updateOne(
    { _id: entity },
    {
      $set: { status: 'READY', live: building, previous: row.live, building: null, resume_after: null, indexed: count, stored, built_at: now, checked_at: now },
    }
  );
  remember({ _id: entity, live: building, building: null });
  await dropIndex(row.previous);
  logs.server.info('search', 'build', { entity, index: building, indexed: count, stored });
  return true;
}

export const requestRebuild = (entities: readonly string[]) =>
  SearchIndexModel.updateMany({ _id: { $in: entities } }, { $set: { rebuild_requested: true } });

/** Whether the index before this one can be put back: built for the mapping this code writes. */
export const canRollBack = (entity: string, previous: string | null | undefined): boolean =>
  Boolean(previous?.startsWith(`${aliasOf(entity)}-v${entitySignature(SEARCH_ENTITIES[entity])}-`));

/** Asks the leader to do it: only its sync knows which index to keep up to date afterwards. */
export const requestRollback = (entity: string) => SearchIndexModel.updateOne({ _id: entity }, { $set: { rollback_requested: true } });

/**
 * Go back to the index this one replaced, brought up to date first: it missed
 * every change since. False when there is none, or when it was built for
 * another mapping: this code cannot write to that one, and the code that can
 * builds its own when it is deployed again.
 */
export async function rollbackIndex(entity: string): Promise<boolean> {
  const row = await SearchIndexModel.findById(entity).lean();
  if (!row?.previous || !canRollBack(entity, row.previous)) {
    await SearchIndexModel.updateOne({ _id: entity }, { $set: { rollback_requested: false } });
    return false;
  }
  targets.set(entity, [...indexesOf(entity), row.previous]);
  await fill(entity, row.previous, null, () => true, async () => undefined);
  await pointAlias(entity, row.previous);
  await SearchIndexModel.updateOne({ _id: entity }, { $set: { live: row.previous, previous: row.live, built_at: new Date(), rollback_requested: false } });
  remember({ _id: entity, live: row.previous, building: row.building });
  return true;
}

/** Compare an index with MongoDB; anything missing or left over asks for a rebuild. */
export async function reconcile(entity: string): Promise<{ stored: number; indexed: number; matched: boolean }> {
  const row = await SearchIndexModel.findById(entity).lean();
  if (!row?.live) return { stored: 0, indexed: 0, matched: false };
  const compare = async () => {
    const [stored, indexed] = await Promise.all([modelOf(entity).collection.countDocuments({}), indexedCount(row.live as string)]);
    return { stored, indexed, matched: stored === indexed };
  };
  let result = await compare();
  // A write in the last moment is on its way, not lost: look again before calling it drift.
  for (let look = 0; look < 3 && !result.matched; look += 1) {
    await new Promise((resolve) => setTimeout(resolve, 1_500));
    result = await compare();
  }
  await SearchIndexModel.updateOne(
    { _id: entity },
    { $set: { stored: result.stored, indexed: result.indexed, checked_at: new Date(), ...(result.matched ? {} : { rebuild_requested: true }) } }
  );
  if (!result.matched) logs.server.warn('search', 'reconcile', { entity, ...result, msg: `${entity} index differs from MongoDB; rebuilding` });
  return result;
}

/**
 * One pass over every entity: build what is new, changed, interrupted or asked
 * for, and check what has not been checked for a while. One at a time, so
 * indexing never competes with itself for the database.
 */
export async function maintainIndexes(keepGoing: () => boolean = () => true): Promise<void> {
  const rows = new Map((await SearchIndexModel.find().lean()).map((row) => [row._id, row]));
  for (const entity of searchableEntities()) {
    if (!keepGoing()) return;
    const row = rows.get(entity);
    try {
      if (row?.rollback_requested) await rollbackIndex(entity);
      else if (!row?.live || row.building || row.rebuild_requested || row.signature !== entitySignature(SEARCH_ENTITIES[entity])) await buildIndex(entity, keepGoing);
      else if (Date.now() - (row.checked_at?.getTime() ?? 0) > RECONCILE_EVERY_MS) await reconcile(entity);
    } catch (error) {
      logs.server.error('search', 'maintain', { error, entity, msg: `could not index ${entity}` });
      await SearchIndexModel.updateOne(
        { _id: entity },
        { $set: { last_error: String((error as Error).message).slice(0, 500), ...(row?.live ? {} : { status: 'FAILED' }) } },
        { upsert: true, setDefaultsOnInsert: true }
      );
    }
  }
}
