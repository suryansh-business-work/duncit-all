import { ID, STAMPS, same, when, type CopyTable, type MongoRecord } from './financeDb.table';

/**
 * The ledger: every movement of a wallet, of coins and of a gift card, as an entry
 * whose lines add up to zero. A plus sign is what an account received.
 *
 * An account's name says whose it is: `USER:<id>:WALLET:INR`. Duncit's own side of
 * a movement is named after why it happened: `DUNCIT:MAIN:POD_COMPLETION:INR`.
 * PostgreSQL makes an account the first time it is used.
 */
type Currency = 'INR' | 'COIN';

/** What holds a balance: whose it is, and in which currency. */
export interface Holder {
  account: (id: unknown) => string;
  currency: Currency;
  /** The field with the owner's id in a movement. */
  owner: 'user_id' | 'gift_card_id';
  /** Where MongoDB keeps the balances and their movements. */
  collections: readonly [balances: string, movements: string];
}

export const WALLET: Holder = { account: (id) => `USER:${id}:WALLET:INR`, currency: 'INR', owner: 'user_id', collections: ['wallets', 'wallettransactions'] };
export const COINS: Holder = { account: (id) => `USER:${id}:COINS:COIN`, currency: 'COIN', owner: 'user_id', collections: ['coinbalances', 'cointransactions'] };
export const GIFT_CARD: Holder = { account: (id) => `GIFT_CARD:${id}:VALUE:INR`, currency: 'INR', owner: 'gift_card_id', collections: ['giftcards', 'giftcardtransactions'] };

/** A movement that undoes another one goes back where that one came from. */
export const UNDOES: Readonly<Record<string, string>> = { WITHDRAWAL_REVERSAL: 'WITHDRAWAL' };
/** The two ways a balance goes up; every other movement takes from it. */
export const GOES_UP: ReadonlySet<string> = new Set(['CREDIT', 'ISSUE']);

/** Rupees become paise. Coins are whole already. */
const amountKind = (currency: Currency) => (currency === 'INR' ? 'paise' : 'whole');

const lines = (holder: Holder) => (record: MongoRecord): MongoRecord[] => {
  const received = Number(record.amount) * (GOES_UP.has(String(record.type)) ? 1 : -1);
  const reason = String(record.source);
  return [
    { _id: record._id, line_no: 1, account_id: holder.account(record[holder.owner]), currency: holder.currency, received },
    { _id: record._id, line_no: 2, account_id: `DUNCIT:MAIN:${UNDOES[reason] ?? reason}:${holder.currency}`, currency: holder.currency, received: -received },
  ];
};

/** One movement of a balance: what happened, and its two lines. */
export const ledgerTables = (holder: Holder): CopyTable[] => [
  {
    name: 'finance.journal_entry',
    key: ['id'],
    parent: 'id',
    made: (record) => ({ account_id: holder.account(record[holder.owner]), currency: holder.currency }),
    columns: {
      ...ID,
      account_id: ['text', 'made.account_id'],
      currency: ['text', 'made.currency'],
      direction: ['text', 'type'],
      event_type: ['text', 'source'],
      amount_minor: [amountKind(holder.currency), 'amount'],
      balance_after_minor: [amountKind(holder.currency), 'balance_after'],
      ...same('id', 'user_id', 'pod_id', 'admin_id'),
      ...same('text', 'reason', 'release_id', 'withdrawal_id', 'payment_id', 'backout_id', 'referral_id', 'gift_card_id', 'feedback_id'),
      ...same('number', 'earn_pct'),
      spend_paise: ['paise', 'spend_amount'],
      occurred_at: ['time', 'created_at'],
    },
  },
  {
    name: 'finance.journal_line',
    key: ['entry_id', 'line_no'],
    parent: 'entry_id',
    rows: lines(holder),
    columns: {
      entry_id: ['id', '_id'],
      line_no: ['whole', 'line_no'],
      ...same('text', 'account_id', 'currency'),
      amount_minor: [amountKind(holder.currency), 'received'],
    },
  },
];

/** The balance MongoDB keeps for a holder, to be proven by the movements. `owner` is the field with the holder's id. */
export const balanceTable = (holder: Holder, owner: '_id' | 'user_id'): CopyTable => ({
  name: 'finance.account_balance',
  // Not by id: PostgreSQL opens an account by itself when it writes a first movement, and then takes MongoDB's id over.
  key: ['account_id'],
  parent: 'id',
  made: (record) => ({ account_id: holder.account(record[owner]), currency: holder.currency }),
  columns: {
    ...ID,
    account_id: ['text', 'made.account_id'],
    currency: ['text', 'made.currency'],
    balance_minor: [amountKind(holder.currency), 'balance'],
    lifetime_earned: ['whole', 'lifetime_earned'],
    ...STAMPS,
  },
});

/** Coins that expire: how many each grant still has. */
export const COIN_LOT: CopyTable = {
  name: 'finance.coin_lot',
  key: ['id'],
  parent: 'id',
  rows: when((record) => record.type === 'CREDIT' && record.expires_at),
  columns: { ...ID, ...same('id', 'user_id'), coins: ['whole', 'amount'], ...same('whole', 'remaining'), ...same('time', 'expires_at', 'created_at') },
};
