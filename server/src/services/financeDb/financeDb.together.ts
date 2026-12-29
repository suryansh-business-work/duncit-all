import { Types, type ClientSession } from 'mongoose';
import { logs } from '@observability/log';
import { accompany, companionOf } from '@utils/mongoTransaction';
import { toPaise } from '@utils/money';
import { financeDbConfigured, openFinanceTransaction, paymentsDb, type FinanceTransaction } from './financeDb.client';
import { lockForWriting } from './financeDb.copy';
import { UNDOES, type Holder } from './financeDb.ledger';
import { postMovement, type Posting } from './financeDb.post';
import { keepOutcome } from './financeDb.shadow';

/**
 * Every movement of a wallet, of coins and of a gift card written in PostgreSQL in
 * the same moment as in MongoDB. The PostgreSQL transaction stays open beside the
 * MongoDB one, and ends the way that one ends.
 *
 * Nothing here can stop a payment. When PostgreSQL is away, or comes to another
 * balance, its part is undone and MongoDB goes on alone; the copy then brings the
 * movement a moment later, as it does while the switch is off.
 */
export const TOGETHER = 'movements written together';

/** A movement as MongoDB has just written it, in rupees or coins. */
export interface WrittenMovement extends Pick<Posting, 'direction' | 'floor'> {
  /** The id of its ledger row, which both databases share. */
  id: Types.ObjectId;
  /** Whose wallet or coins, or which gift card. */
  owner: Types.ObjectId;
  amount: number;
  source: string;
  balanceAfter: number;
}

/** How long the switch is not looked at again after it was found off. */
const OFF_MS = 10_000;
/** How long PostgreSQL is left alone after it failed, so that no payment waits for it again and again. */
const AWAY_MS = 30_000;

let quietUntil = 0;

/** Look at the switch at once, however recently it was found off. For tests. */
export function askTheSwitchAgain(): void {
  quietUntil = 0;
}

/** The PostgreSQL side of one MongoDB transaction. */
class Beside {
  private written = 0;
  private readonly differs: string[] = [];
  private open = true;

  constructor(private readonly tx: FinanceTransaction) {}

  async write(holder: Holder, { id, owner, amount, source, balanceAfter, direction, floor }: WrittenMovement): Promise<void> {
    if (!this.open) return;
    const units = holder.currency === 'INR' ? toPaise : Number;
    const posting = {
      id: String(id),
      accountId: holder.account(owner),
      currency: holder.currency,
      direction,
      amount: units(amount),
      event: source,
      undoes: UNDOES[source],
      floor: floor && units(floor),
    };
    try {
      await lockForWriting(this.tx.db, holder.collections);
      await this.tx.db.query('SAVEPOINT movement');
      const left = await postMovement(this.tx.db, posting);
      this.written += 1;
      if (left === units(balanceAfter)) return;
      await this.tx.db.query('ROLLBACK TO SAVEPOINT movement');
      this.differs.push(left === null ? `${id} is refused` : `${id}.balance_after`);
    } catch (error) {
      this.open = false;
      this.tx.abandon();
      leaveAlone(error);
    }
  }

  async commit(): Promise<void> {
    if (!this.open) return;
    this.open = false;
    try {
      await this.tx.commit();
      await keepOutcome(TOGETHER, '', this.differs, this.written);
    } catch (error) {
      leaveAlone(error);
    }
  }

  async rollback(): Promise<void> {
    if (!this.open) return;
    this.open = false;
    await this.tx.rollback();
  }
}

function leaveAlone(error: unknown): void {
  quietUntil = Date.now() + AWAY_MS;
  logs.server.error('financeDb', 'writeTogether', { error, msg: 'PostgreSQL did not take a movement; the copy brings it later' });
}

/** Open the PostgreSQL side of this transaction, or answer null when the switch is off. */
async function openBeside(): Promise<Beside | null> {
  const tx = await openFinanceTransaction(paymentsDb());
  try {
    const { rows } = await tx.db.query<{ together: boolean }>("SELECT together FROM finance.write_switch WHERE flow = 'balances'");
    if (rows[0]?.together) return new Beside(tx);
  } catch (error) {
    await tx.rollback();
    throw error;
  }
  quietUntil = Date.now() + OFF_MS;
  await tx.rollback();
  return null;
}

/** Write a movement in PostgreSQL too. Call it last, with the session MongoDB has just written it in. It never fails. */
export async function writeTogether(session: ClientSession | undefined, holder: Holder, movement: WrittenMovement): Promise<void> {
  if (!session || !financeDbConfigured()) return;
  let beside = companionOf(session);
  if (beside === null && Date.now() >= quietUntil) {
    try {
      beside = await openBeside();
      if (beside) accompany(session, beside);
    } catch (error) {
      leaveAlone(error);
    }
  }
  if (beside instanceof Beside) await beside.write(holder, movement);
}
