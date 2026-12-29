/** Every financial record a transaction writes reaches PostgreSQL before that transaction ends. */
import mongoose, { Types, type ClientSession } from 'mongoose';
import { useFinancePostgres } from '@test/finance-postgres';
import { useReplicaSet } from '@test/replica-set';
import { logs } from '@observability/log';
import { copiedInTransaction } from '@utils/copiedInTransaction';
import { withTransaction } from '@utils/mongoTransaction';
import { creditWallet, walletOf } from '@modules/finance/ledger/moneyLedger';
import { WalletModel, WalletWithdrawalModel } from '@modules/finance/wallet/wallet.model';
import { closeFinanceDb, financeDb, openFinanceTransaction, paymentsDb } from '../../financeDb.client';
import { copyCollection, copyRecords, lockForWriting } from '../../financeDb.copy';
import { migrateFinanceDb } from '../../financeDb.migrate';
import { COPY_SOURCES } from '../../financeDb.sources';
import { RECORDS, TOGETHER, allCopied, allCounted, askTheSwitchAgain } from '../../financeDb.together';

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
  await allCopied();
  await allCounted();
  jest.restoreAllMocks();
  await ask(
    'TRUNCATE finance.withdrawal, finance.withdrawal_allocation, finance.account_balance, finance.journal_line, finance.journal_entry, finance.ledger_account, finance.shadow_read, restricted.source_document CASCADE'
  );
});

it('has them as the transaction left them, however they were written', async () => {
  await turn(false);
  await WalletWithdrawalModel.insertMany([row('updated'), row('one'), row('many'), row('saved')]);
  await allCopied();
  await turn(true);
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

describe('a record written outside a transaction', () => {
  it('is in PostgreSQL right after, however it was written, and nobody waits for it', async () => {
    const [updated, many] = await WalletWithdrawalModel.insertMany([row('updated'), row('many')]);
    await make('created');
    await allCopied();
    await WalletWithdrawalModel.updateOne({ _id: updated._id }, { $set: { status: 'PAID' } });
    await WalletWithdrawalModel.updateMany({ withdrawal_id: 'many' }, { $set: { status: 'REJECTED' } });
    await WalletWithdrawalModel.findOneAndUpdate({ withdrawal_id: 'created' }, { $set: { amount: 40.5 } });
    await WalletWithdrawalModel.findOneAndUpdate({ withdrawal_id: 'nobody' }, { $set: { amount: 1 } });
    await WalletWithdrawalModel.updateOne({ withdrawal_id: 'nobody' }, { $set: { amount: 1 } });
    await WalletWithdrawalModel.insertMany([]);
    await allCopied();
    expect(many.withdrawal_id).toBe('many');
    expect(await inPostgres()).toEqual({ updated: 'PAID 10000', many: 'REJECTED 10000', created: 'PENDING 4050' });
    expect(await counted(RECORDS)).toEqual({ compared: 6, differed: 0 });
  });

  it('never replaces a newer one, however many write it at the same moment', async () => {
    await make('busy');
    const pay = (amount: number) =>
      amount % 2 ? WalletWithdrawalModel.updateOne({ withdrawal_id: 'busy' }, { $set: { amount } }) : withTransaction((session) => WalletWithdrawalModel.updateOne({ withdrawal_id: 'busy' }, { $set: { amount } }, { session }));
    for (let round = 0; round < 8; round += 1) {
      await Promise.all([1, 2, 3, 4].map((amount) => pay(round * 4 + amount)));
      await allCopied();
      const now = await WalletWithdrawalModel.findOne({ withdrawal_id: 'busy' }).lean();
      expect(await inPostgres()).toEqual({ busy: `PENDING ${now!.amount * 100}` });
    }
  });

  it('is left to the copy while the switch is off, and it is not asked again at once', async () => {
    await turn(false);
    const ask = jest.spyOn(financeDb(), 'query');
    await make('one');
    await allCopied();
    await make('two');
    await allCopied();
    expect(ask).toHaveBeenCalledTimes(1);
    expect(await inPostgres()).toEqual({});
  });

  it('is written all the same when PostgreSQL fails, which is then left alone', async () => {
    const ask = jest.spyOn(financeDb(), 'query').mockImplementationOnce((() => Promise.reject(new Error('gone'))) as never);
    await make('one');
    await allCopied();
    await make('two');
    await allCopied();
    expect(ask).toHaveBeenCalledTimes(1);
    expect(await WalletWithdrawalModel.countDocuments()).toBe(2);
    expect(await inPostgres()).toEqual({});
  });

  it('is left to the copy when many are written at once', async () => {
    await Promise.all(Array.from({ length: 12 }, (_, n) => make(`w${n}`)));
    await allCopied();
    expect(await WalletWithdrawalModel.countDocuments()).toBe(12);
    await copyCollection(COPY_SOURCES.find(({ collection }) => collection === 'walletwithdrawals')!);
    expect(Object.keys(await inPostgres())).toHaveLength(12);
  });

  it('is nothing to PostgreSQL when it has no table for it', async () => {
    const schema = new mongoose.Schema({ name: String });
    schema.plugin(copiedInTransaction);
    const Other = mongoose.models.NoFinanceRecord ?? mongoose.model('NoFinanceRecord', schema);
    const ask = jest.spyOn(financeDb(), 'query');
    await Other.create({ name: 'x' });
    await allCopied();
    expect(ask).not.toHaveBeenCalled();
  });
});

describe('the copy, while payments are being written', () => {
  const withdrawals = COPY_SOURCES.find(({ collection }) => collection === 'walletwithdrawals')!;
  /** Whether the copy stands in the queue for its turn, where every payment that comes has to wait behind it. */
  const queues = async () => (await ask("SELECT pid FROM pg_locks WHERE locktype = 'advisory' AND NOT granted AND mode = 'ExclusiveLock'"))[0]?.pid as number | undefined;
  const until = async (seen: boolean) => {
    for (;;) {
      const pid = await queues();
      if (!!pid === seen) return pid;
    }
  };
  /** A payment that has written and has not ended. */
  const payment = async () => {
    const tx = await openFinanceTransaction();
    await lockForWriting(tx.db, ['walletwithdrawals']);
    return tx;
  };
  /** A record MongoDB has and PostgreSQL does not. */
  let missing: Types.ObjectId;
  beforeEach(async () => {
    await turn(false);
    [{ _id: missing }] = await make('copied');
    await allCopied();
    await turn(true);
  });

  it('lets them go first, so that no payment ever waits behind it', async () => {
    const open = await payment();
    const copied = copyRecords(withdrawals, [missing]);
    const end = Date.now() + 1_000;
    let paid = 0;
    for (; Date.now() < end; paid += 1) {
      expect(await queues()).toBeUndefined();
      await withTransaction((session) => make(`paid-${paid}`, session));
    }
    expect(Object.keys(await inPostgres())).toHaveLength(paid);
    await open.commit();
    expect(await copied).toBeGreaterThan(0);
    expect(await inPostgres()).toMatchObject({ copied: 'PENDING 10000' });
    expect(quiet).not.toHaveBeenCalled();
  });

  it('queues when they leave it no gap, a moment at a time, and then gets its turn', async () => {
    const open = await payment();
    const copied = copyRecords(withdrawals, [missing]);
    await until(true);
    // It gives up its place, and payments go through while the first one is still open.
    await until(false);
    await withTransaction((session) => make('paid', session));
    expect(await inPostgres()).toEqual({ paid: 'PENDING 10000' });
    await until(true);
    await open.commit();
    expect(await copied).toBeGreaterThan(0);
    expect(await inPostgres()).toEqual({ paid: 'PENDING 10000', copied: 'PENDING 10000' });
    expect(quiet).not.toHaveBeenCalled();
  });

  it('fails, to be made again, when its connection is lost in the queue', async () => {
    const open = await payment();
    const copied = expect(copyRecords(withdrawals, [missing])).rejects.toThrow(/connection|ECONNRESET/i);
    try {
      await ask('SELECT pg_terminate_backend($1)', [await until(true)]);
      await copied;
    } finally {
      // Left open, it would also hold up the tests that follow.
      await open.commit();
    }
    expect(await inPostgres()).toEqual({});
  });
});

it('leaves PostgreSQL alone only for a moment after one failure, and longer each time it fails again', async () => {
  const now = jest.spyOn(Date, 'now');
  let time = Date.now();
  now.mockImplementation(() => time);
  const connect = jest.spyOn(paymentsDb(), 'connect');
  const fail = () => connect.mockImplementationOnce((() => Promise.reject(new Error('gone'))) as never);
  /** Whether PostgreSQL is asked again this long after the last failure. */
  const askedAfter = async (ms: number) => {
    time += ms;
    connect.mockClear();
    await withTransaction((session) => make(`at-${time}`, session));
    return connect.mock.calls.length > 0;
  };
  fail();
  expect(await askedAfter(0)).toBe(true);
  expect(await askedAfter(999)).toBe(false);
  fail();
  expect(await askedAfter(1)).toBe(true);
  expect(await askedAfter(1_999)).toBe(false);
  expect(await askedAfter(1)).toBe(true);
  // It answered: the next failure counts as a first one again.
  time += 1;
  fail();
  expect(await askedAfter(0)).toBe(true);
  expect(await askedAfter(1_000)).toBe(true);
  expect(Object.keys(await inPostgres())).toHaveLength(2);
});

it('takes failures at the same moment for one', async () => {
  // Nobody is answered before all four are waiting.
  const waiting: ((error: Error) => void)[] = [];
  const connect = jest.spyOn(paymentsDb(), 'connect').mockImplementation((() =>
    new Promise((_, reject) => {
      waiting.push(reject);
      if (waiting.length === 4) waiting.forEach((fail) => fail(new Error('gone')));
    })) as never);
  await Promise.all(['a', 'b', 'c', 'd'].map((no) => withTransaction((session) => make(no, session))));
  expect(quiet).toHaveBeenCalledTimes(4);
  connect.mockRestore();
  await new Promise((resolve) => setTimeout(resolve, 1_050));
  await withTransaction((session) => make('back', session));
  expect(await inPostgres()).toEqual({ back: 'PENDING 10000' });
});

it('finds nothing to copy in a transaction that changed nothing', async () => {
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
