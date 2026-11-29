import mongoose from 'mongoose';
import { getStatusEnvironment } from '@observability/statusServices';
import { INTEL_ENVIRONMENTS, type IntelConnectorKind, type IntelEnvironment } from '../intel.constants';
import type { EntryOption, ResolvedEntry } from './intel.credentials';

/**
 * Sources Intel reaches without a Tech portal entry, because they are this
 * server's own.
 *
 * Databases, connected automatically (mongo.builtin) — nothing is typed in:
 * - this server's own database: its MONGO_URI and the database it runs on
 *   (the one Tech › Database › Info shows);
 * - on the production server, staging's database too, over the same
 *   connection string (its Mongo user can reach staging — Data Clone relies
 *   on that). Its name is DATA_CLONE_TARGET_DB, which the deploy pins to the
 *   staging database on both stacks.
 * A staging server never reaches production, so production data and writes
 * stay behind production's own sign-in.
 *
 * MCP: this server's own MCP service, run in-process as the person asking, so
 * no token or consent screen is involved.
 *
 * A connector points at one with a reserved `env_entry_id` instead of an entry
 * id; `server` is the older id for "this server's own database". Gmail
 * connectors made by "Connect with Google" point at a connected account
 * (config.account_id) the same way.
 */

export const SERVER_DATABASE_ENTRY = 'server';
export const DATABASE_ENTRY: Record<IntelEnvironment, string> = { PRODUCTION: 'production', STAGING: 'staging' };
export const DUNCIT_MCP_ENTRY = 'duncit';
export const GMAIL_OAUTH_ENTRY = 'oauth';

const ENV_LABEL: Record<IntelEnvironment, string> = { PRODUCTION: 'Production', STAGING: 'Staging' };

/** The environment whose data this server holds. A local server counts as staging. */
export function serverEnvironment(): IntelEnvironment {
  return process.env.NODE_ENV === 'production' && getStatusEnvironment() === 'production' ? 'PRODUCTION' : 'STAGING';
}

/** The environment a reserved database id stands for; null for any other id. */
export function builtinDatabaseEnvironment(id: string): IntelEnvironment | null {
  if (id === SERVER_DATABASE_ENTRY) return serverEnvironment();
  return INTEL_ENVIRONMENTS.find((env) => DATABASE_ENTRY[env] === id) ?? null;
}

const envValue = (key: string): string => process.env[key]?.trim() ?? '';

/** This server's own database: pinned by MONGO_DB_NAME (staging) or the URI's default (production). */
const ownDatabaseName = (): string => envValue('MONGO_DB_NAME') || mongoose.connection.db?.databaseName || '';

function databaseNameFor(env: IntelEnvironment): string {
  const own = serverEnvironment();
  if (env === own) return ownDatabaseName();
  if (own !== 'PRODUCTION') return '';
  const staging = envValue('DATA_CLONE_TARGET_DB');
  // A misconfigured pin must never show production's own data as staging.
  return staging && staging !== ownDatabaseName() ? staging : '';
}

/** One environment's database as an entry, or null when this server cannot reach it. */
export function builtinDatabaseEntry(env: IntelEnvironment): ResolvedEntry | null {
  const uri = envValue('MONGO_URI');
  const database = uri ? databaseNameFor(env) : '';
  if (!database) return null;
  return { id: DATABASE_ENTRY[env], name: `Duncit database · ${ENV_LABEL[env]} (${database})`, config: { uri, database } };
}

/** Whether `entryId` is a built-in source of `kind`. */
export function isBuiltinEntry(kind: IntelConnectorKind, entryId: string): boolean {
  if (kind === 'MONGODB') return builtinDatabaseEnvironment(entryId) !== null;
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
  return INTEL_ENVIRONMENTS.flatMap((env) => {
    const entry = builtinDatabaseEntry(env);
    return entry ? [option(entry.id, entry.name, 'Connected automatically over this server’s own connection. Nothing to type or add.', env, false)] : [];
  });
}
