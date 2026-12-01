import { logs } from '@observability/log';
import type { IntelConnectorKind, IntelEnvironment } from '../intel.constants';
import { BUILTIN_DATABASES, builtinDatabase, builtinDatabaseEntry, DUNCIT_MCP_ENTRY, SERVER_DATABASE_ENTRY, serverEnvironment } from './intel.builtin';
import { IntelConnectorModel } from './intelConnector.model';

/**
 * The sources Intel connects by itself — nothing is added in Settings:
 * - Duncit's and Duncit Lite's databases, production and staging, each one
 *   this server can reach (intel.builtin): read-only, every collection except
 *   the protected ones (mongo.protected: these databases also hold sign-in,
 *   payment and secret data), and new collections as they appear;
 * - Duncit MCP, this server's own, run in-process: its tools run as each
 *   person with their own permissions, and writes still need approval.
 * Each gets one connector the first time Intel looks. An admin can edit the
 * card or switch it off, never delete it (intelConnector.input).
 */

interface AutoConnector {
  kind: IntelConnectorKind;
  env_entry_id: string;
  name: string;
  environment: IntelEnvironment;
  config: Record<string, unknown>;
}

export function autoConnectors(): AutoConnector[] {
  const databases = BUILTIN_DATABASES.flatMap((db): AutoConnector[] => {
    if (!builtinDatabaseEntry(db.id)) return [];
    return [{ kind: 'MONGODB', env_entry_id: db.id, name: db.card, environment: db.environment, config: { database: '', collection_mode: 'AUTO', collections: [], excluded_collections: [], access_mode: 'READ_ONLY' } }];
  });
  return [...databases, { kind: 'MCP', env_entry_id: DUNCIT_MCP_ENTRY, name: 'Duncit MCP', environment: serverEnvironment(), config: {} }];
}

let ensured: Promise<void> | null = null;

/** True once done; false while this server's own database is not connected yet (try again later). */
async function provision(): Promise<boolean> {
  const own = builtinDatabase(SERVER_DATABASE_ENTRY);
  if (!own || !builtinDatabaseEntry(own.id)) return !process.env.MONGO_URI?.trim();
  // Connectors made on the older reserved id are this server's own database.
  await IntelConnectorModel.updateMany({ kind: 'MONGODB', env_entry_id: SERVER_DATABASE_ENTRY }, { $set: { env_entry_id: own.id, environment: own.environment } });
  for (const c of autoConnectors()) {
    const res = await IntelConnectorModel.updateOne(
      { kind: c.kind, env_entry_id: c.env_entry_id },
      { $setOnInsert: { name: c.name, environment: c.environment, enabled: true, config: c.config } },
      { upsert: true }
    );
    if (res.upsertedCount > 0) logs.server.info('intel', 'autoConnect', { msg: 'connected', kind: c.kind, environment: c.environment });
  }
  return true;
}

/** Make sure the built-in connectors exist. Runs once per process; a failure is logged and retried on the next call. */
export function ensureBuiltinConnectors(): Promise<void> {
  ensured ??= provision()
    .then((done) => {
      if (!done) ensured = null;
    })
    .catch((error: unknown) => {
      ensured = null;
      logs.server.warn('intel', 'autoConnect', { error });
    });
  return ensured;
}
