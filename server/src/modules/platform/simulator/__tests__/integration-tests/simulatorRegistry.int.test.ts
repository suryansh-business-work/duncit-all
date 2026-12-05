jest.mock('node:dns/promises', () => ({ lookup: jest.fn() }));

import { lookup } from 'node:dns/promises';
import { SimulatorApplicationModel } from '../../registry/simulatorApplication.model';
import { simulatorApplicationService } from '../../registry/simulatorApplication.service';
import { SimulatorDeviceModel } from '../../registry/simulatorDevice.model';
import { simulatorDeviceService } from '../../registry/simulatorDevice.service';
import { applicationSeeds, deviceSeeds, openProductionOnce, seedSimulatorRegistry } from '../../registry/simulatorRegistry.seed';
import { SimulatorSettingsModel } from '../../settings/simulatorSettings.model';
import { clearSimulatorSettings, SETTINGS_KEY, simulatorSettings } from '../../settings/simulatorSettings.store';
import type { SimulatorActor } from '../../access/simulatorAccess.service';
import { actor, deviceInput, eventsOf, holding, newId, productionApplication, refusal, stagingApplication } from '../support/coreFixtures';

const realFetch = global.fetch;
const lookupMock = lookup as unknown as jest.Mock;
const admin = actor();

beforeAll(async () => {
  await Promise.all([SimulatorApplicationModel.init(), SimulatorDeviceModel.init()]);
}, 60_000);
afterEach(() => {
  clearSimulatorSettings();
  jest.restoreAllMocks();
  global.fetch = realFetch;
});

const create = (over: Record<string, unknown> = {}, who = actor()) => simulatorApplicationService.create(stagingApplication(over), who);
const stored = async (over: Record<string, unknown> = {}) => String((await SimulatorApplicationModel.create(stagingApplication(over)))._id);
const setProduction = async (enabled: boolean) => {
  await SimulatorSettingsModel.updateOne({ key: SETTINGS_KEY }, { $set: { production: { enabled } } }, { upsert: true });
  clearSimulatorSettings();
};

describe('an application', () => {
  it('is registered as given, and the change is on record', async () => {
    const admin = actor();
    const saved = await create({ key: ' Partners ', allowed_roles: ['TECH_MANAGER'], device_categories: ['PHONE'], privacy_selectors: ['.card'], notes: ' n ' }, admin);
    expect(saved).toMatchObject({
      key: 'partners',
      environment: 'STAGING',
      allowed_roles: ['TECH_MANAGER'],
      device_categories: ['PHONE'],
      privacy_selectors: ['.card'],
      recording_allowed: true,
      ai_allowed: true,
      enabled: true,
      notes: 'n',
      health_status: 'UNKNOWN',
      health_checked_at: null,
    });
    expect(await eventsOf()).toMatchObject([{ category: 'SECURITY', type: 'APPLICATION_CREATED', actor_id: admin.id, application_key: 'partners', environment: 'STAGING', data: { enabled: true } }]);
  });

  it('exists once in each environment', async () => {
    await create();
    await expect(create()).rejects.toEqual(refusal('CONFLICT'));
    await expect(simulatorApplicationService.create(productionApplication(), actor())).resolves.toMatchObject({ environment: 'PRODUCTION' });
    expect(await SimulatorApplicationModel.countDocuments()).toBe(2);
  });

  it('passes on a failure that is not about a duplicate', async () => {
    jest.spyOn(SimulatorApplicationModel, 'create').mockRejectedValue(new Error('down') as never);
    await expect(create()).rejects.toThrow('down');
  });

  it.each([
    ['a base address on another host', { base_url: 'https://staging.other.duncit.com' }, 'navigation_hosts'],
    ['http outside a local application', { base_url: 'http://staging.partners.duncit.com' }, 'base_url'],
    ['a local host', { resource_hosts: ['localhost'] }, 'navigation_hosts'],
    ['a local API', { graphql_url: 'http://127.0.0.1:2001/graphql' }, 'navigation_hosts'],
    ['a sign-in without its path', { login_path: '' }, 'login_path'],
    ['a sign-in without its storage key', { storage_key: '' }, 'login_path'],
    ['a sign-in without its API', { graphql_url: '' }, 'login_path'],
    ['production to open', { navigation_hosts: ['staging.partners.duncit.com', 'partners.duncit.com'] }, 'navigation_hosts'],
    ['production to load from', { resource_hosts: ['server.duncit.com'] }, 'navigation_hosts'],
    ['the production domain itself', { resource_hosts: ['duncit.com'] }, 'navigation_hosts'],
    ['the production API', { graphql_url: 'https://server.duncit.com/graphql' }, 'navigation_hosts'],
  ])('on staging cannot have %s', async (_what, over, field) => {
    await expect(create(over)).rejects.toEqual(refusal('BAD_USER_INPUT', { field }));
    expect(await SimulatorApplicationModel.countDocuments()).toBe(0);
  });

  it.each([
    ['to open', { navigation_hosts: ['partners.duncit.com', 'staging.partners.duncit.com'] }],
    ['to load from', { resource_hosts: ['staging.server.duncit.com'] }],
    ['as its API', { graphql_url: 'https://staging.server.duncit.com/graphql' }],
  ])('on production cannot have a staging host %s', async (_what, over) => {
    await expect(simulatorApplicationService.create(productionApplication(over), actor())).rejects.toEqual(refusal('BAD_USER_INPUT', { field: 'navigation_hosts' }));
  });

  it.each(['DEVELOPMENT', 'CUSTOM', 'LOCAL'])('cannot open the live product by calling it %s', async (environment) => {
    await expect(simulatorApplicationService.create(productionApplication({ environment }), actor())).rejects.toEqual(refusal('BAD_USER_INPUT', { field: 'navigation_hosts' }));
  });

  it('may use somebody else’s domain that only ends the same', async () => {
    await expect(create({ resource_hosts: ['notduncit.com'] })).resolves.toMatchObject({ resource_hosts: ['notduncit.com'] });
  });

  it('that is local may use http and this machine', async () => {
    const local = { environment: 'LOCAL', base_url: 'http://localhost:5173', navigation_hosts: ['localhost'], resource_hosts: ['127.0.0.1', 'host.docker.internal'], graphql_url: 'http://localhost:2001/graphql' };
    await expect(create(local)).resolves.toMatchObject({ environment: 'LOCAL', base_url: 'http://localhost:5173' });
  });

  it('that nobody signs in to needs no sign-in screen', async () => {
    await expect(create({ auth_types: ['GUEST'], login_path: '', storage_key: '', graphql_url: '' })).resolves.toMatchObject({ auth_types: ['GUEST'], graphql_url: '' });
  });

  it.each([
    ['key', 'Has Spaces'],
    ['key', 'x'],
    ['name', 'x'],
    ['kind', 'GAME'],
    ['environment', 'QA'],
    ['base_url', 'javascript:alert(1)'],
    ['base_url', 'partners.duncit.com'],
    ['login_path', 'login'],
    ['login_path', '/login?next=x'],
    ['storage_key', 'a b'],
    ['auth_types', []],
    ['auth_types', ['MAGIC']],
    ['allowed_roles', ['KING']],
    ['navigation_hosts', []],
    ['navigation_hosts', ['https://staging.partners.duncit.com/']],
    ['navigation_hosts', ['*.duncit.com']],
    ['resource_hosts', ['10.0.0.1']],
    ['device_categories', ['WATCH']],
  ])('is refused with %s %j', async (field, value) => {
    await expect(create({ [field]: value })).rejects.toEqual(refusal('BAD_USER_INPUT', { errors: expect.any(Array) }));
    expect(await eventsOf()).toEqual([]);
  });

  it('is changed under the same rules', async () => {
    const admin = actor();
    const { id } = await create();
    await expect(simulatorApplicationService.update(id, stagingApplication({ name: 'Partners 2' }), admin)).resolves.toMatchObject({ id, name: 'Partners 2' });
    await expect(simulatorApplicationService.update(id, stagingApplication({ resource_hosts: ['server.duncit.com'] }), admin)).rejects.toEqual(refusal('BAD_USER_INPUT'));
    await expect(simulatorApplicationService.update(newId(), stagingApplication(), admin)).rejects.toEqual(refusal('NOT_FOUND'));
    await expect(simulatorApplicationService.update('nope', stagingApplication(), admin)).rejects.toEqual(refusal('NOT_FOUND'));
    await stored({ key: 'other' });
    await expect(simulatorApplicationService.update(id, stagingApplication({ key: 'other' }), admin)).rejects.toEqual(refusal('CONFLICT'));
    expect(await eventsOf({ type: 'APPLICATION_CHANGED' })).toHaveLength(1);
  });

  it('is switched on and off, on record', async () => {
    const admin = actor();
    const id = await stored();
    await expect(simulatorApplicationService.setEnabled(id, false, admin)).resolves.toMatchObject({ enabled: false });
    expect((await SimulatorApplicationModel.findById(id).lean())?.updated_by_id).toBe(admin.id);
    expect(await eventsOf({ type: 'APPLICATION_SWITCHED' })).toMatchObject([{ data: { enabled: false }, actor_id: admin.id }]);
    await expect(simulatorApplicationService.setEnabled(newId(), true, admin)).rejects.toEqual(refusal('NOT_FOUND'));
  });

  it('is found in the table by filter and search', async () => {
    await stored();
    await stored({ key: 'admin', name: 'Admin', enabled: false });
    const { rows, total } = await simulatorApplicationService.table({ filters: [{ field: 'enabled', op: 'is_true' }] });
    expect(rows.map((row) => row.key)).toEqual(['partners']);
    expect(total).toBe(1);
    expect((await simulatorApplicationService.table({ search: 'adm' })).rows.map((row) => row.key)).toEqual(['admin']);
    expect((await simulatorApplicationService.table()).rows.map((row) => row.name)).toEqual(['Admin', 'Partners']);
  });
});

describe('the health of an application', () => {
  beforeEach(() => lookupMock.mockReset().mockResolvedValue([{ address: '93.184.216.34', family: 4 }]));

  it.each([
    [200, 'UP'],
    [302, 'UP'],
    [404, 'UP'],
    [500, 'DOWN'],
    [503, 'DOWN'],
  ])('answering %i is %s', async (status, health) => {
    const id = await stored();
    const fetchMock = jest.fn().mockResolvedValue({ status });
    global.fetch = fetchMock;
    const checked = await simulatorApplicationService.check(id);
    expect(checked).toMatchObject({ health_status: health, health_code: status });
    expect(Date.parse(String(checked.health_checked_at))).toBeGreaterThan(0);
    expect(checked.health_ms).toBeGreaterThanOrEqual(0);
    expect(fetchMock).toHaveBeenCalledWith('https://staging.partners.duncit.com', expect.objectContaining({ redirect: 'manual' }));
  });

  it('is down when nothing answers', async () => {
    const id = await stored();
    global.fetch = jest.fn().mockRejectedValue(new TypeError('fetch failed'));
    await expect(simulatorApplicationService.check(id)).resolves.toMatchObject({ health_status: 'DOWN', health_code: 0 });
  });

  it('is down, not refused, when the name does not resolve', async () => {
    const id = await stored();
    lookupMock.mockRejectedValue(Object.assign(new Error('getaddrinfo ENOTFOUND'), { code: 'ENOTFOUND' }));
    global.fetch = jest.fn().mockRejectedValue(new TypeError('fetch failed'));
    await expect(simulatorApplicationService.check(id)).resolves.toMatchObject({ health_status: 'DOWN', health_code: 0 });
  });

  it.each([
    ['a private name', 'http://localhost:3000', null],
    ['a link-local address', 'http://169.254.169.254', null],
    ['a public name that resolves to a private address', 'https://staging.partners.duncit.com', { address: '10.0.0.7', family: 4 }],
    ['a public name with one private IPv6 address', 'https://staging.partners.duncit.com', { address: 'fd00::1', family: 6 }],
  ])('is never asked from the server at %s', async (_what, base_url, resolved) => {
    const id = await stored({ base_url });
    if (resolved) lookupMock.mockResolvedValue([{ address: '93.184.216.34', family: 4 }, resolved]);
    const fetchMock = jest.fn();
    global.fetch = fetchMock;
    await expect(simulatorApplicationService.check(id)).rejects.toEqual(refusal('BAD_USER_INPUT', { field: 'base_url' }));
    expect(fetchMock).not.toHaveBeenCalled();
    expect((await SimulatorApplicationModel.findById(id).lean())?.health_checked_at).toBeFalsy();
  });
});

describe('what may be opened', () => {
  const launchable = async (who: SimulatorActor, environment?: 'STAGING' | 'PRODUCTION' | null) => (await simulatorApplicationService.launchable(who, environment)).map((row) => `${row.key}:${row.environment}`);

  const seed = async () => ({
    open: await stored({ key: 'open', name: 'A' }),
    off: await stored({ key: 'off', name: 'B', enabled: false }),
    tech: await stored({ key: 'tech-only', name: 'C', allowed_roles: ['TECH_MANAGER'] }),
    people: await stored({ key: 'people-only', name: 'D', ai_allowed: false }),
    live: String((await SimulatorApplicationModel.create(productionApplication({ key: 'live', name: 'E' })))._id),
  });

  it('is what is on, for this role, in this environment', async () => {
    await seed();
    await setProduction(true);
    const tester = holding(['simulator.launch']);
    expect(await launchable(tester)).toEqual(['open:STAGING', 'people-only:STAGING']);
    expect(await launchable(actor())).toEqual(['open:STAGING', 'tech-only:STAGING', 'people-only:STAGING', 'live:PRODUCTION']);
    expect(await launchable(actor(), 'PRODUCTION')).toEqual(['live:PRODUCTION']);
    expect(await launchable(actor(), 'STAGING')).not.toContain('live:PRODUCTION');
    expect(await launchable(actor({ roles: ['SUPER_ADMIN'] }))).toContain('tech-only:STAGING');
    expect(await launchable(actor({ kind: 'AI' }))).toEqual(['open:STAGING', 'tech-only:STAGING', 'live:PRODUCTION']);
  });

  it('is never production while that is switched off, or for who may not', async () => {
    await seed();
    await setProduction(false);
    expect(await launchable(actor(), 'PRODUCTION')).toEqual([]);
    await setProduction(true);
    expect(await launchable(holding(['simulator.launch']), 'PRODUCTION')).toEqual([]);
  });

  it('is counted per environment, staging first choice, production read-only without its permission', async () => {
    await seed();
    await setProduction(true);
    const find = (rows: Awaited<ReturnType<typeof simulatorApplicationService.environments>>, name: string) => rows.find((row) => row.environment === name);
    const mine = await simulatorApplicationService.environments(holding(['simulator.launch', 'simulator.production.access']));
    expect(find(mine, 'STAGING')).toEqual({ environment: 'STAGING', applications: 2, is_default: true, read_only: false });
    expect(find(mine, 'PRODUCTION')).toEqual({ environment: 'PRODUCTION', applications: 1, is_default: false, read_only: true });
    expect(find(await simulatorApplicationService.environments(actor()), 'PRODUCTION')).toMatchObject({ read_only: false });
  });

  it('is refused one by one, each with its own reason', async () => {
    const ids = await seed();
    await setProduction(false);
    const open = (id: string, who: SimulatorActor) => simulatorApplicationService.openable(id, who);
    const tester = holding(['simulator.launch']);
    await expect(open(ids.open, tester)).resolves.toMatchObject({ key: 'open' });
    await expect(open(ids.off, tester)).rejects.toEqual(refusal('FORBIDDEN', { reason: 'APPLICATION_DISABLED' }));
    await expect(open(ids.tech, tester)).rejects.toEqual(refusal('FORBIDDEN', { reason: 'APPLICATION_ROLE' }));
    await expect(open(ids.people, actor({ kind: 'AI' }))).rejects.toEqual(refusal('FORBIDDEN', { reason: 'AI_NOT_ALLOWED' }));
    await expect(open(ids.people, actor())).resolves.toMatchObject({ key: 'people-only' });
    await expect(open(ids.live, actor())).rejects.toEqual(refusal('FORBIDDEN', { reason: 'PRODUCTION_DISABLED' }));
    await setProduction(true);
    await expect(open(ids.live, tester)).rejects.toEqual(refusal('FORBIDDEN', { reason: 'PRODUCTION_ACCESS' }));
    await expect(open(ids.live, actor())).resolves.toMatchObject({ key: 'live' });
    await expect(open(newId(), actor())).rejects.toEqual(refusal('NOT_FOUND'));
  });
});

describe('a device', () => {
  const add = (over: Record<string, unknown> = {}) => simulatorDeviceService.create(deviceInput(over), actor());

  it('is added with the capture it will give', async () => {
    const saved = await add();
    expect(saved).toMatchObject({ key: 'test-phone', capture_width: 1170, capture_height: 2532, is_system: false, archived: false, safe_area_top: 47 });
    await expect(simulatorDeviceService.get(saved.id)).resolves.toEqual(saved);
    await expect(add()).rejects.toEqual(refusal('CONFLICT'));
  });

  it.each([
    ['width', 239],
    ['width', 3841],
    ['height', 100.5],
    ['scale', 0.5],
    ['scale', 5],
    ['browser', 'OPERA'],
    ['locale', 'not a locale'],
    ['locale', ''],
    ['timezone', 'Mars/Olympus'],
    ['network_profile', '6G'],
    ['frame', 'WATCH'],
    ['category', 'WATCH'],
    ['safe_area_top', -1],
    ['safe_area_bottom', 201],
    ['key', 'a'],
    ['touch', 'yes'],
    ['user_agent', 'x'.repeat(401)],
  ])('is refused with %s %j', async (field, value) => {
    await expect(add({ [field]: value })).rejects.toEqual(refusal('BAD_USER_INPUT'));
    expect(await SimulatorDeviceModel.countDocuments()).toBe(0);
  });

  it('is changed, and two cannot have one key', async () => {
    const { id } = await add();
    await add({ key: 'other' });
    await expect(simulatorDeviceService.update(id, deviceInput({ name: 'Renamed', scale: 1 }), actor())).resolves.toMatchObject({ name: 'Renamed', capture_width: 390 });
    await expect(simulatorDeviceService.update(id, deviceInput({ key: 'other' }), actor())).rejects.toEqual(refusal('CONFLICT'));
    await expect(simulatorDeviceService.update(newId(), deviceInput(), actor())).rejects.toEqual(refusal('NOT_FOUND'));
    await expect(simulatorDeviceService.update('nope', deviceInput(), actor())).rejects.toEqual(refusal('NOT_FOUND'));
  });

  it('passes on a failure that is not about a duplicate', async () => {
    const { id } = await add();
    jest.spyOn(SimulatorDeviceModel, 'create').mockRejectedValue(new Error('down') as never);
    await expect(add({ key: 'other' })).rejects.toThrow('down');
    jest.spyOn(SimulatorDeviceModel.prototype, 'save').mockRejectedValue(new Error('down too') as never);
    await expect(simulatorDeviceService.update(id, deviceInput(), actor())).rejects.toThrow('down too');
  });

  it('is copied under the first free name, as a person’s own', async () => {
    const admin = actor();
    const seed = await SimulatorDeviceModel.create({ ...deviceInput(), is_system: true, archived: true });
    const id = String(seed._id);
    const first = await simulatorDeviceService.duplicate(id, admin);
    const second = await simulatorDeviceService.duplicate(id, admin);
    expect([first.key, second.key]).toEqual(['test-phone-copy-1', 'test-phone-copy-2']);
    expect(second).toMatchObject({ name: 'Test phone (2)', is_system: false, archived: false, width: 390, scale: 3, user_agent: 'Test/1.0', safe_area_bottom: 34 });
    await SimulatorDeviceModel.deleteOne({ key: 'test-phone-copy-1' });
    expect((await simulatorDeviceService.duplicate(id, admin)).key).toBe('test-phone-copy-1');
    expect((await SimulatorDeviceModel.findOne({ key: 'test-phone-copy-2' }).lean())?.updated_by_id).toBe(admin.id);
  });

  it('is copied under a key and a name the form takes, however long its own are', async () => {
    const admin = actor();
    const seed = await SimulatorDeviceModel.create(deviceInput({ key: 'k'.repeat(40), name: 'N'.repeat(80) }));
    const keys: string[] = [];
    for (let n = 1; n <= 11; n += 1) {
      const copy = await simulatorDeviceService.duplicate(String(seed._id), admin);
      keys.push(copy.key);
      expect(copy.name).toHaveLength(80);
      expect(copy.name.endsWith(` (${n})`)).toBe(true);
    }
    expect(keys[0]).toBe(`${'k'.repeat(33)}-copy-1`);
    expect(keys[10]).toBe(`${'k'.repeat(32)}-copy-11`);
    expect(new Set(keys).size).toBe(11);
    expect(keys.every((key) => key.length === 40)).toBe(true);
  });

  it('is put away without being lost', async () => {
    const { id } = await add();
    await add({ key: 'desk', name: 'Desk', category: 'DESKTOP' });
    await expect(simulatorDeviceService.setArchived(id, true, actor())).resolves.toMatchObject({ archived: true });
    expect((await simulatorDeviceService.list()).map((device) => device.key)).toEqual(['desk']);
    expect((await simulatorDeviceService.table({})).rows.map((device) => device.key)).toEqual(['desk', 'test-phone']);
    await simulatorDeviceService.setArchived(id, false, actor());
    expect(await simulatorDeviceService.list()).toHaveLength(2);
    await expect(simulatorDeviceService.setArchived('nope', true, actor())).rejects.toEqual(refusal('NOT_FOUND'));
  });
});

describe('seeding', () => {
  it('fills a new stack, once, with what its own rules accept', async () => {
    await seedSimulatorRegistry();
    await seedSimulatorRegistry();
    expect(await SimulatorApplicationModel.countDocuments()).toBe(applicationSeeds().length);
    expect(await SimulatorDeviceModel.countDocuments()).toBe(deviceSeeds().length);
    const admin = actor();
    for (const row of (await simulatorApplicationService.table({ page_size: 100 })).rows) {
      await expect(simulatorApplicationService.update(row.id, row, admin)).resolves.toMatchObject({ key: row.key, environment: row.environment });
    }
    for (const row of (await simulatorDeviceService.table({ page_size: 100 })).rows) {
      await expect(simulatorDeviceService.update(row.id, row, admin)).resolves.toMatchObject({ key: row.key, is_system: true });
    }
  });

  it('keeps an application nobody edited at the address the portal registry gives', async () => {
    await seedSimulatorRegistry();
    const where = { key: 'mweb', environment: 'PRODUCTION' };
    await SimulatorApplicationModel.updateOne(where, { $set: { base_url: 'https://old.duncit.com', navigation_hosts: ['old.duncit.com'] } });
    await seedSimulatorRegistry();
    expect(await SimulatorApplicationModel.findOne(where).lean()).toMatchObject({ base_url: 'https://native.duncit.com', navigation_hosts: ['native.duncit.com'], enabled: true });
  });

  it('registers every application in production too, mWeb among them, ready to open', async () => {
    await seedSimulatorRegistry();
    const live = await SimulatorApplicationModel.find({ environment: 'PRODUCTION' }).lean();
    expect(live).toHaveLength(applicationSeeds().length / 2);
    expect(live.every((row) => row.enabled)).toBe(true);
    expect(live.find((row) => row.key === 'mweb')).toMatchObject({ base_url: 'https://native.duncit.com', graphql_url: 'https://server.duncit.com/graphql', login_path: '/login/with-password' });
  });

  it('opens production once, and leaves it closed when a person closes it afterwards', async () => {
    await SimulatorSettingsModel.create({ key: SETTINGS_KEY, production: { enabled: false } });
    await SimulatorApplicationModel.create(productionApplication({ key: 'edited', enabled: false, updated_by_id: admin.id }));
    await SimulatorApplicationModel.create(productionApplication({ key: 'seeded', enabled: false, updated_by_id: '' }));
    await expect(openProductionOnce()).resolves.toBe(true);
    expect((await simulatorSettings()).production.enabled).toBe(true);
    expect(await SimulatorApplicationModel.findOne({ key: 'seeded' }).lean()).toMatchObject({ enabled: true });
    expect(await SimulatorApplicationModel.findOne({ key: 'edited' }).lean()).toMatchObject({ enabled: false });
    await setProduction(false);
    await expect(openProductionOnce()).resolves.toBe(false);
    expect((await simulatorSettings()).production.enabled).toBe(false);
  });

  it('never touches what somebody has since changed', async () => {
    await seedSimulatorRegistry();
    await SimulatorApplicationModel.updateOne({ key: 'mweb', environment: 'STAGING' }, { $set: { name: 'Ours', enabled: false, updated_by_id: admin.id } });
    await SimulatorDeviceModel.updateOne({ key: 'ipad' }, { $set: { width: 999 } });
    await seedSimulatorRegistry();
    expect(await SimulatorApplicationModel.findOne({ key: 'mweb', environment: 'STAGING' }).lean()).toMatchObject({ name: 'Ours', enabled: false });
    expect((await SimulatorDeviceModel.findOne({ key: 'ipad' }).lean())?.width).toBe(999);
  });
});
