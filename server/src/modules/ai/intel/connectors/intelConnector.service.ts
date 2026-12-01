import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import type { TableQueryInput } from '@utils/table-query';
import type { IntelActor } from '../access/intel.access';
import { writeAudit } from '../audit/intelAudit.service';
import { CONNECTOR_ENV_CATEGORY, type IntelConnectorKind, type ToolClass } from '../intel.constants';
import { removeConnectorDocuments } from '../index/intel.indexer';
import { DRIVERS } from '../sync/intel.drivers';
import { scheduleSync } from '../sync/intelSync.queue';
import { nextSyncAt, scheduleOf } from '../sync/intelSync.schedule';
import { IntelSyncRunModel } from '../sync/intelSyncRun.model';
import { intelSettingsService } from '../settings/intelSettings.service';
import type { IntelSettings } from '../settings/intelSettings.types';
import { listBranches, listRepos } from './github/github.connector';
import { ensureBuiltinConnectors } from './intel.autoConnect';
import { builtinEntryOptions } from './intel.builtin';
import { connectorEntry, isDuncitMcp } from './intel.connectorEntry';
import { entryOptions, resolveEntry } from './intel.credentials';
import { assertCredentialChange, assertDeletable, credentialNames, invalidInput, parseConnectorInput } from './intelConnector.input';
import { IntelConnectorModel, type IIntelConnector } from './intelConnector.model';
import { discoverTools } from './mcp/mcp.connector';
import { listCollections } from './mongo/mongo.connector';
import { collectionMode } from './mongo/mongo.permissions';
import { protectedReason } from './mongo/mongo.protected';
import { collectionIndexes, databaseCollections, databaseInfo } from './mongo/mongo.info';
import { listChannels } from './slack/slack.connector';

/**
 * Connector management (Admin and above). Credentials are chosen from Tech
 * portal entries by id, or are this server's own — production's and staging's
 * databases and Duncit MCP connect by themselves (intel.autoConnect). Nothing
 * secret is accepted or returned here.
 */

const notFound = () => new GraphQLError('Connector not found', { extensions: { code: 'NOT_FOUND' } });

/** A database saved before collection modes existed is shown with the mode it runs in. */
const configOf = (c: IIntelConnector): Record<string, unknown> => (c.kind === 'MONGODB' ? { ...c.config, collection_mode: collectionMode(c) } : (c.config ?? {}));

export const toConnectorDto = (c: IIntelConnector, settings: IntelSettings, entryName = '') => ({
  id: String(c._id),
  kind: c.kind,
  name: c.name,
  environment: c.environment,
  env_entry_id: c.env_entry_id,
  env_entry_name: entryName,
  enabled: c.enabled,
  config: JSON.stringify(configOf(c)),
  tools: c.tools.map((t) => ({ ...t, effective: t.override ?? t.class })),
  status: c.status,
  sync_paused: c.sync_paused,
  last_sync_at: c.last_sync_at,
  last_success_at: c.last_success_at,
  last_error: c.last_error,
  indexed_count: c.indexed_count,
  schedule: scheduleOf(c, settings),
  next_sync_at: nextSyncAt(c, settings),
  setup_needed: DRIVERS[c.kind].setup(c),
  created_at: c.created_at,
  updated_at: c.updated_at,
});

async function load(id: string): Promise<IIntelConnector> {
  if (!Types.ObjectId.isValid(id)) throw notFound();
  const c = await IntelConnectorModel.findById(id).lean();
  if (!c) throw notFound();
  return c;
}

async function entryFor(c: IIntelConnector) {
  const entry = await connectorEntry(c);
  if (!entry) throw new GraphQLError('The credentials this connector uses are missing — its Tech portal entry is inactive or deleted, or its Gmail account was disconnected.', { extensions: { code: 'BAD_USER_INPUT' } });
  return entry;
}

/** A database connector and the credentials it runs with — its size, collections and indexes are read with both. */
async function loadDatabase(id: string) {
  const connector = await load(id);
  if (connector.kind !== 'MONGODB') throw new GraphQLError('id: Only database connectors have a size, collections and indexes.', { extensions: { code: 'BAD_USER_INPUT' } });
  return { connector, entry: await entryFor(connector) };
}

const audit = (actor: IntelActor, action: string, c: Pick<IIntelConnector, 'name' | 'environment'>, detail = '', status: 'OK' | 'FAILED' = 'OK') =>
  writeAudit({ type: 'CONNECTOR', action, status, userId: actor.user.id, level: actor.level, environment: c.environment, target: c.name, detail });

export const intelConnectorService = {
  async list(kind?: IntelConnectorKind | null) {
    await ensureBuiltinConnectors();
    const rows = await IntelConnectorModel.find(kind ? { kind } : {}).sort({ kind: 1, name: 1 }).lean();
    const [nameOf, settings] = await Promise.all([credentialNames(rows), intelSettingsService.get()]);
    return rows.map((r) => toConnectorDto(r, settings, nameOf(r)));
  },

  async get(id: string) {
    const c = await load(id);
    const [nameOf, settings] = await Promise.all([credentialNames([c]), intelSettingsService.get()]);
    return toConnectorDto(c, settings, nameOf(c));
  },

  /** The credentials select: this server's own sources first, then the Tech portal entries (a built-in default wins over theirs). */
  async entryOptions(kind: IntelConnectorKind) {
    const builtins = builtinEntryOptions(kind);
    const entries = await entryOptions(CONNECTOR_ENV_CATEGORY[kind]);
    const builtinDefault = builtins.some((b) => b.is_default);
    return [...builtins, ...entries.map((e) => (builtinDefault ? { ...e, is_default: false } : e))];
  },

  /** The OpenAI entries for Settings › OpenAI API (not a connector kind). */
  entryOptionsFor: (category: 'OPENAI') => entryOptions(category),

  async create(actor: IntelActor, input: unknown) {
    const data = await parseConnectorInput(input);
    assertCredentialChange(data.kind, null, data.env_entry_id);
    if (await IntelConnectorModel.exists({ kind: data.kind, name: data.name })) throw invalidInput('name: A connector with this name already exists');
    const created = await IntelConnectorModel.create({ ...data, created_by: actor.user.id, updated_by: actor.user.id });
    await audit(actor, 'connector.create', created, `${data.kind} via entry ${data.env_entry_id}`);
    if (created.enabled) await scheduleSync(created, 'FULL', 'CREATE', actor.user.id);
    return this.get(String(created._id));
  },

  async update(actor: IntelActor, id: string, input: unknown) {
    const before = await load(id);
    const data = await parseConnectorInput({ ...(input as object), kind: before.kind });
    assertCredentialChange(before.kind, before.env_entry_id, data.env_entry_id);
    const clash = await IntelConnectorModel.exists({ kind: data.kind, name: data.name, _id: { $ne: before._id } });
    if (clash) throw invalidInput('name: A connector with this name already exists');
    await IntelConnectorModel.updateOne({ _id: before._id }, { $set: { name: data.name, environment: data.environment, env_entry_id: data.env_entry_id, enabled: data.enabled, config: data.config, updated_by: actor.user.id } });
    await audit(actor, 'connector.update', { name: data.name, environment: data.environment }, JSON.stringify(data.config).slice(0, 1500));
    // What may be read changed, so read it now: nobody should have to press Sync after Save.
    const reads = (c: Pick<IIntelConnector, 'config' | 'environment' | 'env_entry_id' | 'enabled'>) => JSON.stringify([c.config, c.environment, c.env_entry_id, c.enabled]);
    if (data.enabled && reads(before) !== reads(data)) await scheduleSync({ ...before, name: data.name }, 'FULL', 'UPDATE', actor.user.id);
    return this.get(id);
  },

  async remove(actor: IntelActor, id: string): Promise<boolean> {
    const c = await load(id);
    assertDeletable(c);
    const removed = await removeConnectorDocuments(id);
    await IntelConnectorModel.deleteOne({ _id: c._id });
    await audit(actor, 'connector.delete', c, `${removed} indexed document(s) removed`);
    return true;
  },

  async setEnabled(actor: IntelActor, id: string, enabled: boolean) {
    const c = await load(id);
    await IntelConnectorModel.updateOne({ _id: c._id }, { $set: { enabled, updated_by: actor.user.id } });
    await audit(actor, enabled ? 'connector.enable' : 'connector.disable', c);
    return this.get(id);
  },

  async setPaused(actor: IntelActor, id: string, paused: boolean) {
    const c = await load(id);
    await IntelConnectorModel.updateOne({ _id: c._id }, { $set: { sync_paused: paused } });
    await audit(actor, paused ? 'connector.pause' : 'connector.resume', c);
    return this.get(id);
  },

  async test(actor: IntelActor, id: string) {
    const c = await load(id);
    const result = await DRIVERS[c.kind].test(c, await entryFor(c));
    if (!result.ok) await IntelConnectorModel.updateOne({ _id: c._id }, { $set: { status: 'ERROR', last_error: result.message.slice(0, 500) } });
    else if (c.status === 'ERROR') await IntelConnectorModel.updateOne({ _id: c._id }, { $set: { status: 'OK', last_error: '' } });
    await audit(actor, 'connector.test', c, result.message, result.ok ? 'OK' : 'FAILED');
    return result;
  },

  async syncNow(actor: IntelActor, id: string, full: boolean): Promise<string> {
    const c = await load(id);
    if (!c.enabled) throw new GraphQLError('Enable the connector before syncing it.', { extensions: { code: 'BAD_USER_INPUT' } });
    return scheduleSync(c, full ? 'FULL' : 'INCREMENTAL', 'MANUAL', actor.user.id);
  },

  async runs(connectorId: string | null | undefined, limit = 30) {
    const rows = await IntelSyncRunModel.find(connectorId ? { connector_id: connectorId } : {}).sort({ created_at: -1 }).limit(Math.min(limit, 100)).lean();
    // Runs from before progress was kept only know whether they finished.
    return rows.map((r) => ({ ...r, id: String(r._id), percent: r.percent ?? (r.status === 'SUCCESS' || r.status === 'PARTIAL' ? 100 : 0) }));
  },

  /** Pickers for the connector forms — read with the selected entry, before or after saving. */
  async collections(kind: 'MONGODB', entryId: string, database: string) {
    const entry = await connectorEntry({ kind, env_entry_id: entryId, config: {} });
    if (!entry) throw notFound();
    const names = await listCollections({ config: { database } } as unknown as IIntelConnector, entry);
    // Protected collections can never be allowed, so they are not offered.
    return names.filter((name) => !protectedReason(name));
  },

  /** How big one connected database is, its collections, and one collection's indexes — read live, never stored. */
  async databaseInfo(id: string) {
    const { connector, entry } = await loadDatabase(id);
    return databaseInfo(connector, entry);
  },

  async databaseCollections(id: string, query: TableQueryInput | null) {
    const { connector, entry } = await loadDatabase(id);
    return databaseCollections(connector, entry, query);
  },

  async databaseIndexes(id: string, collection: string) {
    const { connector, entry } = await loadDatabase(id);
    return collectionIndexes(connector, entry, collection);
  },

  async slackChannels(entryId: string) {
    const entry = await resolveEntry('SLACK', entryId);
    if (!entry) throw notFound();
    return listChannels(entry);
  },

  async githubBranches(entryId: string, owner: string, repo: string) {
    const entry = await resolveEntry('GITHUB', entryId);
    if (!entry) throw notFound();
    return listBranches(entry, owner, repo);
  },

  /** Every repository the entry's token can read — the GitHub form's owner and repository selects. */
  async githubRepos(entryId: string) {
    const entry = await resolveEntry('GITHUB', entryId);
    if (!entry) throw notFound();
    return listRepos(entry);
  },

  async discover(actor: IntelActor, id: string) {
    const c = await load(id);
    if (c.kind !== 'MCP') throw new GraphQLError('Only MCP connectors have tools', { extensions: { code: 'BAD_USER_INPUT' } });
    if (isDuncitMcp(c)) throw new GraphQLError('Duncit MCP offers its tools live, per person — there is nothing to discover.', { extensions: { code: 'BAD_USER_INPUT' } });
    const tools = await discoverTools(c, await entryFor(c));
    await audit(actor, 'connector.discover', c, `${tools.length} tool(s)`);
    return this.get(id);
  },

  async setToolClass(actor: IntelActor, id: string, tool: string, cls: ToolClass | null) {
    const c = await load(id);
    const res = await IntelConnectorModel.updateOne({ _id: c._id, 'tools.name': tool }, { $set: { 'tools.$.override': cls } });
    if (res.matchedCount === 0) throw notFound();
    await audit(actor, 'connector.tool_class', c, `${tool} → ${cls ?? 'auto'}`);
    return this.get(id);
  },
};
