/**
 * The sources Intel connects by itself: Duncit's and Duncit Lite's production
 * and staging databases (read-only, every collection that is not protected) and
 * Duncit MCP — once per process, never production from a staging server, and a
 * failure is logged and retried rather than swallowed.
 */
import type * as AutoConnect from '../../connectors/intel.autoConnect';

const mockUpdateOne = jest.fn();
const mockUpdateMany = jest.fn();
const mockInfo = jest.fn();
const mockWarn = jest.fn();

jest.mock('../../connectors/intelConnector.model', () => ({
  IntelConnectorModel: { updateOne: (...args: unknown[]) => mockUpdateOne(...args), updateMany: (...args: unknown[]) => mockUpdateMany(...args) },
}));
jest.mock('@observability/log', () => ({
  logs: { server: { info: (...args: unknown[]) => mockInfo(...args), warn: (...args: unknown[]) => mockWarn(...args), debug: jest.fn(), error: jest.fn() } },
}));

const ENV_KEYS = ['NODE_ENV', 'APP_ENV', 'MONGO_URI', 'MONGO_DB_NAME', 'DATA_CLONE_TARGET_DB', 'LITE_MONGO_DB_NAME', 'STAGING_LITE_MONGO_DB_NAME'] as const;
const saved: Partial<Record<(typeof ENV_KEYS)[number], string | undefined>> = {};
const URI = 'mongodb://duncit_prod:pw@duncit-mongo:27017/?replicaSet=rs0';
const READ_ONLY_AUTOMATIC = { database: '', collection_mode: 'AUTO', collections: [], excluded_collections: [], access_mode: 'READ_ONLY' };

/** A fresh copy of the module, so "once per process" starts over in every test. */
function load(): typeof AutoConnect {
  let mod: typeof AutoConnect | undefined;
  jest.isolateModules(() => {
    mod = jest.requireActual<typeof AutoConnect>('../../connectors/intel.autoConnect');
  });
  if (!mod) throw new Error('module did not load');
  return mod;
}

function productionServer() {
  process.env.NODE_ENV = 'production';
  delete process.env.APP_ENV;
  process.env.MONGO_URI = URI;
  process.env.MONGO_DB_NAME = 'test';
  process.env.DATA_CLONE_TARGET_DB = 'duncit-staging';
  process.env.LITE_MONGO_DB_NAME = 'duncit-lite';
  process.env.STAGING_LITE_MONGO_DB_NAME = 'duncit-lite-staging';
}

const filters = () => mockUpdateOne.mock.calls.map(([filter]) => filter);

beforeEach(() => {
  jest.clearAllMocks();
  for (const key of ENV_KEYS) saved[key] = process.env[key];
  mockUpdateMany.mockResolvedValue({ modifiedCount: 0 });
  mockUpdateOne.mockResolvedValue({ upsertedCount: 0 });
});
afterEach(() => {
  for (const key of ENV_KEYS) {
    if (saved[key] === undefined) delete process.env[key];
    else process.env[key] = saved[key];
  }
});

describe('ensureBuiltinConnectors', () => {
  it('connects every database and Duncit MCP on the production server, read-only with every safe collection', async () => {
    productionServer();
    mockUpdateOne.mockResolvedValueOnce({ upsertedCount: 1 });
    await load().ensureBuiltinConnectors();
    expect(mockUpdateOne.mock.calls).toEqual([
      [{ kind: 'MONGODB', env_entry_id: 'staging' }, { $setOnInsert: { name: 'Staging database', environment: 'STAGING', enabled: true, config: READ_ONLY_AUTOMATIC } }, { upsert: true }],
      [{ kind: 'MONGODB', env_entry_id: 'production' }, { $setOnInsert: { name: 'Production database', environment: 'PRODUCTION', enabled: true, config: READ_ONLY_AUTOMATIC } }, { upsert: true }],
      [{ kind: 'MONGODB', env_entry_id: 'lite-staging' }, { $setOnInsert: { name: 'Duncit Lite · Staging database', environment: 'STAGING', enabled: true, config: READ_ONLY_AUTOMATIC } }, { upsert: true }],
      [{ kind: 'MONGODB', env_entry_id: 'lite-production' }, { $setOnInsert: { name: 'Duncit Lite · Production database', environment: 'PRODUCTION', enabled: true, config: READ_ONLY_AUTOMATIC } }, { upsert: true }],
      [{ kind: 'MCP', env_entry_id: 'duncit' }, { $setOnInsert: { name: 'Duncit MCP', environment: 'PRODUCTION', enabled: true, config: {} } }, { upsert: true }],
    ]);
    expect(mockInfo).toHaveBeenCalledTimes(1);
    expect(mockInfo).toHaveBeenCalledWith('intel', 'autoConnect', { msg: 'connected', kind: 'MONGODB', environment: 'STAGING' });
  });

  it('moves connectors on the older `server` id onto this server’s own database first', async () => {
    productionServer();
    await load().ensureBuiltinConnectors();
    expect(mockUpdateMany).toHaveBeenCalledWith({ kind: 'MONGODB', env_entry_id: 'server' }, { $set: { env_entry_id: 'production', environment: 'PRODUCTION' } });
    expect(mockUpdateMany.mock.invocationCallOrder[0]).toBeLessThan(mockUpdateOne.mock.invocationCallOrder[0]);
  });

  it('never connects production from the staging server', async () => {
    process.env.NODE_ENV = 'production';
    process.env.APP_ENV = 'staging';
    process.env.MONGO_URI = URI;
    process.env.MONGO_DB_NAME = 'duncit-staging';
    process.env.LITE_MONGO_DB_NAME = 'duncit-lite-staging';
    await load().ensureBuiltinConnectors();
    expect(filters()).toEqual([{ kind: 'MONGODB', env_entry_id: 'staging' }, { kind: 'MONGODB', env_entry_id: 'lite-staging' }, { kind: 'MCP', env_entry_id: 'duncit' }]);
    expect(mockUpdateOne.mock.calls[2][1]).toEqual({ $setOnInsert: { name: 'Duncit MCP', environment: 'STAGING', enabled: true, config: {} } });
  });

  it('runs once per process', async () => {
    productionServer();
    const { ensureBuiltinConnectors } = load();
    await Promise.all([ensureBuiltinConnectors(), ensureBuiltinConnectors()]);
    await ensureBuiltinConnectors();
    expect(mockUpdateMany).toHaveBeenCalledTimes(1);
    expect(mockUpdateOne).toHaveBeenCalledTimes(5);
  });

  it('waits until this server’s database is connected, then connects on a later call', async () => {
    productionServer();
    delete process.env.MONGO_DB_NAME;
    const { ensureBuiltinConnectors } = load();
    await ensureBuiltinConnectors();
    expect(mockUpdateMany).not.toHaveBeenCalled();
    expect(mockUpdateOne).not.toHaveBeenCalled();
    process.env.MONGO_DB_NAME = 'test';
    await ensureBuiltinConnectors();
    expect(mockUpdateOne).toHaveBeenCalledTimes(5);
  });

  it('logs a failure and tries again on the next call', async () => {
    productionServer();
    const failure = new Error('not primary');
    mockUpdateMany.mockRejectedValueOnce(failure);
    const { ensureBuiltinConnectors } = load();
    await expect(ensureBuiltinConnectors()).resolves.toBeUndefined();
    expect(mockWarn).toHaveBeenCalledWith('intel', 'autoConnect', { error: failure });
    expect(mockUpdateOne).not.toHaveBeenCalled();
    await ensureBuiltinConnectors();
    expect(mockUpdateOne).toHaveBeenCalledTimes(5);
  });

  it('does nothing on a server with no database configured', async () => {
    productionServer();
    delete process.env.MONGO_URI;
    const { ensureBuiltinConnectors, autoConnectors } = load();
    await ensureBuiltinConnectors();
    expect(mockUpdateMany).not.toHaveBeenCalled();
    expect(mockUpdateOne).not.toHaveBeenCalled();
    expect(autoConnectors().map((c) => c.kind)).toEqual(['MCP']);
  });
});
