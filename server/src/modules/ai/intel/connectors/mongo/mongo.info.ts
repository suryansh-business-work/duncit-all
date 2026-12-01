import { GraphQLError } from 'graphql';
import type { mongo } from 'mongoose';
import { scrubUri } from '@modules/platform/dataClone/dataCloneConnection.service';
import { COLLECTION_TABLE_CONFIG, collectionsOf, storageOf, type TechDatabaseCollection } from '@modules/platform/tech/tech.database';
import { applyTableQueryInMemory, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import type { ResolvedEntry } from '../intel.credentials';
import { collectionName } from '../intelConnector.schema';
import type { IIntelConnector } from '../intelConnector.model';
import { databaseName, dbFor, listCollections } from './mongo.connector';
import { isPermitted } from './mongo.permissions';
import { protectedReason, type ProtectedReason } from './mongo.protected';

/**
 * Settings › Database: how big each connected database is, its collections and
 * their indexes — the numbers Tech › Database › Info shows, read with the
 * connector's own connection. Metadata only: no document is ever read here, so
 * a collection Intel may not read still has a size an admin can see when
 * choosing what to permit.
 */

/** MongoDB's "not authorized": its message quotes the whole command, session and signature included. */
const UNAUTHORIZED = 13;

const badInput = (message: string) => new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } });

/** Why a database could not be read, in words an admin can act on — never the connection string. */
function reasonOf(error: unknown, connector: IIntelConnector, entry: ResolvedEntry): string {
  if ((error as { code?: unknown } | null)?.code === UNAUTHORIZED) {
    return `This connection’s database user has no read access to ${databaseName(connector, entry) || 'this database'}. Grant it the read role there, then refresh.`;
  }
  const message = error instanceof Error ? error.message : 'The database could not be read.';
  return scrubUri(message, entry.config.uri ?? '');
}

export async function databaseInfo(connector: IIntelConnector, entry: ResolvedEntry) {
  const base = { connector_id: String(connector._id), collected_at: new Date().toISOString() };
  try {
    const db = await dbFor(connector, entry);
    const [storage, names] = await Promise.all([storageOf(db), listCollections(connector, entry)]);
    return { ...base, database: db.databaseName, storage, permitted: names.filter((n) => isPermitted(connector, n)).length, protected: names.filter((n) => protectedReason(n)).length, error: '' };
  } catch (error) {
    return { ...base, database: databaseName(connector, entry), storage: null, permitted: 0, protected: 0, error: reasonOf(error, connector, entry) };
  }
}

async function read<T>(connector: IIntelConnector, entry: ResolvedEntry, work: (db: mongo.Db) => Promise<T>): Promise<T> {
  try {
    return await work(await dbFor(connector, entry));
  } catch (error) {
    throw badInput(reasonOf(error, connector, entry));
  }
}

export type IntelDatabaseCollectionRow = TechDatabaseCollection & { permitted: boolean; protected_reason: ProtectedReason | null };

const TABLE_CONFIG: TableEntityConfig = {
  ...COLLECTION_TABLE_CONFIG,
  sortFields: { ...COLLECTION_TABLE_CONFIG.sortFields, permitted: 'permitted' },
  filterFields: { ...COLLECTION_TABLE_CONFIG.filterFields, avgDocumentBytes: { type: 'number' }, permitted: { type: 'boolean' } },
};

export async function databaseCollections(connector: IIntelConnector, entry: ResolvedEntry, query: TableQueryInput | null) {
  const collections = await read(connector, entry, collectionsOf);
  const rows: Array<IntelDatabaseCollectionRow & Record<string, unknown>> = collections.map((c) => ({ ...c, permitted: isPermitted(connector, c.name), protected_reason: protectedReason(c.name) }));
  return applyTableQueryInMemory(rows, query, TABLE_CONFIG);
}

/**
 * The collections the assistant may read, with their document counts, and the
 * totals of the whole database. Protected collections are counted, never named.
 */
export async function readableCollections(connector: IIntelConnector, entry: ResolvedEntry, search: string) {
  const { storage, collections } = await read(connector, entry, async (db) => ({ storage: await storageOf(db), collections: await collectionsOf(db) }));
  const wanted = search.trim().toLowerCase();
  const readable = collections.filter((c) => isPermitted(connector, c.name));
  const shown = readable.filter((c) => c.name.toLowerCase().includes(wanted)).sort((a, b) => b.documents - a.documents);
  return {
    environment: connector.environment,
    database: databaseName(connector, entry),
    total_collections: storage.collections,
    total_documents: storage.documents,
    total_bytes: storage.totalBytes,
    readable_collections: readable.length,
    protected_collections: collections.filter((c) => protectedReason(c.name)).length,
    documents_by_collection: Object.fromEntries(shown.map((c) => [c.name, c.documents])),
  };
}

/** `created_at: -1`; a text index names its fields in `weights`, not in `key`. */
function fieldsOf(index: mongo.IndexDescriptionInfo): string[] {
  const key = Object.entries(index.key).filter(([field]) => !field.startsWith('_fts'));
  const text = Object.keys(index.weights ?? {}).map((field) => `${field}: text`);
  return [...key.map(([field, direction]) => `${field}: ${String(direction)}`), ...text];
}

const toIndexDto = (index: mongo.IndexDescriptionInfo, sizes: Record<string, number>) => ({
  name: index.name ?? '',
  fields: fieldsOf(index),
  // MongoDB keeps _id unique without saying so on the index.
  unique: index.unique === true || index.name === '_id_',
  sparse: index.sparse === true,
  partial: Boolean(index.partialFilterExpression),
  ttl_seconds: index.expireAfterSeconds ?? null,
  size_bytes: sizes[index.name ?? ''] ?? 0,
});

export async function collectionIndexes(connector: IIntelConnector, entry: ResolvedEntry, collection: string) {
  const name = collectionName.safeParse(collection);
  if (!name.success) throw badInput(`collection: ${name.error.issues[0].message}`);
  return read(connector, entry, async (db) => {
    const coll = db.collection(name.data);
    const [indexes, [stats]] = await Promise.all([coll.indexes(), coll.aggregate([{ $collStats: { storageStats: {} } }]).toArray()]);
    const sizes: Record<string, number> = stats?.storageStats?.indexSizes ?? {};
    return indexes.map((index) => toIndexDto(index, sizes));
  });
}
