/** A movement of money written in MongoDB and PostgreSQL in one go, and what happens when one of them does not follow. */
import mongoose, { Types, type ClientSession } from 'mongoose';
import { useFinancePostgres } from '@test/finance-postgres';
import { useReplicaSet } from '@test/replica-set';
import { logs } from '@observability/log';
import { closeFinanceDb, paymentsDb } from '@services/financeDb/financeDb.client';
import { copyCollection } from '@services/financeDb/financeDb.copy';
import { migrateFinanceDb } from '@services/financeDb/financeDb.migrate';
import { COPY_SOURCES } from '@services/financeDb/financeDb.sources';
import { TOGETHER, allCounted, askTheSwitchAgain } from '@services/financeDb/financeDb.together';
import { withTransaction } from '@utils/mongoTransaction';
import { WalletModel, WalletTransactionModel } from '@modules/finance/wallet/wallet.model';
import { creditCoins, creditWallet, debitCoins, debitCoinsUpTo, debitWallet, issueGiftCard, redeemGiftCard } from '../../moneyLedger';

useReplicaSet();
const { ask } = useFinancePostgres();

let userId: Types.ObjectId;
let quiet: jest.SpyInstance;
const paid = { source: 'POD_COMPLETION', reason: 'Dog walk' } as const;
const taken = { source: 'WITHDRAWAL', reason: 'Withdrawal requested' } as const;
const given = { source: 'ADMIN_GRANT', reason: 'Goodwill' } as const;
type Work = (session: ClientSession | undefined) => Promise<unknown>;
const together = (on: boolean) => ask("UPDATE finance.write_switch SET together = $1 WHERE flow = 'balances'", [on]).then(askTheSwitchAgain);
const pay = (amount: number) => withTransaction((session) => creditWallet({ userId, amount, row: paid, session }));
const take = (amount: number, floor = 0) => withTransaction((session) => debitWallet({ userId, amount, floor, row: taken, session }));
const inPostgres = async () =>
  Object.fromEntries((await ask('SELECT account_id, balance_minor::int AS now FROM finance.account_balance')).map(({ account_id, now }) => [account_id.replace(/:[0-9a-f]{24}:/, ':'), now]));
const inMongo = async () => (await WalletModel.findOne({ user_id: userId }).lean())?.balance;
const entries = () => ask('SELECT id, direction, amount_minor::int AS amount, balance_after_minor::int AS left FROM finance.journal_entry ORDER BY id');
const wrongBooks = () => ask('SELECT account_id FROM finance.balance_check WHERE NOT ok');
const counted = async () => {
  await allCounted();
  return (await ask('SELECT compared::int, differed::int FROM finance.shadow_read WHERE query = $1', [TOGETHER]))[0];
};
const said = () => quiet.mock.calls.map(([, , extra]) => (extra as { msg: string }).msg);
const copy = async (...collections: string[]) => {
  for (const collection of collections) await copyCollection(COPY_SOURCES.find((source) => source.collection === collection)!);
};
const copyWallets = () => copy('wallets', 'wallettransactions');

beforeAll(() => migrateFinanceDb(), 30_000);
beforeEach(async () => {
  userId = new Types.ObjectId();
  quiet = jest.spyOn(logs.server, 'error').mockImplementation(() => undefined);
  jest.spyOn(logs.server, 'warn').mockImplementation(() => undefined);
  await together(true);
});
afterEach(async () => {
  await allCounted();
  jest.restoreAllMocks();
  await ask('TRUNCATE finance.account_balance, finance.journal_line, finance.journal_entry, finance.ledger_account, finance.shadow_read, finance.shadow_difference, restricted.source_document CASCADE');
});

it('is in PostgreSQL the moment it is in MongoDB, under the same id', async () => {
  await pay(500.25);
  expect(await take(100.1, 500)).toBe(true);
  expect(await inPostgres()).toEqual({ 'USER:WALLET:INR': 40_015 });
  const rows = await WalletTransactionModel.find({ user_id: userId }).sort({ _id: 1 }).lean();
  expect(await entries()).toEqual([
    { id: String(rows[0]._id), direction: 'CREDIT', amount: 50_025, left: 50_025 },
    { id: String(rows[1]._id), direction: 'DEBIT', amount: 10_010, left: 40_015 },
  ]);
  expect(await counted()).toEqual({ compared: 2, differed: 0 });
  expect(await wrongBooks()).toEqual([]);
});

it('covers coins and gift cards in the same transaction', async () => {
  const code = 'ABCD-EFGH-JKMN-PQRS';
  const card = { code, purchaser_user_id: userId, scope_type: 'SHOP' as const, initial_amount: 750, payment_id: 'DPAY-1', expires_at: new Date(Date.now() + 60_000) };
  await withTransaction((session) => issueGiftCard(card, session));
  expect(await inPostgres()).toEqual({ 'GIFT_CARD:VALUE:INR': 75_000 });
  await withTransaction(async (session) => {
    await redeemGiftCard(code, userId, session);
    await creditCoins({ userId, amount: 750, row: { source: 'GIFT_CARD_REDEEM', reason: 'Card' }, earned: true, session });
    await debitCoins({ userId, amount: 50, row: { source: 'PAYMENT_REDEEM', reason: 'Pod' }, session });
    await debitCoinsUpTo({ userId, amount: 900, row: { source: 'COIN_EXPIRY', reason: 'Expired' }, session });
  });
  expect(await inPostgres()).toEqual({ 'GIFT_CARD:VALUE:INR': 0, 'USER:COINS:COIN': 0 });
  expect((await entries()).map(({ direction, amount }) => [direction, amount])).toEqual([['ISSUE', 75_000], ['REDEEM', 75_000], ['CREDIT', 750], ['DEBIT', 50], ['DEBIT', 700]]);
  expect(await counted()).toEqual({ compared: 5, differed: 0 });
});

it('is not changed by the copy that follows, which fills in the rest', async () => {
  await pay(200);
  await copyWallets();
  const wallet = await WalletModel.findOne({ user_id: userId }).lean();
  expect(await ask('SELECT id, balance_minor::int AS now FROM finance.account_balance')).toEqual([{ id: String(wallet!._id), now: 20_000 }]);
  expect(await ask('SELECT user_id, reason FROM finance.journal_entry')).toEqual([{ user_id: String(userId), reason: 'Dog walk' }]);
  await pay(1);
  await copyWallets();
  expect(await inPostgres()).toEqual({ 'USER:WALLET:INR': 20_100 });
  expect(await entries()).toHaveLength(2);
  expect(await ask('SELECT field FROM finance.migration_exception')).toEqual([]);
});

it('leaves neither database changed when the work around it fails', async () => {
  const failing: Work = async (session) => {
    await creditWallet({ userId, amount: 10, row: paid, session });
    throw new Error('the pod is gone');
  };
  await expect(withTransaction(failing)).rejects.toThrow('the pod is gone');
  // The same when PostgreSQL had failed before that.
  await ask('ALTER TABLE finance.journal_line ADD CONSTRAINT closed CHECK (false) NOT VALID');
  await expect(withTransaction(failing)).rejects.toThrow('the pod is gone');
  await ask('ALTER TABLE finance.journal_line DROP CONSTRAINT closed');
  expect(await inMongo()).toBeUndefined();
  expect(await entries()).toEqual([]);
});

it('is written once when MongoDB asks for the transaction to be tried again', async () => {
  let tries = 0;
  await withTransaction(async (session) => {
    await creditWallet({ userId, amount: 10, row: paid, session });
    tries += 1;
    if (tries === 1) {
      const conflict = new mongoose.mongo.MongoError('conflict');
      conflict.addErrorLabel('TransientTransactionError');
      throw conflict;
    }
  });
  expect(tries).toBe(2);
  expect(await inMongo()).toBe(10);
  expect((await entries()).map(({ left }) => left)).toEqual([1_000]);
});

it('pays only one of several requests for the same money, in both', async () => {
  await pay(100);
  const answers = await Promise.all([1, 2, 3, 4].map(() => take(100)));
  expect(answers.filter(Boolean)).toHaveLength(1);
  expect(await inMongo()).toBe(0);
  expect(await inPostgres()).toEqual({ 'USER:WALLET:INR': 0 });
  expect(await counted()).toEqual({ compared: 2, differed: 0 });
});

it.each([
  ['refuses the movement', 0, /is refused/],
  ['comes to another balance', 90_000, /balance_after/],
])('goes on in MongoDB when PostgreSQL %s, says so, and is put right by the copy', async (_, wrong, fields) => {
  await pay(500);
  await ask('UPDATE finance.account_balance SET balance_minor = $1', [wrong]);
  await withTransaction(async (session) => {
    await debitWallet({ userId, amount: 100, floor: 0, row: taken, session });
    await creditCoins({ userId, amount: 5, row: given, earned: true, session });
  });
  expect(await inMongo()).toBe(400);
  expect(await inPostgres()).toEqual({ 'USER:WALLET:INR': wrong, 'USER:COINS:COIN': 5 });
  expect(await counted()).toEqual({ compared: 3, differed: 1 });
  expect(await ask('SELECT query, user_id, fields FROM finance.shadow_difference')).toEqual([{ query: TOGETHER, user_id: null, fields: expect.stringMatching(fields) }]);
  await copyWallets();
  expect(await inPostgres()).toMatchObject({ 'USER:WALLET:INR': 40_000 });
  expect(await wrongBooks()).toEqual([]);
});

it('never holds a payment up when PostgreSQL fails in the middle, and leaves it alone for a while', async () => {
  await ask('ALTER TABLE finance.journal_line ADD CONSTRAINT closed CHECK (false) NOT VALID');
  await withTransaction(async (session) => {
    await creditWallet({ userId, amount: 10, row: paid, session });
    await creditCoins({ userId, amount: 5, row: given, earned: true, session });
  });
  await ask('ALTER TABLE finance.journal_line DROP CONSTRAINT closed');
  await pay(10);
  expect(await inMongo()).toBe(20);
  expect(await entries()).toEqual([]);
  expect(said()).toEqual(['PostgreSQL did not follow a transaction; the copy brings it later']);
  askTheSwitchAgain();
  await copyWallets();
  await pay(10);
  expect(await inPostgres()).toEqual({ 'USER:WALLET:INR': 3_000 });
});

it('is kept in MongoDB when only the end of the PostgreSQL side fails', async () => {
  const connect = paymentsDb().connect.bind(paymentsDb());
  jest.spyOn(paymentsDb(), 'connect').mockImplementationOnce((async () => {
    const db = await connect();
    const query = db.query.bind(db) as (...args: unknown[]) => Promise<unknown>;
    jest.spyOn(db, 'query').mockImplementation(((...args: unknown[]) => (args[0] === 'COMMIT' ? Promise.reject(new Error('gone')) : query(...args))) as never);
    return db;
  }) as never);
  await pay(10);
  expect(await inMongo()).toBe(10);
  expect(await entries()).toEqual([]);
  expect(said()).toHaveLength(1);
});

it('waits only seconds for a PostgreSQL that does not answer', async () => {
  await pay(10);
  const hold = ask('BEGIN; LOCK finance.journal_entry; SELECT pg_sleep(8); COMMIT');
  await new Promise((resolve) => setTimeout(resolve, 200));
  const from = Date.now();
  await pay(10);
  expect(Date.now() - from).toBeLessThan(6_000);
  expect(await inMongo()).toBe(20);
  await hold;
  expect(await entries()).toHaveLength(1);
});

it('gives the connection back when a transaction cannot even begin', async () => {
  const release = jest.fn();
  const query = jest.fn().mockRejectedValue(new Error('gone'));
  jest.spyOn(paymentsDb(), 'connect').mockImplementationOnce((async () => ({ on: jest.fn(), off: jest.fn(), query, release })) as never);
  await pay(10);
  expect(query.mock.calls).toEqual([['BEGIN'], ['ROLLBACK']]);
  expect(release).toHaveBeenCalledWith(expect.objectContaining({ message: 'gone' }));
  expect(await inMongo()).toBe(10);
});

it('is there even when it cannot be counted', async () => {
  const warned = jest.spyOn(logs.server, 'warn').mockImplementation(() => undefined);
  await ask('ALTER TABLE finance.shadow_read RENAME TO hidden');
  await pay(10);
  await allCounted();
  await ask('ALTER TABLE finance.hidden RENAME TO shadow_read');
  expect(warned.mock.calls.map(([, , extra]) => (extra as { msg: string }).msg)).toEqual(['What was written together was not counted']);
  await pay(10);
  expect(await inPostgres()).toEqual({ 'USER:WALLET:INR': 2_000 });
  expect(await counted()).toEqual({ compared: 1, differed: 0 });
});

it('goes on when PostgreSQL cannot be reached, or its switch cannot be read', async () => {
  await ask('ALTER TABLE finance.write_switch RENAME TO hidden');
  await pay(10);
  await ask('ALTER TABLE finance.hidden RENAME TO write_switch');
  const url = process.env.POSTGRES_URL;
  await closeFinanceDb();
  process.env.POSTGRES_URL = 'postgres://nobody:x@127.0.0.1:1/finance';
  askTheSwitchAgain();
  await pay(10);
  process.env.POSTGRES_URL = url;
  await closeFinanceDb();
  expect(await inMongo()).toBe(20);
  expect(said()).toHaveLength(2);
});

it('leaves PostgreSQL to the copy while the switch is off or missing, and does not ask again at once', async () => {
  await together(false);
  const connect = jest.spyOn(paymentsDb(), 'connect');
  await pay(10);
  await pay(10);
  expect(connect).toHaveBeenCalledTimes(1);
  await ask("DELETE FROM finance.write_switch WHERE flow = 'balances'");
  askTheSwitchAgain();
  await pay(10);
  await ask("INSERT INTO finance.write_switch (flow) VALUES ('balances')");
  expect(await entries()).toEqual([]);
  expect(await inMongo()).toBe(30);
});

it('is left to the copy in a transaction that did not start in withTransaction', async () => {
  const session = await mongoose.startSession();
  await session.withTransaction(() => creditWallet({ userId, amount: 10, row: paid, session }));
  await session.endSession();
  expect(await inMongo()).toBe(10);
  expect(await entries()).toEqual([]);
});

it('keeps the copy waiting, so that an older balance never replaces the new one', async () => {
  await pay(100);
  let copied: Promise<void> | undefined;
  await withTransaction(async (session) => {
    await creditWallet({ userId, amount: 1, row: paid, session });
    copied = copyWallets();
    await new Promise((resolve) => setTimeout(resolve, 300));
  });
  await copied;
  expect(await inPostgres()).toEqual({ 'USER:WALLET:INR': 10_100 });
  expect(await wrongBooks()).toEqual([]);
});
