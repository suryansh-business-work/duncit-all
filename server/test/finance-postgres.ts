import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer, type AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Client } from 'pg';
import { closeFinanceDb } from '@services/financeDb/financeDb.client';

const ROLES = path.join(__dirname, '../../infra/postgres/roles.sql');
const PASSWORD = 'local-test-only';

const freePort = (): Promise<number> =>
  new Promise((resolve, reject) => {
    const probe = createServer().once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address() as AddressInfo;
      probe.close(() => resolve(port));
    });
  });

export interface FinancePostgres {
  /** Ask the database as one of its roles, or as its administrator. */
  ask: <Row = Record<string, any>>(sql: string, values?: unknown[], role?: 'owner' | 'app' | 'viewer' | 'admin') => Promise<Row[]>;
}

/**
 * A real PostgreSQL 19 for one suite, with the roles and rights the servers have:
 * the rights part of infra/postgres/roles.sql is run as it is. Call once at the top.
 * The database starts with its two empty schemas; the suite runs the migrations.
 */
export function useFinancePostgres(): FinancePostgres {
  let port = 0;
  let stop: () => Promise<void> = async () => undefined;
  const saved = { url: process.env.POSTGRES_URL, migrate: process.env.POSTGRES_MIGRATE_URL };
  const url = (role: string) => `postgres://${role === 'admin' ? 'admin' : `finance_${role}`}:${PASSWORD}@127.0.0.1:${port}/finance`;

  const ask: FinancePostgres['ask'] = async (sql, values, role = 'admin') => {
    const db = new Client({ connectionString: url(role) });
    await db.connect();
    try {
      return (await db.query(sql, values)).rows;
    } finally {
      await db.end();
    }
  };

  beforeAll(async () => {
    const { default: EmbeddedPostgres } = await import('embedded-postgres');
    const databaseDir = mkdtempSync(path.join(tmpdir(), 'duncit-pg-'));
    port = await freePort();
    const server = new EmbeddedPostgres({
      databaseDir,
      port,
      user: 'admin',
      password: PASSWORD,
      persistent: true,
      initdbFlags: ['--encoding=UTF8', '--locale=C'],
      postgresFlags: ['-c', 'fsync=off', '-c', 'max_prepared_transactions=20', '-c', 'listen_addresses=127.0.0.1'],
      onLog: () => undefined,
      onError: () => undefined,
    });
    await server.initialise();
    await server.start();
    stop = async () => {
      await server.stop();
      rmSync(databaseDir, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
    };
    await server.createDatabase('finance');
    for (const role of ['owner', 'app', 'viewer']) await ask(`CREATE ROLE finance_${role} LOGIN PASSWORD '${PASSWORD}'`);
    await ask('GRANT CREATE ON DATABASE finance TO finance_owner');
    const rights = readFileSync(ROLES, 'utf8').split(/^\\connect :db\r?$/m)[1];
    await ask(rights.replaceAll(/:"(owner|app|viewer)"/g, 'finance_$1'));
    process.env.POSTGRES_URL = url('app');
    process.env.POSTGRES_MIGRATE_URL = url('owner');
  }, 120_000);

  afterAll(async () => {
    await closeFinanceDb();
    await stop();
    for (const [key, value] of [['POSTGRES_URL', saved.url], ['POSTGRES_MIGRATE_URL', saved.migrate]] as const) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }, 60_000);

  return { ask };
}
