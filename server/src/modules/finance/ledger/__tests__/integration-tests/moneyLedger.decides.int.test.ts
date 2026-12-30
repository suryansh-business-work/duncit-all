/** PostgreSQL has the last word on a movement of money, and is the one asked for a balance. */
import { Types } from 'mongoose';
import { useFinancePostgres } from '@test/finance-postgres';
import { useReplicaSet } from '@test/replica-set';
import { logs } from '@observability/log';
import { paymentsDb } from '@services/financeDb/financeDb.client';
import { copyCollection } from '@services/financeDb/financeDb.copy';
import { migrateFinanceDb } from '@services/financeDb/financeDb.migrate';
import { ownsNow } from '@services/financeDb/financeDb.owner';
import { COPY_SOURCES } from '@services/financeDb/financeDb.sources';
import { TOGETHER, TRY_AGAIN_MS, allCounted, askTheSwitchAgain } from '@services/financeDb/financeDb.together';
import { withTransaction } from '@utils/mongoTransaction';
import { WalletModel, WalletTransactionModel } from '@modules/finance/wallet/wallet.model';
import { coinsOf, creditCoins, creditWallet, debitWallet, walletOf } from '../../moneyLedger';

useReplicaSet();
const { ask } = useFinancePostgres();

let userId: Types.ObjectId;
const paid = { source: 'POD_COMPLETION', reason: 'Dog walk' } as const;
const taken = { source: 'WITHDRAWAL', reason: 'Withdrawal requested' } as const;
const given = { source: 'ADMIN_GRANT', reason: 'Goodwill' } as const;
const turn = (together: boolean, decides: boolean) => ask("UPDATE finance.write_switch SET together = $1, decides = $2 WHERE flow = 'balances'", [together, decides]).then(askTheSwitchAgain);
const pay = (amount: number) => withTransaction((session) => creditWallet({ userId, amount, row: paid, session }));
const take = (amount: number) => withTransaction((session) => debitWallet({ userId, amount, floor: 0, row: taken, session }));
const inMongo = async () => (await WalletModel.findOne({ user_id: userId }).lean())?.balance;
const inPostgres = async () => (await ask('SELECT balance_minor::int AS now FROM finance.account_balance WHERE account_id = $1', [`USER:${userId}:WALLET:INR`]))[0]?.now;
const sayInPostgres = (balance: number) => ask('UPDATE finance.account_balance SET balance_minor = $1', [balance]);
const copyWallets = async () => {
  for (const name of ['wallets', 'wallettransactions']) await copyCollection(COPY_SOURCES.find(({ collection }) => collection === name)!);
};

beforeAll(() => migrateFinanceDb(), 30_000);
beforeEach(async () => {
  userId = new Types.ObjectId();
  jest.spyOn(logs.server, 'error').mockImplementation(() => undefined);
  jest.spyOn(logs.server, 'warn').mockImplementation(() => undefined);
  await turn(true, true);
});
afterEach(async () => {
  await allCounted();
  jest.restoreAllMocks();
  await ask('TRUNCATE finance.account_balance, finance.journal_line, finance.journal_entry, finance.ledger_account, finance.shadow_read, finance.shadow_difference, restricted.source_document CASCADE');
});

it('moves money both databases agree on, and only what is there', async () => {
  await pay(100);
  expect(await Promise.all([take(60), take(60)])).toEqual(expect.arrayContaining([true, false]));
  expect(await inMongo()).toBe(40);
  expect(await inPostgres()).toBe(4_000);
});

it('goes on in MongoDB at once when PostgreSQL is behind, and the copy brings what it missed', async () => {
  await turn(false, false);
  await pay(100);
  await turn(true, true);
  const from = Date.now();
  expect(await take(60)).toBe(true);
  expect(Date.now() - from).toBeLessThan(TRY_AGAIN_MS);
  expect(await inMongo()).toBe(40);
  expect(await inPostgres()).toBeUndefined();
  expect(await ask('SELECT fields FROM finance.shadow_difference')).toEqual([]);
  await copyWallets();
  expect(await inPostgres()).toBe(4_000);
  expect(await take(10)).toBe(true);
  expect(await inPostgres()).toBe(3_000);
  expect(await ask('SELECT account_id FROM finance.balance_check WHERE NOT ok')).toEqual([]);
});

it('goes on in MongoDB when it cannot be found out whether PostgreSQL is behind', async () => {
  await pay(100);
  await sayInPostgres(5_000);
  jest.spyOn(paymentsDb(), 'query').mockImplementationOnce((() => Promise.reject(new Error('gone'))) as never);
  expect(await take(60)).toBe(true);
  expect(await inMongo()).toBe(40);
  expect(await inPostgres()).toBe(5_000);
});

it('waits a moment for a balance the copy is just bringing', async () => {
  await pay(100);
  await sayInPostgres(5_000);
  const debit = take(60);
  await sayInPostgres(10_000);
  expect(await debit).toBe(true);
  expect(await inMongo()).toBe(40);
  expect(await inPostgres()).toBe(4_000);
});

it('lets nothing happen in either database when PostgreSQL keeps saying no', async () => {
  await pay(100);
  await sayInPostgres(5_000);
  await expect(take(60)).rejects.toMatchObject({ extensions: { code: 'BALANCE_NOT_READY' } });
  expect(await inMongo()).toBe(100);
  expect(await inPostgres()).toBe(5_000);
  expect(await WalletTransactionModel.countDocuments({ user_id: userId })).toBe(1);
  expect((await ask('SELECT fields FROM finance.shadow_difference WHERE query = $1', [TOGETHER])).map(({ fields }) => fields)).toEqual([expect.stringMatching(/ is refused$/)]);
}, 20_000);

it('carries on in MongoDB while PostgreSQL is away', async () => {
  await pay(100);
  jest.spyOn(paymentsDb(), 'connect').mockImplementationOnce((() => Promise.reject(new Error('gone'))) as never);
  expect(await take(60)).toBe(true);
  expect(await inMongo()).toBe(40);
});

it('is asked for the balance of a wallet and of coins', async () => {
  await pay(100.5);
  await withTransaction((session) => creditCoins({ userId, amount: 7, row: given, earned: true, session }));
  expect((await walletOf(userId, '₹')).balance).toBe(100.5);
  await sayInPostgres(9_950);
  expect((await walletOf(userId, '₹')).balance).toBe(99.5);
  expect((await coinsOf(userId))?.balance).toBe(9_950);
});

it('leaves the answer to MongoDB for an account it never had, and for nobody', async () => {
  expect(await walletOf(userId, '₹')).toMatchObject({ balance: 0, currency_symbol: '₹' });
  expect(await coinsOf(userId)).toBeNull();
});

it('leaves the answer to MongoDB while it does not decide or does not answer, and is not asked again at once', async () => {
  await pay(100);
  await sayInPostgres(1);
  const query = jest.spyOn(paymentsDb(), 'query');
  await turn(true, false);
  await ownsNow();
  query.mockClear();
  expect((await walletOf(userId, '₹')).balance).toBe(100);
  expect((await walletOf(userId, '₹')).balance).toBe(100);
  expect(query).toHaveBeenCalledTimes(1);
  await turn(true, true);
  await ownsNow();
  query.mockImplementationOnce((() => Promise.reject(new Error('gone'))) as never);
  expect((await walletOf(userId, '₹')).balance).toBe(100);
  askTheSwitchAgain();
  expect((await walletOf(userId, '₹')).balance).toBe(0.01);
});

it('can decide only what is written in both', async () => {
  await expect(turn(false, true)).rejects.toThrow(/decides_only_together/);
});
