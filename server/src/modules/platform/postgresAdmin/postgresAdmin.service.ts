/**
 * The PostgreSQL database for the people who run the servers: how much room it
 * takes, its backups with their schedule, and whole copies of it to try things in.
 * Nothing here can change a financial record: a copy is another database.
 */
import { GraphQLError } from 'graphql';
import { logs } from '@observability/log';
import { financeDbConfigured } from '@services/financeDb/financeDb.client';
import { isDue, nextRunAt, parseTimeOfDay } from '@utils/cron-schedule';
import { applyTableQueryInMemory, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import { BACKUPS_FOLDER, askSuperuser, asSuperuser, financeDatabaseHost, inDatabaseContainer } from './postgresAdmin.host';
import { lastJob, startJob, toPublicJob } from './postgresAdmin.jobs';
import { PostgresBackupSettingsModel, type PostgresBackupSettingsDoc } from './postgresAdmin.model';
import { backupNamed, badInput, copyNamed, newBackupName, parseBackupName } from './postgresAdmin.names';

export interface PostgresBackup {
  name: string;
  database: string;
  trigger: string;
  sizeBytes: number;
  takenAt: string;
}
export interface PostgresCopy {
  name: string;
  sizeBytes: number;
  /** Where it came from and when, as written on it when it was made. */
  madeFrom: string | null;
}
export interface PostgresTable {
  name: string;
  sizeBytes: number;
  records: number;
}

const BACKUPS_TABLE: TableEntityConfig = {
  searchFields: ['name'],
  sortFields: { name: 'name', trigger: 'trigger', size_bytes: 'sizeBytes', taken_at: 'takenAt' },
  filterFields: { name: { type: 'string' }, trigger: { type: 'enum' }, size_bytes: { type: 'number', path: 'sizeBytes' }, taken_at: { type: 'date', path: 'takenAt' } },
  defaultSort: { takenAt: -1 },
};
const COPIES_TABLE: TableEntityConfig = {
  searchFields: ['name', 'madeFrom'],
  sortFields: { name: 'name', size_bytes: 'sizeBytes' },
  filterFields: { name: { type: 'string' }, size_bytes: { type: 'number', path: 'sizeBytes' } },
  defaultSort: { name: 1 },
};
const TABLES_TABLE: TableEntityConfig = {
  searchFields: ['name'],
  sortFields: { name: 'name', size_bytes: 'sizeBytes', records: 'records' },
  filterFields: { name: { type: 'string' }, size_bytes: { type: 'number', path: 'sizeBytes' }, records: { type: 'number' } },
  defaultSort: { sizeBytes: -1 },
};

const unavailable = () =>
  new GraphQLError('The PostgreSQL server cannot be reached right now. Try again in a minute.', { extensions: { code: 'SERVICE_UNAVAILABLE' } });

/** Asks the database, with a plain answer when it is not there or does not reply. */
async function asked<T>(ask: () => Promise<T>): Promise<T> {
  if (!financeDbConfigured()) throw badInput('This environment has no PostgreSQL database yet.');
  try {
    return await ask();
  } catch (error) {
    logs.server.error('postgresAdmin', 'ask', { error });
    throw unavailable();
  }
}

/** The files in the folder of backups that are whole. One still being written has another name. */
async function backups(): Promise<PostgresBackup[]> {
  const files = await inDatabaseContainer(['find', BACKUPS_FOLDER, '-maxdepth', '1', '-name', '*.dump', '-printf', String.raw`%f %s\n`]);
  return files.split('\n').flatMap((line) => {
    const [name, bytes] = line.split(' ');
    const said = parseBackupName(name);
    return said ? [{ name, database: said.database, trigger: said.trigger, sizeBytes: Number(bytes), takenAt: said.takenAt.toISOString() }] : [];
  });
}

const copies = (): Promise<PostgresCopy[]> =>
  askSuperuser<PostgresCopy[]>(
    `SELECT coalesce(json_agg(json_build_object('name', datname, 'sizeBytes', pg_database_size(oid), 'madeFrom', shobj_description(oid, 'pg_database')) ORDER BY datname), '[]')
     FROM pg_database WHERE datname LIKE 'copy\\_%'`
  );

async function disk(): Promise<{ total: number; free: number }> {
  const [total, free] = (await inDatabaseContainer(['df', '-B1', '--output=size,avail', BACKUPS_FOLDER])).split('\n')[1].trim().split(/\s+/).map(Number);
  return { total, free };
}

const databaseSize = (): Promise<number> => askSuperuser<number>(`SELECT pg_database_size('${financeDatabaseHost().database}')`);

/** Two times the database is more than a backup or a copy can take. */
async function enoughRoom(): Promise<void> {
  const [size, { free }] = await asked(() => Promise.all([databaseSize(), disk()]));
  if (free < size * 2) throw badInput('The disk of the server is nearly full. Delete old backups or copies first.');
}

/** Written under another name first: a backup that stopped half way never looks complete. */
async function dump(target: string): Promise<void> {
  const partial = `${target}.partial`;
  try {
    await inDatabaseContainer(['pg_dump', '-U', 'postgres', '-Fc', '-f', partial, financeDatabaseHost().database]);
    await inDatabaseContainer(['pg_restore', '--list', partial]);
    await inDatabaseContainer(['mv', partial, target]);
  } catch (error) {
    await inDatabaseContainer(['rm', '-f', partial]).catch((left: unknown) => logs.server.warn('postgresAdmin', 'remove partial backup', { error: left }));
    throw error;
  }
}

async function prune(keepLast: number): Promise<void> {
  const { database } = financeDatabaseHost();
  const scheduled = (await backups()).filter((backup) => backup.trigger === 'SCHEDULED' && backup.database === database);
  const old = scheduled.sort((a, b) => b.takenAt.localeCompare(a.takenAt)).slice(keepLast);
  if (old.length > 0) await inDatabaseContainer(['rm', '-f', ...old.map(({ name }) => `${BACKUPS_FOLDER}/${name}`)]);
}

/** `keepLast` is given by the schedule alone: a backup taken by hand deletes nothing. */
async function startBackup(startedBy: string | null, keepLast?: number) {
  await enoughRoom();
  const name = newBackupName(financeDatabaseHost().database, new Date(), keepLast ? 'SCHEDULED' : 'MANUAL');
  return startJob({ kind: 'BACKUP', target: name, source: null, started_by: startedBy }, async () => {
    await dump(`${BACKUPS_FOLDER}/${name}`);
    if (keepLast) await prune(keepLast);
  });
}

/** Fills a new database from a backup, or from one made of the live database for this alone. */
async function fill(copy: string, backup: string | null): Promise<void> {
  const file = `${BACKUPS_FOLDER}/${backup ?? `${copy}.clone`}`;
  const from = `${backup ?? financeDatabaseHost().database} at ${new Date().toISOString()}`;
  try {
    if (!backup) await dump(file);
    await asSuperuser(`CREATE DATABASE ${copy}`);
    try {
      // Only those who may read the real one get in, not every role of the server.
      await asSuperuser(`REVOKE ALL ON DATABASE ${copy} FROM PUBLIC`);
      await asSuperuser(`COMMENT ON DATABASE ${copy} IS '${from}'`);
      await inDatabaseContainer(['pg_restore', '-U', 'postgres', '--exit-on-error', '-d', copy, file]);
    } catch (error) {
      await asSuperuser(`DROP DATABASE IF EXISTS ${copy} WITH (FORCE)`);
      throw error;
    }
  } finally {
    if (!backup) await inDatabaseContainer(['rm', '-f', file]);
  }
}

const SETTINGS = { key: 'postgres-backup' };
/** What the server did by itself before there was a page for it. */
const DEFAULTS = { enabled: true, frequency: 'DAILY', time_of_day: '02:15', weekday: 0, keep_last: 14, last_run_at: null };

const settingsDoc = () =>
  PostgresBackupSettingsModel.findOneAndUpdate(SETTINGS, { $setOnInsert: DEFAULTS }, { new: true, upsert: true })
    .orFail()
    .lean<PostgresBackupSettingsDoc>()
    .exec();

export interface PostgresBackupSettingsInput {
  enabled: boolean;
  frequency: 'DAILY' | 'WEEKLY';
  timeOfDay: string;
  weekday: number;
  keepLast: number;
}

const publicSettings = (doc: PostgresBackupSettingsDoc) => ({
  enabled: doc.enabled,
  frequency: doc.frequency,
  timeOfDay: doc.time_of_day,
  weekday: doc.weekday,
  keepLast: doc.keep_last,
  lastRunAt: doc.last_run_at?.toISOString() ?? null,
  nextRunAt: nextRunAt(doc, new Date())?.toISOString() ?? null,
});

const between = (value: number, least: number, most: number): boolean => Number.isInteger(value) && value >= least && value <= most;

export const postgresAdminService = {
  /** Never fails where there is no PostgreSQL: the page says so instead. */
  async storage() {
    if (!financeDbConfigured()) return { available: false, database: null, databaseBytes: 0, backupsBytes: 0, copiesBytes: 0, diskFreeBytes: 0, diskTotalBytes: 0, version: null };
    const [databaseBytes, version, room, files, others] = await asked(() =>
      Promise.all([databaseSize(), askSuperuser<string>("SELECT to_json(current_setting('server_version'))"), disk(), backups(), copies()])
    );
    const sum = (all: { sizeBytes: number }[]) => all.reduce((total, { sizeBytes }) => total + sizeBytes, 0);
    return {
      available: true,
      database: financeDatabaseHost().database,
      databaseBytes,
      backupsBytes: sum(files),
      copiesBytes: sum(others),
      diskFreeBytes: room.free,
      diskTotalBytes: room.total,
      version,
    };
  },

  async tables(query?: TableQueryInput | null) {
    const rows = await asked(() =>
      askSuperuser<PostgresTable[]>(
        `SELECT coalesce(json_agg(json_build_object('name', n.nspname || '.' || c.relname, 'sizeBytes', pg_total_relation_size(c.oid), 'records', greatest(c.reltuples, 0)::bigint)), '[]')
         FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE c.relkind = 'r' AND n.nspname IN ('finance', 'restricted')`,
        financeDatabaseHost().database
      )
    );
    return applyTableQueryInMemory(rows.map((row) => ({ ...row })), query, TABLES_TABLE);
  },

  async backups(query?: TableQueryInput | null) {
    return applyTableQueryInMemory((await asked(backups)).map((row) => ({ ...row })), query, BACKUPS_TABLE);
  },

  async copies(query?: TableQueryInput | null) {
    return applyTableQueryInMemory((await asked(copies)).map((row) => ({ ...row })), query, COPIES_TABLE);
  },

  async job() {
    const job = await lastJob();
    return job && toPublicJob(job);
  },

  settings: async () => publicSettings(await settingsDoc()),

  async saveSettings(input: PostgresBackupSettingsInput) {
    if (!parseTimeOfDay(input.timeOfDay)) throw badInput('Give the time as HH:mm, for example 02:15.');
    if (!between(input.weekday, 0, 6)) throw badInput('Give the weekday as 0 (Sunday) to 6 (Saturday).');
    if (!between(input.keepLast, 1, 90)) throw badInput('Keep at least 1 and at most 90 backups.');
    await settingsDoc();
    const saved = { enabled: input.enabled, frequency: input.frequency, time_of_day: input.timeOfDay, weekday: input.weekday, keep_last: input.keepLast };
    await PostgresBackupSettingsModel.updateOne(SETTINGS, { $set: saved }).exec();
    return publicSettings(await settingsDoc());
  },

  runBackup: (startedBy: string) => startBackup(startedBy),

  /** One backup that is there now. */
  async backup(name: string): Promise<PostgresBackup> {
    const wanted = backupNamed(name);
    const found = (await asked(backups)).find((backup) => backup.name === wanted);
    if (!found) throw badInput('That backup is not there any more.');
    return found;
  },

  async deleteBackup(name: string): Promise<PostgresBackup> {
    const backup = await this.backup(name);
    await asked(() => inDatabaseContainer(['rm', '-f', `${BACKUPS_FOLDER}/${backup.name}`]));
    return backup;
  },

  async clone(input: { name: string; backup?: string | null }, startedBy: string) {
    const copy = copyNamed(input.name);
    const source = input.backup ? (await this.backup(input.backup)).name : null;
    if ((await asked(copies)).some(({ name }) => name === copy)) throw badInput(`There already is a copy called ${copy}. Choose another name or delete it first.`);
    await enoughRoom();
    return startJob({ kind: 'CLONE', target: copy, source, started_by: startedBy }, () => fill(copy, source));
  },

  async deleteCopy(name: string): Promise<PostgresCopy> {
    const wanted = copyNamed(name);
    const found = (await asked(copies)).find((copy) => copy.name === wanted);
    if (!found) throw badInput('That copy is not there any more.');
    const job = await lastJob();
    if (job?.status === 'RUNNING' && job.target === wanted) throw badInput('That copy is still being made.');
    await asked(() => asSuperuser(`DROP DATABASE ${wanted} WITH (FORCE)`));
    return found;
  },

  /** What the schedule does every minute: a backup when one is owed. */
  async runIfDue(now: Date = new Date()) {
    if (!financeDbConfigured()) return null;
    const settings = await settingsDoc();
    if (!isDue(settings, settings.last_run_at, now) || (await lastJob())?.status === 'RUNNING') return null;
    // Before the work and whether or not it succeeds: a failure is there to be read, not to be repeated every minute.
    await PostgresBackupSettingsModel.updateOne(SETTINGS, { $set: { last_run_at: now } }).exec();
    return startBackup(null, settings.keep_last);
  },
};
