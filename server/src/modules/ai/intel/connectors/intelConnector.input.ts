import { GraphQLError } from 'graphql';
import { validate } from '@utils/validate';
import { CONNECTOR_ENV_CATEGORY, type IntelConnectorKind } from '../intel.constants';
import { IntelGmailAccountModel } from './gmail/gmailAccount.model';
import { builtinDatabase, builtinDatabaseEntry, builtinEntryOptions, builtinEnvironment, DUNCIT_MCP_ENTRY, GMAIL_OAUTH_ENTRY, isBuiltinEntry } from './intel.builtin';
import { entryOptions, resolveEntry } from './intel.credentials';
import { CONFIG_SCHEMAS, connectorInputSchema } from './intelConnector.schema';
import type { IIntelConnector } from './intelConnector.model';
import { chosenCollections, modeOf } from './mongo/mongo.permissions';
import { protectedReason, protectedText } from './mongo/mongo.protected';

/**
 * A connector's input, validated, with where its credentials come from
 * settled: a Tech portal entry; a built-in database (Duncit's or Duncit
 * Lite's) or this server's MCP (the environment is then fixed, and a database
 * connector cannot be pointed at another database name); or a Gmail account
 * connected with Google (environment BOTH).
 */

export const invalidInput = (error: string) => new GraphQLError('Validation failed', { extensions: { code: 'BAD_USER_INPUT', errors: [error] } });

/** Older consoles could type a new database in here; that path is gone, and saying so beats ignoring it. */
const sendsNewConnection = (input: unknown): boolean => {
  const config = (input as { config?: unknown } | null)?.config;
  return typeof config === 'object' && config !== null && 'new_connection' in config;
};

/** A database's collection rule, settled and checked: the mode spelled out, nothing protected, and changes only on chosen collections. */
function mongoConfig(config: Record<string, unknown>, entryId: string): Record<string, unknown> {
  const mode = modeOf(config, entryId);
  if (mode === 'AUTO' && config.access_mode !== 'READ_ONLY') throw invalidInput('config.access_mode: Automatic collections can only be read. Choose collections to allow changes.');
  for (const name of mode === 'CUSTOM' ? chosenCollections({ config }) : []) {
    const reason = protectedReason(name);
    if (reason) throw invalidInput(`config.collections: "${name}" cannot be allowed, because ${protectedText(reason)}.`);
  }
  return { ...config, collection_mode: mode };
}

export async function parseConnectorInput(input: unknown) {
  if (sendsNewConnection(input)) throw invalidInput('config.new_connection: Databases are not added from Intel any more. Duncit’s and Duncit Lite’s production and staging databases are connected automatically; add any other database as a MONGODB entry in Tech › Environment and pick it here.');
  const base = await validate(connectorInputSchema, input);
  const parsed = await validate(CONFIG_SCHEMAS[base.kind], base.config);
  const config = base.kind === 'MONGODB' ? mongoConfig(parsed, base.env_entry_id) : parsed;
  if (isBuiltinEntry(base.kind, base.env_entry_id)) {
    const environment = builtinEnvironment(base.kind, base.env_entry_id);
    if (base.kind !== 'MONGODB') return { ...base, environment, config };
    const entry = builtinDatabaseEntry(base.env_entry_id);
    if (!entry) throw invalidInput('env_entry_id: This server cannot reach that database.');
    // The database name comes from this server, never the form: the card's environment must match its data.
    return { ...base, env_entry_id: entry.id, environment, config: { ...config, database: '' } };
  }
  const accountId = typeof config.account_id === 'string' ? config.account_id : '';
  if (base.kind === 'GMAIL' && accountId) {
    if (!(await IntelGmailAccountModel.exists({ _id: accountId }))) throw invalidInput('config.account_id: This Gmail account is no longer connected. Connect it again with Google.');
    return { ...base, env_entry_id: GMAIL_OAUTH_ENTRY, environment: 'BOTH' as const, config };
  }
  if (!(await resolveEntry(CONNECTOR_ENV_CATEGORY[base.kind], base.env_entry_id))) throw invalidInput('env_entry_id: Choose an active Tech portal entry of the right kind');
  return { ...base, config };
}

export type ParsedConnectorInput = Awaited<ReturnType<typeof parseConnectorInput>>;

/** Which auto-connected source an entry id is (a built-in database's id, or Duncit MCP); null for anything else. */
function autoSource(kind: IntelConnectorKind, entryId: string | null): string | null {
  if (entryId === null) return null;
  if (kind === 'MONGODB') return builtinDatabase(entryId)?.id ?? null;
  return kind === 'MCP' && entryId === DUNCIT_MCP_ENTRY ? DUNCIT_MCP_ENTRY : null;
}

/**
 * The built-in databases and Duncit MCP are connected by the server
 * (intel.autoConnect): none can be added by hand, one cannot be moved
 * to other credentials, and no other connector can be turned into one.
 * `before` is the saved entry id, or null for a new connector.
 */
export function assertCredentialChange(kind: IntelConnectorKind, before: string | null, next: string): void {
  const now = autoSource(kind, next);
  if (before === null) {
    if (now) throw invalidInput('env_entry_id: This source is connected automatically. Edit its card instead of adding another.');
    return;
  }
  if (autoSource(kind, before) !== now) throw invalidInput('env_entry_id: A built-in card stays on its own source, and other cards cannot become one.');
}

/** Built-in sources are switched off, not deleted — they would only be connected again. */
export function assertDeletable(c: Pick<IIntelConnector, 'kind' | 'env_entry_id'>): void {
  if (autoSource(c.kind, c.env_entry_id)) throw invalidInput('id: This source is built in. Switch the card off instead of deleting it.');
}

const accountIdOf = (r: Pick<IIntelConnector, 'kind' | 'config'>): string | null => {
  const id = (r.config as { account_id?: unknown } | undefined)?.account_id;
  return r.kind === 'GMAIL' && typeof id === 'string' && id ? id : null;
};

const credentialKey = (r: Pick<IIntelConnector, 'kind' | 'config' | 'env_entry_id'>): string => {
  const accountId = accountIdOf(r);
  return accountId ? `account:${accountId}` : r.env_entry_id;
};

/** What each connector's credentials are called: an entry name, a built-in source, or a connected mailbox. */
export async function credentialNames(rows: Array<Pick<IIntelConnector, 'kind' | 'config' | 'env_entry_id'>>): Promise<(row: Pick<IIntelConnector, 'kind' | 'config' | 'env_entry_id'>) => string> {
  const kinds = [...new Set(rows.map((r) => r.kind))];
  const names = new Map((await Promise.all(kinds.map((k) => entryOptions(CONNECTOR_ENV_CATEGORY[k])))).flat().map((e) => [e.id, e.name]));
  for (const kind of kinds) {
    for (const builtin of builtinEntryOptions(kind)) names.set(builtin.id, builtin.name);
  }
  const accountIds = rows.map(accountIdOf).filter((id): id is string => id !== null);
  if (accountIds.length) {
    for (const a of await IntelGmailAccountModel.find({ _id: { $in: accountIds } }, { email: 1 }).lean()) names.set(`account:${String(a._id)}`, a.email);
  }
  return (row) => names.get(credentialKey(row)) ?? '';
}
