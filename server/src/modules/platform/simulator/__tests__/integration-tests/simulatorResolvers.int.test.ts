jest.mock('../../sessions/simulatorSession.service', () => ({
  simulatorSessionService: {
    launch: jest.fn(),
    get: jest.fn(),
    live: jest.fn(),
    authenticate: jest.fn(),
    confirmSignIn: jest.fn(),
    setControl: jest.fn(),
    close: jest.fn(),
    closeForAccount: jest.fn(),
    closeForApplication: jest.fn(),
    closeAll: jest.fn(),
  },
}));
jest.mock('../../sessions/simulatorSession.store', () => ({ liveSessions: jest.fn(), sessionsTable: jest.fn() }));
jest.mock('../../sessions/simulatorSteps', () => ({ simulatorStepsService: { snapshot: jest.fn(), screenshot: jest.fn(), run: jest.fn(), setNetwork: jest.fn() } }));
jest.mock('../../scenarios/simulatorScenario.draft', () => ({ draftFromSession: jest.fn() }));
jest.mock('../../scenarios/simulatorScenario.runner', () => ({ simulatorScenarioRunner: { get: jest.fn(), table: jest.fn(), execute: jest.fn(), cancel: jest.fn() } }));
jest.mock('../../scenarios/simulatorScenario.service', () => ({
  simulatorScenarioService: { get: jest.fn(), table: jest.fn(), versions: jest.fn(), check: jest.fn(), create: jest.fn(), update: jest.fn(), duplicate: jest.fn(), setArchived: jest.fn(), restore: jest.fn() },
}));
jest.mock('../../vault/simulatorAccount.test-login', () => ({ testAccountSignIn: jest.fn() }));
jest.mock('../../worker/simulatorWorker.client', () => ({ isWorkerConfigured: jest.fn().mockResolvedValue(false), workerJson: jest.fn() }));

import { GraphQLError } from 'graphql';
import { makeContext } from '@test/harness';
import type { GraphQLContext } from '@context';
import { SimulatorAccessGrantModel } from '../../access/simulatorAccess.model';
import { SimulatorApplicationModel } from '../../registry/simulatorApplication.model';
import { SimulatorDeviceModel } from '../../registry/simulatorDevice.model';
import { draftFromSession } from '../../scenarios/simulatorScenario.draft';
import { simulatorScenarioRunner } from '../../scenarios/simulatorScenario.runner';
import { simulatorScenarioService } from '../../scenarios/simulatorScenario.service';
import { simulatorSessionService } from '../../sessions/simulatorSession.service';
import { liveSessions, sessionsTable } from '../../sessions/simulatorSession.store';
import { simulatorStepsService } from '../../sessions/simulatorSteps';
import { clearSimulatorSettings } from '../../settings/simulatorSettings.store';
import { HUMAN_ONLY_PERMISSIONS, SIMULATOR_PERMISSIONS, type SimulatorPermission } from '../../simulator.constants';
import { simulatorResolvers } from '../../simulator.resolver';
import { simulatorAccountResolvers, simulatorVaultResolvers } from '../../simulatorVault.resolver';
import { SimulatorAccountModel } from '../../vault/simulatorAccount.model';
import { testAccountSignIn } from '../../vault/simulatorAccount.test-login';
import { asAi, ctxFor, deviceInput, eventsOf, newId, productionApplication, refusal, stagingApplication, wholeHistory } from '../support/coreFixtures';

type Field = (parent: unknown, args: Record<string, unknown>, ctx: GraphQLContext) => Promise<unknown>;
type Fields = Record<string, Field>;

const query = { ...simulatorResolvers.Query, ...simulatorAccountResolvers.Query, ...simulatorVaultResolvers.Query } as unknown as Fields;
const mutation = { ...simulatorResolvers.Mutation, ...simulatorVaultResolvers.Mutation } as unknown as Fields;
const fields: Fields = { ...query, ...mutation };

/** The permission every field asks for. A field added without one fails the first test below. */
const GATES: Record<string, SimulatorPermission> = {
  mySimulatorAccess: 'simulator.view',
  simulatorOverview: 'simulator.view',
  simulatorApplications: 'simulator.view',
  simulatorEnvironments: 'simulator.view',
  simulatorApplicationsTable: 'simulator.settings.manage',
  simulatorDevices: 'simulator.view',
  simulatorDevice: 'simulator.view',
  simulatorDevicesTable: 'simulator.view',
  simulatorSession: 'simulator.view',
  simulatorLiveState: 'simulator.view',
  simulatorLiveSessions: 'simulator.view',
  simulatorSessionsTable: 'simulator.view',
  simulatorSnapshot: 'simulator.interact',
  simulatorScreenshot: 'simulator.interact',
  simulatorScenario: 'simulator.view',
  simulatorScenariosTable: 'simulator.view',
  simulatorScenarioVersions: 'simulator.view',
  validateSimulatorScenario: 'simulator.automation.execute',
  simulatorScenarioDraft: 'simulator.automation.execute',
  simulatorExecution: 'simulator.view',
  simulatorExecutionsTable: 'simulator.view',
  simulatorLogsTable: 'simulator.logs.view',
  simulatorSessionTimeline: 'simulator.logs.view',
  simulatorLogsCsv: 'simulator.logs.view',
  simulatorAccessOverview: 'simulator.credentials.manage_access',
  simulatorSettings: 'simulator.view',
  simulatorAccounts: 'simulator.credentials.view_metadata',
  simulatorAccount: 'simulator.credentials.view_metadata',
  simulatorAccountsTable: 'simulator.credentials.view_metadata',
  simulatorAddAccountLink: 'simulator.credentials.view_metadata',
  simulatorVaultStatus: 'simulator.credentials.rotate',
  createSimulatorSession: 'simulator.launch',
  authenticateSimulatorSession: 'simulator.credentials.use',
  confirmSimulatorAuthentication: 'simulator.credentials.use',
  closeSimulatorSession: 'simulator.launch',
  humanTakeoverSimulator: 'simulator.interact',
  resumeSimulatorAutomation: 'simulator.automation.execute',
  runSimulatorSteps: 'simulator.automation.execute',
  setSimulatorNetwork: 'simulator.interact',
  createSimulatorApplication: 'simulator.settings.manage',
  updateSimulatorApplication: 'simulator.settings.manage',
  setSimulatorApplicationEnabled: 'simulator.settings.manage',
  checkSimulatorApplication: 'simulator.settings.manage',
  createSimulatorDevice: 'simulator.settings.manage',
  updateSimulatorDevice: 'simulator.settings.manage',
  duplicateSimulatorDevice: 'simulator.settings.manage',
  setSimulatorDeviceArchived: 'simulator.settings.manage',
  createSimulatorScenario: 'simulator.automation.execute',
  updateSimulatorScenario: 'simulator.automation.execute',
  duplicateSimulatorScenario: 'simulator.automation.execute',
  setSimulatorScenarioArchived: 'simulator.automation.execute',
  restoreSimulatorScenario: 'simulator.automation.execute',
  executeSimulatorScenario: 'simulator.automation.execute',
  cancelSimulatorExecution: 'simulator.automation.execute',
  saveSimulatorAccess: 'simulator.credentials.manage_access',
  removeSimulatorAccess: 'simulator.credentials.manage_access',
  updateSimulatorSettings: 'simulator.settings.manage',
  setSimulatorEmergencyStop: 'simulator.settings.manage',
  verifySimulatorLogs: 'simulator.logs.security',
  createSimulatorAccount: 'simulator.credentials.create',
  updateSimulatorAccount: 'simulator.credentials.update',
  setSimulatorAccountAccess: 'simulator.credentials.manage_access',
  rotateSimulatorAccount: 'simulator.credentials.rotate',
  revokeSimulatorAccount: 'simulator.credentials.revoke',
  testSimulatorAccount: 'simulator.credentials.use',
  resealSimulatorVault: 'simulator.credentials.rotate',
};
const gates = Object.entries(GATES);

/** Arguments no service would accept: whoever is refused with these was refused by the gate. */
const nonsense = { id: 'x', session_id: 'x', account_id: 'x', input: null, steps: null, query: null, profile: 'x', enabled: true, archived: true, stopped: true, version: 1, application_key: 'x', environment: 'STAGING' };

const mockedWork = [
  ...Object.values(simulatorSessionService),
  ...Object.values(simulatorStepsService),
  ...Object.values(simulatorScenarioRunner),
  ...Object.values(simulatorScenarioService),
  draftFromSession,
  liveSessions,
  sessionsTable,
  testAccountSignIn,
] as unknown as jest.Mock[];
const workDone = () => mockedWork.reduce((total, mock) => total + mock.mock.calls.length, 0);

/** Somebody with a plain account who was given exactly these. */
const given = async (permissions: readonly SimulatorPermission[]): Promise<GraphQLContext> => {
  const id = newId();
  await SimulatorAccessGrantModel.create({ subject_type: 'USER', subject: id, permissions });
  return ctxFor(['USER'], id);
};
const superAdmin = () => ctxFor(['SUPER_ADMIN']);

afterEach(() => {
  clearSimulatorSettings();
});

describe('the gate of every field', () => {
  it('is known for all of them', () => {
    expect(Object.keys(fields).sort((a, b) => a.localeCompare(b))).toEqual(Object.keys(GATES).sort((a, b) => a.localeCompare(b)));
  });

  it.each(gates)('%s refuses who is not signed in', async (name) => {
    await expect(fields[name]({}, nonsense, makeContext(null))).rejects.toEqual(refusal('UNAUTHENTICATED'));
    expect(workDone()).toBe(0);
  });

  it.each(gates)('%s refuses a member, before anything is read, and writes it down', async (name, permission) => {
    const id = newId();
    await expect(fields[name]({}, nonsense, ctxFor(['USER', 'HOST'], id))).rejects.toEqual(refusal('FORBIDDEN'));
    expect(workDone()).toBe(0);
    expect(await eventsOf()).toMatchObject([{ type: 'PERMISSION_DENIED', result: 'DENIED', operation: name, message: permission, actor_id: id }]);
  });

  it.each(gates)('%s wants %s, and no other permission stands in for it', async (name, permission) => {
    const ctx = await given(SIMULATOR_PERMISSIONS.filter((entry) => entry !== permission));
    await expect(fields[name]({}, nonsense, ctx)).rejects.toEqual(refusal('FORBIDDEN'));
    expect(workDone()).toBe(0);
    expect(await eventsOf({ type: 'PERMISSION_DENIED' })).toMatchObject([{ operation: name, message: permission }]);
  });

  it.each(gates.filter(([name]) => name !== 'testSimulatorAccount'))('%s opens with %s alone', async (name, permission) => {
    const outcome = await fields[name]({}, { ...nonsense, stopped: false, enabled: true }, await given([permission])).catch((error: unknown) => error);
    // Past its gate, nonsense is refused as what it is — never as a missing permission.
    if (outcome instanceof GraphQLError) expect(['NOT_FOUND', 'BAD_USER_INPUT']).toContain(outcome.extensions.code);
    expect(await eventsOf({ type: 'PERMISSION_DENIED' })).toEqual([]);
  });
});

describe('trying an account out', () => {
  it('needs the account permission and the one to open a browser', async () => {
    const id = newId();
    const work = jest.mocked(testAccountSignIn);
    await expect(fields.testSimulatorAccount({}, { id }, await given(['simulator.credentials.use']))).rejects.toEqual(refusal('FORBIDDEN'));
    expect(work).not.toHaveBeenCalled();
    expect(await eventsOf({ type: 'PERMISSION_DENIED' })).toMatchObject([{ operation: 'testSimulatorAccount', message: 'simulator.launch' }]);
    await fields.testSimulatorAccount({}, { id }, await given(['simulator.credentials.use', 'simulator.launch']));
    expect(work).toHaveBeenCalledWith(id, expect.objectContaining({ kind: 'HUMAN' }));
  });
});

describe('an AI', () => {
  const closed = gates.filter(([, permission]) => HUMAN_ONLY_PERMISSIONS.has(permission));
  const open = gates.filter(([name, permission]) => !HUMAN_ONLY_PERMISSIONS.has(permission) && name !== 'testSimulatorAccount');

  it.each(closed)('never reaches %s, even for the Super Admin', async (name) => {
    await expect(fields[name]({}, nonsense, asAi(superAdmin()))).rejects.toEqual(refusal('FORBIDDEN'));
    expect(workDone()).toBe(0);
    expect(await eventsOf({ type: 'PERMISSION_DENIED' })).toMatchObject([{ operation: name, actor_kind: 'AI' }]);
  });

  it.each(open)('reaches %s only with the MCP permission, each call on record first', async (name, permission) => {
    await expect(fields[name]({}, nonsense, asAi(await given([permission])))).rejects.toEqual(refusal('FORBIDDEN'));
    expect(workDone()).toBe(0);
    expect(await eventsOf({ type: 'PERMISSION_DENIED' })).toMatchObject([{ operation: name, message: 'simulator.mcp.execute' }]);
    await fields[name]({}, nonsense, asAi(await given([permission, 'simulator.mcp.execute']))).catch(() => undefined);
    expect(await eventsOf({ type: 'TOOL_CALL' })).toMatchObject([{ category: 'MCP', operation: name, actor_kind: 'AI' }]);
  });

  it('may use an account but never try one out from the vault', async () => {
    await expect(fields.testSimulatorAccount({}, { id: newId() }, asAi(superAdmin()))).rejects.toEqual(refusal('FORBIDDEN', { reason: 'HUMAN_ONLY' }));
    expect(testAccountSignIn).not.toHaveBeenCalled();
  });
});

describe('what a field hands on', () => {
  const ctx = superAdmin();
  const who = expect.objectContaining({ id: ctx.user?.id, kind: 'HUMAN' });
  const s = simulatorSessionService;
  const scenarios = simulatorScenarioService;

  const cases: [string, Record<string, unknown>, unknown, unknown[]][] = [
    ['simulatorSession', { id: 'i1' }, s.get, ['i1', who]],
    ['simulatorLiveState', { session_id: 's1' }, s.live, ['s1', who]],
    ['simulatorLiveSessions', {}, liveSessions, [who]],
    ['simulatorSessionsTable', { query: { page: 2 } }, sessionsTable, [{ page: 2 }, who]],
    ['simulatorSnapshot', { session_id: 's1' }, simulatorStepsService.snapshot, ['s1', who]],
    ['simulatorScenario', { id: 'i1' }, scenarios.get, ['i1', who]],
    ['simulatorScenariosTable', { query: null }, scenarios.table, [null, who]],
    ['simulatorScenarioVersions', { id: 'i1' }, scenarios.versions, ['i1', who]],
    ['validateSimulatorScenario', { input: { a: 1 } }, scenarios.check, [{ a: 1 }]],
    ['simulatorScenarioDraft', { session_id: 's1' }, draftFromSession, ['s1', who]],
    ['simulatorExecution', { id: 'i1' }, simulatorScenarioRunner.get, ['i1', who]],
    ['simulatorExecutionsTable', { query: null }, simulatorScenarioRunner.table, [null, who]],
    ['createSimulatorSession', { input: { a: 1 } }, s.launch, [{ a: 1 }, who]],
    ['authenticateSimulatorSession', { session_id: 's1', account_id: 'a1' }, s.authenticate, ['s1', 'a1', who]],
    ['confirmSimulatorAuthentication', { session_id: 's1' }, s.confirmSignIn, ['s1', who]],
    ['closeSimulatorSession', { session_id: 's1' }, s.close, ['s1', who]],
    ['humanTakeoverSimulator', { session_id: 's1' }, s.setControl, ['s1', 'HUMAN', who]],
    ['resumeSimulatorAutomation', { session_id: 's1' }, s.setControl, ['s1', 'AI', who]],
    ['runSimulatorSteps', { session_id: 's1', steps: [1] }, simulatorStepsService.run, ['s1', [1], who]],
    ['setSimulatorNetwork', { session_id: 's1', profile: 'OFFLINE' }, simulatorStepsService.setNetwork, ['s1', 'OFFLINE', who]],
    ['createSimulatorScenario', { input: { a: 1 } }, scenarios.create, [{ a: 1 }, who]],
    ['updateSimulatorScenario', { id: 'i1', input: { a: 1 } }, scenarios.update, ['i1', { a: 1 }, who]],
    ['duplicateSimulatorScenario', { id: 'i1' }, scenarios.duplicate, ['i1', who]],
    ['setSimulatorScenarioArchived', { id: 'i1', archived: true }, scenarios.setArchived, ['i1', true, who]],
    ['restoreSimulatorScenario', { id: 'i1', version: 3 }, scenarios.restore, ['i1', 3, who]],
    ['executeSimulatorScenario', { input: { a: 1 } }, simulatorScenarioRunner.execute, [{ a: 1 }, who]],
    ['cancelSimulatorExecution', { id: 'i1' }, simulatorScenarioRunner.cancel, ['i1', who]],
    ['testSimulatorAccount', { id: 'a1' }, testAccountSignIn, ['a1', who]],
  ];

  it.each(cases)('%s', async (name, args, work, expected) => {
    const mock = work as jest.Mock;
    mock.mockResolvedValueOnce({ answer: name });
    await expect(fields[name]({}, args, ctx)).resolves.toEqual({ answer: name });
    expect(mock.mock.calls).toEqual([expected]);
  });

  it('is a screenshot a page can show', async () => {
    jest.mocked(simulatorStepsService.screenshot).mockResolvedValueOnce(Buffer.from('jpeg'));
    await expect(fields.simulatorScreenshot({}, { session_id: 's1' }, ctx)).resolves.toEqual({ data_url: `data:image/jpeg;base64,${Buffer.from('jpeg').toString('base64')}` });
    expect(simulatorStepsService.screenshot).toHaveBeenCalledWith('s1', who);
  });
});

describe('running the simulator', () => {
  const run = <T>(name: string, args: Record<string, unknown> = {}, ctx = superAdmin()) => fields[name]({}, args, ctx) as Promise<T>;

  it('manages applications, and closes their browsers when one is switched off', async () => {
    const created = await run<{ id: string }>('createSimulatorApplication', { input: stagingApplication() });
    await run('updateSimulatorApplication', { id: created.id, input: stagingApplication({ name: 'Renamed' }) });
    await run('setSimulatorApplicationEnabled', { id: created.id, enabled: true });
    expect(simulatorSessionService.closeForApplication).not.toHaveBeenCalled();
    await expect(run('setSimulatorApplicationEnabled', { id: created.id, enabled: false })).resolves.toMatchObject({ enabled: false, name: 'Renamed' });
    expect(simulatorSessionService.closeForApplication).toHaveBeenCalledTimes(1);
    await run('updateSimulatorApplication', { id: created.id, input: stagingApplication({ name: 'Renamed', enabled: false }) });
    expect(simulatorSessionService.closeForApplication).toHaveBeenLastCalledWith(created.id, expect.objectContaining({ kind: 'HUMAN' }));
    expect(simulatorSessionService.closeForApplication).toHaveBeenCalledTimes(2);
    await expect(run('simulatorApplicationsTable', { query: null })).resolves.toMatchObject({ total: 1, rows: [{ name: 'Renamed' }] });
  });

  it('checks an application’s health', async () => {
    const fetchMock = jest.spyOn(global, 'fetch').mockResolvedValue({ status: 200 } as Response);
    const { _id } = await SimulatorApplicationModel.create(stagingApplication());
    await expect(run('checkSimulatorApplication', { id: String(_id) })).resolves.toMatchObject({ health_status: 'UP' });
    fetchMock.mockRestore();
  });

  it('lists applications and environments for the one who asks', async () => {
    await SimulatorApplicationModel.create([stagingApplication(), stagingApplication({ key: 'tech', allowed_roles: ['TECH_MANAGER'] }), productionApplication()]);
    const tester = ctxFor(['TESTS_MANAGER']);
    await expect(run('simulatorApplications', { environment: 'STAGING' }, tester)).resolves.toMatchObject([{ key: 'partners' }]);
    const environments = await run<{ environment: string; applications: number }[]>('simulatorEnvironments', {}, tester);
    expect(environments.find((row) => row.environment === 'PRODUCTION')).toMatchObject({ applications: 0, read_only: true });
  });

  it('manages devices', async () => {
    const created = await run<{ id: string }>('createSimulatorDevice', { input: deviceInput() });
    await run('updateSimulatorDevice', { id: created.id, input: deviceInput({ name: 'Renamed' }) });
    await expect(run('simulatorDevice', { id: created.id })).resolves.toMatchObject({ name: 'Renamed' });
    const copy = await run<{ id: string }>('duplicateSimulatorDevice', { id: created.id });
    await expect(run('setSimulatorDeviceArchived', { id: copy.id, archived: true })).resolves.toMatchObject({ archived: true });
    await expect(run('simulatorDevices')).resolves.toHaveLength(1);
    await expect(run('simulatorDevicesTable', { query: null })).resolves.toMatchObject({ total: 2 });
    expect(await SimulatorDeviceModel.countDocuments()).toBe(2);
  });

  it('stops everything, and lifts it without closing anything', async () => {
    const ctx = superAdmin();
    await expect(run('setSimulatorEmergencyStop', { stopped: true }, ctx)).resolves.toMatchObject({ emergency_stop: true });
    expect(jest.mocked(simulatorSessionService.closeAll).mock.calls).toEqual([[expect.objectContaining({ id: ctx.user?.id })]]);
    await expect(run('setSimulatorEmergencyStop', { stopped: false }, ctx)).resolves.toMatchObject({ emergency_stop: false });
    expect(simulatorSessionService.closeAll).toHaveBeenCalledTimes(1);
  });

  it('manages settings', async () => {
    const { emergency_stop: _stop, updated_at: _at, updated_by_name: _by, ...form } = await run<Record<string, unknown>>('simulatorSettings');
    await expect(run('updateSimulatorSettings', { input: { ...form, production: { enabled: true } } })).resolves.toMatchObject({ production: { enabled: true } });
  });

  it('manages access, and a person’s new permissions hold at once', async () => {
    const id = newId();
    await expect(run('mySimulatorAccess', {}, ctxFor(['USER'], id))).rejects.toEqual(refusal('FORBIDDEN'));
    const saved = await run<{ id: string }>('saveSimulatorAccess', { input: { subject_type: 'USER', subject: id, permissions: ['simulator.view'] } });
    await expect(run('mySimulatorAccess', {}, ctxFor(['USER'], id))).resolves.toEqual({ user_id: id, actor_kind: 'HUMAN', permissions: ['simulator.view'], is_admin: false });
    await expect(run('simulatorAccessOverview')).resolves.toMatchObject({ people: [{ subject: id }] });
    await run('removeSimulatorAccess', { id: saved.id });
    await expect(run('mySimulatorAccess', {}, ctxFor(['USER'], id))).rejects.toEqual(refusal('FORBIDDEN'));
  });

  it('reads, exports and verifies the history', async () => {
    await expect(run('simulatorLogsTable', { category: 'SECURITY', query: null }, ctxFor(['TESTS_MANAGER']))).rejects.toEqual(refusal('FORBIDDEN', { reason: 'SECURITY_LOGS' }));
    await expect(run('verifySimulatorLogs')).resolves.toMatchObject({ ok: true, checked: 0 });
    await expect(run('simulatorLogsTable', { category: 'SECURITY', query: null })).resolves.toMatchObject({ total: 1, rows: [{ type: 'LOG_VERIFIED' }] });
    await expect(run('simulatorSessionTimeline', { session_id: newId() })).resolves.toEqual([]);
    await expect(run('simulatorLogsCsv', { category: 'SECURITY' })).resolves.toContain('LOG_VERIFIED');
  });

  it('shows the overview', async () => {
    await expect(run('simulatorOverview', { days: 3 })).resolves.toMatchObject({ days: 3, active_sessions: 0, workers: [{ kind: 'browser', connected: false }, { kind: 'render', connected: false }] });
  });
});

describe('the vault', () => {
  const ctx = superAdmin();
  const run = <T>(name: string, args: Record<string, unknown> = {}) => fields[name]({}, args, ctx) as Promise<T>;
  const account = {
    label: 'Demo host',
    application_key: 'partners',
    environment: 'STAGING',
    role_label: 'Host',
    expected_roles: ['HOST'],
    auth_type: 'EMAIL_PASSWORD',
    allowed_operations: ['MANUAL'],
  };

  beforeEach(async () => {
    process.env.JWT_SECRET = process.env.JWT_SECRET ?? 'test-secret';
    await SimulatorApplicationModel.create(stagingApplication());
  });

  it('is worked by a person from end to end, closing the browsers an account is taken from', async () => {
    const answers: unknown[] = [];
    const created = await run<{ id: string }>('createSimulatorAccount', { input: { ...account, identifier: 'vault.person@duncit.com', password: 'Sup3r-secret-pass' } });
    const { id } = created;
    answers.push(created);
    answers.push(await run('updateSimulatorAccount', { id, input: { ...account, label: 'Renamed' } }));
    answers.push(await run('simulatorAccount', { id }));
    answers.push(await run('simulatorAccounts', { application_key: 'partners', environment: 'STAGING' }));
    answers.push(await run('simulatorAccountsTable', { query: null }));
    answers.push(await run('rotateSimulatorAccount', { id, input: { identifier: 'vault.person@duncit.com', password: 'N3w-secret-pass' } }));
    expect(simulatorSessionService.closeForAccount).not.toHaveBeenCalled();
    answers.push(await run('setSimulatorAccountAccess', { id, input: { owner_id: ctx.user?.id, authorized_user_ids: [], authorized_roles: [] } }));
    expect(jest.mocked(simulatorSessionService.closeForAccount).mock.calls).toEqual([[id, expect.objectContaining({ kind: 'HUMAN' })]]);
    const status = await run('simulatorVaultStatus');
    expect(status).toMatchObject({ accounts: 1, waiting: 0 });
    answers.push(status, await run('resealSimulatorVault'));
    answers.push(await run('revokeSimulatorAccount', { id, input: { reason: 'Left the team' } }));
    expect(simulatorSessionService.closeForAccount).toHaveBeenCalledTimes(2);

    const everything = `${JSON.stringify(answers)}${await wholeHistory()}`;
    for (const secret of ['vault.person', 'Sup3r-secret-pass', 'N3w-secret-pass', 'sv1:']) expect(everything).not.toContain(secret);
    expect((await eventsOf({ category: 'CREDENTIAL_USAGE' })).map((event) => event.type)).toEqual(['CREATED', 'UPDATED', 'ROTATED', 'ACCESS_CHANGED', 'VAULT_RESEALED', 'REVOKED']);
  });

  it('closes nothing when the change itself was refused', async () => {
    await expect(run('revokeSimulatorAccount', { id: newId(), input: { reason: 'Left the team' } })).rejects.toEqual(refusal('NOT_FOUND'));
    await expect(run('setSimulatorAccountAccess', { id: newId(), input: { owner_id: newId() } })).rejects.toEqual(refusal('NOT_FOUND'));
    expect(simulatorSessionService.closeForAccount).not.toHaveBeenCalled();
    expect(await SimulatorAccountModel.countDocuments()).toBe(0);
  });
});
