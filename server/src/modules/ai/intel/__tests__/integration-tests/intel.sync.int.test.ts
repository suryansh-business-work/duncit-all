/**
 * A sync from the button (or the schedule) to the progress bar, on a real
 * database: what is written while it runs, what a person sees, what happens to
 * a double click, to a connector that is not set up and to a server that went
 * away, and what the schedule picks up. Only the vector index is replaced.
 */
jest.mock('../../index/intel.indexer', () => ({
  ...jest.requireActual('../../index/intel.indexer'),
  ensureCollections: jest.fn(),
  indexDocument: jest.fn(),
  removeDocument: jest.fn(),
}));
jest.mock('../../connectors/intel.autoConnect', () => ({ ensureBuiltinConnectors: jest.fn().mockResolvedValue(undefined) }));
jest.mock('../../connectors/intel.connectorEntry', () => ({ ...jest.requireActual('../../connectors/intel.connectorEntry'), connectorEntry: jest.fn() }));

import mongoose, { Types } from 'mongoose';
import { makeContext } from '@test/harness';
import { inSequenceWhile } from '@utils/in-sequence';
import type { GraphQLContext } from '@context';
import { connectorEntry } from '../../connectors/intel.connectorEntry';
import { IntelConnectorModel } from '../../connectors/intelConnector.model';
import { intelConnectorService } from '../../connectors/intelConnector.service';
import type { IntelActor } from '../../access/intel.access';
import { intelAdminResolvers } from '../../graphql/intelAdmin.resolver';
import { ensureCollections, indexDocument } from '../../index/intel.indexer';
import { intelSettingsService } from '../../settings/intelSettings.service';
import { DRIVERS } from '../../sync/intel.drivers';
import { reconcile, scheduleSync } from '../../sync/intelSync.queue';
import { activeRunId, createRun, recoverInterrupted, runSync } from '../../sync/intelSync.service';
import { IntelSyncRunModel } from '../../sync/intelSyncRun.model';

jest.setTimeout(60_000);

/** The database being read: one of its own, since the shared one carries every model's indexes. */
const DATABASE = 'intel-sync-test';
const source = () => mongoose.connection.useDb(DATABASE, { useCache: true });

const ADMIN = new Types.ObjectId().toString();
const actor = { user: { id: ADMIN, roles: ['INTEL_MANAGER'] }, level: 'ADMIN' } as unknown as IntelActor;
const ctx = (...roles: string[]) => makeContext({ id: ADMIN, roles }) as unknown as GraphQLContext;
const index = indexDocument as unknown as jest.Mock;
const ensure = ensureCollections as unknown as jest.Mock;
const entryOf = connectorEntry as unknown as jest.Mock;
const { intelSyncProgress, intelSyncRuns } = intelAdminResolvers.Query;

const connector = (over: Record<string, unknown> = {}) =>
  IntelConnectorModel.create({ kind: 'MONGODB', name: `Staging ${new Types.ObjectId()}`, environment: 'STAGING', env_entry_id: 'staging', config: { collection_mode: 'AUTO', collections: [], access_mode: 'READ_ONLY' }, ...over });

const runOf = (id: string) => IntelSyncRunModel.findById(id).lean();
const connectorOf = (id: unknown) => IntelConnectorModel.findById(id).lean();

/** Queues and runs one sync, start to finish. */
async function sync(c: { _id: Types.ObjectId; name: string; kind: 'MONGODB' }, mode: 'FULL' | 'INCREMENTAL' = 'FULL') {
  const id = await createRun(c as never, mode, 'MANUAL', ADMIN);
  await runSync(id);
  return runOf(id);
}

const driver = DRIVERS.MONGODB;
const originalSync = driver.sync;

beforeEach(() => {
  index.mockReset().mockResolvedValue('INDEXED');
  ensure.mockReset().mockResolvedValue(true);
  entryOf.mockReset().mockResolvedValue({ id: 'staging', name: 'Duncit database', config: { uri: process.env.MONGO_URI, database: DATABASE } });
});
afterEach(async () => {
  await source().dropDatabase();
  driver.sync = originalSync;
  jest.restoreAllMocks();
});

describe('running a sync', () => {
  it('indexes every readable collection of a real database and never a protected one', async () => {
    await source().collection('pods').insertMany([{ title: 'Walk', seats: 5 }]);
    await source().collection('payments').insertOne({ amount: 5 });
    await source().collection('intel_messages').insertOne({ text: 'private' });
    const c = await connector();
    const run = await sync(c as never);
    expect(run).toMatchObject({ status: 'SUCCESS', percent: 100, stage: 'DONE', item: '' });
    expect(index.mock.calls.map(([doc]) => doc.external_id)).toEqual(['collection:pods']);
    expect(index.mock.calls[0][0].text).toContain('- title: string');
    expect(run?.log[0]).toContain('1 collection(s) readable');
    expect(await connectorOf(c._id)).toMatchObject({ status: 'OK', last_error: '', lock_until: null, last_full_at: expect.any(Date) });
  });

  it('reads only new collections and ones whose size changed between full syncs', async () => {
    await source().collection('clubs').insertOne({ name: 'Walkers' });
    await source().collection('pods').insertOne({ title: 'Walk' });
    const c = await connector();
    await sync(c as never);
    index.mockClear();
    await source().collection('pods').insertOne({ title: 'Run' });
    await source().collection('fresh').insertOne({ a: 1 });
    const run = await sync(c as never, 'INCREMENTAL');
    expect(index.mock.calls.map(([doc]) => doc.external_id)).toEqual(['collection:fresh', 'collection:pods']);
    expect(run?.stats).toMatchObject({ seen: 3, indexed: 2, unchanged: 1 });
    index.mockClear();
    expect((await sync(c as never, 'INCREMENTAL'))?.stats).toMatchObject({ indexed: 0, unchanged: 3 });
    expect(index).not.toHaveBeenCalled();
  });

  it('tries a collection again after it failed to index', async () => {
    await source().collection('pods').insertOne({ title: 'Walk' });
    const c = await connector();
    index.mockResolvedValue('FAILED');
    expect(await sync(c as never)).toMatchObject({ status: 'PARTIAL', percent: 100 });
    index.mockReset().mockResolvedValue('INDEXED');
    await sync(c as never, 'INCREMENTAL');
    expect(index.mock.calls.map(([doc]) => doc.external_id)).toContain('collection:pods');
  });

  it('writes how far it is, and keeps its lease, while it runs', async () => {
    const c = await connector();
    const seen: unknown[] = [];
    driver.sync = async (context) => {
      context.progress.set(0.5, 'pods');
      context.unchanged();
      await new Promise((done) => setTimeout(done, 100));
      seen.push(await IntelSyncRunModel.findOne({ connector_id: String(c._id) }).lean(), await connectorOf(c._id));
    };
    const run = await sync(c as never);
    expect(seen[0]).toMatchObject({ status: 'RUNNING', percent: 48, stage: 'READING', item: 'pods', heartbeat_at: expect.any(Date) });
    expect(seen[1]).toMatchObject({ status: 'SYNCING', lock_until: expect.any(Date) });
    expect(run).toMatchObject({ status: 'SUCCESS', percent: 100, item: '', stats: { unchanged: 1 } });
  });

  it('ends as FAILED with the reason, keeps the percentage it reached and frees the connector', async () => {
    const c = await connector();
    driver.sync = () => Promise.reject(new Error('auth failed'));
    expect(await sync(c as never)).toMatchObject({ status: 'FAILED', error: 'auth failed', percent: 0, stage: 'DONE' });
    expect(await connectorOf(c._id)).toMatchObject({ status: 'ERROR', last_error: 'auth failed', lock_until: null });
    driver.sync = () => Promise.reject('no reason given');
    expect(await sync(c as never)).toMatchObject({ status: 'FAILED', error: 'no reason given' });
  });

  it('fails when the index is down or the credentials are gone', async () => {
    const c = await connector();
    ensure.mockResolvedValue(false);
    expect(await sync(c as never)).toMatchObject({ status: 'FAILED', error: expect.stringContaining('Qdrant') });
    entryOf.mockResolvedValue(null);
    expect(await sync(c as never)).toMatchObject({ status: 'FAILED', error: expect.stringContaining('credentials') });
  });

  it('stops at the per-run limit and at a pause, without counting it as a full read', async () => {
    const c = await connector();
    driver.sync = async (context) => {
      await inSequenceWhile(Array.from({ length: 60 }, (_, i) => `d${i}`), (id) => context.emit({ external_id: id, title: 't', text: 'x' }));
    };
    const settings = await intelSettingsService.get();
    jest.spyOn(intelSettingsService, 'get').mockResolvedValue({ ...settings, sync: { ...settings.sync, max_items_per_run: 50 } });
    expect(await sync(c as never)).toMatchObject({ status: 'PARTIAL', percent: 100, stats: { seen: 50 } });
    expect((await connectorOf(c._id))?.last_full_at).toBeNull();
    driver.sync = async (context) => {
      await IntelConnectorModel.updateOne({ _id: c._id }, { $set: { sync_paused: true } });
      expect(await context.emit({ external_id: 'd', title: 't', text: 'x' })).toBe(false);
    };
    expect(await sync(c as never)).toMatchObject({ status: 'PARTIAL', stats: { seen: 0 } });
    expect(await sync(c as never)).toMatchObject({ status: 'SKIPPED', error: expect.stringContaining('paused') });
  });

  it('counts what was indexed, unchanged, failed and removed', async () => {
    const c = await connector();
    index.mockResolvedValueOnce('INDEXED').mockResolvedValueOnce('UNCHANGED').mockResolvedValueOnce('FAILED');
    driver.sync = async (context) => {
      await inSequenceWhile(['a', 'b', 'c'], (id) => context.emit({ external_id: id, title: id, text: id }));
      await context.remove('old');
      context.log('read three');
    };
    const run = await sync(c as never);
    expect(run).toMatchObject({ status: 'PARTIAL', stats: { seen: 3, indexed: 1, unchanged: 1, failed: 1, deleted: 1 } });
    expect(run?.log[0]).toContain('read three');
  });

  it('says what is missing instead of succeeding with nothing, for every kind that needs choosing', async () => {
    const c = await connector({ config: { collection_mode: 'CUSTOM', collections: [] } });
    expect(await sync(c as never)).toMatchObject({ status: 'SKIPPED', error: expect.stringContaining('No collection is allowed'), percent: 0 });
    expect(await connectorOf(c._id)).toMatchObject({ status: 'IDLE', lock_until: null, last_sync_at: expect.any(Date), last_success_at: null });
    const slack = await connector({ kind: 'SLACK', environment: 'BOTH', config: { channels: [] } });
    expect(await sync(slack as never)).toMatchObject({ status: 'SKIPPED', error: expect.stringContaining('No channel is chosen') });
  });

  it('never runs twice at once, and ignores a run that already ran or does not exist', async () => {
    const c = await connector({ lock_until: new Date(Date.now() + 60_000) });
    expect(await sync(c as never)).toMatchObject({ status: 'SKIPPED', error: 'Another sync of this connector is still running.' });
    await expect(runSync(String(new Types.ObjectId()))).resolves.toBeUndefined();
    const done = await IntelSyncRunModel.create({ connector_id: String(c._id), kind: 'MONGODB', mode: 'FULL', trigger: 'MANUAL', status: 'SUCCESS' });
    await runSync(String(done._id));
    expect((await runOf(String(done._id)))?.started_at).toBeNull();
  });
});

describe('asking for a sync', () => {
  it('answers the run already under way on a second click, but queues one when the settings changed', async () => {
    const c = await connector({ sync_paused: true });
    const first = await IntelSyncRunModel.create({ connector_id: String(c._id), kind: 'MONGODB', mode: 'FULL', trigger: 'MANUAL', status: 'RUNNING' });
    expect(await intelConnectorService.syncNow(actor, String(c._id), false)).toBe(String(first._id));
    expect(await scheduleSync(c as never, 'INCREMENTAL', 'SCHEDULE')).toBe(String(first._id));
    expect(await scheduleSync(c as never, 'FULL', 'UPDATE')).not.toBe(String(first._id));
    expect(await activeRunId(String(new Types.ObjectId()))).toBeNull();
  });

  it('refuses a connector that is switched off', async () => {
    const c = await connector({ enabled: false });
    await expect(intelConnectorService.syncNow(actor, String(c._id), true)).rejects.toThrow('Enable the connector');
  });
});

describe('a sync whose server went away', () => {
  const old = new Date(Date.now() - 20 * 60_000);
  const start = (c: { _id: unknown }, over: Record<string, unknown>) => IntelSyncRunModel.create({ connector_id: String(c._id), kind: 'MONGODB', mode: 'FULL', trigger: 'SCHEDULE', status: 'RUNNING', started_at: old, ...over });

  it('is ended and its connector freed, while a sync that still beats is left alone', async () => {
    const dead = await connector({ status: 'SYNCING', lock_until: new Date(Date.now() + 3_600_000) });
    const alive = await connector({ status: 'SYNCING', lock_until: new Date(Date.now() + 60_000) });
    const legacy = await connector({ status: 'SYNCING' });
    const runs = [await start(dead, { heartbeat_at: old }), await start(alive, { heartbeat_at: new Date() }), await start(legacy, { heartbeat_at: null })];
    expect((await recoverInterrupted()).sort()).toEqual([String(dead._id), String(legacy._id)].sort());
    expect(await runOf(String(runs[0]._id))).toMatchObject({ status: 'FAILED', error: expect.stringContaining('server restarted'), stage: 'DONE' });
    expect(await runOf(String(runs[1]._id))).toMatchObject({ status: 'RUNNING' });
    expect(await connectorOf(dead._id)).toMatchObject({ status: 'IDLE', lock_until: null });
    expect(await connectorOf(alive._id)).toMatchObject({ status: 'SYNCING' });
    expect(await recoverInterrupted()).toEqual([]);
  });

  it('is started again by the schedule at once, and a queued one lost with its process too', async () => {
    const c = await connector({ status: 'SYNCING', last_sync_at: new Date(), last_success_at: new Date(), last_full_at: new Date(), lock_until: new Date(Date.now() + 3_600_000) });
    await start(c, { heartbeat_at: old });
    const lost = await IntelSyncRunModel.create({ connector_id: String(c._id), kind: 'MONGODB', mode: 'FULL', trigger: 'MANUAL', status: 'QUEUED', created_at: new Date(Date.now() - 3 * 3_600_000) });
    driver.sync = () => Promise.resolve();
    expect(await reconcile()).toBe(1);
    expect(await runOf(String(lost._id))).toMatchObject({ status: 'FAILED' });
    expect(await IntelSyncRunModel.countDocuments({ connector_id: String(c._id), trigger: 'SCHEDULE', mode: 'INCREMENTAL' })).toBe(1);
  });
});

describe('the schedule', () => {
  it('syncs what is due, fully once a day, and leaves what is paused, off or fresh', async () => {
    const hour = 3_600_000;
    const ago = (ms: number) => new Date(Date.now() - ms);
    driver.sync = () => Promise.resolve();
    const due = await connector({ last_sync_at: ago(2 * hour), last_success_at: ago(2 * hour), last_full_at: ago(2 * hour) });
    const daily = await connector({ last_sync_at: ago(2 * hour), last_success_at: ago(2 * hour), last_full_at: ago(30 * hour) });
    await connector({ last_sync_at: new Date() });
    await connector({ sync_paused: true });
    await connector({ enabled: false });
    expect(await reconcile()).toBe(2);
    const modes = await IntelSyncRunModel.find({}).lean();
    expect(Object.fromEntries(modes.map((r) => [r.connector_id, r.mode]))).toEqual({ [String(due._id)]: 'INCREMENTAL', [String(daily._id)]: 'FULL' });
  });

  it('syncs nothing while it is paused or off in Settings', async () => {
    await connector();
    const settings = await intelSettingsService.get();
    const get = jest.spyOn(intelSettingsService, 'get');
    get.mockResolvedValue({ ...settings, sync: { ...settings.sync, paused: true } });
    expect(await reconcile()).toBe(0);
    get.mockResolvedValue({ ...settings, general: { ...settings.general, auto_sync: false } });
    expect(await reconcile()).toBe(0);
    expect(await IntelSyncRunModel.countDocuments({})).toBe(0);
  });
});

describe('what a person sees', () => {
  const run = (c: { _id: unknown; kind: string }, over: Record<string, unknown> = {}) => IntelSyncRunModel.create({ connector_id: String(c._id), kind: c.kind, mode: 'FULL', trigger: 'MANUAL', status: 'RUNNING', percent: 42, stage: 'READING', item: '#founders', ...over });

  it('shows an admin every running and waiting sync with what is being read', async () => {
    const c = await connector();
    await run(c);
    await run(c, { status: 'QUEUED', percent: 0, stage: 'STARTING', item: '' });
    await run(c, { status: 'SUCCESS', percent: 100 });
    const seen = await intelSyncProgress(null, {}, ctx('INTEL_MANAGER'));
    expect(seen.map((r) => [r.status, r.percent, r.item])).toEqual([['RUNNING', 42, '#founders'], ['QUEUED', 0, '']]);
    expect(seen[0]).toMatchObject({ connector_id: String(c._id), kind: 'MONGODB', stage: 'READING', stats: { seen: 0 } });
  });

  it('shows an employee only the environments and sources they may use, and never what is being read', async () => {
    const staging = await connector();
    const production = await connector({ environment: 'PRODUCTION' });
    const slack = await connector({ kind: 'SLACK', environment: 'BOTH' });
    await Promise.all([staging, production, slack].map((c) => run(c as never)));
    const seen = await intelSyncProgress(null, {}, ctx('INTEL_USER'));
    expect(seen.map((r) => r.connector_id).sort()).toEqual([String(staging._id), String(slack._id)].sort());
    expect(seen.map((r) => r.item)).toEqual(['', '']);
    const settings = await intelSettingsService.get();
    jest.spyOn(intelSettingsService, 'get').mockResolvedValue({ ...settings, access: { ...settings.access, employee: { ...settings.access.employee, sources: ['SLACK'] } } });
    expect((await intelSyncProgress(null, {}, ctx('INTEL_USER'))).map((r) => r.kind)).toEqual(['SLACK']);
  });

  it('is refused without an Intel role, and skips a run whose connector is gone', async () => {
    expect(() => intelSyncProgress(null, {}, ctx('FINANCE_MANAGER'))).toThrow(/do not have access/);
    await run({ _id: new Types.ObjectId(), kind: 'MONGODB' });
    await run({ _id: 'not-an-id', kind: 'MONGODB' });
    expect(await intelSyncProgress(null, {}, ctx('INTEL_MANAGER'))).toEqual([]);
  });

  it('gives a run from before progress was kept the percentage it must have had', async () => {
    await IntelSyncRunModel.collection.insertMany([
      { connector_id: 'x', kind: 'SLACK', mode: 'FULL', trigger: 'MANUAL', status: 'SUCCESS', created_at: new Date(2) },
      { connector_id: 'x', kind: 'SLACK', mode: 'FULL', trigger: 'MANUAL', status: 'PARTIAL', created_at: new Date(1) },
      { connector_id: 'x', kind: 'SLACK', mode: 'FULL', trigger: 'MANUAL', status: 'FAILED', created_at: new Date(0) },
    ] as never);
    expect((await intelSyncRuns(null, { connector_id: 'x' }, ctx('INTEL_MANAGER'))).map((r: { percent: number }) => r.percent)).toEqual([100, 100, 0]);
  });

  it('says on each connector when it syncs next, whether it is set up and which rule its collections follow', async () => {
    await connector({ name: 'Automatic', config: { collections: [] }, last_sync_at: new Date() });
    await connector({ name: 'Waiting', config: { collection_mode: 'CUSTOM', collections: [] }, enabled: false });
    await connector({ name: 'Slack', kind: 'SLACK', environment: 'BOTH', config: { channels: [{ id: 'C1234567', name: 'ops' }] } });
    const rows = await intelConnectorService.list();
    const of = (name: string) => rows.find((r) => r.name === name);
    expect(of('Automatic')).toMatchObject({ schedule: 'ON', setup_needed: '', next_sync_at: expect.any(Date) });
    expect(JSON.parse(of('Automatic')?.config ?? '{}')).toMatchObject({ collection_mode: 'AUTO' });
    expect(of('Waiting')).toMatchObject({ schedule: 'DISABLED', next_sync_at: null, setup_needed: expect.stringContaining('No collection is allowed') });
    expect(JSON.parse(of('Slack')?.config ?? '{}')).not.toHaveProperty('collection_mode');
    expect(await intelConnectorService.get(String(of('Automatic')?.id))).toMatchObject({ schedule: 'ON' });
  });

  it('never offers a protected collection to choose', async () => {
    await source().collection('pods').insertOne({ a: 1 });
    await source().collection('wallets').insertOne({ a: 1 });
    const names = await intelConnectorService.collections('MONGODB', 'staging', '');
    expect(names).toContain('pods');
    expect(names).not.toContain('wallets');
  });
});

describe('saving a connector', () => {
  const input = (c: { name: string }, over: Record<string, unknown> = {}) => ({ name: c.name, environment: 'STAGING', env_entry_id: 'staging', enabled: true, config: { collection_mode: 'AUTO', collections: [], excluded_collections: [], access_mode: 'READ_ONLY' }, ...over });
  const saved = { ...process.env };
  beforeEach(() => {
    process.env.MONGO_DB_NAME = DATABASE;
  });
  afterEach(() => {
    if (saved.MONGO_DB_NAME === undefined) delete process.env.MONGO_DB_NAME;
    else process.env.MONGO_DB_NAME = saved.MONGO_DB_NAME;
  });

  it('syncs by itself when what may be read changed, and not for a new name', async () => {
    driver.sync = () => Promise.resolve();
    const c = await connector({ config: { database: '', collection_mode: 'AUTO', collections: [], excluded_collections: [], access_mode: 'READ_ONLY' } });
    const runs = () => IntelSyncRunModel.countDocuments({ connector_id: String(c._id), trigger: 'UPDATE', mode: 'FULL' });
    await intelConnectorService.update(actor, String(c._id), input(c));
    const first = await runs();
    await intelConnectorService.update(actor, String(c._id), input({ name: 'Renamed' }));
    expect(await runs()).toBe(first);
    await intelConnectorService.update(actor, String(c._id), input(c, { config: { collection_mode: 'AUTO', excluded_collections: ['users'], access_mode: 'READ_ONLY' } }));
    expect(await runs()).toBe(first + 1);
    await intelConnectorService.update(actor, String(c._id), input(c, { enabled: false, config: { collection_mode: 'AUTO', access_mode: 'READ_ONLY' } }));
    expect(await runs()).toBe(first + 1);
  });
});
