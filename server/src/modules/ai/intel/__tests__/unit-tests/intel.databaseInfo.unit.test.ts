/**
 * Settings › Database: the size, collections and indexes behind each database
 * connector. Admins only, read with that connector's own connection, and a
 * refusal is explained without leaking the connection string or the command.
 */
import { randomBytes } from 'node:crypto';
import mongoose from 'mongoose';
import type { GraphQLContext } from '@context';
import type { TableQueryInput } from '@utils/table-query';
import { connectorEntry } from '../../connectors/intel.connectorEntry';
import { IntelConnectorModel } from '../../connectors/intelConnector.model';
import { intelAdminResolvers } from '../../graphql/intelAdmin.resolver';

jest.mock('../../connectors/intel.connectorEntry', () => ({
  ...jest.requireActual('../../connectors/intel.connectorEntry'),
  connectorEntry: jest.fn(),
}));

const { intelDatabaseInfo, intelDatabaseCollectionsTable, intelDatabaseIndexes } = intelAdminResolvers.Query;

const ID = '64b7f0c2a1b2c3d4e5f60718';
// Minted per run so no credential ever sits in the source (S2068).
const password = randomBytes(6).toString('hex');
const uri = `mongodb://duncit_prod:${password}@duncit-mongo:27017/?replicaSet=rs0`;

const ctx = (...roles: string[]) => ({ user: { id: 'u1', roles } }) as unknown as GraphQLContext;
const admin = ctx('INTEL_MANAGER');

const collStats: Record<string, unknown[]> = {
  pods: [{ storageStats: { count: 1200, size: 600_000, storageSize: 300_000, totalIndexSize: 150_000, nindexes: 3, avgObjSize: 500, indexSizes: { _id_: 40_000, status_1: 60_000 } } }],
  users: [{ storageStats: { count: 90, size: 900_000, storageSize: 450_000, totalIndexSize: 20_000, nindexes: 1, avgObjSize: 10_000 } }],
  // The server answered nothing for it.
  drafts: [],
};

const stats = jest.fn();
const listCollections = jest.fn();
const indexes = jest.fn();
const collection = jest.fn((name: string) => ({ aggregate: () => ({ toArray: async () => collStats[name] ?? [] }), indexes: () => indexes(name) }));
const db = { databaseName: 'duncit-lite', stats, listCollections: (...args: unknown[]) => ({ toArray: () => listCollections(...args) }), collection };
const useDb = jest.fn(() => ({ db }));
const asPromise = jest.fn();
const findConnector = jest.fn();

/** A database connector; every test has its own entry, so no test sees another's pooled connection. */
let entryNumber = 0;
function connect(over: Record<string, unknown> = {}) {
  entryNumber += 1;
  findConnector.mockResolvedValue({ _id: ID, kind: 'MONGODB', name: 'Lite', environment: 'PRODUCTION', env_entry_id: 'e1', config: { database: 'duncit-lite', collections: ['pods'], access_mode: 'READ_ONLY' }, tools: [], ...over });
  jest.mocked(connectorEntry).mockResolvedValue({ id: `entry-${entryNumber}`, name: 'Lite Mongo', config: { uri } });
}

async function failure(run: () => unknown): Promise<{ message: string; code: unknown }> {
  try {
    await run();
  } catch (error) {
    const e = error as { message: string; extensions?: { code?: unknown } };
    return { message: e.message, code: e.extensions?.code };
  }
  throw new Error('expected a refusal');
}

const unauthorized = () => Object.assign(new Error('not authorized on duncit-lite-staging to execute command { dbStats: 1, signature: { keyId: 7 } }'), { code: 13 });

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(IntelConnectorModel, 'findById').mockReturnValue({ lean: findConnector } as never);
  asPromise.mockResolvedValue({ readyState: 1, useDb, db, close: async () => undefined });
  jest.spyOn(mongoose, 'createConnection').mockReturnValue({ asPromise } as never);
  stats.mockResolvedValue({ collections: 16, views: 0, objects: 123, avgObjSize: 512, dataSize: 62_976, storageSize: 40_960, indexes: 31, indexSize: 126_976, totalSize: 167_936 });
  listCollections.mockResolvedValue([{ name: 'pods' }, { name: 'users' }, { name: 'drafts' }, { name: 'system.profile' }]);
  connect();
});
afterAll(() => jest.restoreAllMocks());

describe('who may look', () => {
  it.each([
    ['an employee', ctx('INTEL_USER')],
    ['somebody without an Intel role', ctx('FINANCE_MANAGER')],
    ['an anonymous caller', { user: null } as unknown as GraphQLContext],
  ])('refuses %s on all three queries before reading anything', (_who, context) => {
    expect(() => intelDatabaseInfo(null, { id: ID }, context)).toThrow(/Not authenticated|do not have access/);
    expect(() => intelDatabaseCollectionsTable(null, { id: ID }, context)).toThrow(/Not authenticated|do not have access/);
    expect(() => intelDatabaseIndexes(null, { id: ID, collection: 'pods' }, context)).toThrow(/Not authenticated|do not have access/);
    expect(findConnector).not.toHaveBeenCalled();
    expect(mongoose.createConnection).not.toHaveBeenCalled();
  });
});

describe('intelDatabaseInfo', () => {
  it('reads the size, collections, documents and indexes of the connector’s own database', async () => {
    const info = await intelDatabaseInfo(null, { id: ID }, admin);
    expect(useDb).toHaveBeenCalledWith('duncit-lite', { useCache: true });
    expect(info).toMatchObject({
      connector_id: ID,
      database: 'duncit-lite',
      error: '',
      permitted: 1,
      protected: 0,
      storage: { collections: 16, documents: 123, avgDocumentBytes: 512, dataBytes: 62_976, storageBytes: 40_960, indexes: 31, indexBytes: 126_976, totalBytes: 167_936 },
    });
    expect(Date.parse(info.collected_at)).not.toBeNaN();
  });

  it('counts what Intel may read and what is always protected, as the collections are now', async () => {
    connect({ config: { database: 'duncit-lite', collection_mode: 'AUTO', excluded_collections: ['drafts'] } });
    listCollections.mockResolvedValue(['pods', 'users', 'drafts', 'payments', 'otpchallenges', 'brand_new'].map((name) => ({ name })));
    expect(await intelDatabaseInfo(null, { id: ID }, admin)).toMatchObject({ permitted: 3, protected: 2 });
    const page = await intelDatabaseCollectionsTable(null, { id: ID, query: { page_size: 50 } }, admin);
    expect(Object.fromEntries(page.rows.map((r) => [r.name, r.protected_reason ?? r.permitted]))).toEqual({ pods: true, users: true, brand_new: true, drafts: false, payments: 'PAYMENT', otpchallenges: 'SIGN_IN' });
  });

  it('says which database the user cannot read, without repeating the refused command', async () => {
    stats.mockRejectedValue(unauthorized());
    const info = await intelDatabaseInfo(null, { id: ID }, admin);
    expect(info.storage).toBeNull();
    expect(info.error).toContain('no read access to duncit-lite');
    expect(info.error).not.toContain('signature');
  });

  it('reports an unreachable server without the password', async () => {
    asPromise.mockRejectedValue(new Error(`connect ECONNREFUSED ${uri}`));
    const info = await intelDatabaseInfo(null, { id: ID }, admin);
    expect(info).toMatchObject({ database: 'duncit-lite', storage: null });
    expect(info.error).toContain('ECONNREFUSED');
    expect(info.error).not.toContain(password);
  });

  it('still answers when what was thrown is not an Error, or no database is named', async () => {
    connect({ config: { collections: [] } });
    asPromise.mockResolvedValue({ readyState: 1, useDb, db: undefined, close: async () => undefined });
    expect((await intelDatabaseInfo(null, { id: ID }, admin)).error).toBe('No database selected for this connection.');
    connect();
    stats.mockRejectedValue('gone');
    expect((await intelDatabaseInfo(null, { id: ID }, admin)).error).toBe('The database could not be read.');
    connect({ config: {} });
    asPromise.mockResolvedValue({ readyState: 1, useDb, db, close: async () => undefined });
    stats.mockRejectedValue(unauthorized());
    expect((await intelDatabaseInfo(null, { id: ID }, admin)).error).toContain('no read access to this database');
  });

  it('refuses a connector that is not a database, one that is gone and one whose credentials are gone', async () => {
    connect({ kind: 'SLACK' });
    expect(await failure(() => intelDatabaseInfo(null, { id: ID }, admin))).toMatchObject({ code: 'BAD_USER_INPUT', message: expect.stringContaining('Only database connectors') });
    findConnector.mockResolvedValue(null);
    expect(await failure(() => intelDatabaseInfo(null, { id: ID }, admin))).toMatchObject({ code: 'NOT_FOUND' });
    expect(await failure(() => intelDatabaseInfo(null, { id: 'not-an-id' }, admin))).toMatchObject({ code: 'NOT_FOUND' });
    connect();
    jest.mocked(connectorEntry).mockResolvedValue(null);
    expect(await failure(() => intelDatabaseInfo(null, { id: ID }, admin))).toMatchObject({ code: 'BAD_USER_INPUT', message: expect.stringContaining('credentials') });
  });
});

describe('intelDatabaseCollectionsTable', () => {
  it('lists every collection largest on disk first, marks the permitted ones and skips system collections', async () => {
    const page = await intelDatabaseCollectionsTable(null, { id: ID }, admin);
    expect(listCollections).toHaveBeenCalledWith({ type: 'collection' }, { nameOnly: true });
    expect(page.total).toBe(3);
    expect(page.rows).toEqual([
      { name: 'users', documents: 90, dataBytes: 900_000, storageBytes: 450_000, indexBytes: 20_000, indexes: 1, avgDocumentBytes: 10_000, permitted: false, protected_reason: null },
      { name: 'pods', documents: 1200, dataBytes: 600_000, storageBytes: 300_000, indexBytes: 150_000, indexes: 3, avgDocumentBytes: 500, permitted: true, protected_reason: null },
      { name: 'drafts', documents: 0, dataBytes: 0, storageBytes: 0, indexBytes: 0, indexes: 0, avgDocumentBytes: 0, permitted: false, protected_reason: null },
    ]);
  });

  it('searches, filters, sorts and pages', async () => {
    const names = async (query: TableQueryInput) => (await intelDatabaseCollectionsTable(null, { id: ID, query }, admin)).rows.map((r) => r.name);
    expect(await names({ search: 'POD' })).toEqual(['pods']);
    expect(await names({ filters: [{ field: 'permitted', op: 'is_true' }] })).toEqual(['pods']);
    expect(await names({ filters: [{ field: 'avgDocumentBytes', op: 'gte', value: '1000' }] })).toEqual(['users']);
    expect(await names({ sort_by: 'documents', sort_dir: 'desc' })).toEqual(['pods', 'users', 'drafts']);
    expect(await names({ sort_by: 'documents', sort_dir: 'desc', page: 2, page_size: 2 })).toEqual(['drafts']);
  });

  it('explains a refusal as bad input the admin can fix', async () => {
    listCollections.mockRejectedValue(unauthorized());
    const refused = await failure(() => intelDatabaseCollectionsTable(null, { id: ID, query: null }, admin));
    expect(refused).toMatchObject({ code: 'BAD_USER_INPUT', message: expect.stringContaining('no read access') });
  });
});

describe('intelDatabaseIndexes', () => {
  it('gives each index its fields, its size and what makes it special', async () => {
    indexes.mockResolvedValue([
      { name: '_id_', key: { _id: 1 } },
      { name: 'status_1', key: { status: 1, created_at: -1 }, unique: true, sparse: true, partialFilterExpression: { status: 'LIVE' } },
      { name: 'search', key: { _fts: 'text', _ftsx: 1, city: 1 }, weights: { title: 5, about: 1 } },
      { name: 'expires_at_1', key: { expires_at: 1 }, expireAfterSeconds: 0 },
    ]);
    expect(await intelDatabaseIndexes(null, { id: ID, collection: ' pods ' }, admin)).toEqual([
      { name: '_id_', fields: ['_id: 1'], unique: true, sparse: false, partial: false, ttl_seconds: null, size_bytes: 40_000 },
      { name: 'status_1', fields: ['status: 1', 'created_at: -1'], unique: true, sparse: true, partial: true, ttl_seconds: null, size_bytes: 60_000 },
      { name: 'search', fields: ['city: 1', 'title: text', 'about: text'], unique: false, sparse: false, partial: false, ttl_seconds: null, size_bytes: 0 },
      { name: 'expires_at_1', fields: ['expires_at: 1'], unique: false, sparse: false, partial: false, ttl_seconds: 0, size_bytes: 0 },
    ]);
    expect(collection).toHaveBeenCalledWith('pods');
  });

  it('still lists indexes when the server gives no sizes', async () => {
    indexes.mockResolvedValue([{ key: { a: 1 } }]);
    expect(await intelDatabaseIndexes(null, { id: ID, collection: 'drafts' }, admin)).toEqual([{ name: '', fields: ['a: 1'], unique: false, sparse: false, partial: false, ttl_seconds: null, size_bytes: 0 }]);
  });

  it.each(['system.users', '', 'a b', '$cmd', 'x'.repeat(121)])('refuses the collection name %p before reaching the database', async (name) => {
    expect(await failure(() => intelDatabaseIndexes(null, { id: ID, collection: name }, admin))).toMatchObject({ code: 'BAD_USER_INPUT', message: expect.stringMatching(/^collection: /) });
    expect(mongoose.createConnection).not.toHaveBeenCalled();
  });

  it('passes on why a collection could not be read', async () => {
    indexes.mockRejectedValue(new Error('ns does not exist: duncit-lite.ghosts'));
    expect(await failure(() => intelDatabaseIndexes(null, { id: ID, collection: 'ghosts' }, admin))).toMatchObject({ code: 'BAD_USER_INPUT', message: 'ns does not exist: duncit-lite.ghosts' });
  });
});
