import { followCollections, startLeaderWork, type Change, type Follower, type OpenedStream } from '@utils/followCollections';
import { searchConfigured } from './search.config';
import { indexesOf, loadTargets, maintainIndexes, requestRebuild } from './search.indexer';
import { SEARCH_SETTINGS_ID, SearchSettingsModel } from './search.model';
import { refreshSearchState } from './search.state';
import { modelOf, replayFailures, searchableEntities, syncRecords, versionOf } from './search.write';

export type { ChangeSource } from '@utils/followCollections';

const MAINTAIN_MS = 60_000;

const collections = () => new Map(searchableEntities().map((entity) => [modelOf(entity).collection.collectionName, entity]));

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

const follower: Follower = {
  name: 'search',
  collections: () => [...collections().keys()],
  readToken: async () => (await SearchSettingsModel.findById(SEARCH_SETTINGS_ID).select('resume_token').lean())?.resume_token,
  saveToken: (token) =>
    SearchSettingsModel.updateOne(
      { _id: SEARCH_SETTINGS_ID },
      { $set: { resume_token: token, ...(token ? { synced_at: new Date() } : {}) } },
      { upsert: true }
    ),
  apply: applyChanges,
  // Every index is older than a stream that starts from now.
  onFreshStart: () => requestRebuild(searchableEntities()),
};

/** Follow every change to the indexed collections until told to stop. */
export const followChanges = (keepGoing: () => boolean, onFollowing?: () => void, open?: () => Promise<OpenedStream>): Promise<void> =>
  followCollections(follower, keepGoing, onFollowing, open);

/**
 * Start search on this process: every process keeps its routing up to date, and
 * the scheduler leader alone builds and syncs the indexes. Returns a stop function.
 */
export function startSearch(): () => void {
  if (process.env.NODE_ENV === 'test' || !searchConfigured()) return () => undefined;
  return startLeaderWork({
    name: 'search',
    prepare: loadTargets,
    follow: followChanges,
    maintain: async (keepGoing) => {
      await maintainIndexes(keepGoing);
      await replayFailures(indexesOf);
    },
    maintainEveryMs: MAINTAIN_MS,
    onTick: refreshSearchState,
  });
}
