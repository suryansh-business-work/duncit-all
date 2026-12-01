import { Types } from 'mongoose';
import { makeContext } from '@test/harness';
import type { GraphQLContext } from '@context';
import { UserModel } from '@modules/access/user/user.model';
import type { SimulatorActor } from '../../access/simulatorAccess.service';
import { SimulatorEventModel } from '../../events/simulatorEvent.model';
import { SIMULATOR_PERMISSIONS, type SimulatorPermission } from '../../simulator.constants';

/** What the core simulator specs (access, events, vault, registry, settings, resolvers) build on. */

export const newId = (): string => new Types.ObjectId().toString();

/** Somebody who holds every permission; narrow it with `over`. */
export const actor = (over: Partial<SimulatorActor> = {}): SimulatorActor => ({
  id: newId(),
  email: 'tester@duncit.com',
  roles: ['TECH_MANAGER'],
  kind: 'HUMAN',
  permissions: new Set(SIMULATOR_PERMISSIONS),
  ...over,
});

/** Somebody who holds exactly these permissions. */
export const holding = (permissions: readonly SimulatorPermission[], over: Partial<SimulatorActor> = {}): SimulatorActor =>
  actor({ roles: ['TESTS_MANAGER'], permissions: new Set(permissions), ...over });

export const ctxFor = (roles: string[], id = newId()): GraphQLContext => makeContext({ id, roles, email: 'tester@duncit.com' });

/** The same account, acting through an MCP tool. */
export const asAi = (ctx: GraphQLContext): GraphQLContext => ({ ...ctx, client: { surface: 'API', app: 'mcp-tools' } });

/** A stored account with a name, for the fields that show one. */
export async function person(name: string): Promise<string> {
  const _id = new Types.ObjectId();
  await UserModel.collection.insertOne({ _id, profile: { first_name: name, last_name: '' } } as never);
  return String(_id);
}

export const eventsOf = (filter: Record<string, unknown> = {}) => SimulatorEventModel.find(filter).sort({ at: 1, chain_seq: 1 }).lean();

/** Everything the history holds, as one string — for proving what is not in it. */
export async function wholeHistory(): Promise<string> {
  return JSON.stringify(await SimulatorEventModel.collection.find({}).toArray());
}

/** A refusal's code, reason and field, whatever it said. */
export const refusal = (code: string, extra: Record<string, unknown> = {}) => expect.objectContaining({ extensions: expect.objectContaining({ code, ...extra }) });

export const stagingApplication = (over: Record<string, unknown> = {}) => ({
  key: 'partners',
  name: 'Partners',
  kind: 'PORTAL',
  environment: 'STAGING',
  base_url: 'https://staging.partners.duncit.com',
  login_path: '/login',
  storage_key: 'token',
  graphql_url: 'https://staging.server.duncit.com/graphql',
  auth_types: ['EMAIL_PASSWORD', 'PHONE_PASSWORD', 'HUMAN_ASSISTED', 'GUEST'],
  navigation_hosts: ['staging.partners.duncit.com'],
  resource_hosts: ['staging.server.duncit.com'],
  enabled: true,
  ...over,
});

export const productionApplication = (over: Record<string, unknown> = {}) =>
  stagingApplication({
    environment: 'PRODUCTION',
    base_url: 'https://partners.duncit.com',
    graphql_url: 'https://server.duncit.com/graphql',
    navigation_hosts: ['partners.duncit.com'],
    resource_hosts: ['server.duncit.com'],
    ...over,
  });

export const deviceInput = (over: Record<string, unknown> = {}) => ({
  key: 'test-phone',
  name: 'Test phone',
  vendor: 'Acme',
  category: 'PHONE',
  width: 390,
  height: 844,
  scale: 3,
  browser: 'CHROMIUM',
  user_agent: 'Test/1.0',
  touch: true,
  mobile: true,
  locale: 'en-IN',
  timezone: 'Asia/Kolkata',
  network_profile: 'NONE',
  frame: 'PHONE_NOTCH',
  safe_area_top: 47,
  safe_area_bottom: 34,
  ...over,
});
