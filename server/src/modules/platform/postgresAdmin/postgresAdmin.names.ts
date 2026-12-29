/**
 * Every name here ends up in a command or a statement, so a name is only ever one
 * that fits these patterns exactly.
 */
import { GraphQLError } from 'graphql';

export const badInput = (message: string) => new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } });

const BACKUP = /^([a-z][a-z0-9_]*)-(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z(-manual)?\.dump$/;
const COPY = /^copy_[a-z0-9][a-z0-9_]{0,39}$/;
const COPY_PREFIX = 'copy_';

export interface BackupName {
  database: string;
  takenAt: Date;
  trigger: 'SCHEDULED' | 'MANUAL';
}

/** What the name of a backup says, or null when it is not one. The nightly job of the host names its own the same way. */
export function parseBackupName(name: string): BackupName | null {
  const found = BACKUP.exec(name);
  if (!found) return null;
  const [, database, year, month, day, hour, minute, second, manual] = found;
  return { database, takenAt: new Date(`${year}-${month}-${day}T${hour}:${minute}:${second}Z`), trigger: manual ? 'MANUAL' : 'SCHEDULED' };
}

export const newBackupName = (database: string, at: Date, trigger: BackupName['trigger']): string =>
  `${database}-${at.toISOString().replaceAll(/[-:]|\.\d+/g, '')}${trigger === 'MANUAL' ? '-manual' : ''}.dump`;

export function backupNamed(name: string): string {
  if (!parseBackupName(name)) throw badInput('That is not the name of a backup.');
  return name;
}

/** The database a copy lives in. Never starts like the real one, so nothing here can reach that. */
export function copyNamed(name: string): string {
  const database = name.startsWith(COPY_PREFIX) ? name : `${COPY_PREFIX}${name}`;
  if (!COPY.test(database)) throw badInput('Name the copy with small letters, numbers and _ only, 40 characters at most.');
  return database;
}
