import { z } from 'zod';
import { logs } from '@observability/log';
import { runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import { validate } from '@utils/validate';
import { isSimulatorAdmin, type SimulatorActor } from '../access/simulatorAccess.service';
import { SimulatorApplicationModel } from '../registry/simulatorApplication.model';
import { simulatorRecordingService } from '../recordings/simulatorRecording.service';
import type { ISimulatorSession } from '../sessions/simulatorSession.model';
import { drivableSession, logSession } from '../sessions/simulatorSession.store';
import { simulatorSessionService } from '../sessions/simulatorSession.service';
import { runOnSession } from '../sessions/simulatorSteps';
import { OBJECT_ID } from '../simulator.constants';
import { badInput, conflict, idOrNotFound, notFound } from '../simulator.errors';
import { checkScenario } from './simulatorScenario.check';
import { SimulatorScenarioModel, SimulatorScenarioRunModel, type ISimulatorScenario, type ISimulatorScenarioRun, type RunStep } from './simulatorScenario.model';
import { visibleScenario } from './simulatorScenario.service';
import { resolveStep, type ScenarioStep } from './simulatorScenario.types';

const id = z.string().regex(OBJECT_ID);

const executeInput = z.object({
  scenario_id: id,
  /** Run in a session that is already open; without one, a new one is launched. */
  session_id: id.nullish(),
  device_id: id.nullish(),
  account_id: id.nullish(),
  record: z.boolean().nullish(),
  confirm_production: z.boolean().default(false),
  variables: z.array(z.object({ key: z.string().max(31), value: z.string().max(500) })).max(30).default([]),
});

type ExecuteInput = z.infer<typeof executeInput>;

export function toRunPub(doc: ISimulatorScenarioRun) {
  return {
    id: String(doc._id),
    scenario_id: doc.scenario_id,
    scenario_name: doc.scenario_name,
    version: doc.version,
    session_id: doc.session_id,
    recording_id: doc.recording_id,
    correlation_id: doc.correlation_id,
    started_by: doc.started_by,
    status: doc.status,
    total_steps: doc.total_steps,
    done_steps: doc.steps.length,
    steps: doc.steps.map(({ index, action, ok, duration_ms, code, message, attempts, note }) => ({ index, action, ok, duration_ms, code, message, attempts, note })),
    failed_step: doc.failed_step,
    error_code: doc.error_code,
    error_message: doc.error_message,
    started_at: doc.started_at.toISOString(),
    finished_at: doc.finished_at?.toISOString() ?? null,
  };
}

export const RUN_TABLE: TableEntityConfig = {
  searchFields: ['scenario_name', 'error_code'],
  sortFields: { scenario_name: 'scenario_name', status: 'status', started_at: 'started_at', finished_at: 'finished_at' },
  filterFields: { scenario_id: { type: 'string' }, status: { type: 'enum' }, started_by: { type: 'enum' }, started_at: { type: 'date' } },
  defaultSort: { started_at: -1 },
};

const scope = (actor: SimulatorActor): Record<string, unknown> => (isSimulatorAdmin(actor) ? {} : { owner_id: actor.id });

async function sessionFor(scenario: ISimulatorScenario, input: ExecuteInput, actor: SimulatorActor): Promise<ISimulatorSession> {
  if (input.session_id) {
    const open = await drivableSession(input.session_id, actor);
    if (open.application_key !== scenario.application_key || open.environment !== scenario.environment) {
      throw conflict('That session is open on another application or environment.', 'SESSION_MISMATCH');
    }
    return open;
  }
  const device_id = input.device_id ?? scenario.device_id;
  if (!device_id) throw badInput('Choose a device to run this scenario on.', 'device_id');
  const application = await SimulatorApplicationModel.findOne({ key: scenario.application_key, environment: scenario.environment });
  if (!application) throw notFound('application');
  const account_id = input.account_id ?? scenario.account_id;
  const launched = await simulatorSessionService.launch(
    { application_id: String(application._id), device_id, account_id: account_id || null, mode: 'HYBRID', confirm_production: input.confirm_production },
    actor
  );
  const session = await drivableSession(launched.id, actor);
  if (launched.auth_status === 'FAILED' || launched.auth_status === 'AUTHENTICATION_REQUIRED') {
    throw conflict('The scenario could not start: the session is not signed in.', launched.auth_status);
  }
  return session;
}

const cancelled = async (run: ISimulatorScenarioRun): Promise<boolean> =>
  Boolean(await SimulatorScenarioRunModel.exists({ _id: run._id, cancel_requested: true }));

async function runStep(session: ISimulatorSession, step: ScenarioStep, index: number, retries: number, actor: SimulatorActor): Promise<RunStep> {
  const { note, chapter, narration, optional, ...browserStep } = step;
  const fresh = await drivableSession(String(session._id), actor);
  if (chapter && fresh.recording_id) await simulatorRecordingService.marker(String(fresh._id), { label: chapter }, actor);
  const attempt = async (number: number): Promise<RunStep> => {
    const { results } = await runOnSession(fresh, [browserStep], actor);
    const result: RunStep = { ...results[0], index, attempts: number, note: note ?? chapter ?? narration ?? '' };
    return result.ok || number > retries ? result : attempt(number + 1);
  };
  const result = await attempt(1);
  return optional && !result.ok ? { ...result, ok: true, code: result.code ? `SKIPPED_${result.code}` : 'SKIPPED' } : result;
}

async function finish(run: ISimulatorScenarioRun, session: ISimulatorSession, status: ISimulatorScenarioRun['status'], error: { code: string; message: string; step: number }, actor: SimulatorActor): Promise<void> {
  if (run.recording_id) {
    await simulatorRecordingService.finish(String(session._id), actor).catch((failure: unknown) => {
      logs.server.warn('simulator', 'scenario.stopRecording', { error: failure, run: String(run._id) });
    });
  }
  run.set({ status, finished_at: new Date(), error_code: error.code, error_message: error.message, failed_step: error.step });
  await run.save();
  await SimulatorScenarioModel.updateOne(
    { _id: run.scenario_id },
    { $set: { last_run_at: run.finished_at, last_run_status: status }, $inc: { runs: 1, passes: status === 'PASSED' ? 1 : 0 } }
  );
  await logSession(session, {
    category: 'AUTOMATION',
    type: 'SCENARIO_FINISHED',
    result: status === 'PASSED' ? 'OK' : 'FAILED',
    actor,
    operation: 'executeSimulatorScenario',
    duration_ms: Date.now() - run.started_at.getTime(),
    error_code: error.code,
    data: { scenario: run.scenario_name, version: run.version, status, step: error.step },
  });
}

const NO_ERROR = { code: '', message: '', step: -1 };

/** Runs every step, writing each result down as it happens, until one fails, time is up or somebody cancels. */
export async function executeRun(run: ISimulatorScenarioRun, scenario: ISimulatorScenario, session: ISimulatorSession, values: ReadonlyMap<string, string>, actor: SimulatorActor): Promise<void> {
  const deadline = run.started_at.getTime() + scenario.max_seconds * 1000;
  const next = async (index: number): Promise<{ status: ISimulatorScenarioRun['status']; error: typeof NO_ERROR }> => {
    const step = scenario.steps[index];
    if (!step) return { status: 'PASSED', error: NO_ERROR };
    if (await cancelled(run)) return { status: 'CANCELLED', error: { code: 'CANCELLED', message: '', step: index } };
    if (Date.now() > deadline) return { status: 'FAILED', error: { code: 'MAX_DURATION', message: 'The scenario ran longer than it may', step: index } };
    const result = await runStep(session, resolveStep(step, values), index, scenario.retries, actor);
    run.steps.push(result);
    await run.save();
    if (!result.ok) return { status: 'FAILED', error: { code: result.code, message: result.message, step: index } };
    return next(index + 1);
  };
  try {
    const { status, error } = await next(0);
    await finish(run, session, status, error, actor);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'The scenario stopped';
    await finish(run, session, 'FAILED', { code: 'SESSION_ERROR', message, step: run.steps.length }, actor);
  }
}

/** Starts the run's recording. A run whose recording could not start has failed; it is not still running. */
async function record(run: ISimulatorScenarioRun, scenario: ISimulatorScenario, session: ISimulatorSession, actor: SimulatorActor): Promise<void> {
  try {
    const recording = await simulatorRecordingService.start(String(session._id), { title: scenario.name, preset: scenario.preset, aspect: scenario.aspect, fps: scenario.fps }, actor);
    run.recording_id = recording.id;
    await run.save();
  } catch (error) {
    const message = error instanceof Error ? error.message : 'The recording could not start';
    await finish(run, session, 'FAILED', { code: 'RECORDING_FAILED', message, step: 0 }, actor);
    throw error;
  }
}

export const simulatorScenarioRunner = {
  /** Starts a run and answers at once; the run is followed by its id. */
  async execute(raw: unknown, actor: SimulatorActor) {
    const input = await validate(executeInput, raw);
    const scenario = await visibleScenario(input.scenario_id, actor);
    if (scenario.status === 'ARCHIVED') throw conflict('This scenario is archived.', 'ARCHIVED');
    const check = await checkScenario(scenario);
    if (!check.ok) throw badInput('Fix the scenario first: it would fail before its first step.', 'scenario_id');
    const session = await sessionFor(scenario, input, actor);
    const values = new Map([...scenario.variables, ...input.variables].map(({ key, value }) => [key, value]));
    const run = await SimulatorScenarioRunModel.create({
      scenario_id: String(scenario._id),
      scenario_name: scenario.name,
      version: scenario.version,
      session_id: String(session._id),
      correlation_id: session.correlation_id,
      owner_id: actor.id,
      started_by: actor.kind,
      total_steps: scenario.steps.length,
      started_at: new Date(),
    });
    if (input.record ?? scenario.record) await record(run, scenario, session, actor);
    executeRun(run, scenario, session, values, actor).catch((error: unknown) => logs.server.error('simulator', 'scenario', { error, run: String(run._id) }));
    return toRunPub(run);
  },

  async get(runId: string, actor: SimulatorActor) {
    const doc = await SimulatorScenarioRunModel.findOne({ _id: idOrNotFound(runId, 'run'), ...scope(actor) });
    if (!doc) throw notFound('run');
    return toRunPub(doc);
  },

  async table(query: TableQueryInput | null | undefined, actor: SimulatorActor) {
    const { docs, total, page, page_size } = await runTableQuery<ISimulatorScenarioRun>(SimulatorScenarioRunModel, scope(actor), query, RUN_TABLE);
    return { rows: docs.map(toRunPub), total, page, page_size };
  },

  /** Stops after the step that is running now. */
  async cancel(runId: string, actor: SimulatorActor) {
    const doc = await SimulatorScenarioRunModel.findOneAndUpdate(
      { _id: idOrNotFound(runId, 'run'), ...scope(actor), status: 'RUNNING' },
      { $set: { cancel_requested: true } },
      { new: true }
    );
    if (!doc) throw conflict('That run is not running.', 'NOT_RUNNING');
    return toRunPub(doc);
  },

  /** A run this server was restarted in the middle of can never finish. */
  async failOrphans(now = Date.now()): Promise<number> {
    const { modifiedCount } = await SimulatorScenarioRunModel.updateMany(
      { status: 'RUNNING', updated_at: { $lt: new Date(now - 20 * 60_000) } },
      { $set: { status: 'FAILED', error_code: 'INTERRUPTED', finished_at: new Date(now) } }
    );
    return modifiedCount;
  },
};
