/** The copy kept in step: every change is followed, a break is made good, and nothing runs where it should not. */
import mongoose, { Types } from 'mongoose';
import { logs } from '@observability/log';
import type { Change, ChangeSource } from '@utils/followCollections';
import { isSchedulerLeader } from '@utils/schedulerLeader';
import { useFinancePostgres } from '@test/finance-postgres';
import { applyFinanceChanges, copyWhatIsDue, followFinanceChanges, startFinanceDbCopy } from '../../financeDb.follow';
import { migrateFinanceDb } from '../../financeDb.migrate';
import { COPY_SOURCES } from '../../financeDb.sources';
import { seedCase, seedEvent, seedPayment, wipe } from './financeDb.seed';

jest.mock('@utils/schedulerLeader', () => ({ ...jest.requireActual('@utils/schedulerLeader'), isSchedulerLeader: jest.fn(() => true) }));

const { ask } = useFinancePostgres();
const changed = (coll: string, id: string): Change => ({ _id: 1, operationType: 'update', ns: { coll }, documentKey: { _id: new Types.ObjectId(id) } });
const stateOf = async (collection: string) => (await ask('SELECT needs_copy, records::int, last_change_at IS NOT NULL AS changed FROM finance.copy_state WHERE collection = $1', [collection]))[0];
const count = async (table: string): Promise<number> => (await ask(`SELECT count(*)::int AS n FROM ${table}`))[0].n;
const token = async () => (await ask('SELECT resume_token FROM restricted.copy_stream'))[0]?.resume_token;
/** Says yes this many times. */
const times = (left: number) => () => left-- > 0;

/** A change stream that hands over these batches, then waits. */
function streamOf(...batches: Change[][]): ChangeSource & { closed: boolean } {
  const queue = batches.flatMap((batch) => [...batch, null]);
  return {
    closed: false,
    resumeToken: { _data: 'here' },
    tryNext: async () => {
      if (queue.length === 0) await new Promise((resolve) => setTimeout(resolve, 5));
      return queue.shift() ?? null;
    },
    async close() {
      this.closed = true;
    },
  };
}

beforeAll(async () => {
  await migrateFinanceDb();
}, 30_000);
beforeEach(() => {
  jest.mocked(isSchedulerLeader).mockReturnValue(true);
});
afterEach(async () => {
  await wipe(ask);
  jest.restoreAllMocks();
});

describe('a batch of changes', () => {
  it('copies each record it names, wherever it belongs, and nothing else', async () => {
    const [one] = [await seedPayment(), await seedPayment()];
    const event = await seedEvent(one);
    await applyFinanceChanges([changed('payments', one), changed('payments', one), changed('paymentevents', event), changed('pods', one)]);
    expect(await ask('SELECT id FROM finance.payment')).toEqual([{ id: one }]);
    expect(await ask('SELECT id FROM finance.payment_event')).toEqual([{ id: event }]);
    expect(await stateOf('payments')).toEqual({ needs_copy: true, records: 0, changed: true });
  });

  it('has the collection copied whole when it was dropped, and takes out a record that is gone', async () => {
    const id = await seedPayment();
    await seedCase(id);
    await copyWhatIsDue(() => true);
    expect(await stateOf('payments')).toMatchObject({ needs_copy: false, records: 1 });
    await mongoose.connection.collection('failedpaymentcases').deleteMany({});
    await applyFinanceChanges([{ _id: 1, operationType: 'drop', ns: { coll: 'failedpaymentcases' } }]);
    expect(await stateOf('failedpaymentcases')).toMatchObject({ needs_copy: true });
    expect(await stateOf('payments')).toMatchObject({ needs_copy: false });
    await applyFinanceChanges([changed('payments', String(new Types.ObjectId()))]);
    expect(await count('finance.payment')).toBe(1);
    await mongoose.connection.collection('payments').deleteMany({});
    await applyFinanceChanges([changed('payments', id)]);
    expect(await count('finance.payment')).toBe(0);
    await copyWhatIsDue(() => true);
    expect(await count('finance.failed_payment_case')).toBe(0);
  });

  it('checks everything again when the whole database was dropped', async () => {
    await seedPayment();
    await copyWhatIsDue(() => true);
    await mongoose.connection.collection('payments').deleteMany({});
    await applyFinanceChanges([{ _id: 1, operationType: 'dropDatabase' }]);
    expect(await ask('SELECT DISTINCT needs_copy FROM finance.copy_state')).toEqual([{ needs_copy: true }]);
    await copyWhatIsDue(() => true);
    expect(await count('finance.payment')).toBe(0);
  });
});

describe('a full copy', () => {
  it('is made once, then again after a day, and not by a process that lost the lead', async () => {
    await seedPayment();
    await copyWhatIsDue(() => false);
    expect(await count('finance.payment')).toBe(0);
    await copyWhatIsDue(() => true);
    await seedPayment();
    await copyWhatIsDue(() => true);
    expect(await count('finance.payment')).toBe(1);
    await ask(`UPDATE finance.copy_state SET last_full_copy_at = now() - interval '25 hours'`);
    await copyWhatIsDue(() => true);
    expect(await count('finance.payment')).toBe(2);
  });
});

describe('following', () => {
  it('saves its place only after a batch is written, and carries on from there', async () => {
    const id = await seedPayment();
    const stream = streamOf([changed('payments', id)]);
    const onFollowing = jest.fn();
    await followFinanceChanges(times(3), onFollowing, async () => ({ stream, resumed: true }));
    expect(await count('finance.payment')).toBe(1);
    expect(await token()).toEqual({ _data: 'here' });
    expect(onFollowing).toHaveBeenCalled();
    expect(stream.closed).toBe(true);
    const watch = jest.spyOn(mongoose.connection.db as NonNullable<typeof mongoose.connection.db>, 'watch').mockReturnValue(streamOf() as never);
    await followFinanceChanges(times(2));
    expect(watch).toHaveBeenCalledWith([{ $match: { $or: [{ 'ns.coll': { $in: expect.arrayContaining(['payments', 'paymentreleases']) } }, expect.anything()] } }, expect.anything()], expect.objectContaining({ resumeAfter: { _data: 'here' } }));
    expect(await stateOf('paymentreleases')).toBeUndefined();
  });

  it('asks for a full copy when it can only start from now', async () => {
    await copyWhatIsDue(() => true);
    expect(await stateOf('payments')).toMatchObject({ needs_copy: false });
    await followFinanceChanges(times(2), undefined, async () => ({ stream: streamOf(), resumed: false }));
    expect(await stateOf('payments')).toMatchObject({ needs_copy: true });
  });

  it('forgets its place when MongoDB no longer has the history', async () => {
    jest.spyOn(logs.server, 'warn').mockImplementation(() => undefined);
    await followFinanceChanges(times(2), undefined, async () => ({ stream: streamOf(), resumed: true }));
    expect(await token()).toEqual({ _data: 'here' });
    await followFinanceChanges(times(1), undefined, async () => Promise.reject(Object.assign(new Error('gone'), { code: 286 })));
    expect(await token()).toBeNull();
  });
});

describe('starting', () => {
  const real = process.env.NODE_ENV;
  afterEach(() => {
    process.env.NODE_ENV = real;
  });

  it('does nothing in a test, or without a PostgreSQL', () => {
    startFinanceDbCopy([])();
    process.env.NODE_ENV = 'production';
    const { POSTGRES_URL } = process.env;
    delete process.env.POSTGRES_URL;
    startFinanceDbCopy([])();
    process.env.POSTGRES_URL = POSTGRES_URL;
    expect(isSchedulerLeader).not.toHaveBeenCalled();
  });

  it('makes the tables, follows, and copies what is there', async () => {
    const id = await seedPayment();
    jest.spyOn(mongoose.connection.db as NonNullable<typeof mongoose.connection.db>, 'watch').mockImplementation(() => streamOf() as never);
    process.env.NODE_ENV = 'production';
    const stop = startFinanceDbCopy([]);
    for (let tries = 0; tries < 100 && (await count('finance.migration_check')) === 0; tries += 1) await new Promise((resolve) => setTimeout(resolve, 100));
    expect(await ask('SELECT id FROM finance.payment')).toEqual([{ id }]);
    expect(await ask('SELECT name FROM finance.migration_check WHERE NOT ok')).toEqual([]);
    stop();
    // Let the follower and the ten-second wait of the copy notice it was stopped.
    await new Promise((resolve) => setTimeout(resolve, 600));
  }, 30_000);
});
