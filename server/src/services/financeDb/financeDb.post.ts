import type { PoolClient } from 'pg';
import { GOES_UP } from './financeDb.ledger';

/** One change of a wallet, a coin balance or a gift card's value. Amounts are whole paise, or whole coins. */
export interface Posting {
  /** The id of the entry, a new one for every movement. Posting it again changes nothing. */
  id: string;
  accountId: string;
  currency: 'INR' | 'COIN';
  /** A gift card is issued and redeemed; everything else is credited and debited. */
  direction: 'CREDIT' | 'DEBIT' | 'ISSUE' | 'REDEEM';
  amount: number;
  /** Why, as `event_type` of the entry; the other side of the movement is Duncit's own account for it. */
  event: string;
  /** Where the other side is, when this movement undoes one with another reason. */
  undoes?: string;
  /** A debit needs at least this much in the account, and always at least its own amount. */
  floor?: number;
  at?: Date;
}

/**
 * Write one movement in PostgreSQL: the balance, its entry and the entry's two
 * lines. Run it inside `inFinanceTransaction`, so that all of it is kept or none.
 * The balance is changed by one guarded statement that locks its row, so two
 * debits at once can never both take the same money.
 *
 * Answers the balance it left, or null and nothing written when a debit asks for more than is there.
 */
export async function postMovement(db: PoolClient, { id, accountId, currency, direction, amount, event, undoes, floor = 0, at = new Date() }: Posting): Promise<number | null> {
  const goesUp = GOES_UP.has(direction);
  const received = goesUp ? amount : -amount;
  if (goesUp) {
    await db.query('INSERT INTO finance.account_balance (id, account_id, currency, balance_minor, created_at) VALUES ($1, $2, $3, 0, $4) ON CONFLICT (account_id) DO NOTHING', [
      id,
      accountId,
      currency,
      at,
    ]);
  }
  // The lock comes first: a repeat that waited here then finds the entry of the first one.
  await db.query('SELECT FROM finance.account_balance WHERE account_id = $1 FOR UPDATE', [accountId]);
  const { rows: before } = await db.query<{ balance: number }>('SELECT balance_after_minor AS balance FROM finance.journal_entry WHERE id = $1', [id]);
  if (before.length > 0) return before[0].balance;
  const { rows: after } = await db.query<{ balance: number }>(
    `UPDATE finance.account_balance SET balance_minor = balance_minor + $2, updated_at = $4
     WHERE account_id = $1 AND balance_minor >= $3 RETURNING balance_minor AS balance`,
    [accountId, received, goesUp ? Number.MIN_SAFE_INTEGER : Math.max(amount, floor), at]
  );
  if (after.length === 0) return null;
  await db.query(
    `INSERT INTO finance.journal_entry (id, account_id, currency, direction, event_type, amount_minor, balance_after_minor, occurred_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [id, accountId, currency, direction, event, amount, after[0].balance, at]
  );
  await db.query('INSERT INTO finance.journal_line (entry_id, line_no, account_id, currency, amount_minor) VALUES ($1, 1, $2, $3, $4), ($1, 2, $5, $3, $6)', [
    id,
    accountId,
    currency,
    received,
    `DUNCIT:MAIN:${undoes ?? event}:${currency}`,
    -received,
  ]);
  return after[0].balance;
}
