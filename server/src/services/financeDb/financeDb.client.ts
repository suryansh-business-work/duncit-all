import { Client, Pool, types, type PoolClient, type PoolConfig } from 'pg';
import { logs } from '@observability/log';

/** PostgreSQL's type number for bigint. */
const BIGINT = 20;
const POOL_SIZE = 10;
const CONNECT_TIMEOUT_MS = 5_000;

/** How long a payment may wait for PostgreSQL, for a connection and for each statement. */
const PAYMENT_WAIT_MS = 1_000;

/** The same for somebody who looks at one record: MongoDB has it as well, so nobody waits long. */
const LOOK_WAIT_MS = 300;

type Purpose = 'everyday' | 'payments' | 'looks';
const pools = new Map<Purpose, Pool>();

const env = (key: string): string => process.env[key]?.trim() ?? '';

/**
 * Whether this stack has the financial PostgreSQL at all. The address and its
 * passwords are infrastructure, written on the host (infra/postgres/README.md),
 * never a Tech portal value. Unset (local dev, most tests, production until it is
 * rolled out) nothing here runs and MongoDB serves everything as before.
 */
export const financeDbConfigured = (): boolean => env('POSTGRES_URL') !== '' && env('POSTGRES_MIGRATE_URL') !== '';

/** A bigint as a number. Paise stay far below the limit; anything past it would be silently wrong, so it is refused. */
function wholeNumber(text: string): number {
  const value = Number(text);
  if (!Number.isSafeInteger(value)) throw new RangeError('A PostgreSQL bigint is too large to read exactly');
  return value;
}

function poolFor(purpose: Purpose, limits: PoolConfig): Pool {
  const known = pools.get(purpose);
  if (known) return known;
  const pool = new Pool({
    connectionString: env('POSTGRES_URL'),
    max: POOL_SIZE,
    ...limits,
    types: {
      getTypeParser: ((oid: number, format?: 'text') => (oid === BIGINT ? wholeNumber : types.getTypeParser(oid, format))) as typeof types.getTypeParser,
    },
  });
  // Without a listener, a connection the server closes while idle would end the process.
  pool.on('error', (error) => logs.server.warn('financeDb', 'pool', { error }));
  pools.set(purpose, pool);
  return pool;
}

/** The connections of everyday work: this role can read, add and update, and can never delete. */
export const financeDb = (): Pool => poolFor('everyday', { connectionTimeoutMillis: CONNECT_TIMEOUT_MS });

/** Connections of the same role for what happens inside a payment: other work never uses them up, and none is waited for long. */
export const paymentsDb = (): Pool => poolFor('payments', { connectionTimeoutMillis: PAYMENT_WAIT_MS, query_timeout: PAYMENT_WAIT_MS });

/** Connections for a screen that looks at single records. */
export const looksDb = (): Pool => poolFor('looks', { connectionTimeoutMillis: LOOK_WAIT_MS, query_timeout: PAYMENT_WAIT_MS });

/** Close every connection; the next use opens new ones. */
export async function closeFinanceDb(): Promise<void> {
  const open = [...pools.values()];
  pools.clear();
  await Promise.all(open.map((pool) => pool.end()));
}

/**
 * A connection lost while it is in use says so twice: the statement fails, and it
 * emits an error that ends the process when nobody listens. The first is enough.
 */
const ignoreLoss = () => undefined;

export interface FinanceTransaction {
  db: PoolClient;
  /** End it, once, one way or the other; its connection is then free again. Undoing never fails. */
  commit: () => Promise<void>;
  /** End it with the promise to keep it, whatever happens to this server or to PostgreSQL, until it is settled by this name. */
  promise: (id: string) => Promise<void>;
  rollback: () => Promise<void>;
  /** End it without waiting for an answer, by closing its connection. */
  abandon: () => void;
}

/** Begin a transaction that the caller ends. */
export async function openFinanceTransaction(pool: Pool = financeDb()): Promise<FinanceTransaction> {
  const db = await pool.connect();
  db.on('error', ignoreLoss);
  const free = (broken?: Error) => {
    db.off('error', ignoreLoss);
    db.release(broken);
  };
  // A connection that cannot even roll back is gone: the server has rolled back already, and it must not be used again.
  const rollback = () => db.query('ROLLBACK').then(() => free(), free);
  const end = async (statement: string) => {
    try {
      const { command } = await db.query(statement);
      // A transaction in which something failed is undone, and PostgreSQL says so only in passing.
      if (command === 'ROLLBACK') throw new Error('PostgreSQL did not keep the transaction');
    } catch (error) {
      await rollback();
      throw error;
    }
    free();
  };
  const commit = () => end('COMMIT');
  const promise = (id: string) => end(`PREPARE TRANSACTION '${id}'`);
  try {
    await db.query('BEGIN');
  } catch (error) {
    await rollback();
    throw error;
  }
  return { db, commit, promise, rollback, abandon: () => free(new Error('abandoned')) };
}

/** Run `work` so that all of it is saved or none of it is. */
export async function inFinanceTransaction<T>(work: (db: PoolClient) => Promise<T>): Promise<T> {
  const { db, commit, rollback } = await openFinanceTransaction();
  let result: T;
  try {
    result = await work(db);
  } catch (error) {
    await rollback();
    throw error;
  }
  await commit();
  return result;
}

/** One connection of the role that may change tables. Only migrations and a fresh copy use it. */
export async function asFinanceDbOwner<T>(work: (db: Client) => Promise<T>): Promise<T> {
  const db = new Client({ connectionString: env('POSTGRES_MIGRATE_URL'), connectionTimeoutMillis: CONNECT_TIMEOUT_MS });
  db.on('error', ignoreLoss);
  await db.connect();
  try {
    return await work(db);
  } finally {
    await db.end();
  }
}
