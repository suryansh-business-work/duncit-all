/** Money written in PostgreSQL itself, and the daily rehearsal that posts everything again and leaves nothing behind. */
import mongoose, { Types } from 'mongoose';
import { useFinancePostgres } from '@test/finance-postgres';
import { logs } from '@observability/log';
import { inFinanceTransaction } from '../../financeDb.client';
import { copyCollection } from '../../financeDb.copy';
import { migrateFinanceDb } from '../../financeDb.migrate';
import { postMovement, type Posting } from '../../financeDb.post';
import { accountsToReplay, replayAccount } from '../../financeDb.replay';
import { REPLAY, sweepWhatIsDue } from '../../financeDb.shadow';
import { COPY_SOURCES } from '../../financeDb.sources';
import { wipe } from './financeDb.seed';

const { ask } = useFinancePostgres();
const user = new Types.ObjectId();
const card = new Types.ObjectId();
const WALLET = `USER:${user}:WALLET:INR`;
const CARD = `GIFT_CARD:${card}:VALUE:INR`;
const newId = () => String(new Types.ObjectId());
const post = (over: Partial<Posting> = {}) =>
  inFinanceTransaction((db) => postMovement(db, { id: newId(), accountId: WALLET, currency: 'INR', direction: 'CREDIT', amount: 10_000, event: 'POD_COMPLETION', ...over }));
const take = (amount: number, over: Partial<Posting> = {}) => post({ direction: 'DEBIT', amount, event: 'WITHDRAWAL', ...over });
const balance = () => ask('SELECT balance_minor::int AS now FROM finance.account_balance').then((rows) => rows.map(({ now }) => now));
const entries = () => ask('SELECT direction, amount_minor::int AS amount, balance_after_minor::int AS left FROM finance.journal_entry ORDER BY id');
const problems = () => ask('SELECT account_id FROM finance.balance_check WHERE NOT ok UNION ALL SELECT currency FROM finance.trial_balance WHERE total_minor <> 0');

beforeAll(() => migrateFinanceDb(), 30_000);
afterEach(async () => {
  jest.restoreAllMocks();
  await wipe(ask);
});

describe('posting a movement', () => {
  it('writes the balance, the entry and both its lines', async () => {
    const at = new Date('2026-12-01T10:00:00Z');
    expect(await post({ amount: 25_050, at })).toBe(25_050);
    expect(await take(5_050)).toBe(20_000);
    expect(await post({ amount: 5_050, event: 'WITHDRAWAL_REVERSAL', undoes: 'WITHDRAWAL' })).toBe(25_050);
    expect(await balance()).toEqual([25_050]);
    expect(await entries()).toEqual([
      { direction: 'CREDIT', amount: 25_050, left: 25_050 },
      { direction: 'DEBIT', amount: 5_050, left: 20_000 },
      { direction: 'CREDIT', amount: 5_050, left: 25_050 },
    ]);
    expect(await ask('SELECT account_id, sum(amount_minor)::int AS total FROM finance.journal_line GROUP BY 1 ORDER BY 1')).toEqual([
      { account_id: 'DUNCIT:MAIN:POD_COMPLETION:INR', total: -25_050 },
      { account_id: 'DUNCIT:MAIN:WITHDRAWAL:INR', total: 0 },
      { account_id: WALLET, total: 25_050 },
    ]);
    expect(await ask('SELECT occurred_at FROM finance.journal_entry ORDER BY id LIMIT 1')).toEqual([{ occurred_at: at }]);
    expect(await problems()).toEqual([]);
  });

  it('refuses a debit that asks for more than there is, or leaves the account under its floor', async () => {
    expect(await take(1)).toBeNull();
    await post();
    expect(await take(10_001)).toBeNull();
    expect(await take(100, { floor: 10_001 })).toBeNull();
    expect(await balance()).toEqual([10_000]);
    expect(await take(10_000, { floor: 10_000 })).toBe(0);
    expect(await entries()).toHaveLength(2);
    expect(await problems()).toEqual([]);
  });

  it('happens once, however often it is asked for', async () => {
    const id = newId();
    expect(await Promise.all([1, 2, 3, 4].map(() => post({ id })))).toEqual([10_000, 10_000, 10_000, 10_000]);
    await post({ amount: 1 });
    expect(await post({ id })).toBe(10_000);
    expect(await balance()).toEqual([10_001]);
    expect(await entries()).toHaveLength(2);
  });

  it('pays only as many of the requests at once as there is money for', async () => {
    await post({ amount: 25_000 });
    const answers = await Promise.all(Array.from({ length: 8 }, () => take(10_000)));
    expect(answers.filter((left) => left !== null).sort()).toEqual([15_000, 5_000]);
    expect(await balance()).toEqual([5_000]);
    expect(await problems()).toEqual([]);
  });

  it('issues a gift card and empties it once', async () => {
    const ofCard = (direction: 'ISSUE' | 'REDEEM', event: string) => post({ accountId: CARD, direction, event, amount: 50_000 });
    expect(await ofCard('ISSUE', 'PURCHASE')).toBe(50_000);
    expect((await Promise.all([1, 2, 3].map(() => ofCard('REDEEM', 'REDEEM_TO_COINS')))).sort()).toEqual([0, null, null]);
    expect(await entries()).toEqual([
      { direction: 'ISSUE', amount: 50_000, left: 50_000 },
      { direction: 'REDEEM', amount: 50_000, left: 0 },
    ]);
    expect(await problems()).toEqual([]);
  });

  it('leaves nothing when what follows it fails', async () => {
    await expect(
      inFinanceTransaction(async (db) => {
        await postMovement(db, { id: newId(), accountId: WALLET, currency: 'INR', direction: 'CREDIT', amount: 5, event: 'POD_COMPLETION' });
        throw new Error('the pod is gone');
      })
    ).rejects.toThrow('the pod is gone');
    expect(await balance()).toEqual([]);
    expect(await entries()).toEqual([]);
  });
});

describe('the rehearsal', () => {
  const add = (collection: string, ...records: Record<string, unknown>[]) =>
    mongoose.connection.collection(collection).insertMany(records.map((record, at) => ({ user_id: user, created_at: new Date(Date.UTC(2026, 10, 1 + at)), ...record })));
  const kept = async () => (await ask('SELECT compared::int, differed::int, last_sweep_at IS NOT NULL AS swept FROM finance.shadow_read WHERE query = $1', [REPLAY]))[0];
  const snapshot = async () => [await ask('SELECT * FROM finance.account_balance ORDER BY id'), await ask('SELECT * FROM finance.journal_entry ORDER BY id'), await ask('SELECT id FROM finance.ledger_account ORDER BY id')];

  beforeEach(async () => {
    await add('wallets', { balance: 150.25 });
    await add(
      'wallettransactions',
      { type: 'CREDIT', source: 'POD_COMPLETION', amount: 200.25, balance_after: 200.25 },
      { type: 'DEBIT', source: 'WITHDRAWAL', amount: 100, balance_after: 100.25 },
      { type: 'CREDIT', source: 'WITHDRAWAL_REVERSAL', amount: 50, balance_after: 150.25 }
    );
    await add('coinbalances', { balance: 40, lifetime_earned: 40 });
    await add('cointransactions', { type: 'CREDIT', source: 'ADMIN_GRANT', amount: 40, balance_after: 40 });
    await add(
      'giftcardtransactions',
      { gift_card_id: card, type: 'ISSUE', source: 'PURCHASE', amount: 500, balance_after: 500 },
      { gift_card_id: card, type: 'REDEEM', source: 'REDEEM_TO_COINS', amount: 500, balance_after: 0 }
    );
    for (const collection of ['wallets', 'wallettransactions', 'coinbalances', 'cointransactions', 'giftcardtransactions']) {
      await copyCollection(COPY_SOURCES.find((source) => source.collection === collection)!);
    }
  });

  it('comes to the balances MongoDB came to, and leaves no trace', async () => {
    const before = await snapshot();
    expect((await accountsToReplay()).sort()).toEqual([CARD, `USER:${user}:COINS:COIN`, WALLET]);
    expect(await replayAccount(CARD)).toEqual({ posted: 2, differs: [] });
    expect(await replayAccount(WALLET)).toEqual({ posted: 3, differs: [] });
    expect(await replayAccount(`USER:${user}:COINS:COIN`)).toEqual({ posted: 1, differs: [] });
    expect(await snapshot()).toEqual(before);
  });

  it('is made once a day with the other questions, and counts every movement', async () => {
    await sweepWhatIsDue([], () => true);
    await sweepWhatIsDue([], () => true);
    expect(await kept()).toEqual({ compared: 6, differed: 0, swept: true });
  });

  it('says which movement would have been refused or left another balance', async () => {
    jest.spyOn(logs.server, 'warn').mockImplementation(() => undefined);
    const ids = (await ask('SELECT id FROM finance.journal_entry WHERE account_id = $1 ORDER BY occurred_at', [WALLET])).map(({ id }) => id);
    await ask('UPDATE finance.journal_entry SET amount_minor = 100 WHERE id = $1', [ids[0]]);
    expect(await replayAccount(WALLET)).toEqual({ posted: 3, differs: [`${ids[0]}.balance_after`, `${ids[1]} is refused`, `${ids[2]}.balance_after`] });
    await sweepWhatIsDue([], () => true);
    expect(await kept()).toEqual({ compared: 6, differed: 1, swept: true });
    expect(await ask('SELECT user_id, fields FROM finance.shadow_difference')).toEqual([{ user_id: String(user), fields: expect.stringContaining('is refused') }]);
  });

  it('does not hide that PostgreSQL failed', async () => {
    await ask('ALTER TABLE finance.journal_line ADD CONSTRAINT closed CHECK (false) NOT VALID');
    await expect(replayAccount(WALLET)).rejects.toThrow('closed');
    const error = jest.spyOn(logs.server, 'error').mockImplementation(() => undefined);
    jest.spyOn(logs.server, 'warn').mockImplementation(() => undefined);
    await sweepWhatIsDue([], () => true);
    await ask('ALTER TABLE finance.journal_line DROP CONSTRAINT closed');
    expect(error).toHaveBeenCalledTimes(3);
    expect(await ask('SELECT user_id, count(*)::int AS times, fields FROM finance.shadow_difference GROUP BY 1, 3 ORDER BY 1')).toEqual([
      { user_id: String(user), times: 2, fields: 'could not be compared' },
      { user_id: String(card), times: 1, fields: 'could not be compared' },
    ]);
  });
});
