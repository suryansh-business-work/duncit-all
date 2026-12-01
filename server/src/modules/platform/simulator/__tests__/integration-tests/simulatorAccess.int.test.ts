import { makeContext } from '@test/harness';
import { actorOf, can, isSimulatorAdmin, permissionsOf, requireSimulator, simulatorAccessService } from '../../access/simulatorAccess.service';
import { SimulatorAccessGrantModel } from '../../access/simulatorAccess.model';
import { SimulatorEventModel } from '../../events/simulatorEvent.model';
import { clearSimulatorSettings } from '../../settings/simulatorSettings.store';
import { DEFAULT_ROLE_PERMISSIONS, HUMAN_ONLY_PERMISSIONS, MANAGED_ROLES, SIMULATOR_PERMISSIONS } from '../../simulator.constants';
import { actor, asAi, ctxFor, eventsOf, holding, newId, person, refusal } from '../support/coreFixtures';

const all = [...SIMULATOR_PERMISSIONS];
const sorted = (values: Iterable<string>) => [...values].sort((a, b) => a.localeCompare(b));
const permissionsFor = async (roles: string[], id = newId()) => sorted(await permissionsOf({ id, roles }));

beforeAll(async () => {
  await Promise.all([SimulatorAccessGrantModel.init(), SimulatorEventModel.init()]);
}, 60_000);
afterEach(() => {
  clearSimulatorSettings();
  jest.restoreAllMocks();
});

describe('what a person holds', () => {
  it.each(Object.keys(DEFAULT_ROLE_PERMISSIONS))('is the defaults of %s until somebody changes them', async (role) => {
    expect(await permissionsFor([role])).toEqual(sorted(DEFAULT_ROLE_PERMISSIONS[role]));
  });

  it('is nothing for a role the simulator does not know', async () => {
    expect(await permissionsFor(['USER', 'HOST'])).toEqual([]);
    expect(await permissionsFor([])).toEqual([]);
  });

  it('is everything their roles give, together', async () => {
    expect(await permissionsFor(['TESTS_MANAGER', 'MARKETING_EDITOR', 'USER'])).toEqual(
      sorted(new Set([...DEFAULT_ROLE_PERMISSIONS.TESTS_MANAGER, ...DEFAULT_ROLE_PERMISSIONS.MARKETING_EDITOR]))
    );
  });

  it('is what was stored for the role instead of its defaults, even when that is nothing', async () => {
    await SimulatorAccessGrantModel.create({ subject_type: 'ROLE', subject: 'TESTS_MANAGER', permissions: ['simulator.view'] });
    await SimulatorAccessGrantModel.create({ subject_type: 'ROLE', subject: 'SUPPORT_USER', permissions: [] });
    expect(await permissionsFor(['TESTS_MANAGER'])).toEqual(['simulator.view']);
    expect(await permissionsFor(['SUPPORT_USER'])).toEqual([]);
    expect(await permissionsFor(['SUPPORT_MANAGER'])).toEqual(sorted(DEFAULT_ROLE_PERMISSIONS.SUPPORT_MANAGER));
  });

  it('is also what was given to them, and to nobody else', async () => {
    const id = newId();
    await SimulatorAccessGrantModel.create({ subject_type: 'USER', subject: id, permissions: ['simulator.launch', 'simulator.view'] });
    expect(await permissionsFor(['SIMULATOR_USER'], id)).toEqual(['simulator.launch', 'simulator.view']);
    expect(await permissionsFor(['USER'], id)).toEqual(['simulator.launch', 'simulator.view']);
    expect(await permissionsFor(['SIMULATOR_USER'])).toEqual(['simulator.view']);
  });

  it('is everything for the Super Admin, whatever a row says', async () => {
    const id = newId();
    await SimulatorAccessGrantModel.create([
      { subject_type: 'ROLE', subject: 'SUPER_ADMIN', permissions: [] },
      { subject_type: 'USER', subject: id, permissions: [] },
    ]);
    expect(await permissionsFor(['USER', 'SUPER_ADMIN'], id)).toEqual(sorted(all));
  });

  it('is never read from the request: a role made up by a client gives nothing', async () => {
    expect(await permissionsFor(['simulator.settings.manage'])).toEqual([]);
  });
});

describe('an AI acting for somebody', () => {
  it('loses what only a person may do, whoever it acts for', async () => {
    const ai = await actorOf({ id: newId(), roles: ['SUPER_ADMIN'] }, 'AI');
    expect(sorted(ai.permissions)).toEqual(sorted(all.filter((permission) => !HUMAN_ONLY_PERMISSIONS.has(permission))));
    expect(isSimulatorAdmin(ai)).toBe(false);
    expect(can(ai, 'simulator.production.mutate')).toBe(false);
    expect(ai).toMatchObject({ kind: 'AI', email: '' });
  });

  it('loses nothing when the person acts themselves', async () => {
    const human = await actorOf({ id: newId(), email: 'a@duncit.com', roles: ['SUPER_ADMIN'] }, 'HUMAN');
    expect(human.permissions.size).toBe(all.length);
    expect(human.email).toBe('a@duncit.com');
    expect(isSimulatorAdmin(human)).toBe(true);
  });
});

describe('the gate', () => {
  it('refuses somebody who is not signed in, and writes nothing about them', async () => {
    await expect(requireSimulator(makeContext(null), 'simulator.view', 'op')).rejects.toEqual(refusal('UNAUTHENTICATED'));
    expect(await eventsOf()).toEqual([]);
  });

  it('refuses without the permission, and writes the refusal down', async () => {
    const id = newId();
    await expect(requireSimulator(ctxFor(['SIMULATOR_USER'], id), 'simulator.launch', 'createSimulatorSession')).rejects.toEqual(refusal('FORBIDDEN'));
    expect(await eventsOf()).toMatchObject([
      { category: 'SECURITY', type: 'PERMISSION_DENIED', result: 'DENIED', actor_id: id, actor_kind: 'HUMAN', operation: 'createSimulatorSession', message: 'simulator.launch', chain_seq: 1 },
    ]);
  });

  it('lets a person through quietly', async () => {
    const allowed = await requireSimulator(ctxFor(['TESTS_MANAGER']), 'simulator.launch', 'createSimulatorSession');
    expect(allowed).toMatchObject({ kind: 'HUMAN', roles: ['TESTS_MANAGER'], email: 'tester@duncit.com' });
    expect(await eventsOf()).toEqual([]);
  });

  it('writes down what an AI is about to do', async () => {
    const id = newId();
    const allowed = await requireSimulator(asAi(ctxFor(['TESTS_MANAGER'], id)), 'simulator.launch', 'createSimulatorSession');
    expect(allowed.kind).toBe('AI');
    expect(await eventsOf()).toMatchObject([{ category: 'MCP', type: 'TOOL_CALL', result: 'OK', actor_id: id, actor_kind: 'AI', operation: 'createSimulatorSession' }]);
  });

  it('refuses an AI whose person may not act through MCP', async () => {
    const id = newId();
    await SimulatorAccessGrantModel.create({ subject_type: 'ROLE', subject: 'TESTS_MANAGER', permissions: ['simulator.launch'] });
    await expect(requireSimulator(ctxFor(['TESTS_MANAGER'], id), 'simulator.launch', 'op')).resolves.toMatchObject({ id });
    await expect(requireSimulator(asAi(ctxFor(['TESTS_MANAGER'], id)), 'simulator.launch', 'op')).rejects.toEqual(refusal('FORBIDDEN'));
    expect(await eventsOf()).toMatchObject([{ type: 'PERMISSION_DENIED', actor_kind: 'AI', message: 'simulator.mcp.execute' }]);
  });

  it('refuses an AI what only a person may do, even for the Super Admin', async () => {
    for (const permission of HUMAN_ONLY_PERMISSIONS) {
      await expect(requireSimulator(asAi(ctxFor(['SUPER_ADMIN'])), permission, 'op')).rejects.toEqual(refusal('FORBIDDEN'));
    }
    expect((await eventsOf()).map((event) => event.message)).toEqual([...HUMAN_ONLY_PERMISSIONS]);
  });

  it('does not let an AI act when what it does cannot be written down', async () => {
    jest.spyOn(SimulatorEventModel, 'create').mockRejectedValue(new Error('log is full') as never);
    await expect(requireSimulator(asAi(ctxFor(['TESTS_MANAGER'])), 'simulator.launch', 'op')).rejects.toThrow('log is full');
  });
});

describe('access management', () => {
  it('tells somebody what they hold', () => {
    const me = holding(['simulator.view', 'simulator.launch']);
    expect(simulatorAccessService.mine(me)).toEqual({ user_id: me.id, actor_kind: 'HUMAN', permissions: ['simulator.view', 'simulator.launch'], is_admin: false });
    expect(simulatorAccessService.mine(actor()).is_admin).toBe(true);
  });

  it('lists every role with what it has and had, and everybody given something of their own', async () => {
    const asha = await person('Asha');
    const ravi = await person('Ravi');
    await simulatorAccessService.save({ subject_type: 'ROLE', subject: 'SUPPORT_USER', permissions: ['simulator.view'] }, actor({ id: ravi }));
    await simulatorAccessService.save({ subject_type: 'USER', subject: asha, permissions: ['simulator.launch'], note: ' For the launch video ' }, actor({ id: ravi }));
    await SimulatorAccessGrantModel.create({ subject_type: 'USER', subject: newId(), permissions: [] });

    const overview = await simulatorAccessService.overview();
    expect(overview.permissions).toEqual(all);
    expect(overview.human_only).toEqual([...HUMAN_ONLY_PERMISSIONS]);
    expect(overview.roles.map((row) => row.role)).toEqual(MANAGED_ROLES);
    expect(overview.roles.find((row) => row.role === 'SUPER_ADMIN')).toEqual({ role: 'SUPER_ADMIN', permissions: all, default_permissions: all, customized: false, locked: true });
    expect(overview.roles.find((row) => row.role === 'SUPPORT_USER')).toEqual({
      role: 'SUPPORT_USER',
      permissions: ['simulator.view'],
      default_permissions: [...DEFAULT_ROLE_PERMISSIONS.SUPPORT_USER],
      customized: true,
      locked: false,
    });
    expect(overview.people).toHaveLength(2);
    expect(overview.people.find((row) => row.subject === asha)).toMatchObject({ subject_name: 'Asha', updated_by_name: 'Ravi', permissions: ['simulator.launch'], note: 'For the launch video' });
    expect(overview.people.find((row) => row.subject !== asha)).toMatchObject({ subject_name: '', updated_by_name: '' });
  });

  it('keeps one entry for each role or person, and writes each change down whole', async () => {
    const admin = actor();
    const subject = '6a1234567890123456789abc';
    await simulatorAccessService.save({ subject_type: 'USER', subject, permissions: ['simulator.view', 'simulator.view'] }, admin);
    const saved = await simulatorAccessService.save({ subject_type: 'USER', subject, permissions: ['simulator.launch'] }, admin);
    expect(saved).toMatchObject({ subject, permissions: ['simulator.launch'] });
    expect(await SimulatorAccessGrantModel.countDocuments()).toBe(1);
    expect(await SimulatorAccessGrantModel.findOne().lean()).toMatchObject({ permissions: ['simulator.launch'], updated_by_id: admin.id });
    const events = await eventsOf({ type: 'ACCESS_CHANGED' });
    expect(events).toHaveLength(2);
    expect(events[1].data).toEqual({ subject_type: 'USER', subject, permissions: 1 });
  });

  it('names a role by itself', async () => {
    await expect(simulatorAccessService.save({ subject_type: 'ROLE', subject: 'SUPPORT_USER', permissions: [] }, actor())).resolves.toMatchObject({ subject_name: 'SUPPORT_USER', permissions: [] });
  });

  it.each([
    ['the Super Admin', { subject_type: 'ROLE', subject: 'SUPER_ADMIN', permissions: [] }],
    ['a role that is not managed here', { subject_type: 'ROLE', subject: 'USER', permissions: [] }],
    ['a person who is no id', { subject_type: 'USER', subject: 'TECH_MANAGER', permissions: [] }],
    ['a permission that does not exist', { subject_type: 'ROLE', subject: 'SUPPORT_USER', permissions: ['simulator.everything'] }],
    ['no permissions at all', { subject_type: 'ROLE', subject: 'SUPPORT_USER' }],
    ['another kind of subject', { subject_type: 'TEAM', subject: 'SUPPORT_USER', permissions: [] }],
    ['a note that is too long', { subject_type: 'ROLE', subject: 'SUPPORT_USER', permissions: [], note: 'n'.repeat(301) }],
  ])('refuses %s', async (_what, input) => {
    await expect(simulatorAccessService.save(input, actor())).rejects.toEqual(refusal('BAD_USER_INPUT'));
    expect(await SimulatorAccessGrantModel.countDocuments()).toBe(0);
    expect(await eventsOf()).toEqual([]);
  });

  it('lets nobody give what they do not hold, to themselves or to anyone', async () => {
    const tech = await actorOf({ id: newId(), roles: ['TECH_MANAGER'] }, 'HUMAN');
    await expect(simulatorAccessService.save({ subject_type: 'USER', subject: tech.id, permissions: ['simulator.view', 'simulator.production.mutate'] }, tech)).rejects.toEqual(refusal('FORBIDDEN'));
    await expect(simulatorAccessService.save({ subject_type: 'ROLE', subject: 'TECH_MANAGER', permissions: ['simulator.production.mutate'] }, tech)).rejects.toEqual(refusal('FORBIDDEN'));
    expect(await SimulatorAccessGrantModel.countDocuments()).toBe(0);
    expect(await eventsOf()).toMatchObject([
      { type: 'PERMISSION_DENIED', operation: 'saveSimulatorAccess', message: 'simulator.production.mutate', actor_id: tech.id },
      { type: 'PERMISSION_DENIED', operation: 'saveSimulatorAccess', message: 'simulator.production.mutate', actor_id: tech.id },
    ]);
  });

  it('leaves what a person or a role already had as theirs, and may take it away', async () => {
    const subject = newId();
    const superAdmin = await actorOf({ id: newId(), roles: ['SUPER_ADMIN'] }, 'HUMAN');
    const keeper = holding(['simulator.credentials.manage_access']);
    await simulatorAccessService.save({ subject_type: 'USER', subject, permissions: ['simulator.production.mutate', 'simulator.view'] }, superAdmin);
    await expect(simulatorAccessService.save({ subject_type: 'USER', subject, permissions: ['simulator.production.mutate'] }, keeper)).resolves.toMatchObject({ permissions: ['simulator.production.mutate'] });
    await expect(simulatorAccessService.save({ subject_type: 'USER', subject, permissions: ['simulator.view'] }, keeper)).rejects.toEqual(refusal('FORBIDDEN'));
    await expect(simulatorAccessService.save({ subject_type: 'ROLE', subject: 'SIMULATOR_USER', permissions: ['simulator.view'] }, keeper)).resolves.toMatchObject({ permissions: ['simulator.view'] });
    await expect(simulatorAccessService.save({ subject_type: 'USER', subject, permissions: [] }, keeper)).resolves.toMatchObject({ permissions: [] });
  });

  it('gives a role its defaults back', async () => {
    const admin = actor();
    const { id } = await simulatorAccessService.save({ subject_type: 'ROLE', subject: 'SUPPORT_USER', permissions: [] }, admin);
    expect(await permissionsFor(['SUPPORT_USER'])).toEqual([]);
    await expect(simulatorAccessService.remove(id, admin)).resolves.toBe(true);
    expect(await permissionsFor(['SUPPORT_USER'])).toEqual(sorted(DEFAULT_ROLE_PERMISSIONS.SUPPORT_USER));
    expect(await eventsOf({ type: 'ACCESS_REMOVED' })).toMatchObject([{ actor_id: admin.id, data: { subject_type: 'ROLE', subject: 'SUPPORT_USER' } }]);
  });

  it('keeps no entry for a role given exactly its defaults, so it follows them again', async () => {
    const admin = actor();
    const save = (permissions: readonly string[], subject = 'SUPPORT_USER') => simulatorAccessService.save({ subject_type: 'ROLE', subject, permissions }, admin);
    const defaults = [...DEFAULT_ROLE_PERMISSIONS.SUPPORT_USER];
    await save([]);
    const back = await save([...defaults].reverse());
    expect(back).toMatchObject({ subject_type: 'ROLE', subject: 'SUPPORT_USER', subject_name: 'SUPPORT_USER' });
    expect(sorted(back.permissions)).toEqual(sorted(defaults));
    expect(await SimulatorAccessGrantModel.countDocuments()).toBe(0);
    expect(await permissionsFor(['SUPPORT_USER'])).toEqual(sorted(defaults));
    expect((await simulatorAccessService.overview()).roles.find((row) => row.role === 'SUPPORT_USER')).toMatchObject({ customized: false });
    expect(await eventsOf({ type: 'ACCESS_CHANGED' })).toHaveLength(2);
    // One of them swapped for another is not the defaults, however many there are.
    await save([...defaults.slice(1), 'simulator.logs.view']);
    expect(await SimulatorAccessGrantModel.countDocuments()).toBe(1);
    // A person has no defaults to follow.
    await simulatorAccessService.save({ subject_type: 'USER', subject: newId(), permissions: ['simulator.view'] }, admin);
    expect(await SimulatorAccessGrantModel.countDocuments()).toBe(2);
  });

  it('cannot remove what is not there', async () => {
    await expect(simulatorAccessService.remove(newId(), actor())).rejects.toEqual(refusal('NOT_FOUND'));
    await expect(simulatorAccessService.remove('not-an-id', actor())).rejects.toEqual(refusal('NOT_FOUND'));
    expect(await eventsOf()).toEqual([]);
  });
});
