import mongoose from 'mongoose';
import { getStatusEnvironment } from '@observability/statusServices';
import type { IntelConnectorKind, IntelEnvironment } from '../intel.constants';
import type { EntryOption, ResolvedEntry } from './intel.credentials';

/**
 * Sources Intel reaches without a Tech portal entry, because they are this
 * server's own.
 *
 * Databases, connected automatically (intel.autoConnect) — nothing is typed
 * in. Duncit's and Duncit Lite's, each in its own environment, all on the
 * same mongod and reached over this server's MONGO_URI:
 * - this server's own: Duncit's database (the one Tech › Database › Info
 *   shows) and Lite's (LITE_MONGO_DB_NAME, which the deploy writes);
 * - on the production server, staging's too: DATA_CLONE_TARGET_DB (pinned to
 *   Duncit's staging database on both stacks) and STAGING_LITE_MONGO_DB_NAME.
 * A staging server never reaches production, so production data and writes
 * stay behind production's own sign-in. E-commerce has no database of its
 * own: its collections live in Duncit's.
 *
 * MCP: this server's own MCP service, run in-process as the person asking, so
 * no token or consent screen is involved.
 *
 * A connector points at one with a reserved `env_entry_id` instead of an entry
 * id; `server` is the older id for "this server's own Duncit database". Gmail
 * connectors made by "Connect with Google" point at a connected account
 * (config.account_id) the same way.
 */

export const SERVER_DATABASE_ENTRY = 'server';
export const DUNCIT_MCP_ENTRY = 'duncit';
export const GMAIL_OAUTH_ENTRY = 'oauth';

type Product = 'Duncit' | 'Duncit Lite';

export interface BuiltinDatabase {
  id: string;
  environment: IntelEnvironment;
  product: Product;
  /** The name the auto-connected card starts with. */
  card: string;
}

export const BUILTIN_DATABASES: readonly BuiltinDatabase[] = [
  { id: 'staging', environment: 'STAGING', product: 'Duncit', card: 'Staging database' },
  { id: 'production', environment: 'PRODUCTION', product: 'Duncit', card: 'Production database' },
  { id: 'lite-staging', environment: 'STAGING', product: 'Duncit Lite', card: 'Duncit Lite · Staging database' },
  { id: 'lite-production', environment: 'PRODUCTION', product: 'Duncit Lite', card: 'Duncit Lite · Production database' },
];

const ENV_LABEL: Record<IntelEnvironment, string> = { PRODUCTION: 'Production', STAGING: 'Staging' };

/** The environment whose data this server holds. A local server counts as staging. */
export function serverEnvironment(): IntelEnvironment {
  return process.env.NODE_ENV === 'production' && getStatusEnvironment() === 'production' ? 'PRODUCTION' : 'STAGING';
}

const envValue = (key: string): string => process.env[key]?.trim() ?? '';

/** This server's own Duncit database: pinned by MONGO_DB_NAME (staging) or the URI's default (production). */
const ownDuncitName = (): string => envValue('MONGO_DB_NAME') || mongoose.connection.db?.databaseName || '';

function ownDatabaseName(product: Product): string {
  if (product === 'Duncit') return ownDuncitName();
  const lite = envValue('LITE_MONGO_DB_NAME');
  return lite && lite !== ownDuncitName() ? lite : '';
}

/** Where the production server finds staging's database of each product. */
const STAGING_NAME_ON_PRODUCTION: Record<Product, string> = { Duncit: 'DATA_CLONE_TARGET_DB', 'Duncit Lite': 'STAGING_LITE_MONGO_DB_NAME' };

function databaseNameOf(db: BuiltinDatabase): string {
  const own = serverEnvironment();
  if (db.environment === own) return ownDatabaseName(db.product);
  if (own !== 'PRODUCTION') return '';
  const name = envValue(STAGING_NAME_ON_PRODUCTION[db.product]);
  // A misconfigured pin must never show production's own data as staging.
  const production = [ownDuncitName(), ownDatabaseName('Duncit Lite')];
  return name && !production.includes(name) ? name : '';
}

/** The built-in database an id stands for (`server` = this server's own Duncit database); null for any other id. */
export function builtinDatabase(id: string): BuiltinDatabase | null {
  const own = serverEnvironment();
  const key = id === SERVER_DATABASE_ENTRY ? BUILTIN_DATABASES.find((d) => d.product === 'Duncit' && d.environment === own)?.id : id;
  return BUILTIN_DATABASES.find((d) => d.id === key) ?? null;
}

/** The environment a reserved database id stands for; null for any other id. */
export const builtinDatabaseEnvironment = (id: string): IntelEnvironment | null => builtinDatabase(id)?.environment ?? null;

/** A built-in database as an entry, or null when the id is not one or this server cannot reach it. */
export function builtinDatabaseEntry(id: string): ResolvedEntry | null {
  const db = builtinDatabase(id);
  const uri = envValue('MONGO_URI');
  const database = db && uri ? databaseNameOf(db) : '';
  if (!db || !database) return null;
  return { id: db.id, name: `${db.product} database · ${ENV_LABEL[db.environment]} (${database})`, config: { uri, database } };
}

/** Whether `entryId` is a built-in source of `kind`. */
export function isBuiltinEntry(kind: IntelConnectorKind, entryId: string): boolean {
  if (kind === 'MONGODB') return builtinDatabase(entryId) !== null;
  return kind === 'MCP' && entryId === DUNCIT_MCP_ENTRY;
}

/** The environment a built-in source's data belongs to: a database's own, otherwise this server's. */
export const builtinEnvironment = (kind: IntelConnectorKind, entryId: string): IntelEnvironment =>
  (kind === 'MONGODB' ? builtinDatabaseEnvironment(entryId) : null) ?? serverEnvironment();

/** The built-in sources of a kind, as options of a connector form's credentials select. */
export function builtinEntryOptions(kind: IntelConnectorKind): EntryOption[] {
  const option = (id: string, name: string, description: string, environment: IntelEnvironment, isDefault: boolean): EntryOption => ({ id, name, description, is_default: isDefault, last_test_ok: null, environment, builtin: true });
  if (kind === 'MCP') return [option(DUNCIT_MCP_ENTRY, 'Duncit MCP', 'This server’s MCP tools, run as each person with their own permissions. No token needed.', serverEnvironment(), true)];
  if (kind !== 'MONGODB') return [];
  return BUILTIN_DATABASES.flatMap((db) => {
    const entry = builtinDatabaseEntry(db.id);
    return entry ? [option(entry.id, entry.name, 'Connected automatically over this server’s own connection. Nothing to type or add.', db.environment, false)] : [];
  });
}
