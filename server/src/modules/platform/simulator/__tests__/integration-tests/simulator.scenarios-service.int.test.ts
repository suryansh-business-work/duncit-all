import { SimulatorEventModel } from '../../events/simulatorEvent.model';
import { draftFromSession } from '../../scenarios/simulatorScenario.draft';
import { SimulatorScenarioModel, SimulatorScenarioVersionModel } from '../../scenarios/simulatorScenario.model';
import { simulatorScenarioService } from '../../scenarios/simulatorScenario.service';
import { clearSimulatorSettings } from '../../settings/simulatorSettings.store';
import { account, actor, admin, application, device, newId, refusal, session } from '../support/simulator.studio-support';

const person = actor();

const scenario = (over: Record<string, unknown> = {}) => ({
  name: 'Join a pod',
  application_key: 'mweb',
  environment: 'STAGING',
  steps: [
    { action: 'CLICK', target: { name: 'Join' } },
    { action: 'ASSERT_VISIBLE', target: { name: 'Joined' } },
  ],
  ...over,
});

beforeEach(() => clearSimulatorSettings());

describe('checking', () => {
  const codes = async (over: Record<string, unknown> = {}) => {
    const { ok, issues } = await simulatorScenarioService.check(scenario(over));
    return { ok, issues: issues.map((issue) => `${issue.step}:${issue.level}:${issue.code}`) };
  };

  it('finds nothing wrong with a scenario that would run', async () => {
    const app = await application();
    const screen = await device();
    const vault = await account(app, person);
    expect(await codes({ application_key: app.key, device_id: String(screen._id), account_id: String(vault._id), record: true })).toEqual({ ok: true, issues: [] });
  });

  it('says what is wrong with the application', async () => {
    expect(await codes()).toEqual({ ok: false, issues: ['-1:ERROR:APPLICATION_MISSING'] });
    const off = await application({ enabled: false, recording_allowed: false });
    expect(await codes({ application_key: off.key })).toMatchObject({ issues: ['-1:ERROR:APPLICATION_DISABLED'] });
    expect(await codes({ application_key: off.key, record: true })).toMatchObject({ issues: ['-1:ERROR:APPLICATION_DISABLED', '-1:ERROR:RECORDING_NOT_ALLOWED'] });
    const live = await application({ environment: 'PRODUCTION' });
    expect(await codes({ application_key: live.key, environment: 'PRODUCTION' })).toEqual({ ok: true, issues: ['-1:WARNING:PRODUCTION_READ_ONLY'] });
  });

  it('says what is wrong with the account', async () => {
    const app = await application();
    const withAccount = async (over: Parameters<typeof account>[2], rest: Record<string, unknown> = {}, owner = app) =>
      (await codes({ application_key: app.key, account_id: String((await account(owner, person, over))._id), ...rest })).issues;
    expect((await codes({ application_key: app.key, account_id: newId() })).issues).toEqual(['-1:ERROR:ACCOUNT_MISSING']);
    expect(await withAccount({}, {}, await application())).toEqual(['-1:ERROR:ACCOUNT_MISMATCH']);
    expect(await withAccount({ environment: 'PRODUCTION' })).toEqual(['-1:ERROR:ACCOUNT_MISMATCH']);
    expect(await withAccount({ application_key: 'ALL' })).toEqual([]);
    expect(await withAccount({ application_key: 'ALL', environment: 'PRODUCTION' })).toEqual(['-1:ERROR:ACCOUNT_MISMATCH']);
    expect(await withAccount({ status: 'REVOKED' })).toEqual(['-1:ERROR:ACCOUNT_UNUSABLE']);
    expect(await withAccount({ expires_at: new Date(Date.now() - 1) })).toEqual(['-1:ERROR:ACCOUNT_UNUSABLE']);
    expect(await withAccount({ allowed_operations: ['MANUAL'] }, { record: true })).toEqual(['-1:ERROR:ACCOUNT_NOT_FOR_AUTOMATION', '-1:ERROR:ACCOUNT_NOT_FOR_RECORDING']);
    expect(await withAccount({ allowed_operations: ['AUTOMATION'] })).toEqual([]);
  });

  it('says what is wrong with the device and with each step', async () => {
    const app = await application();
    const old = await device({ archived: true });
    const steps = [
      { action: 'FILL', target: { name: 'City' } },
      { action: 'FILL', target: { name: 'City' }, value: '{{city}} {{area}}' },
      { action: 'CLICK', target: { ref: 'e12' } },
      { action: 'CLICK', target: { css: '.join' } },
    ];
    expect(await codes({ application_key: app.key, device_id: String(old._id), steps, variables: [{ key: 'city' }] })).toEqual({
      ok: false,
      issues: ['-1:ERROR:DEVICE_MISSING', '0:ERROR:STEP_INCOMPLETE', '1:ERROR:UNKNOWN_VARIABLE', '2:ERROR:SNAPSHOT_REFERENCE', '3:WARNING:CSS_SELECTOR', '-1:WARNING:NO_ASSERTION'],
    });
  });
});

describe('a scenario', () => {
  const create = (over: Record<string, unknown> = {}, who = person) => simulatorScenarioService.create(scenario(over), who);

  it('is made with what was left out filled in', async () => {
    expect(await create()).toMatchObject({ name: 'Join a pod', status: 'DRAFT', version: 1, owner_id: person.id, runs: 0, last_run_at: null, max_seconds: 300, steps: [{ action: 'CLICK', target: { name: 'Join' } }, { action: 'ASSERT_VISIBLE' }] });
    expect((await create({ steps: [{ action: 'BACK' }], variables: [{ key: 'city', value: 'Lucknow', label: 'City' }] })).steps).toEqual([{ action: 'BACK', target: null }]);
  });

  it('is refused when it has no step, too many, or a limit it may not have', async () => {
    for (const over of [{ steps: [] }, { steps: Array.from({ length: 121 }, () => ({ action: 'BACK' })) }, { retries: 4 }, { max_seconds: 901 }, { name: 'ab' }, { device_id: 'phone' }]) {
      expect(await refusal(create(over))).toMatchObject({ code: 'BAD_USER_INPUT' });
    }
  });

  it('is its owner’s until it is shared, and only they may change it', async () => {
    const other = actor();
    const { id } = await create();
    expect(await refusal(simulatorScenarioService.get(id, other))).toMatchObject({ code: 'NOT_FOUND' });
    expect((await simulatorScenarioService.table(null, other)).total).toBe(0);
    await simulatorScenarioService.update(id, scenario({ shared: true }), person);
    expect(await simulatorScenarioService.get(id, other)).toMatchObject({ id });
    expect((await simulatorScenarioService.table({ search: 'Join' }, other)).rows).toHaveLength(1);
    for (const work of [simulatorScenarioService.update(id, scenario(), other), simulatorScenarioService.setArchived(id, true, other), simulatorScenarioService.restore(id, 1, other)]) {
      expect(await refusal(work)).toMatchObject({ code: 'NOT_FOUND' });
    }
    expect(await simulatorScenarioService.setArchived(id, true, admin())).toMatchObject({ status: 'ARCHIVED' });
    expect((await simulatorScenarioService.table(null, admin())).total).toBe(1);
    expect(await refusal(simulatorScenarioService.get('x', person))).toMatchObject({ code: 'NOT_FOUND' });
  });

  it('keeps what it was before each change, and puts an older version back as a new one', async () => {
    const { id } = await create();
    await simulatorScenarioService.update(id, scenario({ name: 'Second', steps: [{ action: 'BACK' }] }), person);
    await simulatorScenarioService.update(id, scenario({ name: 'Third' }), person);
    expect(await simulatorScenarioService.versions(id, person)).toMatchObject([{ version: 2, steps: 1 }, { version: 1, steps: 2 }]);
    expect(await simulatorScenarioService.restore(id, 2, person)).toMatchObject({ name: 'Second', version: 4, steps: [{ action: 'BACK' }] });
    expect((await simulatorScenarioService.versions(id, person)).map((row) => row.version)).toEqual([3, 2, 1]);
    expect(await refusal(simulatorScenarioService.restore(id, 99, person))).toMatchObject({ code: 'NOT_FOUND' });
    expect(await refusal(simulatorScenarioService.versions(id, actor()))).toMatchObject({ code: 'NOT_FOUND' });
  });

  it('keeps the first record of a version when two changes are made from it at once', async () => {
    const { id } = await create();
    await SimulatorScenarioVersionModel.create({ scenario_id: id, version: 1, snapshot: { ...scenario(), name: 'As it was' }, saved_by_id: person.id });
    await simulatorScenarioService.update(id, scenario({ name: 'Other' }), person);
    expect(await simulatorScenarioService.restore(id, 1, person)).toMatchObject({ name: 'As it was' });
  });

  it('is archived and brought back as a draft', async () => {
    const { id } = await create({ status: 'ACTIVE' });
    expect(await simulatorScenarioService.setArchived(id, true, person)).toMatchObject({ status: 'ARCHIVED' });
    expect(await simulatorScenarioService.setArchived(id, false, person)).toMatchObject({ status: 'DRAFT' });
  });

  it('is copied as the copier’s own draft, whoever it was shared by', async () => {
    const { id } = await create({ shared: true, status: 'ACTIVE', name: 'N'.repeat(120) });
    const other = actor();
    const copy = await simulatorScenarioService.duplicate(id, other);
    expect(copy).toMatchObject({ owner_id: other.id, status: 'DRAFT', shared: false, version: 1 });
    expect(copy.name).toHaveLength(120);
    expect((await simulatorScenarioService.duplicate((await create())?.id, person)).name).toBe('Join a pod (2)');
    expect(await SimulatorScenarioModel.countDocuments()).toBe(4);
  });

  it('shows when it last ran', async () => {
    const { id } = await create();
    await SimulatorScenarioModel.updateOne({ _id: id }, { last_run_at: new Date('2026-12-01T00:00:00Z'), last_run_status: 'PASSED' });
    expect(await simulatorScenarioService.get(id, person)).toMatchObject({ last_run_at: '2026-12-01T00:00:00.000Z', last_run_status: 'PASSED' });
  });
});

describe('a draft from what a person did', () => {
  let at = 0;
  const did = (session_id: string, type: string, data: Record<string, unknown>, category = 'INTERACTION') => {
    at += 1;
    return SimulatorEventModel.create({ at: new Date(at), category, type, result: 'INFO', actor_kind: 'HUMAN', session_id, data, expires_at: new Date(Date.now() + 60_000) });
  };

  it('names what was pressed, in order, and makes a variable of what was typed', async () => {
    const id = String((await session(person))._id);
    await did(id, 'CLICK', { test_id: 'join', role: 'button', name: 'Join' });
    await did(id, 'CLICK', { role: 'link', name: 'Home' });
    await did(id, 'CLICK', { placeholder: 'Search' });
    await did(id, 'CLICK', { name: 'Just a word' });
    await did(id, 'CHANGE', { role: 'textbox', name: `City ${'x'.repeat(100)}` });
    await did(id, 'CHANGE', { placeholder: 'Phone' });
    await did(id, 'CHANGE', { test_id: 'otp-free' });
    const draft = await draftFromSession(id, person);
    expect(draft.steps).toEqual([
      { action: 'CLICK', target: { test_id: 'join' } },
      { action: 'CLICK', target: { role: 'link', name: 'Home' } },
      { action: 'CLICK', target: { placeholder: 'Search' } },
      { action: 'CLICK', target: { text: 'Just a word' } },
      { action: 'FILL', target: { role: 'textbox', name: expect.stringContaining('City') }, value: '{{input_1}}' },
      { action: 'FILL', target: { placeholder: 'Phone' }, value: '{{input_2}}' },
      { action: 'FILL', target: { test_id: 'otp-free' }, value: '{{input_3}}' },
    ]);
    expect(draft.variables.map(({ key, value, label }) => [key, value, label.length])).toEqual([['input_1', '', 80], ['input_2', '', 5], ['input_3', '', 0]]);
    expect(draft.skipped).toBe(0);
  });

  it('leaves out a secret field, what cannot be named, and what is not a press', async () => {
    const id = String((await session(person))._id);
    await did(id, 'CHANGE', { name: 'Password', sensitive: true });
    await did(id, 'CLICK', { role: 'button' });
    await did(id, 'CLICK', { role: 'heading', name: 'Title' });
    await did(id, 'CLICK', { name: 7 });
    await did(id, 'KEY', { role: 'button', name: 'Join' });
    await did(id, 'CLICK', { role: 'button', name: 'Elsewhere' }, 'CONSOLE');
    expect(await draftFromSession(id, person)).toEqual({ steps: [], variables: [], skipped: 5 });
  });

  it('stops at a hundred steps', async () => {
    const id = String((await session(person))._id);
    await Promise.all(Array.from({ length: 103 }, (_, n) => did(id, 'CLICK', { name: `B${n}` })));
    const draft = await draftFromSession(id, person);
    expect(draft.steps).toHaveLength(100);
    expect(draft.skipped).toBe(3);
  });

  it('is made from a person’s own session only', async () => {
    const id = String((await session(person))._id);
    expect(await refusal(draftFromSession(id, actor()))).toMatchObject({ code: 'NOT_FOUND' });
  });
});
