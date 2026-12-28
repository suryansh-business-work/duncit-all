import { Client, Pool, types, type PoolClient } from 'pg';
import { logs } from '@observability/log';

/** PostgreSQL's type number for bigint. */
const BIGINT = 20;
const POOL_SIZE = 10;
const CONNECT_TIMEOUT_MS = 5_000;

let pool: Pool | null = null;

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

/** The connections of everyday work: this role can read, add and update, and can never delete. */
export function financeDb(): Pool {
  if (pool) return pool;
  pool = new Pool({
    connectionString: env('POSTGRES_URL'),
    max: POOL_SIZE,
    connectionTimeoutMillis: CONNECT_TIMEOUT_MS,
    types: {
      getTypeParser: ((oid: number, format?: 'text') => (oid === BIGINT ? wholeNumber : types.getTypeParser(oid, format))) as typeof types.getTypeParser,
    },
  });
  // Without a listener, a connection the server closes while idle would end the process.
  pool.on('error', (error) => logs.server.warn('financeDb', 'pool', { error }));
  return pool;
}

/** Close every connection; the next use opens new ones. */
export async function closeFinanceDb(): Promise<void> {
  const open = pool;
  pool = null;
  await open?.end();
}

/**
 * A connection lost while it is in use says so twice: the statement fails, and it
 * emits an error that ends the process when nobody listens. The first is enough.
 */
const ignoreLoss = () => undefined;

/** Run `work` so that all of it is saved or none of it is. */
export async function inFinanceTransaction<T>(work: (db: PoolClient) => Promise<T>): Promise<T> {
  const db = await financeDb().connect();
  let broken: Error | undefined;
  db.on('error', ignoreLoss);
  try {
    await db.query('BEGIN');
    const result = await work(db);
    await db.query('COMMIT');
    return result;
  } catch (error) {
    await db.query('ROLLBACK').catch((failure: Error) => {
      // The connection itself is gone: the server has rolled back already, and it must not be used again.
      broken = failure;
    });
    throw error;
  } finally {
    db.off('error', ignoreLoss);
    db.release(broken);
  }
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
