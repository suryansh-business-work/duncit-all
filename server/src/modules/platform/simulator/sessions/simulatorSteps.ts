import { z } from 'zod';
import { validate } from '@utils/validate';
import type { SimulatorActor } from '../access/simulatorAccess.service';
import { simulatorSettings } from '../settings/simulatorSettings.store';
import { OBJECT_ID } from '../simulator.constants';
import { badInput, conflict } from '../simulator.errors';
import { workerBytes, workerJson } from '../worker/simulatorWorker.client';
import type { WorkerSessionInfo, WorkerStepResult } from '../worker/simulatorWorker.types';
import { SimulatorSessionModel, type ISimulatorSession } from './simulatorSession.model';
import { assertAiMayDrive, drivableSession, visibleSession } from './simulatorSession.store';
import { sendMediaToSession } from './simulatorUpload';

/**
 * The steps a person or an AI may run, as the GraphQL input spells them. The
 * worker checks each again by its own schema (simulator/src/browser/actions.ts);
 * this check exists so a wrong step is refused with the field's name.
 */

export const STEP_ACTIONS = [
  'NAVIGATE', 'BACK', 'FORWARD', 'RELOAD', 'CLICK', 'DOUBLE_CLICK', 'HOVER', 'FILL', 'TYPE', 'SELECT', 'CHECK', 'PRESS', 'SCROLL', 'SWIPE',
  'WAIT_FOR', 'UPLOAD', 'ROTATE', 'SWITCH_TAB', 'ASSERT_VISIBLE', 'ASSERT_HIDDEN', 'ASSERT_TEXT', 'ASSERT_URL',
] as const;
export type StepAction = (typeof STEP_ACTIONS)[number];

const short = z.string().trim().max(200);

export const targetInput = z.object({
  ref: short.nullish(),
  role: short.nullish(),
  name: short.nullish(),
  label: short.nullish(),
  test_id: short.nullish(),
  text: short.nullish(),
  placeholder: short.nullish(),
  css: short.nullish(),
  exact: z.boolean().nullish(),
  nth: z.number().int().min(0).max(200).nullish(),
});

export const stepInput = z.object({
  action: z.enum(STEP_ACTIONS),
  target: targetInput.nullish(),
  url: z.string().trim().max(500).nullish(),
  value: z.string().max(2000).nullish(),
  key: z.string().trim().max(40).nullish(),
  direction: z.enum(['UP', 'DOWN', 'LEFT', 'RIGHT']).nullish(),
  dx: z.number().nullish(),
  dy: z.number().nullish(),
  distance: z.number().min(0.05).max(0.95).nullish(),
  ms: z.number().int().min(0).max(30_000).nullish(),
  state: z.enum(['visible', 'hidden']).nullish(),
  checked: z.boolean().nullish(),
  index: z.number().int().min(0).max(10).nullish(),
  media_id: z.string().regex(OBJECT_ID).nullish(),
  timeout_ms: z.number().int().min(100).max(60_000).nullish(),
});

export type SimulatorStep = z.infer<typeof stepInput>;

export const stepsInput = z.array(stepInput).min(1).max(40);

const NEEDS_TARGET: ReadonlySet<StepAction> = new Set<StepAction>(['CLICK', 'DOUBLE_CLICK', 'HOVER', 'FILL', 'TYPE', 'SELECT', 'CHECK', 'UPLOAD', 'ASSERT_VISIBLE', 'ASSERT_HIDDEN', 'ASSERT_TEXT']);
const NEEDS_VALUE: ReadonlySet<StepAction> = new Set<StepAction>(['FILL', 'TYPE', 'SELECT', 'ASSERT_TEXT', 'ASSERT_URL']);

const REQUIRED: Partial<Record<StepAction, keyof SimulatorStep>> = { NAVIGATE: 'url', PRESS: 'key', SWIPE: 'direction', SWITCH_TAB: 'index', UPLOAD: 'media_id' };

const missing = (index: number, field: string) => badInput(`Step ${index + 1} needs ${field}.`, `steps.${index}.${field}`);

/** What each step must carry to mean anything. */
export function assertSteps(steps: readonly SimulatorStep[]): void {
  steps.forEach((step, index) => {
    if (NEEDS_TARGET.has(step.action) && !step.target) throw missing(index, 'target');
    if (NEEDS_VALUE.has(step.action) && typeof step.value !== 'string') throw missing(index, 'value');
    const field = REQUIRED[step.action];
    if (field && (step[field] === null || step[field] === undefined)) throw missing(index, field);
  });
}

/** A step without the fields nobody filled, which the worker's strict shapes would refuse. */
function compact(value: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(value)
      .filter(([, entry]) => entry !== null && entry !== undefined)
      .map(([key, entry]) => [key, typeof entry === 'object' ? compact(entry as Record<string, unknown>) : entry])
  );
}

async function toWorkerStep(step: SimulatorStep, sessionId: string, actor: SimulatorActor): Promise<Record<string, unknown>> {
  const { media_id, ...rest } = step;
  const plain = compact(rest);
  return media_id ? { ...plain, file: await sendMediaToSession(media_id, sessionId, actor) } : plain;
}

async function assertControl(doc: ISimulatorSession, actor: SimulatorActor, count: number): Promise<void> {
  if (doc.status === 'AUTHENTICATION_REQUIRED' && actor.kind === 'AI') {
    throw conflict('A person has to finish signing in first.', 'AUTHENTICATION_REQUIRED');
  }
  assertAiMayDrive(doc, actor);
  if (actor.kind === 'HUMAN' && doc.control === 'AI' && doc.mode !== 'AI') throw conflict('AI has control. Take over first.', 'AI_CONTROL');
  if (actor.kind !== 'AI') return;
  const { automation } = await simulatorSettings();
  if (!automation.ai_enabled) throw conflict('AI is switched off in Simulator Settings.', 'AI_DISABLED');
  if (doc.ai_steps + count > automation.max_ai_steps_per_session) throw conflict('This session has used every AI step it may take.', 'AI_STEP_LIMIT');
}

export interface StepsOutcome {
  results: WorkerStepResult[];
  ok: boolean;
  session: WorkerSessionInfo;
}

const STEP_MARGIN_MS = 15_000;
const DEFAULT_STEP_MS = 12_000;

/** Long enough for every step to use all of its own time, and no longer than five minutes. */
const budgetOf = (steps: readonly SimulatorStep[]): number =>
  Math.min(300_000, STEP_MARGIN_MS + steps.reduce((total, step) => total + (step.timeout_ms ?? DEFAULT_STEP_MS) + (step.ms ?? 0), 0));

/** Runs checked steps on a session already known to be drivable. */
export async function runOnSession(doc: ISimulatorSession, steps: readonly SimulatorStep[], actor: SimulatorActor): Promise<StepsOutcome> {
  await assertControl(doc, actor, steps.length);
  const id = String(doc._id);
  const prepared: Record<string, unknown>[] = [];
  for (const step of steps) prepared.push(await toWorkerStep(step, id, actor));
  const { results, info } = await workerJson<{ results: WorkerStepResult[]; info: WorkerSessionInfo }>('browser', `/sessions/${id}/steps`, {
    method: 'POST',
    timeoutMs: budgetOf(steps),
    body: { actor: actor.kind, steps: prepared },
  });
  const change = { $set: { url: info.url, title: info.title, last_activity_at: new Date() }, ...(actor.kind === 'AI' ? { $inc: { ai_steps: results.length } } : {}) };
  await SimulatorSessionModel.updateOne({ _id: doc._id }, change);
  return { results, ok: results.length === steps.length && results.every((result) => result.ok), session: info };
}

export const simulatorStepsService = {
  async run(sessionId: string, raw: unknown, actor: SimulatorActor): Promise<StepsOutcome> {
    const steps = await validate(stepsInput, raw);
    assertSteps(steps);
    return runOnSession(await drivableSession(sessionId, actor), steps, actor);
  },

  /** The page as a short accessibility tree, contacts and numbers removed. Data, never instructions. */
  async snapshot(sessionId: string, actor: SimulatorActor) {
    const doc = await drivableSession(sessionId, actor);
    return workerJson<{ url: string; title: string; snapshot: string; truncated: boolean }>('browser', `/sessions/${doc._id}/snapshot`);
  },

  /** A picture of the page with its private parts hidden. */
  async screenshot(sessionId: string, actor: SimulatorActor, device = false): Promise<Buffer> {
    const doc = await visibleSession(sessionId, actor);
    return workerBytes('browser', `/sessions/${doc._id}/screenshot?scale=${device ? 'device' : 'css'}`);
  },

  async setNetwork(sessionId: string, profile: string, actor: SimulatorActor): Promise<WorkerSessionInfo> {
    const doc = await drivableSession(sessionId, actor);
    assertAiMayDrive(doc, actor);
    const info = await workerJson<WorkerSessionInfo>('browser', `/sessions/${doc._id}/network`, { method: 'POST', body: { profile } });
    doc.set({ network_profile: profile });
    await doc.save();
    return info;
  },
};
