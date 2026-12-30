/** PostgreSQL owns the financial records: a write to one happens in both databases or in neither. */
import mongoose, { Types, type ClientSession } from 'mongoose';
import { useFinancePostgres } from '@test/finance-postgres';
import { useReplicaSet } from '@test/replica-set';
import { logs } from '@observability/log';
import { withTransaction } from '@utils/mongoTransaction';
import { ExpenseModel } from '@modules/finance/expense/expense.model';
import { creditWallet } from '@modules/finance/ledger/moneyLedger';
import { RazorpayWebhookEventModel } from '@modules/finance/failedPayment/razorpayWebhookEvent.model';
import { WalletModel, WalletTransactionModel, WalletWithdrawalModel } from '@modules/finance/wallet/wallet.model';
import { financeDb, looksDb, openFinanceTransaction, paymentsDb } from '../../financeDb.client';
import { copyCollection, copyRecords } from '../../financeDb.copy';
import { PAST_THE_OWNER, applyFinanceChanges } from '../../financeDb.follow';
import '../../financeDb.look';
import { migrateFinanceDb } from '../../financeDb.migrate';
import { forgetOwner, keepNotesTidy, knownToOwn, newPromise, notePromise, ownsNow, settle, settleLeftBehind } from '../../financeDb.owner';
import { askForReportsAgain } from '../../financeDb.reports';
import { COPY_SOURCES } from '../../financeDb.sources';
import { RECORDS, allCopied, allCounted, askTheSwitchAgain } from '../../financeDb.together';

useReplicaSet();
const { ask } = useFinancePostgres();

const AWAY = 'We could not save this right now';
const userId = new Types.ObjectId();
const notes = () => mongoose.connection.collection<{ _id: string; at?: Date; owns?: boolean }>('finance_commits');
const source = COPY_SOURCES.find(({ collection }) => collection === 'walletwithdrawals')!;
const raw = () => mongoose.connection.collection('walletwithdrawals');
const row = (no: string, amount = 100) => ({ withdrawal_id: no, user_id: userId, amount, scheduled_for: new Date(), allocations: [{ pod_id: new Types.ObjectId(), kind: 'HOST_PAYMENT', amount }] });
const make = async (no: string, session?: ClientSession) => (await WalletWithdrawalModel.create([row(no)], { session }))[0];
const spend = (no: string) => ExpenseModel.create({ expense_id: no, date: new Date(), amount: 10, category: 'OTHER', description: 'Tea' });
const own = async (owns: boolean) => {
  await ask("UPDATE finance.write_switch SET together = true, decides = true, owns = flow = 'records' AND $1", [owns]);
  askForReportsAgain();
  askTheSwitchAgain();
  expect(await ownsNow()).toBe(owns);
};
const inPostgres = async () =>
  Object.fromEntries((await ask('SELECT withdrawal_no, status, amount_paise::int AS paise FROM finance.withdrawal ORDER BY 1')).map(({ withdrawal_no, status, paise }) => [withdrawal_no, `${status} ${paise}`]));
const inMongo = async () => Object.fromEntries((await raw().find().sort({ withdrawal_id: 1 }).toArray()).map(({ withdrawal_id, status, amount }) => [withdrawal_id, `${status} ${amount * 100}`]));
/** What both have, which is always the same. */
const both = async () => {
  const kept = await inPostgres();
  expect(await inMongo()).toEqual(kept);
  return kept;
};
const spent = async () => (await ask('SELECT expense_no AS no FROM finance.expense ORDER BY 1')).map(({ no }) => no);
const promises = async () => (await ask('SELECT gid FROM pg_prepared_xacts')).map(({ gid }) => gid as string);
const again = () => {
  const error = new mongoose.mongo.MongoError('again');
  error.addErrorLabel('TransientTransactionError');
  return error;
};
/** PostgreSQL does not answer until the test is over. */
const cut = () => {
  jest.spyOn(paymentsDb(), 'connect').mockImplementation((() => Promise.reject(new Error('gone'))) as never);
  jest.spyOn(paymentsDb(), 'query').mockImplementation((() => Promise.reject(new Error('gone'))) as never);
};

let warn: jest.SpyInstance;
let error: jest.SpyInstance;
beforeAll(() => migrateFinanceDb(), 30_000);
beforeEach(async () => {
  warn = jest.spyOn(logs.server, 'warn').mockImplementation(() => undefined);
  error = jest.spyOn(logs.server, 'error').mockImplementation(() => undefined);
  await own(true);
});
afterEach(async () => {
  jest.restoreAllMocks();
  await allCopied();
  await allCounted();
  for (const id of await promises()) await settle(id, 'ROLLBACK');
  await notes().deleteMany({});
  await ask(
    `TRUNCATE finance.withdrawal, finance.withdrawal_allocation, finance.expense, finance.expense_refund, finance.account_balance, finance.journal_line, finance.journal_entry,
     finance.ledger_account, finance.shadow_read, finance.shadow_difference, finance.migration_exception, finance.copy_state, restricted.source_document CASCADE`
  );
});

describe('a write outside a transaction', () => {
  it('is in both when it answers, however it was made', async () => {
    const saved = await make('saved');
    expect(await both()).toEqual({ saved: 'PENDING 10000' });
    const [one, many] = await WalletWithdrawalModel.insertMany([row('one'), row('many'), row('found'), row('bulk')]);
    await WalletWithdrawalModel.updateOne({ _id: one._id }, { $set: { status: 'PAID' } });
    expect((await WalletWithdrawalModel.updateMany({ withdrawal_id: 'many' }, { $inc: { amount: 5 } })).modifiedCount).toBe(1);
    const found = await WalletWithdrawalModel.findOneAndUpdate({ withdrawal_id: 'found' }, { $set: { status: 'REJECTED' } }, { new: true }).lean();
    expect(found).toMatchObject({ withdrawal_id: 'found', status: 'REJECTED' });
    await WalletWithdrawalModel.bulkWrite([{ updateOne: { filter: { withdrawal_id: 'bulk', _id: (await WalletWithdrawalModel.findOne({ withdrawal_id: 'bulk' }))!._id }, update: { $set: { amount: 7 } } } }]);
    await WalletWithdrawalModel.updateOne({ withdrawal_id: 'new' }, { $set: row('new', 3) }, { upsert: true });
    saved.amount = 60;
    expect(await saved.save()).toBe(saved);
    expect(many.withdrawal_id).toBe('many');
    expect(await both()).toEqual({ bulk: 'PENDING 700', found: 'REJECTED 10000', many: 'PENDING 10500', new: 'PENDING 300', one: 'PAID 10000', saved: 'PENDING 6000' });
    expect(await promises()).toEqual([]);
    expect(await notes().countDocuments({ at: { $exists: true } })).toBe(8);
    expect(error).not.toHaveBeenCalled();
  });

  it('that changes nothing is no trouble', async () => {
    expect(await WalletWithdrawalModel.findOneAndUpdate({ withdrawal_id: 'nobody' }, { $set: { amount: 1 } })).toBeNull();
    expect((await WalletWithdrawalModel.updateMany({ withdrawal_id: 'nobody' }, { $set: { amount: 1 } })).matchedCount).toBe(0);
    expect(await WalletWithdrawalModel.insertMany([])).toEqual([]);
    expect(await both()).toEqual({});
  });

  it('fails as it always did when MongoDB does not take it, and nothing is kept', async () => {
    await make('once');
    await expect(make('once')).rejects.toMatchObject({ code: 11000 });
    await expect(WalletWithdrawalModel.create({ withdrawal_id: 'bad' })).rejects.toThrow('validation failed');
    expect(await both()).toEqual({ once: 'PENDING 10000' });
  });

  it('may be a bulkWrite only when it names every record', async () => {
    const { _id } = await make('kept');
    const change = { updateOne: { filter: { withdrawal_id: 'kept' }, update: { $set: { amount: 1 } } } };
    await expect(WalletWithdrawalModel.bulkWrite([change])).rejects.toThrow('has to name every record');
    await expect(WalletWithdrawalModel.bulkWrite([{ deleteOne: { filter: { _id } } }])).rejects.toThrow('has to name every record');
    expect(await both()).toEqual({ kept: 'PENDING 10000' });
  });
});

describe('a write inside a transaction', () => {
  it('is in both when it ends, and in neither when it fails', async () => {
    const { _id } = await make('kept');
    await withTransaction(async (session) => {
      await make('created', session);
      await WalletWithdrawalModel.insertMany([row('inserted')], { session });
      await WalletWithdrawalModel.bulkWrite([{ updateOne: { filter: { _id }, update: { $set: { status: 'PAID' } } } }], { session });
      await creditWallet({ userId, amount: 10, row: { source: 'POD_COMPLETION', reason: 'Dog walk' }, session });
    });
    expect(await both()).toEqual({ created: 'PENDING 10000', inserted: 'PENDING 10000', kept: 'PAID 10000' });
    expect(await ask('SELECT balance_minor::int AS balance FROM finance.account_balance')).toEqual([{ balance: 1000 }]);
    const failing = withTransaction(async (session) => {
      await make('lost', session);
      throw new Error('a later step failed');
    });
    await expect(failing).rejects.toThrow('a later step failed');
    expect(Object.keys(await both())).not.toContain('lost');
    expect(await promises()).toEqual([]);
  });

  it('is run again when MongoDB says that another one was in the way while it was copied', async () => {
    const read = jest.spyOn(Object.getPrototypeOf(mongoose.mongo.FindCursor.prototype), 'toArray').mockRejectedValueOnce(again());
    await make('patient');
    read.mockRestore();
    expect(error).not.toHaveBeenCalled();
    expect(await both()).toEqual({ patient: 'PENDING 10000' });
    expect(await promises()).toEqual([]);
  });

  it('gives PostgreSQL nothing to promise when no financial record was written', async () => {
    await withTransaction(async (session) => {
      await mongoose.connection.collection('pods').insertOne({ title: 'Dog walk' }, { session });
    });
    expect(await notes().countDocuments({ at: { $exists: true } })).toBe(0);
  });

  it('is made once when the transaction is run again after PostgreSQL had promised', async () => {
    const commit = jest.spyOn(mongoose.mongo.ClientSession.prototype, 'commitTransaction').mockImplementationOnce(async function (this: ClientSession) {
      await this.abortTransaction();
      throw again();
    });
    await make('once');
    expect(commit).toHaveBeenCalledTimes(2);
    expect(await both()).toEqual({ once: 'PENDING 10000' });
    expect(await promises()).toEqual([]);
  });
});

describe('a document that is saved again', () => {
  /** The first attempt is undone after MongoDB took the write. */
  const undoFirst = () =>
    jest.spyOn(mongoose.mongo.ClientSession.prototype, 'commitTransaction').mockImplementationOnce(async function (this: ClientSession) {
      await this.abortTransaction();
      throw again();
    });

  it('writes the same the second time: its fields, its lists and its version', async () => {
    const doc = await make('saved');
    doc.status = 'PAID';
    doc.allocations.push({ pod_id: new Types.ObjectId(), kind: 'VENUE_BILLING', amount: 5 } as never);
    undoFirst();
    await doc.save();
    const kept = await raw().findOne({ withdrawal_id: 'saved' });
    expect(kept).toMatchObject({ status: 'PAID', __v: 1 });
    expect(kept!.allocations).toHaveLength(2);
    expect(doc.__v).toBe(1);
    expect(doc.isNew).toBe(false);
    expect(doc.$session()).toBeNull();
    doc.amount = 50;
    await doc.save();
    expect(await both()).toEqual({ saved: 'PAID 5000' });
  });

  it('is still unsaved when it could not be saved, and can be saved later', async () => {
    const doc = new WalletWithdrawalModel(row('later'));
    cut();
    await expect(doc.save()).rejects.toThrow(AWAY);
    expect(doc.isNew).toBe(true);
    jest.restoreAllMocks();
    askTheSwitchAgain();
    await doc.save();
    expect(await both()).toEqual({ later: 'PENDING 10000' });
  });

  it('runs in the transaction it was read in', async () => {
    await make('mine');
    await withTransaction(async (session) => {
      const doc = (await WalletWithdrawalModel.findOne({ withdrawal_id: 'mine' }).session(session!))!;
      doc.amount = 9;
      await doc.save();
      expect(await inPostgres()).toEqual({ mine: 'PENDING 10000' });
    });
    expect(await both()).toEqual({ mine: 'PENDING 900' });
  });
});

describe('a delete', () => {
  it('takes an expense out of both, however it is made', async () => {
    const [byId] = [await spend('id'), await spend('one'), await spend('many'), await spend('inside'), await spend('left')];
    await ExpenseModel.findByIdAndDelete(byId._id);
    await ExpenseModel.deleteOne({ expense_id: 'one' });
    await ExpenseModel.deleteMany({ expense_id: 'many' });
    await withTransaction((session) => ExpenseModel.deleteOne({ expense_id: 'inside' }, { session }).exec());
    expect(await ExpenseModel.distinct('expense_id')).toEqual(['left']);
    expect(await spent()).toEqual(['left']);
    expect(await ask("SELECT id FROM restricted.source_document WHERE collection = 'expenses'")).toHaveLength(1);
  });

  it('of a record nobody may delete does not happen', async () => {
    await make('kept');
    await expect(WalletWithdrawalModel.deleteOne({ withdrawal_id: 'kept' })).rejects.toMatchObject({ extensions: { code: 'MONEY_RULE_BROKEN' } });
    expect(await both()).toEqual({ kept: 'PENDING 10000' });
    await allCounted();
    expect((await ask('SELECT fields FROM finance.shadow_difference WHERE query = $1', [RECORDS]))[0].fields).toContain('may not be deleted');
  });

  it('is not for anybody but the server', async () => {
    await expect(ask("SELECT finance.remove_records('expenses', ARRAY['x'])", [], 'viewer')).rejects.toThrow();
    for (const collection of ['podexpenses', 'employeeexpenses', 'hr_payroll_runs', 'hr_payroll_lines', 'hr_payroll_variable_claims']) {
      expect(await ask('SELECT finance.remove_records($1, $2) AS done', [collection, ['x']], 'app')).toEqual([{ done: true }]);
    }
    expect(await ask("SELECT finance.remove_records('payments', ARRAY['x']) AS done", [], 'app')).toEqual([{ done: false }]);
  });
});

describe('PostgreSQL disagrees', () => {
  it('and a record changed without it is not written over until it knows the change', async () => {
    const { _id } = await make('hand');
    await raw().updateOne({ _id }, { $set: { amount: 1 } });
    await expect(WalletWithdrawalModel.updateOne({ _id }, { $set: { status: 'PAID' } })).rejects.toMatchObject({ extensions: { code: 'MONEY_RULE_BROKEN' } });
    expect(await inMongo()).toEqual({ hand: 'PENDING 100' });
    const change = { _id: 1, operationType: 'update', ns: { coll: 'walletwithdrawals' }, documentKey: { _id } };
    await applyFinanceChanges([change]);
    await applyFinanceChanges([change]);
    expect(await ask('SELECT fields FROM finance.shadow_difference WHERE query = $1', [PAST_THE_OWNER])).toEqual([{ fields: `walletwithdrawals ${_id}` }]);
    await WalletWithdrawalModel.updateOne({ _id }, { $set: { status: 'PAID' } });
    expect(await both()).toEqual({ hand: 'PAID 100' });
  });

  it('and a movement that does not follow from its balance does not happen', async () => {
    await WalletModel.collection.insertOne({ user_id: userId, balance: 50 } as never);
    const paid = withTransaction((session) => creditWallet({ userId, amount: 10, row: { source: 'POD_COMPLETION', reason: 'Dog walk' }, session }));
    await expect(paid).rejects.toMatchObject({ extensions: { code: 'BALANCE_NOT_READY' } });
    expect(await WalletTransactionModel.collection.countDocuments()).toBe(0);
    expect((await WalletModel.collection.findOne({ user_id: userId }))!.balance).toBe(50);
  });

  it('and a key it holds twice is refused by it as well', async () => {
    const entry = (id: string) => ask("INSERT INTO finance.journal_entry (id, account_id, currency, direction, event_type, release_id, amount_minor, balance_after_minor, source_collection, created_at) VALUES ($1, 'x', 'INR', 'CREDIT', 'POD_COMPLETION', 'r', 1, 1, 'wallettransactions', now())", [id]);
    const { rows } = await paymentsDb().query("SELECT indexname FROM pg_indexes WHERE schemaname = 'finance' AND indexname LIKE 'one_%per_%'");
    expect(rows.length).toBeGreaterThanOrEqual(8);
    await entry('a').catch(() => undefined);
    await expect(entry('a')).rejects.toThrow();
  });
});

it('two at once both count, and neither is lost', async () => {
  const { _id } = await make('busy', undefined);
  await Promise.all(Array.from({ length: 6 }, () => WalletWithdrawalModel.updateOne({ _id }, { $inc: { amount: 1 } })));
  expect(await both()).toEqual({ busy: 'PENDING 10600' });
});

describe('while PostgreSQL is away', () => {
  it('nothing is written, and the person is told', async () => {
    const { _id } = await make('kept');
    cut();
    await expect(make('new')).rejects.toMatchObject({ message: expect.stringContaining(AWAY), extensions: { code: 'FINANCE_DB_AWAY' } });
    await expect(WalletWithdrawalModel.updateOne({ _id }, { $set: { status: 'PAID' } })).rejects.toThrow(AWAY);
    await expect(withTransaction((session) => make('inside', session))).rejects.toThrow(AWAY);
    jest.restoreAllMocks();
    askTheSwitchAgain();
    expect(await both()).toEqual({ kept: 'PENDING 10000' });
  });

  it('a server that has just started knows it from MongoDB', async () => {
    await make('kept');
    expect(await notes().findOne({ _id: 'owner' })).toMatchObject({ owns: true });
    askTheSwitchAgain();
    cut();
    await expect(make('new')).rejects.toThrow(AWAY);
    forgetOwner();
    await notes().deleteMany({});
    expect(await ownsNow()).toBe(false);
  });

  it('a failure in the middle of a transaction undoes it', async () => {
    await withTransaction(async (session) => {
      await make('first', session);
    });
    const failing = withTransaction(async (session) => {
      await creditWallet({ userId, amount: 10, row: { source: 'POD_COMPLETION', reason: 'Dog walk' }, session });
      await ask("SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE usename = 'finance_app' AND state = 'idle in transaction'");
      await make('second', session);
    });
    await expect(failing).rejects.toThrow(AWAY);
    askTheSwitchAgain();
    expect(await both()).toEqual({ first: 'PENDING 10000' });
    expect(await WalletTransactionModel.collection.countDocuments()).toBe(0);
  });

  it('a promise it does not give undoes the transaction', async () => {
    await ask('ALTER TABLE finance.withdrawal ADD CONSTRAINT late UNIQUE (withdrawal_no, id) DEFERRABLE INITIALLY DEFERRED');
    await ask(`CREATE FUNCTION finance.no() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'no'; END $$`);
    await ask('CREATE CONSTRAINT TRIGGER no AFTER INSERT ON finance.withdrawal DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION finance.no()');
    await expect(make('refused')).rejects.toThrow(AWAY);
    await ask('DROP TRIGGER no ON finance.withdrawal');
    await ask('ALTER TABLE finance.withdrawal DROP CONSTRAINT late');
    askTheSwitchAgain();
    expect(await both()).toEqual({});
  });
});

describe('a promise left behind', () => {
  const promise = async (no: string) => {
    const tx = await openFinanceTransaction(paymentsDb());
    const id = newPromise();
    await tx.db.query("INSERT INTO finance.shadow_read (query, compared) VALUES ($1, 1)", [no]);
    await tx.promise(id);
    return id;
  };
  const kept = async () => (await ask('SELECT query FROM finance.shadow_read ORDER BY 1')).map(({ query }) => query);
  const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

  it('between the two commits is kept, and until then nobody writes an older record over it', async () => {
    const { _id } = await make('crash');
    const real = paymentsDb().query.bind(paymentsDb());
    const lost = jest.spyOn(paymentsDb(), 'query').mockImplementation(((sql: string, ...rest: unknown[]) => (String(sql).startsWith('COMMIT PREPARED') ? Promise.reject(new Error('gone')) : (real as (...args: unknown[]) => unknown)(sql, ...rest))) as never);
    await WalletWithdrawalModel.updateOne({ _id }, { $set: { status: 'PAID' } });
    lost.mockRestore();
    expect(await inMongo()).toEqual({ crash: 'PAID 10000' });
    expect(await inPostgres()).toEqual({ crash: 'PENDING 10000' });
    expect(await promises()).toHaveLength(1);
    // The copy that follows waits for the promise.
    const follows = copyRecords(source, [_id]);
    await settleLeftBehind();
    expect(await promises()).toHaveLength(1);
    await wait(2_100);
    await Promise.all([settleLeftBehind(), settleLeftBehind()]);
    await follows;
    expect(await both()).toEqual({ crash: 'PAID 10000' });
  });

  it('is undone when MongoDB never committed, but only once it no longer can', async () => {
    const undone = await promise('undone');
    await wait(2_100);
    await settleLeftBehind();
    expect(await promises()).toEqual([undone]);
    const answer = { rows: [{ gid: undone, old: true }] };
    jest.spyOn(financeDb(), 'query').mockImplementationOnce((() => Promise.resolve(answer)) as never);
    await settleLeftBehind();
    expect(await promises()).toEqual([]);
    expect(await kept()).toEqual([]);
    expect(warn).toHaveBeenCalledWith('financeDb', 'owner', expect.objectContaining({ promise: undone, outcome: 'undone' }));
  });

  it('may be settled by two servers, and only its own error is passed over', async () => {
    const id = await promise('kept');
    await withTransaction((session) => notePromise(id, session!));
    await settle(id, 'COMMIT');
    await settle(id, 'COMMIT');
    expect(await kept()).toEqual(['kept']);
    jest.spyOn(paymentsDb(), 'query').mockImplementationOnce((() => Promise.reject(new Error('gone'))) as never);
    await expect(settle(id, 'COMMIT')).rejects.toThrow('gone');
  });

  it('is not taken for given when something in the transaction had failed', async () => {
    const tx = await openFinanceTransaction(paymentsDb());
    await expect(tx.db.query('SELECT 1 / 0')).rejects.toThrow('division by zero');
    await expect(tx.promise(newPromise())).rejects.toThrow('did not keep the transaction');
    expect(await promises()).toEqual([]);
  });

  it('is not looked for where there is no PostgreSQL', async () => {
    const url = process.env.POSTGRES_URL;
    delete process.env.POSTGRES_URL;
    await settleLeftBehind();
    expect(await ownsNow()).toBe(false);
    process.env.POSTGRES_URL = url;
  });

  it('stays when nobody knows whether MongoDB kept the transaction', async () => {
    jest.spyOn(mongoose.mongo.ClientSession.prototype, 'commitTransaction').mockImplementationOnce(async function (this: ClientSession) {
      await this.abortTransaction();
      throw new mongoose.mongo.MongoError('no answer');
    });
    await expect(make('unknown')).rejects.toThrow('no answer');
    expect(await promises()).toHaveLength(1);
  });

  it('leaves a note that goes by itself later', async () => {
    await keepNotesTidy();
    expect(await notes().indexes()).toContainEqual(expect.objectContaining({ key: { at: 1 }, expireAfterSeconds: 90 * 24 * 60 * 60 }));
  });
});

describe('the switch', () => {
  it('is off to begin with, and needs PostgreSQL to decide everything', async () => {
    await own(false);
    await expect(ask("UPDATE finance.write_switch SET owns = true WHERE flow = 'balances'")).rejects.toThrow('owns_only_records_it_decides');
    await ask("UPDATE finance.write_switch SET decides = false WHERE flow = 'balances'");
    await expect(ask("UPDATE finance.write_switch SET owns = true WHERE flow = 'records'")).rejects.toThrow('does not decide the balances');
    expect(await ownsNow()).toBe(false);
  });

  it('turned off again loses nothing, and MongoDB goes on alone when PostgreSQL is away', async () => {
    const { _id } = await make('before');
    expect(knownToOwn()).toBe(true);
    await own(false);
    await WalletWithdrawalModel.updateOne({ _id }, { $set: { status: 'PAID' } });
    await allCopied();
    await WalletWithdrawalModel.bulkWrite([{ updateOne: { filter: { _id }, update: { $set: { amount: 2 } } } }]);
    await copyRecords(source, [_id]);
    expect(await both()).toEqual({ before: 'PAID 200' });
    await spend('tea');
    await allCopied();
    await ExpenseModel.deleteOne({ expense_id: 'tea' });
    expect(await ExpenseModel.countDocuments()).toBe(0);
    // The copy that follows takes it out.
    expect(await spent()).toEqual(['tea']);
    expect(await notes().findOne({ _id: 'owner' })).toMatchObject({ owns: false });
    cut();
    await withTransaction((session) => make('alone', session));
    expect(Object.keys(await inMongo())).toEqual(['alone', 'before']);
  });

  it('is asked for every few seconds, and a MongoDB that cannot be told does no harm', async () => {
    await notes().deleteMany({});
    forgetOwner();
    const query = jest.spyOn(paymentsDb(), 'query');
    jest.spyOn(mongoose.mongo.Collection.prototype, 'updateOne').mockRejectedValueOnce(new Error('no'));
    expect(await ownsNow()).toBe(true);
    expect(await ownsNow()).toBe(true);
    expect(query).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith('financeDb', 'owner', expect.objectContaining({ msg: expect.stringContaining('was not told') }));
  });

  it('does not reach the log of what Razorpay sent, which is kept in any case', async () => {
    cut();
    await RazorpayWebhookEventModel.collection.insertOne({ event_id: 'e' } as never);
    expect(await RazorpayWebhookEventModel.collection.countDocuments()).toBe(1);
  });
});

describe('what a mutation or a job reads', () => {
  it('comes from PostgreSQL, but not inside a transaction, where it sees its own writes', async () => {
    await make('read');
    await copyCollection(source);
    const seen = jest.spyOn(Object.getPrototypeOf(mongoose.mongo.FindCursor.prototype), 'toArray');
    expect((await WalletWithdrawalModel.find({ withdrawal_id: 'read' }).lean())[0].withdrawal_id).toBe('read');
    expect(seen).not.toHaveBeenCalled();
    await withTransaction(async (session) => {
      await WalletWithdrawalModel.updateOne({ withdrawal_id: 'read' }, { $set: { amount: 4 } }, { session }).exec();
      expect((await WalletWithdrawalModel.find({ withdrawal_id: 'read' }).session(session!).lean())[0].amount).toBe(4);
      await session!.abortTransaction();
      throw new Error('enough');
    }).catch(() => undefined);
    expect(seen).toHaveBeenCalled();
  });

  it('comes from MongoDB again once PostgreSQL does not own it', async () => {
    await make('read');
    await copyCollection(source);
    await own(false);
    const seen = jest.spyOn(Object.getPrototypeOf(mongoose.mongo.FindCursor.prototype), 'toArray');
    await WalletWithdrawalModel.find().lean();
    expect(seen).toHaveBeenCalledTimes(1);
  });
});

it('a server that still believes PostgreSQL owns the records reads them in MongoDB as soon as it knows better', async () => {
  await make('read');
  await copyCollection(source);
  await ask('UPDATE finance.write_switch SET owns = false');
  const seen = jest.spyOn(Object.getPrototypeOf(mongoose.mongo.FindCursor.prototype), 'toArray');
  jest.spyOn(Date, 'now').mockReturnValue(Date.now() + 11_000);
  await WalletWithdrawalModel.find().lean();
  while (knownToOwn()) await new Promise((resolve) => setTimeout(resolve, 5));
  seen.mockClear();
  await WalletWithdrawalModel.find().lean();
  expect(seen).toHaveBeenCalledTimes(1);
});

it('a read under way when PostgreSQL stops owning the records is answered by MongoDB', async () => {
  await make('read');
  await copyCollection(source);
  await ask('UPDATE finance.write_switch SET owns = false');
  const seen = jest.spyOn(Object.getPrototypeOf(mongoose.mongo.FindCursor.prototype), 'toArray');
  jest.spyOn(Object.getPrototypeOf(looksDb()), 'waitingCount', 'get').mockImplementationOnce(() => {
    forgetOwner();
    return 0;
  });
  expect(await WalletWithdrawalModel.find().lean()).toHaveLength(1);
  expect(seen).toHaveBeenCalledTimes(1);
});

it('while it is off, no write waits for a PostgreSQL that does not answer', async () => {
  await own(false);
  jest.spyOn(paymentsDb(), 'query').mockImplementation((() => new Promise(() => undefined)) as never);
  jest.spyOn(Date, 'now').mockReturnValue(Date.now() + 11_000);
  await make('quick');
  await WalletWithdrawalModel.updateOne({ withdrawal_id: 'quick' }, { $set: { amount: 3 } });
  expect(await inMongo()).toEqual({ quick: 'PENDING 300' });
});
