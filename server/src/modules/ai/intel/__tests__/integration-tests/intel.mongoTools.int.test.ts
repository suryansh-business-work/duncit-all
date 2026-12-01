/**
 * The assistant's database tools on a real database: what it is told exists,
 * what it can count and read, and that nothing protected comes back, however
 * the question is put.
 */
jest.mock('../../connectors/intel.connectorEntry', () => ({ ...jest.requireActual('../../connectors/intel.connectorEntry'), connectorEntry: jest.fn() }));

import mongoose, { Types } from 'mongoose';
import { IntelAuditModel } from '../../audit/intelAudit.model';
import { dispatchTool, toolDefinitions } from '../../chat/tools';
import type { TurnContext } from '../../chat/intel.context';
import { connectorEntry } from '../../connectors/intel.connectorEntry';
import type { IIntelConnector } from '../../connectors/intelConnector.model';
import { mongoDriver, previewWrite } from '../../connectors/mongo/mongo.connector';

jest.setTimeout(60_000);

const ID = new Types.ObjectId().toString();
/** A database of its own: the shared one carries every model's indexes. */
const DATABASE = 'intel-tools-test';
const source = () => mongoose.connection.useDb(DATABASE, { useCache: true });
const entry = () => ({ id: 'staging', name: 'Duncit database', config: { uri: String(process.env.MONGO_URI), database: DATABASE } });
const connector = (config: Record<string, unknown>, over: Record<string, unknown> = {}) => ({ _id: ID, kind: 'MONGODB', name: 'Staging database', environment: 'STAGING', env_entry_id: 'staging', config: { access_mode: 'READ_ONLY', ...config }, tools: [], ...over }) as unknown as IIntelConnector;
const turn = (...connectors: IIntelConnector[]) => ({ actor: { user: { id: new Types.ObjectId().toString() }, level: 'ADMIN' }, connectors, sources: ['MONGODB'], policy: { can_request_writes: true } }) as unknown as TurnContext;

const AUTO = { collection_mode: 'AUTO' };

async function call(ctx: TurnContext, name: string, args: Record<string, unknown> = {}) {
  const out = await dispatchTool(ctx, name, JSON.stringify(args));
  // Live data is fenced for the model; the JSON inside is what it reads.
  const body = out.content.slice(out.content.indexOf('{'), out.content.lastIndexOf('}') + 1);
  return { out, data: JSON.parse(body) as Record<string, never> & { error?: string } };
}
const query = (ctx: TurnContext, args: Record<string, unknown>) => call(ctx, 'mongo_query', { connector_id: ID, ...args });

beforeEach(async () => {
  (connectorEntry as unknown as jest.Mock).mockReset().mockResolvedValue(entry());
  const db = source();
  await db.collection('pods').insertMany([{ title: 'Walk', city: 'Lucknow' }, { title: 'Run', city: 'Lucknow' }, { title: 'Chess', city: 'Delhi' }]);
  await db.collection('hosts').insertOne({ name: 'Asha', city: 'Lucknow', bank_account: { account_number: '123456789', ifsc: 'HDFC0001' }, pan_number: 'ABCDE1234F' });
  await db.collection('payments').insertOne({ amount: 500 });
});
afterEach(() => source().dropDatabase());

describe('mongo_collections', () => {
  it('answers how many documents there are, collection by collection, and never names a protected one', async () => {
    const ctx = turn(connector(AUTO));
    const { out, data } = await call(ctx, 'mongo_collections', { connector_id: ID });
    expect(out.call).toMatchObject({ name: 'mongo_collections', status: 'OK', title: 'Staging database · collections (staging)' });
    expect(data).toMatchObject({ environment: 'STAGING', database: DATABASE, total_collections: 3, total_documents: 5, readable_collections: 2, protected_collections: 1, documents_by_collection: { pods: 3, hosts: 1 } });
    expect(out.content).not.toContain('payments');
    expect(await IntelAuditModel.countDocuments({ action: 'mongo.collections' })).toBe(1);
  });

  it('narrows by name, biggest first', async () => {
    const { data } = await call(turn(connector(AUTO)), 'mongo_collections', { connector_id: ID, search: 'POD' });
    expect(Object.keys(data.documents_by_collection as unknown as Record<string, number>)[0]).toBe('pods');
    expect(data.documents_by_collection).not.toHaveProperty('hosts');
  });

  it('says that an admin has to allow collections when none are, instead of "no access"', async () => {
    const { data } = await call(turn(connector({ collection_mode: 'CUSTOM', collections: [] })), 'mongo_collections', { connector_id: ID });
    expect(data.note).toMatch(/Settings › Database Connectors › Edit/);
    expect(data.documents_by_collection).toEqual({});
  });

  it('is refused for a connection outside the conversation, without credentials, or that cannot be reached', async () => {
    expect((await call(turn(connector(AUTO)), 'mongo_collections', { connector_id: 'other' })).out.call.status).toBe('DENIED');
    expect((await call(turn(), 'mongo_collections', { connector_id: ID })).out.call.status).toBe('DENIED');
    expect((await call(turn(connector({ ...AUTO, access_mode: 'WRITE_ONLY' }), connector(AUTO, { _id: 'b' })), 'mongo_collections', { connector_id: ID })).out.call.status).toBe('DENIED');
    (connectorEntry as unknown as jest.Mock).mockResolvedValueOnce(null);
    expect((await call(turn(connector(AUTO)), 'mongo_collections', { connector_id: ID })).data.error).toMatch(/credentials are missing/);
    (connectorEntry as unknown as jest.Mock).mockResolvedValueOnce({ id: 'empty', name: 'No URI', config: {} });
    expect((await call(turn(connector(AUTO)), 'mongo_collections', { connector_id: ID })).out.call.status).toBe('FAILED');
  });

  it('is offered only when a readable database is in the conversation', () => {
    const names = (ctx: TurnContext) => toolDefinitions(ctx).map((d) => d.function.name);
    expect(names(turn(connector(AUTO)))).toContain('mongo_collections');
    expect(names(turn(connector({ ...AUTO, access_mode: 'WRITE_ONLY' })))).not.toContain('mongo_collections');
  });
});

describe('list_connectors', () => {
  it('tells the model how to find the collections, lists the chosen ones, or says what is missing', async () => {
    const rows = async (config: Record<string, unknown>) => ((await call(turn(connector(config)), 'list_connectors')).data.connectors as unknown as Array<Record<string, unknown>>)[0];
    expect((await rows(AUTO)).collections).toMatch(/mongo_collections/);
    expect((await rows({ collection_mode: 'CUSTOM', collections: ['pods'] })).collections).toEqual(['pods']);
    expect(await rows({ collection_mode: 'CUSTOM', collections: [] })).toMatchObject({ collections: [], note: expect.stringContaining('No collection is allowed') });
    const other = await call(turn(connector({}, { kind: 'SLACK' })), 'list_connectors');
    expect((other.data.connectors as unknown as Array<Record<string, unknown>>)[0]).not.toHaveProperty('collections');
  });
});

describe('mongo_query', () => {
  const ctx = () => turn(connector(AUTO));

  it('counts, finds and aggregates any safe collection without one being chosen', async () => {
    expect((await query(ctx(), { collection: 'pods', operation: 'count' })).data).toEqual({ count: 3 });
    expect((await query(ctx(), { collection: 'pods', operation: 'find', filter: { city: 'Delhi' }, projection: { title: 1, _id: 0 }, sort: { title: 1 } })).data).toEqual({ rows: [{ title: 'Chess' }] });
    expect((await query(ctx(), { collection: 'pods', operation: 'aggregate', pipeline: [{ $group: { _id: '$city', n: { $sum: 1 } } }, { $sort: { n: -1 } }] })).data).toEqual({ rows: [{ _id: 'Lucknow', n: 2 }, { _id: 'Delhi', n: 1 }] });
  });

  it('refuses a protected collection and says why', async () => {
    expect((await query(ctx(), { collection: 'payments', operation: 'count' })).data.error).toBe('Collection "payments" cannot be read: payments, wallets and bank data are always protected.');
    expect((await query(ctx(), { collection: 'pods', operation: 'aggregate', pipeline: [{ $lookup: { from: 'payments', pipeline: [], as: 'p' } }] })).data.error).toMatch(/permitted collections/);
    expect((await query(ctx(), { collection: 'pods', operation: 'aggregate', pipeline: [{ $facet: { x: [{ $lookup: { from: 'payments', pipeline: [], as: 'p' } }] } }] })).data.error).toMatch(/permitted collections/);
  });

  it('never gives out a bank account or an identity number, however the question is put', async () => {
    const found = await query(ctx(), { collection: 'hosts', operation: 'find' });
    expect(found.data.rows).toEqual([expect.objectContaining({ name: 'Asha', bank_account: '[redacted]', pan_number: '[redacted]' })]);
    expect(found.out.content).not.toMatch(/ABCDE1234F|123456789|HDFC0001/);
  });

  it.each([
    ['renaming it', { operation: 'aggregate', pipeline: [{ $project: { x: '$pan_number' } }] }],
    ['grouping by it', { operation: 'aggregate', pipeline: [{ $group: { _id: '$bank_account.account_number' } }] }],
    ['listing every field as a value', { operation: 'aggregate', pipeline: [{ $project: { x: { $objectToArray: '$$ROOT' } } }] }],
    ['renaming it inside $facet', { operation: 'aggregate', pipeline: [{ $facet: { a: [{ $project: { x: '$bank_account' } }] } }] }],
    ['projecting it under another name', { operation: 'find', projection: { x: '$pan_number' } }],
    ['sorting by it', { operation: 'find', sort: { pan_number: 1 } }],
    ['guessing it letter by letter', { operation: 'count', filter: { pan_number: { $regex: '^A' } } }],
    ['running code in a projection', { operation: 'find', projection: { x: { $function: { body: 'f', args: [], lang: 'js' } } } }],
  ])('refuses %s', async (_how, attempt) => {
    const { out, data } = await query(ctx(), { collection: 'hosts', ...attempt });
    expect([out.call.status, Boolean(data.error)]).toEqual(['FAILED', true]);
    expect(out.content).not.toMatch(/ABCDE1234F|123456789|HDFC0001/);
  });
});

describe('changes', () => {
  const request = { collection: 'pods', operation: 'updateMany' as const, filter: { city: 'Delhi' }, payload: { $set: { city: 'New Delhi' } } };

  it('can be proposed only on chosen collections, and never by a protected field', async () => {
    const chosen = connector({ collection_mode: 'CUSTOM', collections: ['pods', 'hosts'], access_mode: 'READ_WRITE' });
    expect((await previewWrite(chosen, entry(), request)).matched).toBe(1);
    await expect(previewWrite(connector({ ...AUTO, access_mode: 'READ_WRITE' }), entry(), request)).rejects.toThrow(/allows reading only/);
    await expect(previewWrite(chosen, entry(), { ...request, collection: 'hosts', filter: { pan_number: 'ABCDE1234F' } })).rejects.toThrow(/protected/);
    await expect(previewWrite(connector({ ...AUTO }), entry(), request)).rejects.toThrow(/read-only/);
  });
});

describe('Test connection', () => {
  it('says how many collections Intel may read, and names chosen ones that do not exist', async () => {
    const auto = await mongoDriver.test(connector(AUTO), entry());
    expect(auto).toMatchObject({ ok: true, details: [expect.stringMatching(/^\d+ collection\(s\) found, \d+ readable by Intel$/)] });
    const chosen = await mongoDriver.test(connector({ collection_mode: 'CUSTOM', collections: ['pods', 'ghosts'] }), entry());
    expect(chosen).toMatchObject({ ok: false, details: expect.arrayContaining(['Missing: ghosts']) });
  });
});
