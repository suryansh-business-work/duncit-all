/**
 * PostgreSQL's own programs (pg_dump, pg_restore, psql), run inside its container
 * through the Docker socket this server already has. They are of the database's
 * exact version there, sign in without a password, and write to its folder of
 * backups, so no secret and no second PostgreSQL client is needed here.
 */
import { execFile, spawn, type ChildProcessByStdio } from 'node:child_process';
import type { Readable } from 'node:stream';
import { promisify } from 'node:util';

const run = promisify(execFile);
const MINUTE_MS = 60_000;
/** A dump or a restore may take long; a question may not. */
const LONG_MS = 6 * 60 * MINUTE_MS;
const MAX_ANSWER_BYTES = 8 * 1024 * 1024;

/** Where the container keeps the backups; a folder of the host. */
export const BACKUPS_FOLDER = '/backups';

/** The container is called what the connection string calls the host, and the finance database is the one it names. */
export function financeDatabaseHost(): { container: string; database: string } {
  const { hostname, pathname } = new URL(String(process.env.POSTGRES_URL));
  return { container: hostname, database: pathname.slice(1) };
}

/** One program with its arguments, never through a shell of this server. Answers what it printed. */
export async function inDatabaseContainer(program: string[], timeout: number = LONG_MS): Promise<string> {
  const { stdout } = await run('docker', ['exec', financeDatabaseHost().container, ...program], { timeout, maxBuffer: MAX_ANSWER_BYTES, windowsHide: true });
  return stdout.trim();
}

/** One statement as the superuser. Only names checked by the caller may be put in it. */
export const asSuperuser = (sql: string, database = 'postgres', timeout?: number): Promise<string> =>
  inDatabaseContainer(['psql', '-X', '-A', '-t', '-q', '-v', 'ON_ERROR_STOP=1', '-U', 'postgres', '-d', database, '-c', sql], timeout);

/** What a query answers, as the JSON it makes of it. */
export async function askSuperuser<T>(sql: string, database?: string): Promise<T> {
  return JSON.parse(await asSuperuser(sql, database, MINUTE_MS)) as T;
}

/** The bytes of one backup, as they come. */
export const readBackup = (name: string): ChildProcessByStdio<null, Readable, null> =>
  spawn('docker', ['exec', financeDatabaseHost().container, 'cat', `${BACKUPS_FOLDER}/${name}`], { stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true });
