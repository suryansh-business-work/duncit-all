import { GraphQLError } from 'graphql';
import mongoose, { Types, type ClientSession } from 'mongoose';
import { logs } from '@observability/log';
import { accompany, companionOf, followTouched, type Touched } from '@utils/mongoTransaction';
import { toPaise } from '@utils/money';
import { financeDb, financeDbConfigured, openFinanceTransaction, paymentsDb, type FinanceTransaction } from './financeDb.client';
import { brokenRules, copyAlone, copyFromTransaction, keepFromTransaction, lockForWriting } from './financeDb.copy';
import { UNDOES, type Holder } from './financeDb.ledger';
import { OWNS, forgetOwner, knownToOwn, learnOwner, newPromise, notePromise, ownerAway, ownsNow, ownsWhileAway, settle } from './financeDb.owner';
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
 *
 * The other financial records go the same way. There PostgreSQL disagrees when a
 * record breaks a rule of money (`finance.broken_rule`) or does not fit its table.
 *
 * While PostgreSQL owns the records (`financeDb.owner.ts`) nothing goes on alone:
 * what it cannot promise to keep does not happen.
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
/**
 * How long PostgreSQL is left alone after it failed, so that no payment waits for
 * it again and again: a moment at first, twice as long each time it fails again.
 */
const FIRST_AWAY_MS = 1_000;
const AWAY_MS = 30_000;

/** How often what PostgreSQL disagrees with is tried again: the copy may be in the middle of bringing something earlier. */
const TRIES = 4;
export const TRY_AGAIN_MS = 250;
/** How many of the last movements of an account are looked for in PostgreSQL, to know whether it is behind. */
const LAST_MOVEMENTS = 50;

let quietUntil = 0;
let awayMs = FIRST_AWAY_MS;
/** The same for a balance that is read: PostgreSQL may take part in the writing and not decide. */
let readsQuietUntil = 0;
/** How often PostgreSQL has disagreed with each transaction under way. */
const refusals = new WeakMap<ClientSession, number>();

/** The same for records written outside a transaction. */
let aloneQuietUntil = 0;

/** How long what was not written here right away may take to come with the copy. */
const BEHIND_MS = 10_000;
/** How long somebody who wants to read waits for records that are being copied. */
const ARRIVES_MS = 500;
let behindUntil = 0;

/** Something was written that PostgreSQL gets only with the copy. */
const leftToTheCopy = () => {
  behindUntil = Date.now() + BEHIND_MS;
};

/** Look at the switch at once, however recently it was found off. For tests. */
export function askTheSwitchAgain(): void {
  quietUntil = 0;
  awayMs = FIRST_AWAY_MS;
  aloneQuietUntil = 0;
  readsQuietUntil = 0;
  behindUntil = 0;
  forgetOwner();
}

interface Switches {
  /** Movements of balances are written here too. */
  balances: boolean;
  /** And PostgreSQL has the last word on them. */
  decides: boolean;
  /** Every other financial record is written here too. */
  records: boolean;
  /** And a transaction that breaks a rule of money does not happen. */
  rules: boolean;
  /** And neither does one PostgreSQL cannot promise to keep. */
  owns: boolean;
}

let counting: Promise<void> = Promise.resolve();

/** Count what was written, one after the other and after the person has their answer: they all add to the same row. */
function countLater(query: string, differs: readonly string[], written: number): void {
  counting = counting
    .then(() => keepOutcome(query, '', differs, written))
    .catch((error: unknown) => logs.server.warn('financeDb', 'writeTogether', { query, error, msg: 'What was written together was not counted' }));
}

/** Resolves once everything written so far has been counted. For tests. */
export const allCounted = (): Promise<void> => counting;

/** The PostgreSQL side of one MongoDB transaction. */
class Beside {
  private written = 0;
  private copied = 0;
  private readonly differs: string[] = [];
  private readonly broken: string[] = [];
  private readonly locked = new Set<string>();
  private open = true;
  /** What PostgreSQL's promise to keep this transaction goes by, once it has given it. */
  private promised: string | undefined;

  constructor(
    private readonly tx: FinanceTransaction,
    readonly on: Switches
  ) {}

  /** Keep the copy of these collections waiting, each asked for once. */
  private async lock(collections: readonly string[]): Promise<void> {
    const more = collections.filter((collection) => !this.locked.has(collection));
    if (more.length === 0) return;
    await lockForWriting(this.tx.db, more);
    more.forEach((collection) => this.locked.add(collection));
  }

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
      await this.lock(holder.collections);
      await this.tx.db.query('SAVEPOINT movement');
      const left = await postMovement(this.tx.db, posting);
      this.written += 1;
      if (left === units(balanceAfter)) return undefined;
      await this.tx.db.query('ROLLBACK TO SAVEPOINT movement');
      const differs = left === null ? `${id} is refused` : `${id}.balance_after`;
      this.differs.push(differs);
      return differs;
    } catch (error) {
      this.giveUp(error);
      return undefined;
    }
  }

  /** PostgreSQL has failed: MongoDB goes on alone, or not at all when PostgreSQL owns the records. */
  private giveUp(error: unknown): void {
    this.open = false;
    this.tx.abandon();
    // Another transaction was in the way in MongoDB, which starts this one again.
    if (this.on.owns && error instanceof mongoose.mongo.MongoError) throw error;
    leaveAlone(error);
    if (this.on.owns) throw ownerAway();
  }

  /** Copy the records MongoDB is about to keep. Answers what is wrong with them, if anything. */
  async copy(session: ClientSession, records: Touched): Promise<string | undefined> {
    if (!this.open) return undefined;
    try {
      const written: string[] = [];
      const sources = COPY_SOURCES.filter(({ collection }) => records.has(collection));
      await this.lock(sources.map(({ collection }) => collection));
      for (const source of sources) {
        const ids = [...(records.get(source.collection) ?? [])];
        this.broken.push(...(await (this.on.owns ? keepFromTransaction : copyFromTransaction)(this.tx.db, source, ids, session)));
        written.push(...ids.map(String));
      }
      this.copied = written.length;
      this.broken.push(...(await brokenRules(this.tx.db, written)));
    } catch (error) {
      this.giveUp(error);
      return undefined;
    }
    return this.broken[0];
  }

  async promise(session: ClientSession): Promise<void> {
    if (!this.open || !this.on.owns) return;
    const id = newPromise();
    await notePromise(id, session);
    this.promised = id;
    this.open = false;
    try {
      await this.tx.promise(id);
    } catch (error) {
      leaveAlone(error);
      throw ownerAway();
    }
  }

  async commit(): Promise<void> {
    if (!this.open && !this.promised) return;
    this.open = false;
    try {
      await (this.promised ? settle(this.promised, 'COMMIT') : this.tx.commit());
      awayMs = FIRST_AWAY_MS;
      if (this.written > 0) countLater(TOGETHER, this.differs, this.written);
      if (this.copied > 0) countLater(RECORDS, this.broken, this.copied);
    } catch (error) {
      // A promise is kept a moment later, by whoever finds it (settleLeftBehind).
      leaveAlone(error);
    }
  }

  async rollback(): Promise<void> {
    if (this.promised) await settle(this.promised, 'ROLLBACK').catch(leaveAlone);
    if (!this.open) return;
    this.open = false;
    await this.tx.rollback();
  }

  /** A promise stays: the note in MongoDB tells whoever finds it what became of the transaction. */
  async unsure(): Promise<void> {
    if (!this.promised) await this.rollback();
  }
}

function leaveAlone(error: unknown): void {
  // Those that were under way together fail together: that is one failure.
  if (Date.now() >= quietUntil) {
    quietUntil = Date.now() + awayMs;
    awayMs = Math.min(awayMs * 2, AWAY_MS);
  }
  readsQuietUntil = quietUntil;
  logs.server.error('financeDb', 'writeTogether', { error, msg: 'PostgreSQL did not follow a transaction; the copy brings it later' });
}

/** What is written down, and what the person is told. */
interface Refusal {
  query: string;
  message: string;
  code: string;
}

const BALANCE: Refusal = { query: TOGETHER, message: 'Your balance is still being updated. Please try again in a few minutes.', code: 'BALANCE_NOT_READY' };
const RULE: Refusal = { query: RECORDS, message: 'The amounts do not add up, so nothing was changed. Please try again, or contact support.', code: 'MONEY_RULE_BROKEN' };

/**
 * Whether PostgreSQL does not know a movement of this account that MongoDB has kept.
 * It is then behind, as after it was away, and what it says about the balance means nothing.
 */
async function isBehind({ collections, owner: field }: Holder, owner: Types.ObjectId): Promise<boolean> {
  const kept = await mongoose.connection
    .collection(collections[1])
    .find({ [field]: owner }, { projection: { _id: 1 } })
    .sort({ created_at: -1 })
    .limit(LAST_MOVEMENTS)
    .toArray();
  const { rows } = await paymentsDb().query<{ known: number }>('SELECT count(*) AS known FROM finance.journal_entry WHERE id = ANY ($1)', [kept.map(({ _id }) => String(_id))]);
  return rows[0].known < kept.length;
}

/**
 * End a transaction PostgreSQL disagrees with. MongoDB starts it again after a
 * moment, for the copy may be about to bring what PostgreSQL does not know yet;
 * when that does not help, the person is told.
 */
async function refuse(session: ClientSession, beside: Beside, differs: string, { query, message, code }: Refusal = BALANCE): Promise<never> {
  // First of all, for the copy waits for this transaction.
  await beside.rollback();
  const tries = (refusals.get(session) ?? 0) + 1;
  refusals.set(session, tries);
  if (tries <= TRIES) {
    await new Promise((resolve) => setTimeout(resolve, TRY_AGAIN_MS));
    const again = new mongoose.mongo.MongoError('PostgreSQL does not agree');
    again.addErrorLabel('TransientTransactionError');
    throw again;
  }
  await keepOutcome(query, '', [differs]).catch(leaveAlone);
  throw new GraphQLError(message, { extensions: { code } });
}

/** Open the PostgreSQL side of this transaction, or answer null when the switch is off. */
async function openBeside(): Promise<Beside | null> {
  const tx = await openFinanceTransaction(paymentsDb());
  try {
    const { rows } = await tx.db.query<{ flow: string; decides: boolean; owns: boolean }>(`SELECT flow, decides, ${OWNS} AS owns FROM finance.write_switch WHERE together AND flow IN ('balances', 'records')`);
    const balances = rows.find(({ flow }) => flow === 'balances');
    const records = rows.find(({ flow }) => flow === 'records');
    const owns = !!records?.owns;
    await learnOwner(owns);
    if (rows.length > 0) return new Beside(tx, { balances: !!balances, decides: !!balances?.decides, records: !!records, rules: !!records?.decides, owns });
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
  if (known !== null || (Date.now() < quietUntil && !knownToOwn())) return null;
  try {
    const beside = await openBeside();
    if (beside) accompany(session, beside);
    return beside;
  } catch (error) {
    leaveAlone(error);
    if (await ownsWhileAway()) throw ownerAway();
    return null;
  }
}

/** At most this many are copied at once; the rest is left to the copy, which comes within a second anyway. */
const MAX_ALONE = 5;
const alone = new Set<Promise<void>>();

/** Resolves once every record written outside a transaction so far has been copied. For tests. */
export async function allCopied(): Promise<void> {
  await Promise.all(alone);
}

async function copyWrittenAlone(collection: string, ids: readonly unknown[]): Promise<void> {
  const source = COPY_SOURCES.find((one) => one.collection === collection);
  if (!source) return;
  try {
    const { rows } = await financeDb().query("SELECT FROM finance.write_switch WHERE flow = 'records' AND together");
    if (rows.length === 0) aloneQuietUntil = Date.now() + OFF_MS;
    else countLater(RECORDS, await copyAlone(source, ids), ids.length);
  } catch (error) {
    aloneQuietUntil = Date.now() + AWAY_MS;
    logs.server.warn('financeDb', 'writeTogether', { error, collection, msg: 'PostgreSQL did not follow a record; the copy brings it later' });
  }
}

followTouched({
  wanted: () => financeDbConfigured() && (Date.now() >= quietUntil || knownToOwn()),
  owns: async (collection) => COPY_SOURCES.some((source) => source.collection === collection) && ownsNow(),
  async copy(session, records) {
    const beside = await besideOf(session);
    if (!beside?.on.records) return;
    const wrong = await beside.copy(session, records);
    if (wrong && beside.on.rules) await refuse(session, beside, wrong, RULE);
  },
  alone(collection, ids) {
    if (Date.now() < aloneQuietUntil) return;
    if (alone.size >= MAX_ALONE) return leftToTheCopy();
    const copied = copyWrittenAlone(collection, ids).finally(() => alone.delete(copied));
    alone.add(copied);
  },
  left: leftToTheCopy,
});

/**
 * Whether PostgreSQL has every financial record this server has written, so that
 * nobody who has just changed something is shown what it was before. Waits a
 * moment for records that are on their way.
 */
export async function writesArrived(): Promise<boolean> {
  if (alone.size > 0) {
    let timer: NodeJS.Timeout | undefined;
    const late = new Promise<boolean>((resolve) => {
      timer = setTimeout(() => resolve(false), ARRIVES_MS);
    });
    const arrived = await Promise.race([allCopied().then(() => true), late]);
    clearTimeout(timer);
    if (!arrived) return false;
  }
  // While PostgreSQL was left alone nothing was written there, and what was missed comes with the copy.
  return Date.now() >= Math.max(behindUntil, quietUntil + BEHIND_MS, aloneQuietUntil + BEHIND_MS);
}

/** Write a movement in PostgreSQL too. Call it last, with the session MongoDB has just written it in. It fails only when PostgreSQL decides and says no. */
export async function writeTogether(session: ClientSession | undefined, holder: Holder, movement: WrittenMovement): Promise<void> {
  if (!session || !financeDbConfigured()) return;
  const beside = await besideOf(session);
  if (!beside?.on.balances) return;
  const differs = await beside.write(holder, movement);
  if (!differs || !beside.on.decides) return;
  // The copy brings nothing PostgreSQL owns: what it does not know yet is on its way to be kept.
  if (beside.on.owns) return refuse(session, beside, differs);
  // Not a disagreement: MongoDB goes on alone at once, and the copy brings this movement with the ones before it.
  await beside.rollback();
  leftToTheCopy();
  const behind = await isBehind(holder, movement.owner).catch((error: unknown) => {
    leaveAlone(error);
    return true;
  });
  if (!behind) await refuse(session, beside, differs);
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
