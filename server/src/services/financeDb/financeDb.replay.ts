import { Types } from 'mongoose';
import { financeDb, inFinanceTransaction } from './financeDb.client';
import { UNDOES } from './financeDb.ledger';
import { postMovement, type Posting } from './financeDb.post';

/**
 * The rehearsal of the day PostgreSQL keeps the balances: every movement a person
 * or a gift card ever had is posted again, in order, by the code that will do it then, and must
 * leave the balance MongoDB left. It runs in a transaction that is always undone.
 */
class Undo extends Error {}

type Entry = Pick<Posting, 'currency' | 'direction' | 'amount' | 'event'> & { id: string; balance: number | null; at: Date };

/** Every wallet, coin account and gift card that ever moved. */
export async function accountsToReplay(): Promise<string[]> {
  const { rows } = await financeDb().query<{ account_id: string }>(`SELECT DISTINCT account_id FROM finance.journal_entry WHERE account_id LIKE 'USER:%' OR account_id LIKE 'GIFT_CARD:%'`);
  return rows.map(({ account_id }) => account_id);
}

/** Post one account's movements again. Answers how many there were, and those that were refused or left another balance. */
export async function replayAccount(accountId: string): Promise<{ posted: number; differs: string[] }> {
  const differs: string[] = [];
  const { rows: entries } = await financeDb().query<Entry>(
    `SELECT id, currency, direction, amount_minor AS amount, event_type AS event, balance_after_minor AS balance, occurred_at AS at
     FROM finance.journal_entry WHERE account_id = $1 ORDER BY occurred_at, id`,
    [accountId]
  );
  const rehearsal = `REPLAY:${accountId}`;
  try {
    await inFinanceTransaction(async (db) => {
      for (const { id, balance, ...movement } of entries) {
        const left = await postMovement(db, { ...movement, id: String(new Types.ObjectId()), accountId: rehearsal, undoes: UNDOES[movement.event] });
        if (left === null) differs.push(`${id} is refused`);
        else if (left !== balance) differs.push(`${id}.balance_after`);
      }
      throw new Undo();
    });
  } catch (error) {
    if (!(error instanceof Undo)) throw error;
  }
  return { posted: entries.length, differs };
}
