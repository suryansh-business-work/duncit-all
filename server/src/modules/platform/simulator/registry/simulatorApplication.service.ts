import { lookup } from 'node:dns/promises';
import { z } from 'zod';
import { isDuplicateKeyError } from '@utils/mongo-error';
import { isNonPublicAddress, isNonPublicHost } from '@utils/public-host';
import { runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import { validate } from '@utils/validate';
import { ROLES } from '@modules/access/user/user.constants';
import { can, type SimulatorActor } from '../access/simulatorAccess.service';
import { recordSimulatorEvent } from '../events/simulatorEvent.recorder';
import { simulatorSettings } from '../settings/simulatorSettings.store';
import {
  HOST_NAME,
  LOCAL_HOST,
  SIMULATOR_AUTH_TYPES,
  SIMULATOR_ENVIRONMENTS,
  SUPER_ADMIN,
  type SimulatorEnvironment,
} from '../simulator.constants';
import { badInput, conflict, forbidden, idOrNotFound, notFound } from '../simulator.errors';
import { APPLICATION_KINDS, SimulatorApplicationModel, type ISimulatorApplication } from './simulatorApplication.model';
import { DEVICE_CATEGORIES } from './simulatorDevice.model';

/** Allowlists for the shared table engine (simulatorApplicationsTable). */
export const APPLICATION_TABLE: TableEntityConfig = {
  searchFields: ['name', 'key', 'base_url'],
  sortFields: { name: 'name', key: 'key', environment: 'environment', kind: 'kind', enabled: 'enabled', health_status: 'health_status', updated_at: 'updated_at' },
  filterFields: {
    name: { type: 'string' },
    environment: { type: 'enum' },
    kind: { type: 'enum' },
    enabled: { type: 'boolean' },
    health_status: { type: 'enum' },
    updated_at: { type: 'date' },
  },
  defaultSort: { name: 1, environment: -1 },
};

export function toApplicationPub(doc: ISimulatorApplication) {
  return {
    id: String(doc._id),
    key: doc.key,
    name: doc.name,
    kind: doc.kind,
    environment: doc.environment,
    base_url: doc.base_url,
    login_path: doc.login_path,
    storage_key: doc.storage_key,
    graphql_url: doc.graphql_url,
    auth_types: [...doc.auth_types],
    allowed_roles: [...doc.allowed_roles],
    navigation_hosts: [...doc.navigation_hosts],
    resource_hosts: [...doc.resource_hosts],
    privacy_selectors: [...doc.privacy_selectors],
    device_categories: [...doc.device_categories],
    recording_allowed: doc.recording_allowed,
    ai_allowed: doc.ai_allowed,
    enabled: doc.enabled,
    notes: doc.notes,
    health_status: doc.health_status,
    health_code: doc.health_code,
    health_ms: doc.health_ms,
    health_checked_at: doc.health_checked_at?.toISOString() ?? null,
    updated_at: doc.updated_at.toISOString(),
  };
}

const isWebUrl = (value: string): boolean => URL.canParse(value) && /^https?:$/.test(new URL(value).protocol);
const url = z.string().trim().max(300).refine(isWebUrl, 'Use a full web address');
const host = z
  .string()
  .trim()
  .toLowerCase()
  .refine((value) => HOST_NAME.test(value) || LOCAL_HOST.test(value), 'Use a host name without a path');

const applicationInput = z.object({
  key: z.string().trim().toLowerCase().regex(/^[a-z0-9-]{2,40}$/, 'Use lowercase letters, numbers and hyphens'),
  name: z.string().trim().min(2).max(80),
  kind: z.enum(APPLICATION_KINDS),
  environment: z.enum(SIMULATOR_ENVIRONMENTS),
  base_url: url,
  login_path: z.string().trim().max(200).regex(/^(?:\/[\w./-]*)?$/, 'Start the path with /').default(''),
  storage_key: z.string().trim().regex(/^[A-Za-z0-9._-]{0,60}$/, 'Use letters, numbers, ., - and _').default(''),
  graphql_url: z.union([z.literal(''), url]).default(''),
  auth_types: z.array(z.enum(SIMULATOR_AUTH_TYPES)).min(1),
  allowed_roles: z.array(z.enum(ROLES as readonly [string, ...string[]])).max(40).default([]),
  navigation_hosts: z.array(host).min(1).max(40),
  resource_hosts: z.array(host).max(40).default([]),
  privacy_selectors: z.array(z.string().trim().min(1).max(200)).max(40).default([]),
  device_categories: z.array(z.enum(DEVICE_CATEGORIES)).default([]),
  recording_allowed: z.boolean().default(true),
  ai_allowed: z.boolean().default(true),
  enabled: z.boolean().default(false),
  notes: z.string().trim().max(500).default(''),
});

type ApplicationInput = z.infer<typeof applicationInput>;

const isStagingHost = (name: string): boolean => name.startsWith('staging.');
const isLiveHost = (name: string): boolean => (name === 'duncit.com' || name.endsWith('.duncit.com')) && !isStagingHost(name);

/** Whether an application of this environment may reach a host: production never a staging one, anything else never a live one. */
export const hostFitsEnvironment = (name: string, environment: string): boolean =>
  environment === 'PRODUCTION' ? !isStagingHost(name) : !isLiveHost(name);

/** The rules one field cannot check alone. */
function assertConsistent(input: ApplicationInput): void {
  const { hostname, protocol } = new URL(input.base_url);
  if (!input.navigation_hosts.includes(hostname)) throw badInput('The base address must be on one of the allowed hosts.', 'navigation_hosts');
  const local = input.environment === 'LOCAL';
  const hosts = [...input.navigation_hosts, ...input.resource_hosts, ...(input.graphql_url ? [new URL(input.graphql_url).hostname] : [])];
  if (protocol !== 'https:' && !local) throw badInput('Only a local application may use http.', 'base_url');
  if (!local && hosts.some((name) => LOCAL_HOST.test(name))) {
    throw badInput('A local address is only for a local application.', 'navigation_hosts');
  }
  const signsIn = input.auth_types.some((type) => type !== 'GUEST');
  if (signsIn && !(input.login_path && input.storage_key && input.graphql_url)) {
    throw badInput('An application people sign in to needs its sign-in path, storage key and API address.', 'login_path');
  }
  const production = input.environment === 'PRODUCTION';
  if (production && hosts.some(isStagingHost)) throw badInput('A production application cannot use a staging host.', 'navigation_hosts');
  // Under any other name the live application would open without production's own gates.
  if (!production && hosts.some(isLiveHost)) throw badInput('Only a production application can use a production host.', 'navigation_hosts');
}

async function load(id: string): Promise<ISimulatorApplication> {
  const doc = await SimulatorApplicationModel.findById(idOrNotFound(id, 'application'));
  if (!doc) throw notFound('application');
  return doc;
}

const roleAllows = (doc: Pick<ISimulatorApplication, 'allowed_roles'>, actor: SimulatorActor): boolean =>
  doc.allowed_roles.length === 0 || actor.roles.includes(SUPER_ADMIN) || actor.roles.some((role) => doc.allowed_roles.includes(role));

const logChange = (type: string, doc: ISimulatorApplication, actor: SimulatorActor) =>
  recordSimulatorEvent({ category: 'SECURITY', type, result: 'OK', actor, operation: type, application_key: doc.key, environment: doc.environment, data: { enabled: doc.enabled } });

async function saved(work: () => Promise<ISimulatorApplication | null>): Promise<ISimulatorApplication> {
  try {
    const doc = await work();
    if (!doc) throw notFound('application');
    return doc;
  } catch (error) {
    if (isDuplicateKeyError(error)) throw conflict('That application already exists in this environment.');
    throw error;
  }
}

const HEALTH_TIMEOUT_MS = 10_000;

/**
 * The health check is asked from the API server itself, so it must never reach this host, its network or the
 * cloud metadata service. A name that does not resolve is let through: the check then simply finds it down.
 */
async function assertPublicAddress(base: string): Promise<void> {
  const host = new URL(base).hostname.toLowerCase();
  const addresses = isNonPublicHost(host) ? null : await lookup(host, { all: true, verbatim: true }).catch(() => []);
  if (!addresses || addresses.some(({ address, family }) => isNonPublicAddress(address, family))) {
    throw badInput('Only an application on a public address can be checked from the server.', 'base_url');
  }
}

export const simulatorApplicationService = {
  load,

  async table(query?: TableQueryInput | null) {
    const { docs, total, page, page_size } = await runTableQuery<ISimulatorApplication>(SimulatorApplicationModel, {}, query, APPLICATION_TABLE);
    return { rows: docs.map(toApplicationPub), total, page, page_size };
  },

  /** What this actor may open, in one environment. */
  async launchable(actor: SimulatorActor, environment?: SimulatorEnvironment | null) {
    const { production } = await simulatorSettings();
    const docs = await SimulatorApplicationModel.find({ enabled: true, ...(environment ? { environment } : {}) }).sort({ name: 1 });
    const production_ok = production.enabled && can(actor, 'simulator.production.access');
    return docs
      .filter((doc) => roleAllows(doc, actor))
      .filter((doc) => doc.environment !== 'PRODUCTION' || production_ok)
      .filter((doc) => actor.kind === 'HUMAN' || doc.ai_allowed)
      .map(toApplicationPub);
  },

  async environments(actor: SimulatorActor) {
    const rows = await simulatorApplicationService.launchable(actor);
    return SIMULATOR_ENVIRONMENTS.map((environment) => ({
      environment,
      applications: rows.filter((row) => row.environment === environment).length,
      is_default: environment === 'STAGING',
      read_only: environment === 'PRODUCTION' && !can(actor, 'simulator.production.mutate'),
    }));
  },

  /** The application, when this actor may open it now. There is no quiet fallback to another environment. */
  async openable(id: string, actor: SimulatorActor): Promise<ISimulatorApplication> {
    const doc = await load(id);
    if (!doc.enabled) throw forbidden('This application is switched off in the simulator.', 'APPLICATION_DISABLED');
    if (!roleAllows(doc, actor)) throw forbidden('Your role may not open this application.', 'APPLICATION_ROLE');
    if (actor.kind === 'AI' && !doc.ai_allowed) throw forbidden('AI may not operate this application.', 'AI_NOT_ALLOWED');
    if (doc.environment === 'PRODUCTION') {
      const { production } = await simulatorSettings();
      if (!production.enabled) throw forbidden('Production is switched off in Simulator Settings.', 'PRODUCTION_DISABLED');
      if (!can(actor, 'simulator.production.access')) throw forbidden('You may not open production applications.', 'PRODUCTION_ACCESS');
    }
    return doc;
  },

  async create(raw: unknown, actor: SimulatorActor) {
    const input = await validate(applicationInput, raw);
    assertConsistent(input);
    const doc = await saved(() => SimulatorApplicationModel.create({ ...input, updated_by_id: actor.id }));
    await logChange('APPLICATION_CREATED', doc, actor);
    return toApplicationPub(doc);
  },

  async update(id: string, raw: unknown, actor: SimulatorActor) {
    const input = await validate(applicationInput, raw);
    assertConsistent(input);
    const _id = idOrNotFound(id, 'application');
    const doc = await saved(() => SimulatorApplicationModel.findByIdAndUpdate(_id, { $set: { ...input, updated_by_id: actor.id } }, { new: true }));
    await logChange('APPLICATION_CHANGED', doc, actor);
    return toApplicationPub(doc);
  },

  async setEnabled(id: string, enabled: boolean, actor: SimulatorActor) {
    const doc = await load(id);
    doc.enabled = enabled;
    doc.updated_by_id = actor.id;
    await doc.save();
    await logChange('APPLICATION_SWITCHED', doc, actor);
    return toApplicationPub(doc);
  },

  /** Asks the application's own address whether it answers. */
  async check(id: string) {
    const doc = await load(id);
    await assertPublicAddress(doc.base_url);
    const started = Date.now();
    const code = await fetch(doc.base_url, { redirect: 'manual', signal: AbortSignal.timeout(HEALTH_TIMEOUT_MS) })
      .then((response) => response.status)
      .catch(() => 0);
    doc.health_code = code;
    doc.health_ms = Date.now() - started;
    doc.health_status = code > 0 && code < 500 ? 'UP' : 'DOWN';
    doc.health_checked_at = new Date();
    await doc.save();
    return toApplicationPub(doc);
  },
};
