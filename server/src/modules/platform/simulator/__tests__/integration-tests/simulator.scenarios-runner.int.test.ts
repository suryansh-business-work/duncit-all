import mongoose from 'mongoose';
import { logs } from '@observability/log';
import { SimulatorRecordingModel } from '../../recordings/simulatorRecording.model';
import { SimulatorApplicationModel } from '../../registry/simulatorApplication.model';
import * as check from '../../scenarios/simulatorScenario.check';
import { SimulatorScenarioModel, SimulatorScenarioRunModel, type ISimulatorScenario } from '../../scenarios/simulatorScenario.model';
import { executeRun, simulatorScenarioRunner } from '../../scenarios/simulatorScenario.runner';
import { SimulatorSessionModel, type ISimulatorSession } from '../../sessions/simulatorSession.model';
import { clearSimulatorSettings } from '../../settings/simulatorSettings.store';
import { workerJson } from '../../worker/simulatorWorker.client';
import { account, actor, admin, application, asAi, calls, device, events, info, newId, refusal, session, until, workerAnswers, workerRecording } from '../support/simulator.studio-support';

jest.mock('../../worker/simulatorWorker.client', () => ({
  ...jest.requireActual('../../worker/simulatorWorker.client'),
  workerJson: jest.fn(),
  workerFetch: jest.fn(),
}));

const worker = workerJson as jest.Mock;
const person = actor();

interface Sent {
  steps: { action: string; value?: string }[];
}
const result = (ok: boolean, code = '') => ({ results: [{ index: 0, action: 'CLICK', ok, duration_ms: 3, code, message: code ? `It was ${code}` : '' }], info: info() });

/** Answers each step in turn; the last answer repeats. */
const answers = (...list: unknown[]) => {
  let at = 0;
  return () => {
    const answer = list[Math.min(at, list.length - 1)];
    at += 1;
    if (answer instanceof Error) throw answer;
    return answer;
  };
};

const FREE = {
  'POST /sessions': info(),
  'POST /sessions/:id/steps': result(true),
  'GET /sessions/:id': info(),
  'POST /sessions/:id/recordings': workerRecording(),
  'POST /recordings/:id/stop': workerRecording({ state: 'FINALIZING' }),
  'POST /recordings/:id/markers': (body: { label: string }) => ({ at_ms: 100, label: body.label }),
};

beforeEach(() => {
  clearSimulatorSettings();
  worker.mockReset();
  workerAnswers(worker, FREE);
});

const STEPS = [{ action: 'NAVIGATE', url: '/{{city}}', chapter: 'Open' }, { action: 'CLICK', target: { name: 'Join' }, narration: 'Join it', note: 'The join button' }, { action: 'CLICK', target: { name: 'Pay' }, narration: 'Pay for it' }];

async function scenario(over: Partial<ISimulatorScenario> | Record<string, unknown> = {}): Promise<ISimulatorScenario> {
  const app = await application();
  return SimulatorScenarioModel.create({ name: 'Join a pod', application_key: app.key, environment: 'STAGING', steps: STEPS, variables: [{ key: 'city', value: 'lucknow', label: '' }], owner_id: person.id, ...over });
}

const openFor = (doc: ISimulatorScenario, over: Parameters<typeof session>[1] = {}): Promise<ISimulatorSession> =>
  session(person, { application_key: doc.application_key, environment: doc.environment, mode: 'HYBRID', ...over });

const finished = (id: string) => until(() => SimulatorScenarioRunModel.findOne({ _id: id, status: { $ne: 'RUNNING' } }).lean());
const settled = async (doc: ISimulatorScenario) => until(() => SimulatorScenarioModel.findOne({ _id: doc._id, runs: { $gt: 0 } }).lean());

async function run(doc: ISimulatorScenario, input: Record<string, unknown> = {}, who = person) {
  const open = input.session_id === undefined && !input.device_id ? String((await openFor(doc))._id) : input.session_id;
  const started = await simulatorScenarioRunner.execute({ scenario_id: String(doc._id), ...(open ? { session_id: open } : {}), ...input }, who);
  return { started, end: await finished(started.id), kept: await settled(doc) };
}

describe('a run', () => {
  it('passes when every step does, writing each down', async () => {
    const doc = await scenario();
    const { started, end, kept } = await run(doc, { variables: [{ key: 'city', value: 'delhi' }] });
    expect(started).toMatchObject({ status: 'RUNNING', total_steps: 3, done_steps: 0, failed_step: -1, started_by: 'HUMAN', finished_at: null, version: 1 });
    expect(end).toMatchObject({ status: 'PASSED', failed_step: -1, error_code: '' });
    expect(end.steps.map(({ index, ok, attempts, note }) => ({ index, ok, attempts, note }))).toEqual([
      { index: 0, ok: true, attempts: 1, note: 'Open' },
      { index: 1, ok: true, attempts: 1, note: 'The join button' },
      { index: 2, ok: true, attempts: 1, note: 'Pay for it' },
    ]);
    const sent = calls(worker, 'POST', /steps$/).map((call) => (call.body as unknown as Sent).steps);
    expect(sent).toEqual([[{ action: 'NAVIGATE', url: '/delhi' }], [{ action: 'CLICK', target: { name: 'Join' } }], [{ action: 'CLICK', target: { name: 'Pay' } }]]);
    expect(kept).toMatchObject({ runs: 1, passes: 1, last_run_status: 'PASSED' });
    const [line] = await until(async () => {
      const rows = await events({ type: 'SCENARIO_FINISHED' });
      return rows.length > 0 && rows;
    });
    expect(line).toMatchObject({ category: 'AUTOMATION', result: 'OK', actor_id: person.id, data: { status: 'PASSED', version: 1 } });
    expect(await simulatorScenarioRunner.get(started.id, person)).toMatchObject({ status: 'PASSED', done_steps: 3, finished_at: expect.any(String), steps: [{ index: 0 }, { index: 1 }, { index: 2 }] });
  });

  it('fails at the step that failed, and goes no further', async () => {
    workerAnswers(worker, { ...FREE, 'POST /sessions/:id/steps': answers(result(true), result(false, 'NOT_VISIBLE')) });
    const { end, kept } = await run(await scenario());
    expect(end).toMatchObject({ status: 'FAILED', failed_step: 1, error_code: 'NOT_VISIBLE', error_message: 'It was NOT_VISIBLE' });
    expect(end.steps).toHaveLength(2);
    expect(kept).toMatchObject({ runs: 1, passes: 0, last_run_status: 'FAILED' });
  });

  it('tries a step again as often as it may', async () => {
    workerAnswers(worker, { ...FREE, 'POST /sessions/:id/steps': answers(result(false, 'SLOW'), result(false, 'SLOW'), result(true)) });
    const passed = await run(await scenario({ retries: 2, steps: STEPS.slice(1, 2) }));
    expect(passed.end).toMatchObject({ status: 'PASSED', steps: [{ ok: true, attempts: 3 }] });
    workerAnswers(worker, { ...FREE, 'POST /sessions/:id/steps': answers(result(false, 'SLOW')) });
    const failed = await run(await scenario({ retries: 1, steps: STEPS.slice(1, 2) }), {}, person);
    expect(failed.end).toMatchObject({ status: 'FAILED', steps: [{ ok: false, attempts: 2 }] });
  });

  it('goes on without an optional step', async () => {
    const steps = [{ action: 'CLICK', target: { name: 'Skip' }, optional: true }, { action: 'CLICK', target: { name: 'No' }, optional: true }, { action: 'BACK', optional: true }];
    workerAnswers(worker, { ...FREE, 'POST /sessions/:id/steps': answers(result(false, 'NOT_VISIBLE'), result(false), result(true)) });
    const { end } = await run(await scenario({ steps }));
    expect(end).toMatchObject({ status: 'PASSED', steps: [{ ok: true, code: 'SKIPPED_NOT_VISIBLE', note: '' }, { ok: true, code: 'SKIPPED' }, { ok: true, code: '' }] });
  });

  it('is cancelled after the step that is running', async () => {
    const doc = await scenario();
    let cancel: (() => Promise<unknown>) | null = null;
    workerAnswers(worker, {
      ...FREE,
      'POST /sessions/:id/steps': async () => {
        await cancel?.();
        return result(true);
      },
    });
    const open = await openFor(doc);
    cancel = async () => {
      const running = await SimulatorScenarioRunModel.findOne({ status: 'RUNNING' });
      await simulatorScenarioRunner.cancel(String(running?._id), person);
      cancel = null;
    };
    const { end } = await run(doc, { session_id: String(open._id) });
    expect(end).toMatchObject({ status: 'CANCELLED', error_code: 'CANCELLED', failed_step: 1 });
    expect(end.steps).toHaveLength(1);
    expect(await refusal(simulatorScenarioRunner.cancel(String(end._id), person))).toMatchObject({ reason: 'NOT_RUNNING' });
  });

  it('fails when it runs longer than it may', async () => {
    const doc = await scenario({ max_seconds: 10 });
    const open = await openFor(doc);
    const late = await SimulatorScenarioRunModel.create({ scenario_id: String(doc._id), version: 1, session_id: String(open._id), owner_id: person.id, started_by: 'HUMAN', started_at: new Date(Date.now() - 11_000) });
    await executeRun(late, doc, open, new Map(), person);
    expect(await finished(String(late._id))).toMatchObject({ status: 'FAILED', error_code: 'MAX_DURATION', failed_step: 0 });
    expect(worker).not.toHaveBeenCalled();
  });

  it('fails when its session ends, or when somebody takes it over from the AI', async () => {
    const doc = await scenario();
    const open = await openFor(doc);
    workerAnswers(worker, {
      ...FREE,
      'POST /sessions/:id/steps': async () => {
        await SimulatorSessionModel.updateOne({ _id: open._id }, { status: 'CLOSED' });
        return result(true);
      },
    });
    expect((await run(doc, { session_id: String(open._id) })).end).toMatchObject({ status: 'FAILED', error_code: 'SESSION_ERROR', failed_step: 1, error_message: 'This session has ended.' });

    const second = await scenario();
    const shared = await openFor(second, { control: 'AI' });
    workerAnswers(worker, {
      ...FREE,
      'POST /sessions/:id/steps': async () => {
        await SimulatorSessionModel.updateOne({ _id: shared._id }, { control: 'HUMAN' });
        return result(true);
      },
    });
    expect((await run(second, { session_id: String(shared._id) }, asAi(person))).end).toMatchObject({ status: 'FAILED', error_message: 'A person has taken over this session.', started_by: 'AI' });
  });

  it('has a message of its own when what stopped it carries none', async () => {
    workerAnswers(worker, { ...FREE, 'POST /sessions/:id/steps': () => Promise.reject('no words') });
    expect((await run(await scenario())).end).toMatchObject({ error_code: 'SESSION_ERROR', error_message: 'The scenario stopped' });
  });

  it('logs a run whose end could not be written', async () => {
    const error = jest.spyOn(logs.server, 'error').mockImplementation(() => undefined);
    const update = jest.spyOn(SimulatorScenarioModel, 'updateOne').mockRejectedValue(new Error('no database') as never);
    const doc = await scenario();
    await simulatorScenarioRunner.execute({ scenario_id: String(doc._id), session_id: String((await openFor(doc))._id) }, person);
    await until(async () => error.mock.calls.length > 0);
    expect(error).toHaveBeenCalledWith('simulator', 'scenario', expect.objectContaining({ run: expect.any(String) }));
    update.mockRestore();
    error.mockRestore();
  });
});

describe('a recorded run', () => {
  it('records from the first step, marks its chapters and stops at the end', async () => {
    const doc = await scenario({ record: true, preset: '720P', fps: 24, aspect: '9:16' });
    const app = await SimulatorApplicationModel.findOne({ key: doc.application_key });
    const open = await openFor(doc, { application_id: String(app?._id) });
    const { started, end } = await run(doc, { session_id: String(open._id) });
    expect(started.recording_id).not.toBe('');
    expect(end).toMatchObject({ status: 'PASSED', recording_id: started.recording_id });
    expect(await SimulatorRecordingModel.findById(end.recording_id).lean()).toMatchObject({ title: 'Join a pod', fps: 24, width: 720, height: 1280, status: 'FINALIZING' });
    expect(calls(worker, 'POST', /markers$/).map((call) => call.body)).toEqual([{ label: 'Open' }]);
    expect(calls(worker, 'POST', /stop$/)).toHaveLength(1);
  });

  it('ends what it recorded though a person took the session over from the AI', async () => {
    const doc = await scenario({ record: true });
    const app = await SimulatorApplicationModel.findOne({ key: doc.application_key });
    const open = await openFor(doc, { application_id: String(app?._id), control: 'AI' });
    workerAnswers(worker, {
      ...FREE,
      'POST /sessions/:id/steps': async () => {
        await SimulatorSessionModel.updateOne({ _id: open._id }, { control: 'HUMAN' });
        return result(true);
      },
    });
    const { end } = await run(doc, { session_id: String(open._id) }, asAi(person));
    expect(end).toMatchObject({ status: 'FAILED', error_code: 'SESSION_ERROR' });
    expect(calls(worker, 'POST', /stop$/)).toHaveLength(1);
  });

  it('is asked for, or not, run by run', async () => {
    const doc = await scenario({ record: true });
    expect((await run(doc, { record: false })).end.recording_id).toBe('');
  });

  it('passes though the recording could not be stopped', async () => {
    const warn = jest.spyOn(logs.server, 'warn').mockImplementation(() => undefined);
    workerAnswers(worker, { ...FREE, 'POST /recordings/:id/stop': new Error('no answer') });
    const doc = await scenario();
    const app = await SimulatorApplicationModel.findOne({ key: doc.application_key });
    const open = await openFor(doc, { application_id: String(app?._id) });
    expect((await run(doc, { session_id: String(open._id), record: true })).end).toMatchObject({ status: 'PASSED' });
    expect(warn).toHaveBeenCalledWith('simulator', 'scenario.stopRecording', expect.anything());
    warn.mockRestore();
  });

  it('has failed, not stayed running, when its recording could not start', async () => {
    const doc = await scenario({ record: true });
    const app = await SimulatorApplicationModel.findOne({ key: doc.application_key });
    const open = async () => String((await openFor(doc, { application_id: String(app?._id) }))._id);
    workerAnswers(worker, { ...FREE, 'POST /sessions/:id/recordings': new Error('No room') });
    expect((await refusal(simulatorScenarioRunner.execute({ scenario_id: String(doc._id), session_id: await open() }, person))).message).toBe('No room');
    workerAnswers(worker, { ...FREE, 'POST /sessions/:id/recordings': () => Promise.reject('no words') });
    await expect(simulatorScenarioRunner.execute({ scenario_id: String(doc._id), session_id: await open() }, person)).rejects.toBe('no words');
    const runs = await SimulatorScenarioRunModel.find().sort({ started_at: 1 }).lean();
    expect(runs.map((entry) => [entry.status, entry.error_code, entry.error_message])).toEqual([
      ['FAILED', 'RECORDING_FAILED', 'No room'],
      ['FAILED', 'RECORDING_FAILED', 'The recording could not start'],
    ]);
    expect(calls(worker, 'POST', /steps$/)).toHaveLength(0);
  });
});

describe('where a run happens', () => {
  it('launches a session of its own, held by whoever started it', async () => {
    const doc = await scenario({ device_id: String((await device())._id) });
    const human = await run(doc, { session_id: null });
    expect(await SimulatorSessionModel.findById(human.end.session_id).lean()).toMatchObject({ mode: 'HYBRID', control: 'HUMAN', owner_id: person.id, environment: 'STAGING' });
    await SimulatorSessionModel.updateMany({}, { status: 'CLOSED' });
    const byAi = await scenario();
    const ai = await run(byAi, { session_id: null, device_id: String((await device())._id) }, asAi(person));
    expect(await SimulatorSessionModel.findById(ai.end.session_id).lean()).toMatchObject({ control: 'AI', started_by: 'AI' });
    expect(ai.end.status).toBe('PASSED');
  });

  it('signs in with the account asked for, and does not start when that fails', async () => {
    const doc = await scenario({ device_id: String((await device())._id) });
    const app = await SimulatorApplicationModel.findOne({ key: doc.application_key });
    const vault = await account(app as NonNullable<typeof app>, person);
    const launch = { scenario_id: String(doc._id), account_id: String(vault._id) };
    const login = (status: string, identity: unknown) => ({ ...FREE, 'POST /sessions/:id/login': { status, code: 'X', identity } });
    for (const status of ['FAILED', 'AUTHENTICATION_REQUIRED']) {
      workerAnswers(worker, login(status, null));
      expect(await refusal(simulatorScenarioRunner.execute(launch, person))).toMatchObject({ code: 'CONFLICT', reason: status });
      await SimulatorSessionModel.updateMany({}, { status: 'CLOSED' });
    }
    expect(await SimulatorScenarioRunModel.countDocuments()).toBe(0);
    workerAnswers(worker, login('AUTHENTICATED', { user_id: 'u', roles: ['HOST'] }));
    const started = await simulatorScenarioRunner.execute(launch, person);
    expect((await finished(started.id)).status).toBe('PASSED');
    await settled(doc);
  });

  it('needs a device, and an application that is still there', async () => {
    const doc = await scenario();
    expect(await refusal(simulatorScenarioRunner.execute({ scenario_id: String(doc._id) }, person))).toMatchObject({ field: 'device_id' });
    const device_id = String((await device())._id);
    const passing = jest.spyOn(check, 'checkScenario').mockImplementation(async () => {
      await SimulatorApplicationModel.deleteMany({});
      return { ok: true, issues: [] };
    });
    expect(await refusal(simulatorScenarioRunner.execute({ scenario_id: String(doc._id), device_id }, person))).toMatchObject({ code: 'NOT_FOUND' });
    passing.mockRestore();
  });

  it('refuses a session of another application, another environment or another person', async () => {
    const doc = await scenario();
    const tryOn = async (over: Parameters<typeof session>[1], owner = person) =>
      refusal(simulatorScenarioRunner.execute({ scenario_id: String(doc._id), session_id: String((await session(owner, { application_key: doc.application_key, mode: 'HYBRID', ...over }))._id) }, person));
    expect(await tryOn({ application_key: 'other' })).toMatchObject({ reason: 'SESSION_MISMATCH' });
    expect(await tryOn({ environment: 'DEVELOPMENT' })).toMatchObject({ reason: 'SESSION_MISMATCH' });
    expect(await tryOn({}, actor())).toMatchObject({ code: 'NOT_FOUND' });
  });

  it('refuses a scenario that is archived, wrong, or somebody else’s', async () => {
    const archived = await scenario({ status: 'ARCHIVED' });
    expect(await refusal(simulatorScenarioRunner.execute({ scenario_id: String(archived._id) }, person))).toMatchObject({ reason: 'ARCHIVED' });
    const wrong = await scenario({ steps: [{ action: 'CLICK' }] });
    expect(await refusal(simulatorScenarioRunner.execute({ scenario_id: String(wrong._id) }, person))).toMatchObject({ field: 'scenario_id' });
    const theirs = await scenario({ owner_id: newId() });
    expect(await refusal(simulatorScenarioRunner.execute({ scenario_id: String(theirs._id) }, person))).toMatchObject({ code: 'NOT_FOUND' });
    expect(await refusal(simulatorScenarioRunner.execute({ scenario_id: 'x' }, person))).toMatchObject({ code: 'BAD_USER_INPUT' });
    expect(worker).not.toHaveBeenCalled();
  });
});

describe('reading runs', () => {
  const made = (over: Record<string, unknown> = {}) =>
    SimulatorScenarioRunModel.create({ scenario_id: newId(), scenario_name: 'Join', version: 1, session_id: newId(), owner_id: person.id, started_by: 'HUMAN', started_at: new Date(), ...over });

  it('is for their owner, and for whoever runs the simulator', async () => {
    const mine = String((await made())._id);
    await made({ owner_id: newId() });
    const other = actor();
    expect(await simulatorScenarioRunner.get(mine, admin())).toMatchObject({ id: mine });
    expect(await refusal(simulatorScenarioRunner.get(mine, other))).toMatchObject({ code: 'NOT_FOUND' });
    expect(await refusal(simulatorScenarioRunner.cancel(mine, other))).toMatchObject({ reason: 'NOT_RUNNING' });
    expect((await simulatorScenarioRunner.table(null, person)).rows.map((row) => row.id)).toEqual([mine]);
    expect((await simulatorScenarioRunner.table(null, admin())).total).toBe(2);
    expect(await simulatorScenarioRunner.cancel(mine, admin())).toMatchObject({ id: mine, status: 'RUNNING' });
    expect(await SimulatorScenarioRunModel.findById(mine).lean()).toMatchObject({ cancel_requested: true });
  });

  it('fails the runs a restart left behind, after twenty minutes of silence', async () => {
    const orphan = await made();
    const done = await made({ status: 'PASSED' });
    await mongoose.connection.collection('simulator_scenario_runs').updateMany({}, { $set: { updated_at: new Date(Date.now() - 19 * 60_000) } });
    expect(await simulatorScenarioRunner.failOrphans()).toBe(0);
    expect(await simulatorScenarioRunner.failOrphans(Date.now() + 2 * 60_000)).toBe(1);
    expect(await SimulatorScenarioRunModel.findById(orphan._id).lean()).toMatchObject({ status: 'FAILED', error_code: 'INTERRUPTED' });
    expect(await SimulatorScenarioRunModel.findById(done._id).lean()).toMatchObject({ status: 'PASSED' });
  });
});
