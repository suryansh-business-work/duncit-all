/** Every other financial record: each field read from where the code really keeps it, and a ledger that proves the balances. */
import mongoose, { Types, type Schema } from 'mongoose';
import { useFinancePostgres } from '@test/finance-postgres';
import '@modules/access/verification/bankCheckAttempt.model';
import '@modules/commerce/podShopReturn/podShopReturn.model';
import '@modules/commerce/productOrder/productOrder.model';
import '@modules/commerce/store/storeReturn.model';
import '@modules/engagement/commissionOffer/commissionOffer.model';
import '@modules/finance/coin/coin.model';
import '@modules/finance/employeeExpense/employeeExpense.model';
import '@modules/finance/expense/expense.model';
import '@modules/finance/finance/finance.model';
import '@modules/finance/giftcard/giftcard.model';
import '@modules/finance/giftcardOrder/giftCardOrder.model';
import '@modules/finance/payout/payout.model';
import '@modules/finance/physicalGiftCard/physicalGiftCard.model';
import '@modules/finance/podExpense/podExpense.model';
import '@modules/finance/wallet/wallet.model';
import '@modules/hr/payroll/payroll.model';
import '@modules/pods/podMember/backoutRequest.model';
import '@modules/venues/venuePlan/venuePlan.model';
import '@modules/venues/venueRental/rentalBooking.model';
import { checkFinanceDb, checkWhatIsDue } from '../../financeDb.check';
import { copyCollection } from '../../financeDb.copy';
import { migrateFinanceDb } from '../../financeDb.migrate';
import { COPY_SOURCES } from '../../financeDb.sources';
import { BUSINESS_SOURCES } from '../../financeDb.sources.business';
import { MONEY_SOURCES } from '../../financeDb.sources.money';
import type { CopySource } from '../../financeDb.table';
import { seedPayment, wipe } from './financeDb.seed';

const { ask } = useFinancePostgres();
const SOURCES = [...MONEY_SOURCES, ...BUSINESS_SOURCES];
const at = new Date('2026-12-01T10:00:00Z');
const mongo = (collection: string) => mongoose.connection.collection(collection);
const add = async (collection: string, fields: Record<string, unknown>) => (await mongo(collection).insertOne({ created_at: at, ...fields } as never)).insertedId;
const sourceOf = (collection: string) => COPY_SOURCES.find((each) => each.collection === collection) as CopySource;
const copy = async (...collections: string[]) => {
  for (const collection of collections) await copyCollection(sourceOf(collection));
};

/** A record with something in every field its Mongoose model has. */
function filled(schema: Schema): Record<string, unknown> {
  const record: Record<string, unknown> = {};
  const put = (path: string, value: unknown) => {
    const keys = path.split('.');
    const last = keys.pop() as string;
    let inner = record;
    for (const key of keys) inner = (inner[key] ??= {}) as Record<string, unknown>;
    inner[last] = value;
  };
  schema.eachPath((path, type) => {
    const { instance, schema: child, enumValues = [] } = type as typeof type & { enumValues?: string[] };
    const samples: Record<string, unknown> = { ObjectId: new Types.ObjectId(), Number: 2, Date: at, Boolean: true, Mixed: { some: 'thing' }, Array: ['one'], String: enumValues.find(Boolean) ?? `some ${path}` };
    if (path === '__v') return;
    if (child) put(path, instance === 'Array' ? [filled(child)] : filled(child));
    else put(path, samples[instance]);
  });
  return record;
}
/** Tables several collections write to: each fills the columns it has something for. */
const SHARED = new Set(['finance.account_balance', 'finance.journal_entry', 'restricted.private_detail']);
const has = (record: Record<string, unknown>, path: string) => ['_id', 'made'].includes(path.split('.')[0]) || path.split('.')[0] in record;
const modelOf = (collection: string) => Object.values(mongoose.models).find((model) => model.collection.name === collection) as mongoose.Model<unknown>;

beforeAll(async () => {
  await migrateFinanceDb();
}, 30_000);
afterEach(() => wipe(ask));

describe('every field', () => {
  it.each(SOURCES.map((source) => [source.collection, source] as const))('of %s is found where its model keeps it', async (collection, source) => {
    const record = filled(modelOf(collection).schema as Schema);
    if (collection === 'cointransactions') Object.assign(record, { type: 'CREDIT' });
    await mongo(collection).insertOne(record as never);
    await copyCollection(source);
    expect(await ask('SELECT field, problem FROM finance.migration_exception')).toEqual([]);
    for (const { name, columns } of source.tables) {
      const [row] = await ask(`SELECT * FROM ${name} ORDER BY 1, 2 DESC LIMIT 1`);
      const missing = Object.keys(columns).filter((column) => (!SHARED.has(name) || has(record, columns[column][1])) && (row?.[column] ?? null) === null);
      expect([name, missing]).toEqual([name, []]);
    }
  });

  it('of a shared table comes from at least one of the collections that fill it', () => {
    const unfed = new Set<string>();
    const fed = new Set<string>();
    for (const { collection, tables } of SOURCES) {
      const record = filled(modelOf(collection).schema as Schema);
      for (const { name, columns } of tables) {
        for (const [column, [, path]] of SHARED.has(name) ? Object.entries(columns) : []) (has(record, path) ? fed : unfed).add(`${name}.${column}`);
      }
    }
    expect([...unfed].filter((column) => !fed.has(column))).toEqual([]);
  });

  it('that is a secret or a contact is kept out of the web view', async () => {
    await add('giftcards', { code: 'DUN-SECRET-7788', recipient_email: 'asha@x.com', purchaser_user_id: new Types.ObjectId(), initial_amount: 500, balance: 500, status: 'ACTIVE' });
    await add('physicalgiftcards', { card_number: '4000111122223333', passcode: '9999888877776666', coins: 100, status: 'ACTIVE' });
    await add('walletwithdrawals', { withdrawal_id: 'W-1', user_id: new Types.ObjectId(), amount: 250.5, status: 'PENDING', account_number: '00112233445566', ifsc_code: 'HDFC0000001', beneficiary_email: 'host@x.com' });
    await copy('giftcards', 'physicalgiftcards', 'walletwithdrawals');
    expect(await ask('SELECT code_last4 FROM finance.gift_card', [], 'viewer')).toEqual([{ code_last4: '7788' }]);
    expect(await ask('SELECT card_last4 FROM finance.physical_gift_card', [], 'viewer')).toEqual([{ card_last4: '3333' }]);
    expect(await ask('SELECT withdrawal_no, amount, account_last4 FROM finance.withdrawal_log', [], 'viewer')).toEqual([{ withdrawal_no: 'W-1', amount: '250.50', account_last4: '5566' }]);
    for (const table of ['private_detail', 'payroll_run', 'payroll_line', 'source_document']) await expect(ask(`SELECT * FROM restricted.${table}`, [], 'viewer')).rejects.toThrow('permission denied');
    expect(await ask('SELECT code, passcode, account_number, recipient_email FROM restricted.private_detail ORDER BY code NULLS LAST')).toEqual([
      { code: '4000111122223333', passcode: '9999888877776666', account_number: null, recipient_email: null },
      { code: 'DUN-SECRET-7788', passcode: null, account_number: null, recipient_email: 'asha@x.com' },
      { code: null, passcode: null, account_number: '00112233445566', recipient_email: null },
    ]);
  });

  it('that is a list of ids keeps every id', async () => {
    const cards = [new Types.ObjectId(), new Types.ObjectId()];
    await add('giftcardorders', { order_no: 'G-1', total: 10, gift_card_ids: cards });
    await copy('giftcardorders');
    expect(await ask('SELECT gift_card_ids FROM finance.gift_card_order')).toEqual([{ gift_card_ids: cards.map(String) }]);
  });

  it('that is empty makes no row of its own', async () => {
    await add('walletwithdrawals', { withdrawal_id: 'W-2', user_id: new Types.ObjectId(), amount: 10, status: 'PENDING' });
    await add('expenses', { expense_id: 'E-1', date: at, amount: 10 });
    await add('productorders', { order_no: 'O-1', total: 10, channel: 'POD_SHOP', refund: { status: '' } });
    await add('storereturns', { return_no: 'R-1', order_no: 'O-1', refund_amount: 5 });
    await add('cointransactions', { user_id: new Types.ObjectId(), type: 'DEBIT', amount: 5, source: 'PAYMENT_REDEEM' });
    await copy('walletwithdrawals', 'expenses', 'productorders', 'storereturns', 'cointransactions');
    for (const table of ['withdrawal_allocation', 'payout_attempt', 'expense_refund', 'order_refund', 'coin_lot']) expect([table, await ask(`SELECT * FROM finance.${table}`)]).toEqual([table, []]);
    expect(await ask('SELECT account_last4 FROM finance.withdrawal')).toEqual([{ account_last4: null }]);
  });
});

describe('refunds and payouts', () => {
  it('of every shop are in one table, each named after its shop', async () => {
    const payment_id = new Types.ObjectId();
    const refund = { status: 'PENDING', amount: 99.99, coins: 5 };
    await add('productorders', { order_no: 'O-1', payment_id, total: 100, channel: 'PET_STORE', cancel_reason: 'Late', refund });
    await add('podshopreturns', { return_no: 'PR-1', order_no: 'O-2', order_id: new Types.ObjectId(), payment_id, reason: 'Broken', refund: { ...refund, status: 'PROCESSED' } });
    await add('storereturns', { return_no: 'SR-1', order_no: 'O-3', order_id: new Types.ObjectId(), payment_id, reason: 'Small', refund_amount: 12.5, refund_mode: 'COINS', refunded_at: at });
    await copy('productorders', 'podshopreturns', 'storereturns');
    expect(await ask('SELECT shop, order_no, return_no, status, amount_paise, reason FROM finance.order_refund ORDER BY order_no')).toEqual([
      { shop: 'PET_STORE', order_no: 'O-1', return_no: null, status: 'PENDING', amount_paise: '9999', reason: 'Late' },
      { shop: 'POD_SHOP', order_no: 'O-2', return_no: 'PR-1', status: 'PROCESSED', amount_paise: '9999', reason: 'Broken' },
      { shop: 'PET_STORE', order_no: 'O-3', return_no: 'SR-1', status: 'PROCESSED', amount_paise: '1250', reason: 'Small' },
    ]);
  });

  it('keep every try to send the money, the last one with its answer', async () => {
    await add('walletwithdrawals', { withdrawal_id: 'W-1', user_id: new Types.ObjectId(), amount: 10, status: 'PAID', payout: { status: 'PAID', razorpay_payout_id: 'pout_3', previous_payout_ids: ['pout_1', 'pout_2'], attempt: 3, utr: 'UTR3' } });
    await add('sendmoneytransfers', { transfer_id: 'T-1', request_id: 'q', amount: 10, payout: { status: 'FAILED', failure_reason: 'Closed account' } });
    await copy('walletwithdrawals', 'sendmoneytransfers');
    expect(await ask('SELECT subject_kind, position, status, razorpay_payout_id FROM finance.payout_attempt ORDER BY subject_kind DESC, position')).toEqual([
      { subject_kind: 'WITHDRAWAL', position: '0', status: 'REPLACED', razorpay_payout_id: 'pout_1' },
      { subject_kind: 'WITHDRAWAL', position: '1', status: 'REPLACED', razorpay_payout_id: 'pout_2' },
      { subject_kind: 'WITHDRAWAL', position: '2', status: 'PAID', razorpay_payout_id: 'pout_3' },
      { subject_kind: 'SEND_MONEY', position: '0', status: 'FAILED', razorpay_payout_id: null },
    ]);
    expect(await ask('SELECT payout_status, utr FROM finance.withdrawal_log')).toEqual([{ payout_status: 'PAID', utr: 'UTR3' }]);
  });

  it('of one pod are read together', async () => {
    const pod_id = new Types.ObjectId();
    const release = { pod_id, pod_title: 'Dog walk', kind: 'HOST_PAYMENT', requested_at: at };
    await add('paymentreleases', { ...release, release_id: 'a', status: 'APPROVED', amount_requested: 100, approved_amount: 90 });
    await add('paymentreleases', { ...release, kind: 'VENUE_BILLING', release_id: 'b', status: 'PENDING', amount_requested: 50.5 });
    await add('paymentreleases', { ...release, release_id: 'c', status: 'REJECTED', amount_requested: 1000 });
    await copy('paymentreleases');
    expect(await ask('SELECT releases::int, pending::int, requested, approved FROM finance.pod_settlement')).toEqual([{ releases: 3, pending: 1, requested: '150.50', approved: '90.00' }]);
  });
});

describe('the ledger', () => {
  const user_id = new Types.ObjectId();
  const wallet = (type: string, amount: number, balance_after: number, source: string) => add('wallettransactions', { user_id, type, amount, balance_after, source, reason: 'why' });

  it('proves each balance by its movements, and always adds up to zero', async () => {
    const card = await add('giftcards', { code: 'C-1', initial_amount: 500, balance: 0, status: 'REDEEMED' });
    await add('giftcardtransactions', { gift_card_id: card, user_id, type: 'ISSUE', amount: 500, balance_after: 500, source: 'PURCHASE' });
    await add('giftcardtransactions', { gift_card_id: card, user_id, type: 'REDEEM', amount: 500, balance_after: 0, source: 'REDEEM_TO_COINS' });
    await add('wallets', { user_id, balance: 100.1 });
    await wallet('CREDIT', 100.1, 100.1, 'POD_COMPLETION');
    await wallet('DEBIT', 40.05, 60.05, 'WITHDRAWAL');
    await wallet('CREDIT', 40.05, 100.1, 'WITHDRAWAL_REVERSAL');
    await add('coinbalances', { user_id, balance: 460, lifetime_earned: 500 });
    await add('cointransactions', { user_id, type: 'CREDIT', amount: 500, balance_after: 500, source: 'GIFT_CARD_REDEEM', expires_at: new Date('2027-12-01'), remaining: 460 });
    await add('cointransactions', { user_id, type: 'DEBIT', amount: 40, balance_after: 460, source: 'PAYMENT_REDEEM' });
    for (const { collection } of MONEY_SOURCES) await copy(collection);
    expect(await ask('SELECT account_id, balance_minor, movements_minor, ok FROM finance.balance_check ORDER BY account_id')).toEqual([
      { account_id: `GIFT_CARD:${card}:VALUE:INR`, balance_minor: '0', movements_minor: '0', ok: true },
      { account_id: `USER:${user_id}:COINS:COIN`, balance_minor: '460', movements_minor: '460', ok: true },
      { account_id: `USER:${user_id}:WALLET:INR`, balance_minor: '10010', movements_minor: '10010', ok: true },
    ]);
    expect(await ask('SELECT currency, total_minor, entries::int FROM finance.trial_balance ORDER BY currency')).toEqual([
      { currency: 'COIN', total_minor: '0', entries: 2 },
      { currency: 'INR', total_minor: '0', entries: 5 },
    ]);
    // A withdrawal that came back leaves nothing on Duncit's side of withdrawals.
    expect(await ask(`SELECT sum(amount_minor)::int AS left FROM finance.journal_line WHERE account_id = 'DUNCIT:MAIN:WITHDRAWAL:INR'`)).toEqual([{ left: 0 }]);
    expect(await ask(`SELECT owner_type, owner_ref, kind, currency FROM finance.ledger_account WHERE id = $1`, [`USER:${user_id}:WALLET:INR`])).toEqual([{ owner_type: 'USER', owner_ref: String(user_id), kind: 'WALLET', currency: 'INR' }]);
    expect(await ask('SELECT direction, why, amount, balance_after FROM finance.wallet_log WHERE amount > 50')).toEqual([{ direction: 'CREDIT', why: 'POD_COMPLETION', amount: '100.10', balance_after: '100.10' }]);
    expect(await ask('SELECT coins, remaining FROM finance.coin_log ORDER BY coins')).toEqual([{ coins: '40', remaining: null }, { coins: '500', remaining: '460' }]);
    expect(await checkFinanceDb()).toEqual([]);
  });

  it('compares each release with what reached the wallet', async () => {
    const release = (release_id: string, over: Record<string, unknown>) => add('paymentreleases', { release_id, pod_id: new Types.ObjectId(), kind: 'HOST_PAYMENT', status: 'APPROVED', amount_requested: 100, ...over });
    const credit = (release_id: string, amount: number) => add('wallettransactions', { user_id, type: 'CREDIT', amount, balance_after: amount, source: 'POD_COMPLETION', release_id });
    await release('right', { approved_amount: 90.5 });
    await credit('right', 90.5);
    await release('asked', { approved_amount: null });
    await credit('asked', 100);
    await release('waiting', { status: 'PENDING' });
    await release('unpaid', {});
    await release('short', {});
    await credit('short', 99.99);
    await credit('unknown', 5);
    await copy('paymentreleases', 'wallettransactions');
    expect(await ask('SELECT release_no, owed_paise, credited_paise FROM finance.release_check WHERE NOT ok ORDER BY release_no')).toEqual([
      { release_no: 'short', owed_paise: '10000', credited_paise: '9999' },
      { release_no: 'unknown', owed_paise: '0', credited_paise: '500' },
      { release_no: 'unpaid', owed_paise: '10000', credited_paise: '0' },
    ]);
    expect(await checkFinanceDb()).toContainEqual({ name: 'ledger: releases that differ from what reached the wallet', expected: 0, found: 3 });
  });

  it('refuses an entry with one side missing, whoever writes it', async () => {
    await wallet('CREDIT', 10, 10, 'POD_COMPLETION');
    await copy('wallettransactions');
    await expect(ask('UPDATE finance.journal_line SET amount_minor = 5 WHERE line_no = 1', [], 'app')).rejects.toThrow('do not add up to zero');
    await expect(ask('DELETE FROM finance.journal_line', [], 'app')).rejects.toThrow('permission denied');
  });
});

describe('the check', () => {
  const failed = async () => (await checkFinanceDb()).map(({ name }) => name);

  it('finds a balance without its movements, a record not copied and an amount that is off', async () => {
    const user_id = new Types.ObjectId();
    await add('wallets', { user_id, balance: 75 });
    await seedPayment();
    for (const { collection } of COPY_SOURCES) await copy(collection);
    expect(await failed()).toEqual(['ledger: balances that differ from their movements']);
    expect(await ask('SELECT expected, found, ok, failing_since IS NOT NULL AS failing FROM finance.migration_check WHERE NOT ok')).toEqual([{ expected: '0', found: '1', ok: false, failing: true }]);
    await ask('UPDATE finance.payment SET total_paise = total_paise + 1');
    await add('wallettransactions', { user_id, type: 'CREDIT', amount: 75, balance_after: 75, source: 'POD_COMPLETION' });
    expect(await failed()).toEqual(['ledger: balances that differ from their movements', 'payments: total of total_paise', 'wallettransactions: records', 'wallettransactions: total of amount_minor', 'wallettransactions: total of balance_after_minor']);
    for (const { collection } of COPY_SOURCES) await copy(collection);
    expect(await failed()).toEqual([]);
    expect(await ask('SELECT count(*)::int AS failing FROM finance.migration_check WHERE failing_since IS NOT NULL')).toEqual([{ failing: 0 }]);
  });

  it('is made once a day, and sooner after it failed', async () => {
    const lastCheck = async () => (await ask('SELECT max(checked_at) AS at FROM finance.migration_check'))[0].at as Date;
    await checkWhatIsDue(() => false);
    expect(await lastCheck()).toBeNull();
    await checkWhatIsDue(() => true);
    const first = await lastCheck();
    expect(first).not.toBeNull();
    await checkWhatIsDue(() => true);
    expect(await lastCheck()).toEqual(first);
    await ask(`UPDATE finance.migration_check SET checked_at = now() - interval '11 minutes'`);
    const older = await lastCheck();
    await checkWhatIsDue(() => true);
    expect(await lastCheck()).toEqual(older);
    await ask(`UPDATE finance.migration_check SET found = found + 1 WHERE name = 'payments: records'`);
    await checkWhatIsDue(() => true);
    expect((await lastCheck()).getTime()).toBeGreaterThan(older.getTime());
  });

  it('says so when MongoDB is not connected', async () => {
    const connection = jest.spyOn(mongoose, 'connection', 'get').mockReturnValue({ db: undefined } as never);
    await expect(checkFinanceDb()).rejects.toThrow('MongoDB is not connected');
    connection.mockRestore();
  });
});
