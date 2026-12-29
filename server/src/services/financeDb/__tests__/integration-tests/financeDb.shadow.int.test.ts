/** The answers of PostgreSQL next to the ones that were sent: kept, never in the way. */
import mongoose, { Types } from 'mongoose';
import { useFinancePostgres } from '@test/finance-postgres';
import { logs } from '@observability/log';
import * as client from '../../financeDb.client';
import { migrateFinanceDb } from '../../financeDb.migrate';
import { compareAnswer, differencesOf, sweepWhatIsDue, withShadowReads, type ShadowRead } from '../../financeDb.shadow';
import { wipe } from './financeDb.seed';

const { ask } = useFinancePostgres();
const COINS = 'shadowtestcoins';
const user = String(new Types.ObjectId());
const inMongo = (coins: number, userId = user) =>
  mongoose.connection.collection(COINS).updateOne({ user_id: new Types.ObjectId(userId) }, { $set: { coins } }, { upsert: true });
const inPostgres = (coins: number, userId = user) =>
  ask(
    `INSERT INTO finance.account_balance (id, account_id, currency, balance_minor) VALUES ($3, $1, 'COIN', $2)
     ON CONFLICT (account_id) DO UPDATE SET balance_minor = EXCLUDED.balance_minor`,
    [`USER:${userId}:COINS:COIN`, coins, userId]
  );
const myCoins: ShadowRead = {
  query: 'myCoins',
  askedBy: [COINS, 'user_id'],
  ask: async (userId) => (await mongoose.connection.collection(COINS).findOne({ user_id: new Types.ObjectId(userId) }))?.coins,
  facts: (coins: number) => [{ id: 'coins', balance: coins }],
  sql: `SELECT 'coins' AS id, balance_minor AS balance FROM finance.account_balance WHERE account_id = 'USER:' || $1 || ':COINS:COIN'`,
};
const everyone: ShadowRead = {
  query: 'everyone',
  ask: async () => [],
  facts: () => [],
  sql: `SELECT account_id AS id FROM finance.account_balance`,
};
const kept = (query = 'myCoins') => ask('SELECT compared, differed, last_differed_at, last_sweep_at FROM finance.shadow_read WHERE query = $1', [query]).then(([row]) => row);
const differences = () => ask('SELECT query, user_id, fields FROM finance.shadow_difference ORDER BY id');
const until = async (done: () => Promise<boolean> | boolean) => {
  for (let tries = 0; tries < 100 && !(await done()); tries += 1) await new Promise((resolve) => setTimeout(resolve, 20));
};
let warn: jest.SpyInstance;

beforeAll(() => migrateFinanceDb(), 30_000);
beforeEach(() => {
  warn = jest.spyOn(logs.server, 'warn').mockImplementation(() => undefined);
});
afterEach(async () => {
  jest.restoreAllMocks();
  await mongoose.connection.collection(COINS).deleteMany({});
  await wipe(ask);
});

describe('what differs', () => {
  it('is a missing record, an extra one, and each field with another value', () => {
    const at = '2026-12-01T10:00:00.000Z';
    expect(differencesOf([{ id: 'a', paid: 1, at }], [{ id: 'a', paid: 1, at: new Date(at), more: 'is not asked about' }])).toEqual([]);
    expect(differencesOf([{ id: 'a', paid: 1, at }, { id: 'b' }], [{ id: 'a', paid: 2, at: null }, { id: 'c' }])).toEqual(['a.paid', 'a.at', 'b is missing', 'c is extra']);
    expect(differencesOf([{ id: 'a', note: null }], [{ id: 'a' }])).toEqual([]);
  });
});

describe('comparing one answer', () => {
  it('counts the same answer as compared', async () => {
    await inMongo(5);
    await inPostgres(5);
    expect(await compareAnswer(myCoins, user)).toEqual([]);
    expect(await compareAnswer(myCoins, user, { answer: 5 })).toEqual([]);
    expect(await kept()).toMatchObject({ compared: '2', differed: '0', last_differed_at: null });
    expect(await differences()).toEqual([]);
  });

  it('asks both again before it calls a late copy a difference', async () => {
    await inMongo(7);
    await inPostgres(5);
    const later = compareAnswer(myCoins, user, { answer: 7 }, 300);
    await inPostgres(7);
    expect(await later).toEqual([]);
    expect(await kept()).toMatchObject({ compared: '1', differed: '0' });
  });

  it('keeps which field differs, never the amounts', async () => {
    await inMongo(700);
    await inPostgres(500);
    expect(await compareAnswer(myCoins, user, undefined, 0)).toEqual(['coins.balance']);
    await inPostgres(700);
    await compareAnswer(myCoins, user);
    expect(await kept()).toMatchObject({ compared: '2', differed: '1', last_differed_at: expect.any(Date) });
    expect(await differences()).toEqual([{ query: 'myCoins', user_id: user, fields: 'coins.balance' }]);
    expect(warn).toHaveBeenCalledWith('financeDb', 'shadowRead', expect.objectContaining({ query: 'myCoins', fields: 'coins.balance' }));
  });
});

describe('the resolvers', () => {
  const answer = jest.fn();
  const resolvers = { Query: { myCoins: answer, everyone: answer, other: answer }, Mutation: { spend: jest.fn() } };
  const asked = () => withShadowReads(resolvers, [myCoins, everyone, { ...myCoins, query: 'notHere' }]);
  const call = (ctx: object) => (asked().Query.myCoins as (...args: unknown[]) => Promise<unknown>)('parent', { a: 1 }, ctx, 'info');
  beforeEach(() => answer.mockReset().mockResolvedValue(5));

  it('stay as they are, except the questions about the person who asks', () => {
    expect(asked()).toEqual({ Query: { myCoins: expect.any(Function), everyone: answer, other: answer }, Mutation: resolvers.Mutation });
    expect(asked().Query.myCoins).not.toBe(answer);
    expect(resolvers.Query.myCoins).toBe(answer);
  });

  it('send the answer of MongoDB and compare it afterwards', async () => {
    await inPostgres(5);
    expect(await call({ user: { id: user } })).toBe(5);
    expect(answer).toHaveBeenCalledWith('parent', { a: 1 }, { user: { id: user } }, 'info');
    await until(async () => !!(await kept()));
    expect(await kept()).toMatchObject({ compared: '1', differed: '0' });
  });

  it('do not notice when PostgreSQL cannot be asked', async () => {
    jest.spyOn(client, 'financeDb').mockImplementation(() => {
      throw new Error('PostgreSQL is away');
    });
    expect(await call({ user: { id: user } })).toBe(5);
    await until(() => warn.mock.calls.length > 0);
    expect(warn).toHaveBeenCalledWith('financeDb', 'shadowRead', { query: 'myCoins', error: expect.objectContaining({ message: 'PostgreSQL is away' }) });
  });

  it('refuse as before, and compare nothing for nobody or without a PostgreSQL', async () => {
    const query = jest.spyOn(client, 'financeDb');
    answer.mockRejectedValueOnce(new Error('Please sign in'));
    await expect(call({ user: null })).rejects.toThrow('Please sign in');
    expect(await call({})).toBe(5);
    jest.spyOn(client, 'financeDbConfigured').mockReturnValue(false);
    expect(await call({ user: { id: user } })).toBe(5);
    expect(query).not.toHaveBeenCalled();
  });

  it('compare a sample of a burst, and carry on after it', async () => {
    await inPostgres(5);
    await Promise.all(Array.from({ length: 60 }, () => call({ user: { id: user } })));
    await until(async () => (await kept())?.compared === '20');
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(await kept()).toMatchObject({ compared: '20', differed: '0' });
    await call({ user: { id: user } });
    await until(async () => (await kept())?.compared === '21');
    expect(await kept()).toMatchObject({ compared: '21' });
  });
});

describe('the daily sweep', () => {
  it('asks for everybody once a day', async () => {
    const other = String(new Types.ObjectId());
    await Promise.all([inMongo(1), inPostgres(1), inMongo(2, other), inPostgres(2, other)]);
    await mongoose.connection.collection(COINS).insertMany([{ user_id: null }, { user_id: '' }]);
    await sweepWhatIsDue([myCoins], () => true);
    expect(await kept()).toMatchObject({ compared: '2', differed: '0', last_sweep_at: expect.any(Date) });
    await sweepWhatIsDue([myCoins], () => true);
    expect(await kept()).toMatchObject({ compared: '2' });
    await ask(`UPDATE finance.shadow_read SET last_sweep_at = now() - interval '25 hours'`);
    await sweepWhatIsDue([myCoins], () => true);
    expect(await kept()).toMatchObject({ compared: '4' });
  });

  it('asks a question about everyone just once, and says whose answer it is not', async () => {
    await inPostgres(1);
    await sweepWhatIsDue([everyone], () => true, 0);
    expect(await kept('everyone')).toMatchObject({ compared: '1', differed: '1' });
    expect(await differences()).toEqual([{ query: 'everyone', user_id: null, fields: `USER:${user}:COINS:COIN is extra` }]);
  });

  it('marks a question nobody can ask yet as done', async () => {
    await sweepWhatIsDue([myCoins], () => true);
    expect(await kept()).toMatchObject({ compared: '0', last_sweep_at: expect.any(Date) });
  });

  it('stops when this server is no longer the leader, and starts over later', async () => {
    await inMongo(1);
    await sweepWhatIsDue([myCoins], () => false);
    expect(await kept()).toBeUndefined();
  });

  it('says when one record cannot be read, and still asks for everybody else', async () => {
    const error = jest.spyOn(logs.server, 'error').mockImplementation(() => undefined);
    const other = String(new Types.ObjectId());
    await Promise.all([inMongo(1), inPostgres(1), inMongo(2, other), inPostgres(2, other)]);
    const broken = { ...myCoins, ask: async (userId: string) => (userId === other ? Promise.reject(new Error('no date')) : 1) };
    await sweepWhatIsDue([broken], () => true, 0);
    expect(await kept()).toMatchObject({ compared: '2', differed: '1', last_sweep_at: expect.any(Date) });
    expect(await differences()).toEqual([{ query: 'myCoins', user_id: other, fields: 'could not be compared' }]);
    expect(error).toHaveBeenCalledWith('financeDb', 'shadowRead', expect.objectContaining({ query: 'myCoins', error: expect.objectContaining({ message: 'no date' }) }));
  });

  it('fails when PostgreSQL is away, so that it is made again', async () => {
    jest.spyOn(logs.server, 'error').mockImplementation(() => undefined);
    await inMongo(1);
    const { financeDb } = client;
    let asked = 0;
    jest.spyOn(client, 'financeDb').mockImplementation(() => {
      asked += 1;
      if (asked > 1) throw new Error('PostgreSQL is away');
      return financeDb();
    });
    await expect(sweepWhatIsDue([myCoins], () => true, 0)).rejects.toThrow('PostgreSQL is away');
    jest.restoreAllMocks();
    expect(await kept()).toBeUndefined();
  });

  it('moves on when everyone gets a different answer', async () => {
    await mongoose.connection.collection(COINS).insertMany(Array.from({ length: 25 }, () => ({ user_id: new Types.ObjectId(), coins: 1 })));
    await sweepWhatIsDue([myCoins], () => true, 0);
    expect(await kept()).toMatchObject({ compared: '20', differed: '20', last_sweep_at: expect.any(Date) });
  });
});
