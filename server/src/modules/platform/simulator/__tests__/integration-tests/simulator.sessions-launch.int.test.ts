import { logs } from '@observability/log';
import { BrandingModel } from '@modules/platform/settings/settings.model';
import { SimulatorApplicationModel } from '../../registry/simulatorApplication.model';
import { SimulatorSessionModel } from '../../sessions/simulatorSession.model';
import { simulatorSessionService } from '../../sessions/simulatorSession.service';
import { liveSessions, sessionsTable } from '../../sessions/simulatorSession.store';
import { clearSimulatorSettings } from '../../settings/simulatorSettings.store';
import { WorkerRefusal, workerJson } from '../../worker/simulatorWorker.client';
import { account, actor, admin, application, asAi, calls, device, events, info, newId, refusal, session, settings, workerAnswers } from '../support/simulator.studio-support';
import { productionApplication, stagingApplication } from '../support/coreFixtures';

jest.mock('../../worker/simulatorWorker.client', () => ({
  ...jest.requireActual('../../worker/simulatorWorker.client'),
  workerJson: jest.fn(),
}));

const worker = workerJson as jest.Mock;
const person = actor();

const OPENED = { 'POST /sessions': info(), 'DELETE /sessions/:id': { closed: true } };

// A launch reads the Branding row for the links a session may follow; its first build is not what the tests time.
beforeAll(() => Promise.all([BrandingModel.init(), SimulatorApplicationModel.init()]), 60_000);

beforeEach(() => {
  clearSimulatorSettings();
  worker.mockReset();
  workerAnswers(worker, OPENED);
});

async function launch(over: Record<string, unknown> = {}, who = person, app?: Awaited<ReturnType<typeof application>>) {
  const target = app ?? (await application());
  const screen = over.device_id ? { _id: over.device_id } : await device();
  return simulatorSessionService.launch({ application_id: String(target._id), device_id: String(screen._id), mode: 'MANUAL', ...over }, who);
}

describe('launch', () => {
  it('opens the browser with the application, the device and the rules it runs under', async () => {
    await settings({ recording: { mask_personal_text: false, privacy_selectors: ['.all'] }, limits: { idle_minutes: 5, max_session_minutes: 20 }, resource_hosts: ['ik.imagekit.io', 'fonts.gstatic.com'] });
    const app = await application();
    const opened = await launch({ start_path: '/pods?city=lucknow' }, person, app);
    expect(opened).toMatchObject({ status: 'ACTIVE', live: true, url: info().url, title: 'Home', owner_id: person.id, started_by: 'HUMAN', control: 'HUMAN', read_only: false, network_profile: 'FAST_4G', browser: 'CHROMIUM' });
    const [{ body, options }] = calls(worker, 'POST', /^\/sessions$/);
    expect(options.timeoutMs).toBe(60_000);
    expect(body).toEqual({
      id: opened.id,
      browser: 'chromium',
      start_url: 'https://mstaging.duncit.com/pods?city=lucknow',
      device: { width: 390, height: 844, scale: 3, user_agent: 'Mobile Safari', mobile: true, touch: true, locale: 'en-IN', timezone: 'Asia/Kolkata' },
      network: 'FAST_4G',
      policy: {
        navigation_hosts: ['mstaging.duncit.com'],
        link_hosts: ['duncit.com'],
        resource_hosts: ['ik.imagekit.io', 'maps.example.com', 'fonts.gstatic.com'],
        graphql_url: 'https://mstaging.duncit.com/graphql',
        read_only: false,
      },
      privacy: { mask_personal_text: false, selectors: ['.all', '.private'] },
      limits: { idle_ms: 5 * 60_000, max_ms: 20 * 60_000 },
    });
    const [line] = await events({ session_id: opened.id });
    expect(line).toMatchObject({ category: 'SESSION', type: 'LAUNCH', result: 'OK', actor_id: person.id, correlation_id: opened.correlation_id });
  });

  it('takes from the shared resource hosts only those its own environment may reach', async () => {
    await settings({ production: { enabled: true }, resource_hosts: ['cdn.example.com', 'api.duncit.com', 'staging.server.duncit.com'] });
    const hostsOf = (index: number) => (calls(worker, 'POST', /^\/sessions$/)[index].body.policy as { resource_hosts: string[] }).resource_hosts;
    await launch();
    expect(hostsOf(0)).toEqual(['ik.imagekit.io', 'maps.example.com', 'cdn.example.com', 'staging.server.duncit.com']);
    await launch({ confirm_production: true }, actor(), await application({ environment: 'PRODUCTION', base_url: 'https://m.duncit.com' }));
    expect(hostsOf(1)).toEqual(['ik.imagekit.io', 'maps.example.com', 'cdn.example.com', 'api.duncit.com']);
  });

  it('may follow the Terms and Privacy links and the website of its environment, only over https and never its own host twice', async () => {
    await BrandingModel.create({ singleton_key: 'branding', terms_url: 'https://legal.duncit.com/terms', privacy_url: 'http://plain.example.com/privacy' });
    await SimulatorApplicationModel.create([
      stagingApplication({ key: 'website', kind: 'WEBSITE', base_url: 'https://staging.duncit.com', navigation_hosts: ['staging.duncit.com'] }),
      productionApplication({ key: 'website', kind: 'WEBSITE', base_url: 'https://duncit.com', navigation_hosts: ['duncit.com'] }),
    ]);
    await launch();
    const [{ body }] = calls(worker, 'POST', /^\/sessions$/);
    expect((body.policy as { link_hosts: string[] }).link_hosts).toEqual(['legal.duncit.com', 'staging.duncit.com']);
  });

  it('turns a tall device when asked, and leaves a wide one as it is', async () => {
    expect(await launch({ orientation: 'LANDSCAPE', browser: 'WEBKIT', network_profile: 'OFFLINE' })).toMatchObject({ width: 844, height: 390, browser: 'WEBKIT', network_profile: 'OFFLINE' });
    await SimulatorSessionModel.deleteMany({});
    const laptop = await device({ width: 1440, height: 900, category: 'DESKTOP' });
    expect(await launch({ orientation: 'LANDSCAPE', device_id: String(laptop._id) })).toMatchObject({ width: 1440, height: 900 });
  });

  it('hides at most 40 elements, however many are listed', async () => {
    await settings({ recording: { privacy_selectors: Array.from({ length: 39 }, (_, n) => `.s${n}`) } });
    await launch({}, person, await application({ privacy_selectors: ['.a', '.b'] }));
    const [{ body }] = calls(worker, 'POST', /^\/sessions$/);
    expect((body.privacy as { selectors: string[] }).selectors).toHaveLength(40);
  });

  it.each(['//evil.com/x', '/\\evil.com', 'pods', '/pods now', 'https://evil.com'])('refuses the start path %s, which is not a path of the application', async (start_path) => {
    expect(await refusal(launch({ start_path }))).toMatchObject({ code: 'BAD_USER_INPUT' });
    expect(worker).not.toHaveBeenCalled();
  });

  it('refuses an application or device that does not exist', async () => {
    const app = await application();
    const body = { application_id: newId(), device_id: newId(), mode: 'MANUAL' };
    expect(await refusal(simulatorSessionService.launch(body, person))).toMatchObject({ code: 'NOT_FOUND' });
    expect(await refusal(simulatorSessionService.launch({ ...body, application_id: String(app._id) }, person))).toMatchObject({ code: 'NOT_FOUND' });
    expect(await refusal(simulatorSessionService.launch({ ...body, application_id: 'x' }, person))).toMatchObject({ code: 'BAD_USER_INPUT' });
  });
});

describe('what launching is refused for', () => {
  afterEach(async () => {
    expect(worker).not.toHaveBeenCalled();
    expect(await SimulatorSessionModel.countDocuments({ status: 'FAILED' })).toBe(0);
  });

  it('the emergency stop, for everyone', async () => {
    await settings({ emergency_stop: true });
    expect(await refusal(launch({}, admin()))).toMatchObject({ code: 'FORBIDDEN', reason: 'EMERGENCY_STOP' });
  });

  it('AI being switched off', async () => {
    await settings({ automation: { ai_enabled: false } });
    expect(await refusal(launch({ mode: 'AI' }, asAi(person)))).toMatchObject({ reason: 'AI_DISABLED' });
  });

  it('a person asking for automation they may not run', async () => {
    const reader = actor({ minus: ['simulator.automation.execute'] });
    expect(await refusal(launch({ mode: 'HYBRID' }, reader))).toMatchObject({ reason: 'AUTOMATION' });
  });

  it('an application AI may not operate, whoever asks', async () => {
    const app = await application({ ai_allowed: false });
    expect(await refusal(launch({ mode: 'AI' }, person, app))).toMatchObject({ reason: 'AI_NOT_ALLOWED' });
    expect(await refusal(launch({ mode: 'AI' }, asAi(person), app))).toMatchObject({ reason: 'AI_NOT_ALLOWED' });
  });

  it('an AI asking for a manual session', async () => {
    expect(await refusal(launch({ mode: 'MANUAL' }, asAi(person)))).toMatchObject({ code: 'BAD_USER_INPUT', field: 'mode' });
  });

  it('an archived device', async () => {
    const old = await device({ archived: true });
    expect(await refusal(launch({ device_id: String(old._id) }))).toMatchObject({ field: 'device_id' });
  });

  it('a kind of device the application is not opened on', async () => {
    const app = await application({ device_categories: ['DESKTOP'] });
    expect(await refusal(launch({}, person, app))).toMatchObject({ field: 'device_id' });
  });

  it('an account somebody else owns', async () => {
    const app = await application();
    const theirs = await account(app, actor());
    expect(await refusal(launch({ account_id: String(theirs._id) }, person, app))).toMatchObject({ code: 'NOT_FOUND' });
  });

  it('an account that is not for what the session is for', async () => {
    const app = await application();
    const manualOnly = await account(app, person, { allowed_operations: ['MANUAL'] });
    expect(await refusal(launch({ account_id: String(manualOnly._id), mode: 'HYBRID' }, person, app))).toMatchObject({ reason: 'OPERATION_NOT_ALLOWED' });
  });

  it('a second session of the same person, and one more than fit', async () => {
    await session(person);
    expect(await refusal(launch())).toMatchObject({ code: 'CONFLICT', reason: 'USER_LIMIT' });
    await session(actor(), { status: 'AUTHENTICATION_REQUIRED' });
    expect(await refusal(launch({}, actor()))).toMatchObject({ reason: 'AT_CAPACITY' });
  });
});

describe('launch limits', () => {
  it('count only open sessions', async () => {
    await session(person, { status: 'CLOSED' });
    await session(person, { status: 'FAILED' });
    expect(await launch()).toMatchObject({ status: 'ACTIVE' });
  });

  it('let a person open as many as Settings says', async () => {
    await settings({ limits: { max_sessions: 3, max_sessions_per_user: 2 } });
    await launch();
    await launch();
    expect(await refusal(launch())).toMatchObject({ reason: 'USER_LIMIT' });
  });

  it('hold when the same person launches twice at once', async () => {
    const app = await application();
    const screen = await device();
    const both = await Promise.allSettled([launch({ device_id: String(screen._id) }, person, app), launch({ device_id: String(screen._id) }, person, app)]);
    expect(both.map((result) => result.status).sort()).toEqual(['fulfilled', 'rejected']);
    const lost = both.find((result) => result.status === 'rejected') as PromiseRejectedResult;
    expect(await refusal(Promise.reject(lost.reason))).toMatchObject({ code: 'CONFLICT', reason: 'USER_LIMIT' });
    expect(await SimulatorSessionModel.countDocuments({ owner_id: person.id })).toBe(1);
    expect(calls(worker, 'POST', /^\/sessions$/)).toHaveLength(1);
  });

  it('hold the total when different people launch at once', async () => {
    await settings({ limits: { max_sessions: 1 } });
    const app = await application();
    const screen = await device();
    const both = await Promise.allSettled([launch({ device_id: String(screen._id) }, actor(), app), launch({ device_id: String(screen._id) }, actor(), app)]);
    const lost = both.find((result) => result.status === 'rejected') as PromiseRejectedResult;
    expect(await refusal(Promise.reject(lost.reason))).toMatchObject({ reason: 'AT_CAPACITY' });
    expect(await SimulatorSessionModel.countDocuments()).toBe(1);
  });
});

describe('launching production', () => {
  const live = () => application({ environment: 'PRODUCTION', base_url: 'https://m.duncit.com' });

  beforeEach(() => settings({ production: { enabled: true } }));

  it('needs the confirmation, every time', async () => {
    expect(await refusal(launch({}, person, await live()))).toMatchObject({ code: 'BAD_USER_INPUT', field: 'confirm_production' });
    expect(worker).not.toHaveBeenCalled();
  });

  it('is read-only, and is written in the security log', async () => {
    const opened = await launch({ confirm_production: true }, person, await live());
    expect(opened.read_only).toBe(true);
    expect((calls(worker, 'POST', /^\/sessions$/)[0].body.policy as { read_only: boolean }).read_only).toBe(true);
    const [line] = await events({ type: 'PRODUCTION_OPENED' });
    expect(line).toMatchObject({ category: 'SECURITY', actor_id: person.id, session_id: opened.id, data: { read_only: true } });
  });

  it('allows changes only for a person who holds the permission', async () => {
    const app = await live();
    expect(await refusal(launch({ confirm_production: true, allow_changes: true }, person, app))).toMatchObject({ reason: 'PRODUCTION_MUTATE' });
    const changer = actor({ plus: ['simulator.production.mutate'] });
    expect(await refusal(launch({ confirm_production: true, allow_changes: true, mode: 'AI' }, asAi(changer), app))).toMatchObject({ reason: 'PRODUCTION_MUTATE' });
    expect(worker).not.toHaveBeenCalled();
    expect(await launch({ confirm_production: true, allow_changes: true }, changer, app)).toMatchObject({ read_only: false });
  });
});

describe('who holds the session', () => {
  it.each([
    ['MANUAL', 'HUMAN', 'HUMAN'],
    ['HYBRID', 'HUMAN', 'HUMAN'],
    ['AI', 'HUMAN', 'AI'],
    ['HYBRID', 'AI', 'AI'],
    ['AI', 'AI', 'AI'],
  ] as const)('a %s session started by %s begins with %s', async (mode, kind, control) => {
    const opened = await launch({ mode }, kind === 'AI' ? asAi(person) : person);
    expect(opened).toMatchObject({ mode, control, started_by: kind });
  });
});

describe('a launch that fails', () => {
  it('is FAILED, with its reason, and frees the place', async () => {
    workerAnswers(worker, { 'POST /sessions': new WorkerRefusal('AT_CAPACITY', 'No browser is free', 429) });
    expect(await refusal(launch())).toMatchObject({ code: 'CONFLICT', message: 'No browser is free' });
    const [doc] = await SimulatorSessionModel.find().lean();
    expect(doc).toMatchObject({ status: 'FAILED', error_code: 'LAUNCH_FAILED', error_message: 'No browser is free' });
    expect(doc.ended_at).toBeInstanceOf(Date);
    const [line] = await events({ type: 'LAUNCH' });
    expect(line).toMatchObject({ result: 'FAILED', error_code: 'LAUNCH_FAILED', message: 'No browser is free' });
    workerAnswers(worker, OPENED);
    expect(await launch()).toMatchObject({ status: 'ACTIVE' });
  });

  it('has a message of its own when the failure carries none', async () => {
    worker.mockRejectedValue('gone');
    await expect(launch()).rejects.toBe('gone');
    expect(await SimulatorSessionModel.findOne().lean()).toMatchObject({ error_message: 'The browser could not start' });
  });
});

describe('reading sessions', () => {
  it('shows a person their own only, and whoever runs the simulator everyone’s', async () => {
    const mine = await session(person);
    const theirs = await session(actor(), { status: 'CLOSED', ended_at: new Date() });
    expect(await simulatorSessionService.get(String(mine._id), person)).toMatchObject({ id: String(mine._id), live: true, ended_at: null });
    expect(await refusal(simulatorSessionService.get(String(theirs._id), person))).toMatchObject({ code: 'NOT_FOUND' });
    expect(await refusal(simulatorSessionService.get('not-an-id', person))).toMatchObject({ code: 'NOT_FOUND' });
    expect(await refusal(simulatorSessionService.get(newId(), person))).toMatchObject({ code: 'NOT_FOUND' });
    expect(await simulatorSessionService.get(String(theirs._id), admin())).toMatchObject({ live: false, ended_at: expect.any(String) });
    expect((await sessionsTable(null, person)).rows.map((row) => row.id)).toEqual([String(mine._id)]);
    expect((await sessionsTable({ page: 1, page_size: 10 }, admin())).total).toBe(2);
    await session(actor());
    expect(await liveSessions(person)).toHaveLength(1);
    expect(await liveSessions(admin())).toHaveLength(2);
  });

  it('asks the worker about an open session only, and knows a browser that is gone', async () => {
    const mine = String((await session(person))._id);
    workerAnswers(worker, { 'GET /sessions/:id': info({ frames: 7 }) });
    expect(await simulatorSessionService.live(mine, person)).toMatchObject({ frames: 7 });
    workerAnswers(worker, { 'GET /sessions/:id': new WorkerRefusal('NOT_FOUND', 'gone', 404) });
    expect(await simulatorSessionService.live(mine, person)).toBeNull();
    workerAnswers(worker, { 'GET /sessions/:id': new Error('no answer') });
    await expect(simulatorSessionService.live(mine, person)).rejects.toThrow('no answer');
    await SimulatorSessionModel.updateOne({ _id: mine }, { status: 'CLOSED' });
    worker.mockReset();
    expect(await simulatorSessionService.live(mine, person)).toBeNull();
    expect(worker).not.toHaveBeenCalled();
    expect(await refusal(simulatorSessionService.live(mine, actor()))).toMatchObject({ code: 'NOT_FOUND' });
  });
});

describe('closing', () => {
  it('closes the browser, and writes down the sign-out of a signed-in session', async () => {
    const doc = await session(person, { auth_status: 'AUTHENTICATED' });
    expect(await simulatorSessionService.close(String(doc._id), person)).toMatchObject({ status: 'CLOSED', close_reason: 'REQUESTED', live: false });
    expect(calls(worker, 'DELETE', /sessions/)[0].body).toEqual({ reason: 'REQUESTED' });
    expect((await events({ session_id: String(doc._id) })).map((line) => line.type).sort()).toEqual(['CLOSED', 'SIGN_OUT']);
  });

  it('refuses one that is closed already, and somebody else’s', async () => {
    const doc = await session(person, { status: 'CLOSED' });
    expect(await refusal(simulatorSessionService.close(String(doc._id), person))).toMatchObject({ reason: 'SESSION_ENDED' });
    const open = await session(actor());
    expect(await refusal(simulatorSessionService.close(String(open._id), person))).toMatchObject({ code: 'NOT_FOUND' });
  });

  it('says when an administrator closed it', async () => {
    const doc = await session(person);
    expect(await simulatorSessionService.close(String(doc._id), admin())).toMatchObject({ close_reason: 'CLOSED_BY_ADMIN' });
    expect(await events({ type: 'SIGN_OUT' })).toHaveLength(0);
  });

  it('closes even when the worker does not answer, and only says so when that is news', async () => {
    const warn = jest.spyOn(logs.server, 'warn').mockImplementation(() => undefined);
    const gone = await session(person);
    workerAnswers(worker, { 'DELETE /sessions/:id': new WorkerRefusal('SESSION_CLOSED', 'closed', 410) });
    expect(await simulatorSessionService.close(String(gone._id), person)).toMatchObject({ status: 'CLOSED' });
    expect(warn).not.toHaveBeenCalled();
    const silent = await session(person);
    workerAnswers(worker, { 'DELETE /sessions/:id': new Error('no answer') });
    expect(await simulatorSessionService.close(String(silent._id), person)).toMatchObject({ status: 'CLOSED' });
    expect(warn).toHaveBeenCalledWith('simulator', 'closeBrowser', expect.objectContaining({ session: String(silent._id) }));
    warn.mockRestore();
  });

  it('closes every open session of an account or an application, and no other', async () => {
    const account_id = newId();
    const application_id = newId();
    await session(person, { account_id });
    await session(actor(), { account_id, status: 'AUTHENTICATION_REQUIRED' });
    await session(actor(), { account_id, status: 'CLOSED', close_reason: 'REQUESTED' });
    const other = await session(actor(), { application_id });
    expect(await simulatorSessionService.closeForAccount(account_id, admin())).toBe(2);
    expect(await SimulatorSessionModel.countDocuments({ close_reason: 'ACCOUNT_REVOKED' })).toBe(2);
    expect(await SimulatorSessionModel.findById(other._id).lean()).toMatchObject({ status: 'ACTIVE' });
    expect(await simulatorSessionService.closeForApplication(application_id, admin())).toBe(1);
    expect(await SimulatorSessionModel.findById(other._id).lean()).toMatchObject({ close_reason: 'APPLICATION_DISABLED' });
  });

  it('stops everything for an administrator only', async () => {
    await session(person);
    await session(actor());
    expect(await refusal(simulatorSessionService.closeAll(person))).toMatchObject({ code: 'FORBIDDEN' });
    expect(await simulatorSessionService.closeAll(admin())).toBe(2);
    expect(await SimulatorSessionModel.countDocuments({ close_reason: 'EMERGENCY_STOP' })).toBe(2);
  });
});

describe('who has control', () => {
  it('lets a person take over and give back, and writes both down', async () => {
    const id = String((await session(person, { mode: 'HYBRID', control: 'AI' }))._id);
    expect(await simulatorSessionService.setControl(id, 'HUMAN', person)).toMatchObject({ control: 'HUMAN' });
    expect(await simulatorSessionService.setControl(id, 'AI', person)).toMatchObject({ control: 'AI' });
    expect((await events({ session_id: id })).map((line) => line.type)).toEqual(['HUMAN_TAKEOVER', 'AI_RESUMED']);
  });

  it('never lets an AI take back what a person took over', async () => {
    const id = String((await session(person, { mode: 'HYBRID', control: 'HUMAN' }))._id);
    expect(await refusal(simulatorSessionService.setControl(id, 'AI', asAi(person)))).toMatchObject({ code: 'FORBIDDEN', reason: 'HUMAN_CONTROL' });
    expect(await SimulatorSessionModel.findById(id).lean()).toMatchObject({ control: 'HUMAN' });
  });

  it('lets an AI give its session to the person', async () => {
    const id = String((await session(person, { mode: 'AI', control: 'AI' }))._id);
    expect(await simulatorSessionService.setControl(id, 'HUMAN', asAi(person))).toMatchObject({ control: 'HUMAN' });
  });

  it('keeps a manual session a person’s, and somebody else’s session theirs', async () => {
    const id = String((await session(person))._id);
    expect(await refusal(simulatorSessionService.setControl(id, 'AI', person))).toMatchObject({ reason: 'MANUAL_SESSION' });
    expect(await refusal(simulatorSessionService.setControl(id, 'HUMAN', admin()))).toMatchObject({ code: 'NOT_FOUND' });
    const ended = String((await session(person, { status: 'CLOSED' }))._id);
    expect(await refusal(simulatorSessionService.setControl(ended, 'HUMAN', person))).toMatchObject({ reason: 'SESSION_ENDED' });
  });
});
