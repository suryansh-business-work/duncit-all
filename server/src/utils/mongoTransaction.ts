import mongoose, { type ClientSession } from 'mongoose';
import { logs } from '@observability/log';

/**
 * Run work inside a Mongo transaction when the topology supports one.
 *
 * Atlas (production, staging) is a replica set and does; a standalone mongod
 * (local dev, mongodb-memory-server) does not, and answers any command carrying
 * a transaction number with IllegalOperation — "Transaction numbers are only
 * allowed on a replica set member or mongos".
 *
 * Support is probed ONCE per process and cached, so the same step sequence runs
 * either way and only the session handle differs. Two code paths for "with" and
 * "without" a transaction would mean the path production runs is not the path
 * anyone develops against.
 */

/** null until the first probe; then the answer for the life of the process. */
let transactionsSupported: boolean | null = null;

/** Read target for the probe. Reading a collection that does not exist is legal
 * inside a transaction, so the probe never depends on what is in the database. */
const PROBE_COLLECTION = 'txn_support_probe';

/** Error codes a topology WITHOUT transactions answers with. Anything else — a
 * stepdown, an election, a socket timeout — says nothing about the topology. */
const NO_TRANSACTION_CODES = new Set([
  20, // IllegalOperation — "Transaction numbers are only allowed on a replica set member or mongos"
  263, // OperationNotSupportedInTransaction
]);
const NO_TRANSACTION_MESSAGE = 'Transaction numbers are only allowed on a replica set';

/** True only when the failure IS the topology's answer, and so safe to cache. */
function isTopologyAnswer(error: unknown): boolean {
  const e = error as { code?: unknown; message?: unknown };
  if (typeof e?.code === 'number' && NO_TRANSACTION_CODES.has(e.code)) return true;
  return typeof e?.message === 'string' && e.message.includes(NO_TRANSACTION_MESSAGE);
}

/** @returns true/false when the topology answered, null when the probe could not
 * get an answer at all — an inconclusive probe must never be cached as "no". */
async function probeTransactionSupport(): Promise<boolean | null> {
  const db = mongoose.connection.db;
  if (!db) return null;
  const session = await mongoose.startSession();
  try {
    session.startTransaction();
    // The probe has to issue a REAL command. `startTransaction()` is bookkeeping
    // inside the driver, and aborting a transaction that never sent anything is
    // resolved locally too — so a standalone mongod would sail through a probe
    // that only starts and aborts. A read is the cheapest command that carries
    // the transaction number the standalone rejects.
    await db.collection(PROBE_COLLECTION).findOne({}, { session });
    await session.abortTransaction();
    return true;
  } catch (error) {
    return isTopologyAnswer(error) ? false : null;
  } finally {
    await session.endSession();
  }
}

/** Probe + the one log line that says which mode this process is running in. */
async function detectTransactionSupport(): Promise<boolean | null> {
  const supported = await probeTransactionSupport();
  if (supported === true) {
    logs.server.info('db', 'withTransaction', {
      msg: 'Mongo transactions available — the payment finalize core commits atomically',
      supported,
    });
    return true;
  }
  if (supported === false) {
    logs.server.warn('db', 'withTransaction', {
      msg: 'Mongo transactions unavailable (standalone mongod) — the finalize core runs without a session',
      supported,
    });
    return false;
  }
  // Not an answer, a failure. Degrading the whole process to non-atomic
  // finalization off a transient error is how a payment silently loses its
  // rollback, so this stays uncached and is retried on the next call.
  logs.server.error('db', 'withTransaction', {
    msg: 'Mongo transaction support probe was inconclusive — assuming transactions and re-probing next call',
  });
  return null;
}

/** Work in another database that belongs to a transaction and ends the way the transaction ends. Only `promise` may fail. */
export interface Companion {
  /** Called last, just before the transaction commits. When it fails, the transaction does. */
  promise(session: ClientSession): Promise<void>;
  commit(): Promise<void>;
  rollback(): Promise<void>;
  /** The transaction ended with an error, and whether MongoDB kept it may not be known. */
  unsure(): Promise<void>;
}

/** The transactions under way here, each with its companion once it has one. */
const companions = new WeakMap<ClientSession, Companion | null>();

/** The companion of a transaction under way; null when it has none yet, undefined when it did not start in `withTransaction`. */
export const companionOf = (session: ClientSession): Companion | null | undefined => companions.get(session);

export const accompany = (session: ClientSession, companion: Companion): void => {
  companions.set(session, companion);
};

/** The records a transaction has written so far: their ids, by collection. */
export type Touched = ReadonlyMap<string, ReadonlySet<unknown>>;

/** What wants to know them, just before the transaction ends. When `copy` fails, the transaction does. */
export interface TouchedFollower {
  wanted(): boolean;
  copy(session: ClientSession, records: Touched): Promise<void>;
  /** Records written outside any transaction. Nobody waits for what is done with them, and it may not fail. */
  alone(collection: string, ids: readonly unknown[]): void;
  /** Whether a write to this collection may only happen together with the other database. */
  owns(collection: string): Promise<boolean>;
  /** Something was written that nobody can tell the records of: it comes only with the copy that follows MongoDB. */
  left(): void;
}

let follower: TouchedFollower | undefined;
const touched = new WeakMap<ClientSession, { by: TouchedFollower; records: Map<string, Set<unknown>> }>();

export const followTouched = (by: TouchedFollower): void => {
  follower = by;
};

type MaybeSession = ClientSession | null | undefined;

/** Who will ask which records this transaction wrote, if anybody. */
const followerOf = (session: MaybeSession): TouchedFollower | undefined => (session && companions.has(session) && follower?.wanted() ? follower : undefined);

export const followsTouched = (session: MaybeSession): boolean => followerOf(session) !== undefined;

/** Tell that something was written which is not followed record by record. */
export const leftToTheCopy = (): void => follower?.left();

/** Remember that this transaction wrote this record. */
export function touch(session: MaybeSession, collection: string, id: unknown): void {
  if (session && !companions.has(session)) leftToTheCopy();
  const by = followerOf(session);
  if (!session || !by || !id) return;
  const { records } = touched.get(session) ?? { records: new Map<string, Set<unknown>>() };
  records.set(collection, (records.get(collection) ?? new Set()).add(id));
  touched.set(session, { by, records });
}

/** Tell that these records were just written on their own, outside a transaction. */
export function touchAlone(collection: string, ids: readonly unknown[]): void {
  if (ids.length > 0 && follower?.wanted()) follower.alone(collection, ids);
}

/** Whether somebody wants to know what is written outside a transaction. */
export const followsAlone = (): boolean => follower?.wanted() === true;

/** Whether a write to this collection has to happen in another database too, or not at all. */
export const isOwned = async (collection: string): Promise<boolean> => (await follower?.owns(collection)) === true;

async function copyTouched(session: ClientSession): Promise<void> {
  const written = touched.get(session);
  await written?.by.copy(session, written.records);
}

const release = async (session: ClientSession, how: Exclude<keyof Companion, 'promise'>): Promise<void> => {
  const companion = companions.get(session);
  companions.set(session, null);
  await companion?.[how]();
};

/**
 * Execute `fn` with a transaction session, or with `undefined` when the
 * topology has none. Callers thread the handle into every read and write they
 * perform; `{ session: undefined }` and `.session(null)` are no-ops for
 * Mongoose, so nothing has to branch on it.
 *
 * `joined` is the session of a transaction the caller is already in: the work
 * then runs inside that one, and commits or rolls back with everything else in it.
 */
export async function withTransaction<T>(
  fn: (session: ClientSession | undefined) => Promise<T>,
  joined?: ClientSession
): Promise<T> {
  if (joined) return fn(joined);
  transactionsSupported ??= await detectTransactionSupport();
  // ONLY a definite "this topology has none" runs the sequence unsessioned. An
  // inconclusive probe leaves the cache null (so the next call re-probes) and
  // still takes the transactional path — a replica set simply works, and a
  // topology that truly cannot will fail loudly instead of committing halfway.
  if (transactionsSupported === false) return fn(undefined);

  const session = await mongoose.startSession();
  try {
    // withTransaction retries the callback on TransientTransactionError and
    // WriteConflict. Everything the callback wrote is rolled back before a
    // retry, so a re-run starts from exactly the state the first attempt saw.
    const result = await session.withTransaction(
      async (current) => {
        await release(current, 'rollback');
        touched.delete(current);
        const done = await fn(current);
        await copyTouched(current);
        await companions.get(current)?.promise(current);
        return done;
      },
      { writeConcern: { w: 'majority' }, readPreference: 'primary' }
    );
    await release(session, 'commit');
    return result;
  } finally {
    await release(session, 'unsure');
    companions.delete(session);
    await session.endSession();
  }
}

/**
 * Run a write that belongs to no transaction. While another database owns the
 * collection it gets a transaction of its own, so that both keep it or neither does.
 */
export async function writeOwned<T>(collection: string, write: (session?: ClientSession) => Promise<T>): Promise<T> {
  return (await isOwned(collection)) ? withTransaction(write) : write();
}

/** Test/bootstrap hook only — forces the next call to probe the topology again. */
export function resetTransactionSupportProbe(): void {
  transactionsSupported = null;
}
