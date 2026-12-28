import { GraphQLError } from 'graphql';
import { compareSearch } from '@services/search/search.compare';
import { indexPrefix, searchClient, searchConfigured } from '@services/search/search.config';
import { canRollBack, requestRebuild, requestRollback } from '@services/search/search.indexer';
import { searchMetrics } from '@services/search/search.metrics';
import {
  SEARCH_SETTINGS_ID,
  SearchFailureModel,
  SearchIndexModel,
  SearchSettingsModel,
  type ISearchIndex,
  type SearchMode,
} from '@services/search/search.model';
import { answersSearch, refreshSearchState } from '@services/search/search.state';
import { MAX_ATTEMPTS, searchableEntities } from '@services/search/search.write';

const MAX_GROUPS = 200;
const MAX_WORDS = 20;
const MAX_WORD_CHARS = 60;
const COMPARE_SAMPLES = 5;

const badInput = (message: string) => new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } });

function requireConfigured(): void {
  if (!searchConfigured()) throw new GraphQLError('OpenSearch is not set up in this environment.', { extensions: { code: 'SEARCH_NOT_CONFIGURED' } });
}

function requireEntities(entities: readonly string[]): void {
  const known = new Set(searchableEntities());
  const unknown = entities.filter((entity) => !known.has(entity));
  if (unknown.length > 0) throw badInput(`Not a searchable record type: ${unknown.join(', ')}`);
}

const UNAVAILABLE = { available: false, version: null, status: null, heap_used_percent: null, disk_used_percent: null, disk_free_bytes: null };

interface CatNode {
  version: string;
  'heap.percent': string;
  'disk.used_percent': string;
  'disk.avail': string;
}

/** The node's own account of itself, or that it did not answer. The page has to open during an outage above all. */
async function clusterNow() {
  if (!searchConfigured()) return { cluster: UNAVAILABLE, sizes: new Map<string, { documents: number; bytes: number }>() };
  try {
    const client = searchClient();
    const [health, nodes, indices] = await Promise.all([
      client.cluster.health(),
      client.cat.nodes({ format: 'json', bytes: 'b', h: ['version', 'heap.percent', 'disk.used_percent', 'disk.avail'] }),
      client.cat.indices({ index: `${indexPrefix()}-*`, format: 'json', bytes: 'b', h: ['index', 'docs.count', 'store.size'] }),
    ]);
    const node = (nodes.body as unknown as CatNode[])[0];
    const rows = indices.body as unknown as { index: string; 'docs.count': string | null; 'store.size': string | null }[];
    return {
      cluster: {
        available: true,
        version: node.version,
        status: health.body.status as string,
        heap_used_percent: Math.round(Number(node['heap.percent'])),
        disk_used_percent: Math.round(Number(node['disk.used_percent'])),
        disk_free_bytes: Number(node['disk.avail']),
      },
      sizes: new Map(rows.map((row) => [row.index, { documents: Number(row['docs.count'] ?? 0), bytes: Number(row['store.size'] ?? 0) }])),
    };
  } catch {
    return { cluster: UNAVAILABLE, sizes: new Map<string, { documents: number; bytes: number }>() };
  }
}

const iso = (date: Date | null | undefined) => date?.toISOString() ?? null;

const indexRow = (row: ISearchIndex, size: { documents: number; bytes: number } | undefined) => ({
  entity: row._id,
  state: row.status,
  live: answersSearch(row._id),
  documents: size?.documents ?? row.indexed,
  stored: row.stored,
  size_bytes: size?.bytes ?? 0,
  can_roll_back: canRollBack(row._id, row.previous),
  waiting: row.rebuild_requested || row.rollback_requested,
  built_at: iso(row.built_at),
  checked_at: iso(row.checked_at),
  last_error: row.last_error,
});

const failuresByEntity = () =>
  SearchFailureModel.aggregate<{ entity: string; records: number; gave_up: number; last_error: string }>([
    { $sort: { next_attempt_at: -1 } },
    {
      $group: {
        _id: '$entity',
        records: { $sum: 1 },
        gave_up: { $sum: { $cond: [{ $gte: ['$attempts', MAX_ATTEMPTS] }, 1, 0] } },
        last_error: { $first: '$error' },
      },
    },
    { $sort: { records: -1, _id: 1 } },
    { $project: { _id: 0, entity: '$_id', records: 1, gave_up: 1, last_error: 1 } },
  ]);

/** Words trimmed, repeats dropped, and refused when a group could not mean anything. */
function cleanSynonyms(groups: readonly (readonly string[])[]): string[][] {
  if (groups.length > MAX_GROUPS) throw badInput(`At most ${MAX_GROUPS} synonym groups are allowed.`);
  return groups.map((group, at) => {
    const words = [...new Map(group.map((word) => [word.trim().toLowerCase(), word.trim()])).values()].filter(Boolean);
    if (words.length < 2) throw badInput(`Synonym group ${at + 1} needs at least two different words.`);
    if (words.length > MAX_WORDS) throw badInput(`Synonym group ${at + 1} has more than ${MAX_WORDS} words.`);
    if (words.some((word) => word.length > MAX_WORD_CHARS)) throw badInput(`Synonym group ${at + 1} has a word longer than ${MAX_WORD_CHARS} characters.`);
    return words;
  });
}

const saveSettings = async (change: Record<string, unknown>) => {
  await SearchSettingsModel.updateOne({ _id: SEARCH_SETTINGS_ID }, { $set: change }, { upsert: true });
  // This process at once; the others within their next refresh.
  await refreshSearchState();
};

export const searchEngineService = {
  async overview() {
    const [{ cluster, sizes }, settings, rows, failures] = await Promise.all([
      clusterNow(),
      SearchSettingsModel.findById(SEARCH_SETTINGS_ID).lean(),
      SearchIndexModel.find().sort({ _id: 1 }).lean(),
      failuresByEntity(),
    ]);
    const known = new Set(searchableEntities());
    const syncedAt = settings?.synced_at;
    return {
      configured: searchConfigured(),
      mode: settings?.mode ?? 'OPENSEARCH',
      cluster,
      synced_at: iso(syncedAt),
      sync_age_seconds: syncedAt ? Math.max(0, Math.round((Date.now() - syncedAt.getTime()) / 1000)) : null,
      metrics: searchMetrics.snapshot(),
      synonyms: settings?.synonyms ?? [],
      indexes: rows.filter((row) => known.has(row._id)).map((row) => indexRow(row, sizes.get(row.live ?? ''))),
      failures,
    };
  },

  async compare(entity: string) {
    requireConfigured();
    requireEntities([entity]);
    if (!answersSearch(entity)) throw badInput(`${entity} is not answered by OpenSearch at the moment.`);
    return { entity, ...(await compareSearch(entity, COMPARE_SAMPLES)) };
  },

  async setMode(mode: SearchMode) {
    requireConfigured();
    await saveSettings({ mode });
    return true;
  },

  async setSynonyms(groups: readonly (readonly string[])[]) {
    const synonyms = cleanSynonyms(groups);
    await saveSettings({ synonyms });
    return synonyms;
  },

  async rebuild(entities?: readonly string[] | null) {
    requireConfigured();
    const wanted = entities?.length ? [...new Set(entities)] : searchableEntities();
    requireEntities(wanted);
    return (await requestRebuild(wanted)).matchedCount;
  },

  async rollBack(entity: string) {
    requireConfigured();
    requireEntities([entity]);
    const row = await SearchIndexModel.findById(entity).select('previous').lean();
    if (!canRollBack(entity, row?.previous)) throw badInput(`${entity} has no earlier index to go back to.`);
    await requestRollback(entity);
    return true;
  },

  async retryFailures() {
    requireConfigured();
    return (await SearchFailureModel.updateMany({}, { $set: { attempts: 0, next_attempt_at: new Date() } })).matchedCount;
  },
};
