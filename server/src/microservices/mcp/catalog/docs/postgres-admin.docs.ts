import type { FieldDocs } from '../field-docs';

const NAME = 'The name as postgresBackups gives it, such as finance_staging-20261228T204500Z.dump.';
const JOB = 'It goes on in the background: read postgresJob until its status is SUCCEEDED or FAILED.';

/** The PostgreSQL server itself: storage, backups, their schedule and whole copies. Its records are read with financeDatabaseRows. */
export const POSTGRES_ADMIN_DOCS: FieldDocs = {
  'QUERY:postgresStorage': {
    summary: 'How much room the PostgreSQL finance database, its backups and its copies take, in bytes, with the free space of the disk and the version. available false means this environment has no PostgreSQL yet.',
  },
  'QUERY:postgresTableSizes': {
    summary: 'Every table of the PostgreSQL finance database with its size in bytes and about how many rows it has, largest first. For the rows themselves use financeDatabaseRows.',
    args: { 'query.sort_by': 'name, size_bytes or records.' },
  },
  'QUERY:postgresBackups': {
    summary: 'The backups of the PostgreSQL finance database that are on the server now, newest first: name, size and whether the schedule or a person made it.',
    args: { 'query.sort_by': 'taken_at, size_bytes, name or trigger.' },
  },
  'QUERY:postgresCopies': {
    summary: 'The whole copies of the PostgreSQL finance database made to try things in, with their size and what they were made from. No app reads a copy.',
  },
  'QUERY:postgresBackupSettings': { summary: 'When PostgreSQL backups are made by themselves, how many are kept, and when the last one ran and the next one will.' },
  'QUERY:postgresJob': { summary: 'The PostgreSQL backup or copy that is being made now, or how the last one ended, with its error.' },
  'MUTATION:runPostgresBackup': { summary: `Makes a backup of the PostgreSQL finance database now. The schedule never deletes it. ${JOB}` },
  'MUTATION:savePostgresBackupSettings': {
    summary: 'Changes the schedule of PostgreSQL backups. All of it is replaced: read postgresBackupSettings first and send back what should stay as it is.',
    args: { 'input.timeOfDay': '24-hour HH:mm in India’s time.', 'input.weekday': '0 for Sunday to 6 for Saturday; only used when frequency is WEEKLY.', 'input.keepLast': '1 to 90. Older scheduled backups are deleted after the next one.' },
  },
  'MUTATION:deletePostgresBackup': { summary: 'Deletes one PostgreSQL backup from the server for good.', args: { name: NAME } },
  'MUTATION:clonePostgresDatabase': {
    summary: `Makes a whole copy of the PostgreSQL finance database, of now or of a backup, as another database on the same server. The live database is only read. ${JOB}`,
    args: { 'input.name': 'Small letters, numbers and _, 40 characters at most. The copy is called copy_ and this.', 'input.backup': `Left out: the live database as it is now. ${NAME}` },
  },
  'MUTATION:deletePostgresCopy': { summary: 'Deletes a copy of the PostgreSQL finance database for good. Only a copy can be named, never the live database.', args: { name: 'The name as postgresCopies gives it, such as copy_test.' } },
};
