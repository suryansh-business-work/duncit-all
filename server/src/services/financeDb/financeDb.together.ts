import { GraphQLError } from 'graphql';
import mongoose, { Types, type ClientSession } from 'mongoose';
import { logs } from '@observability/log';
import { accompany, companionOf, followTouched, type Touched } from '@utils/mongoTransaction';
import { toPaise } from '@utils/money';
import { financeDbConfigured, openFinanceTransaction, paymentsDb, type FinanceTransaction } from './financeDb.client';
import { copyFromTransaction, lockForWriting } from './financeDb.copy';
import { UNDOES, type Holder } from './financeDb.ledger';
import { postMovement, type Posting } from './financeDb.post';
import { keepOutcome } from './financeDb.shadow';
import { COPY_SOURCES } from './financeDb.sources';

/**
 * Every movement of a wallet, of coins and of a gift card written in PostgreSQL in
 * the same moment as in MongoDB. The PostgreSQL transaction stays open beside the
 * MongoDB one, and ends the way that one ends.
 *
 * PostgreSQL being away never stops a payment: MongoDB goes on alone, and the copy
 * brings the movement a moment later, as it does while the switch is off. The same
 * happens when PostgreSQL comes to another balance, unless it decides
 * (`write_switch.decides`): then the movement does not happen in either database.
 */
export const TOGETHER = 'movements written together';
/** The same for every other financial record a transaction writes. */
export const RECORDS = 'records written together';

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

/** How often a movement PostgreSQL disagrees with is tried again: the copy may still be bringing an earlier one. */
const TRIES = 4;
const TRY_AGAIN_MS = 1_000;

let quietUntil = 0;
/** The same for a balance that is read: PostgreSQL may take part in the writing and not decide. */
let readsQuietUntil = 0;
/** How often PostgreSQL has disagreed with each transaction under way. */
const refusals = new WeakMap<ClientSession, number>();

/** Look at the switch at once, however recently it was found off. For tests. */
export function askTheSwitchAgain(): void {
  quietUntil = 0;
  readsQuietUntil = 0;
}

interface Switches {
  /** Movements of balances are written here too. */
  balances: boolean;
  /** And PostgreSQL has the last word on them. */
  decides: boolean;
  /** Every other financial record is written here too. */
  records: boolean;
}

/** The PostgreSQL side of one MongoDB transaction. */
class Beside {
  private written = 0;
  private copied = 0;
  private readonly differs: string[] = [];
  private open = true;

  constructor(
    private readonly tx: FinanceTransaction,
    readonly on: Switches
  ) {}

  /** Answers what PostgreSQL says differently, if anything; that movement is then not in it. */
  async write(holder: Holder, { id, owner, amount, source, balanceAfter, direction, floor }: WrittenMovement): Promise<string | undefined> {
    if (!this.open) return undefined;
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
      if (left === units(balanceAfter)) return undefined;
      await this.tx.db.query('ROLLBACK TO SAVEPOINT movement');
      const differs = left === null ? `${id} is refused` : `${id}.balance_after`;
      this.differs.push(differs);
      return differs;
    } catch (error) {
      this.open = false;
      this.tx.abandon();
      leaveAlone(error);
      return undefined;
    }
  }

  /** Copy the records MongoDB is about to keep. */
  async copy(session: ClientSession, records: Touched): Promise<void> {
    if (!this.open) return;
    try {
      for (const source of COPY_SOURCES) {
        const ids = [...(records.get(source.collection) ?? [])];
        if (ids.length > 0) await copyFromTransaction(this.tx.db, source, ids, session);
        this.copied += ids.length;
      }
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
      if (this.written > 0) await keepOutcome(TOGETHER, '', this.differs, this.written);
      if (this.copied > 0) await keepOutcome(RECORDS, '', [], this.copied);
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
  readsQuietUntil = quietUntil;
  logs.server.error('financeDb', 'writeTogether', { error, msg: 'PostgreSQL did not follow a transaction; the copy brings it later' });
}

/**
 * End a transaction PostgreSQL disagrees with. MongoDB starts it again after a
 * moment, for the copy may be about to bring what PostgreSQL does not know yet;
 * when that does not help, the person is told.
 */
async function refuse(session: ClientSession, beside: Beside, differs: string): Promise<never> {
  // First of all, for the copy waits for this transaction.
  await beside.rollback();
  const tries = (refusals.get(session) ?? 0) + 1;
  refusals.set(session, tries);
  if (tries <= TRIES) {
    await new Promise((resolve) => setTimeout(resolve, TRY_AGAIN_MS));
    const again = new mongoose.mongo.MongoError('PostgreSQL has another balance');
    again.addErrorLabel('TransientTransactionError');
    throw again;
  }
  await keepOutcome(TOGETHER, '', [differs]).catch(leaveAlone);
  throw new GraphQLError('Your balance is still being updated. Please try again in a few minutes.', { extensions: { code: 'BALANCE_NOT_READY' } });
}

/** Open the PostgreSQL side of this transaction, or answer null when the switch is off. */
async function openBeside(): Promise<Beside | null> {
  const tx = await openFinanceTransaction(paymentsDb());
  try {
    const { rows } = await tx.db.query<{ flow: string; decides: boolean }>('SELECT flow, decides FROM finance.write_switch WHERE together');
    const balances = rows.find(({ flow }) => flow === 'balances');
    const records = rows.some(({ flow }) => flow === 'records');
    if (balances || records) return new Beside(tx, { balances: !!balances, decides: !!balances?.decides, records });
  } catch (error) {
    await tx.rollback();
    throw error;
  }
  quietUntil = Date.now() + OFF_MS;
  await tx.rollback();
  return null;
}

/** The PostgreSQL side of a transaction under way, opened the first time it is asked for. */
async function besideOf(session: ClientSession): Promise<Beside | null> {
  const known = companionOf(session);
  if (known instanceof Beside) return known;
  if (known !== null || Date.now() < quietUntil) return null;
  try {
    const beside = await openBeside();
    if (beside) accompany(session, beside);
    return beside;
  } catch (error) {
    leaveAlone(error);
    return null;
  }
}

followTouched({
  wanted: () => financeDbConfigured() && Date.now() >= quietUntil,
  async copy(session, records) {
    const beside = await besideOf(session);
    if (beside?.on.records) await beside.copy(session, records);
  },
});

/** Write a movement in PostgreSQL too. Call it last, with the session MongoDB has just written it in. It fails only when PostgreSQL decides and says no. */
export async function writeTogether(session: ClientSession | undefined, holder: Holder, movement: WrittenMovement): Promise<void> {
  if (!session || !financeDbConfigured()) return;
  const beside = await besideOf(session);
  if (!beside?.on.balances) return;
  const differs = await beside.write(holder, movement);
  if (differs && beside.on.decides) await refuse(session, beside, differs);
}

/**
 * The balance PostgreSQL has, in rupees or coins, while it is the one that decides.
 * Null when MongoDB is to be asked: PostgreSQL does not decide, does not answer, or never had the account.
 */
export async function decidedBalance(holder: Holder, owner: unknown): Promise<number | null> {
  if (!financeDbConfigured() || Date.now() < readsQuietUntil) return null;
  try {
    const { rows } = await paymentsDb().query<{ decides: boolean; balance: number | null }>(
      `SELECT decides, balance_minor AS balance FROM finance.write_switch
       LEFT JOIN finance.account_balance ON account_id = $1 WHERE flow = 'balances'`,
      [holder.account(owner)]
    );
    if (rows[0]?.decides) return rows[0].balance === null ? null : fromUnits(holder, rows[0].balance);
    readsQuietUntil = Date.now() + OFF_MS;
  } catch (error) {
    leaveAlone(error);
  }
  return null;
}

/** Paise back to rupees; coins are whole. */
const fromUnits = ({ currency }: Holder, units: number): number => (currency === 'INR' ? units / 100 : units);
