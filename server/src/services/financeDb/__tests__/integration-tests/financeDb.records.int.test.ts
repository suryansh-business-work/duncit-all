/** Every financial record a transaction writes reaches PostgreSQL before that transaction ends. */
import { Types, type ClientSession } from 'mongoose';
import { useFinancePostgres } from '@test/finance-postgres';
import { useReplicaSet } from '@test/replica-set';
import { logs } from '@observability/log';
import { withTransaction } from '@utils/mongoTransaction';
import { creditWallet, walletOf } from '@modules/finance/ledger/moneyLedger';
import { WalletModel, WalletWithdrawalModel } from '@modules/finance/wallet/wallet.model';
import { closeFinanceDb } from '../../financeDb.client';
import { copyCollection } from '../../financeDb.copy';
import { migrateFinanceDb } from '../../financeDb.migrate';
import { COPY_SOURCES } from '../../financeDb.sources';
import { RECORDS, TOGETHER, allCounted, askTheSwitchAgain } from '../../financeDb.together';

useReplicaSet();
const { ask } = useFinancePostgres();

let quiet: jest.SpyInstance;
const userId = new Types.ObjectId();
const turn = async (records: boolean, balances = false) => {
  await ask("UPDATE finance.write_switch SET together = CASE flow WHEN 'records' THEN $1::boolean ELSE $2::boolean END", [records, balances]);
  askTheSwitchAgain();
};
const row = (no: string, amount = 100) => ({ withdrawal_id: no, user_id: userId, amount, scheduled_for: new Date(), allocations: [{ pod_id: new Types.ObjectId(), kind: 'HOST_PAYMENT', amount }] });
const make = (no: string, session?: ClientSession) => WalletWithdrawalModel.create([row(no)], { session });
const pay = (session: ClientSession | undefined) => creditWallet({ userId, amount: 10, row: { source: 'POD_COMPLETION', reason: 'Dog walk' }, session });
const inPostgres = async () =>
  Object.fromEntries((await ask('SELECT withdrawal_no, status, amount_paise::int AS paise FROM finance.withdrawal ORDER BY 1')).map(({ withdrawal_no, status, paise }) => [withdrawal_no, `${status} ${paise}`]));
const entries = async () => (await ask('SELECT id FROM finance.journal_entry')).length;
const counted = async (query: string) => {
  await allCounted();
  return (await ask('SELECT compared::int, differed::int FROM finance.shadow_read WHERE query = $1', [query]))[0];
};

beforeAll(() => migrateFinanceDb(), 30_000);
beforeEach(async () => {
  quiet = jest.spyOn(logs.server, 'error').mockImplementation(() => undefined);
  await turn(true);
});
afterEach(async () => {
  await allCounted();
  jest.restoreAllMocks();
  await ask(
    'TRUNCATE finance.withdrawal, finance.withdrawal_allocation, finance.account_balance, finance.journal_line, finance.journal_entry, finance.ledger_account, finance.shadow_read, restricted.source_document CASCADE'
  );
});

it('has them as the transaction left them, however they were written', async () => {
  await WalletWithdrawalModel.insertMany([row('updated'), row('one'), row('many'), row('saved')]);
  await withTransaction(async (session) => {
    await make('created', session);
    await WalletWithdrawalModel.insertMany([row('inserted')], { session });
    await WalletWithdrawalModel.findOneAndUpdate({ withdrawal_id: 'updated' }, { $set: { status: 'PAID' } }, { session });
    await WalletWithdrawalModel.updateOne({ withdrawal_id: 'one' }, { $set: { amount: 40.5 } }, { session });
    await WalletWithdrawalModel.updateMany({ withdrawal_id: { $in: ['many'] } }, { $set: { status: 'REJECTED' } }, { session });
    const saved = await WalletWithdrawalModel.findOne({ withdrawal_id: 'saved' }).session(session ?? null);
    saved!.amount = 60;
    await saved!.save({ session });
    saved!.amount = 70;
    await saved!.save({ session });
    expect(await inPostgres()).toEqual({});
  });
  const all = { created: 'PENDING 10000', inserted: 'PENDING 10000', updated: 'PAID 10000', one: 'PENDING 4050', many: 'REJECTED 10000', saved: 'PENDING 7000' };
  expect(await inPostgres()).toEqual(all);
  expect((await ask('SELECT amount_paise FROM finance.withdrawal_allocation')).length).toBe(6);
  expect(await counted(RECORDS)).toEqual({ compared: 6, differed: 0 });
  // The copy that follows has nothing left to do.
  expect(await copyCollection(COPY_SOURCES.find(({ collection }) => collection === 'walletwithdrawals')!)).toBe(0);
});

it('has none of them when the transaction fails, and each once when it is tried again', async () => {
  const failing = withTransaction(async (session) => {
    await make('lost', session);
    throw new Error('a later step failed');
  });
  await expect(failing).rejects.toThrow('a later step failed');
  let tries = 0;
  await withTransaction(async (session) => {
    tries += 1;
    await make(`try-${tries}`, session);
    if (tries === 1) throw Object.assign(new (await import('mongoose')).default.mongo.MongoServerError({ message: 'again' }), { errorLabelSet: new Set(['TransientTransactionError']) });
  });
  expect(await inPostgres()).toEqual({ 'try-2': 'PENDING 10000' });
});

it('leaves to the copy what no transaction wrote, and what found nothing to change', async () => {
  await make('alone');
  await WalletWithdrawalModel.updateOne({ withdrawal_id: 'alone' }, { $set: { status: 'PAID' } });
  await withTransaction((session) => WalletWithdrawalModel.findOneAndUpdate({ withdrawal_id: 'nobody' }, { $set: { status: 'PAID' } }, { session }));
  expect(await inPostgres()).toEqual({});
  expect(await counted(RECORDS)).toBeUndefined();
});

it('is switched on apart from the balances', async () => {
  await withTransaction(async (session) => {
    await make('records only', session);
    await pay(session);
  });
  expect([Object.keys(await inPostgres()), await entries()]).toEqual([['records only'], 0]);
  await turn(false, true);
  await copyCollection(COPY_SOURCES.find(({ collection }) => collection === 'wallets')!);
  await withTransaction(async (session) => {
    await make('balances only', session);
    await pay(session);
  });
  expect([Object.keys(await inPostgres()), await entries()]).toEqual([['records only'], 1]);
  await turn(false);
  await withTransaction((session) => make('neither', session));
  expect(Object.keys(await inPostgres())).toEqual(['records only']);
});

it('never fails a transaction, whichever part PostgreSQL does not take', async () => {
  await turn(true, true);
  await ask('ALTER TABLE finance.withdrawal RENAME TO hidden');
  await withTransaction(async (session) => {
    await make('no table', session);
    await pay(session);
  });
  await ask('ALTER TABLE finance.hidden RENAME TO withdrawal');
  askTheSwitchAgain();
  await ask('ALTER TABLE finance.journal_line ADD CONSTRAINT closed CHECK (false) NOT VALID');
  await withTransaction(async (session) => {
    await make('no movement', session);
    await pay(session);
  });
  await ask('ALTER TABLE finance.journal_line DROP CONSTRAINT closed');
  expect(await WalletWithdrawalModel.countDocuments()).toBe(2);
  expect((await WalletModel.findOne({ user_id: userId }))?.balance).toBe(20);
  expect([await inPostgres(), await entries()]).toEqual([{}, 0]);
  expect(quiet).toHaveBeenCalledTimes(2);
});

it('goes on being written together after a balance was read that PostgreSQL does not decide', async () => {
  await turn(false, true);
  await walletOf(userId, '₹');
  await withTransaction(pay);
  expect(await counted(TOGETHER)).toEqual({ compared: 1, differed: 0 });
});

it('asks for nothing more in a transaction while there is no PostgreSQL', async () => {
  await make('there');
  const url = process.env.POSTGRES_URL;
  await closeFinanceDb();
  process.env.POSTGRES_URL = '';
  const find = jest.spyOn(WalletWithdrawalModel, 'find');
  await withTransaction((session) => WalletWithdrawalModel.updateOne({ withdrawal_id: 'there' }, { $set: { status: 'PAID' } }, { session }));
  process.env.POSTGRES_URL = url;
  expect(find).not.toHaveBeenCalled();
  expect((await WalletWithdrawalModel.findOne({ withdrawal_id: 'there' }))?.status).toBe('PAID');
});
