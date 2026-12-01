import { errors, type Locator } from 'playwright-core';
import { z } from 'zod';
import { WorkerError, firstLine } from '../errors.ts';
import { SENSITIVE_FIELDS } from './pageGuard.ts';
import { safeText } from './redact.ts';
import type { BrowserSession } from './session.ts';
import { swipe } from './input.ts';
import { describeTarget, locate, targetSchema, type Target } from './targets.ts';

/**
 * The steps an automation may take, one schema per step. Names and addresses
 * only: no step runs script in the page, reads a file of the caller's choosing
 * or types into a password box — those are filled from the vault, by sign-in.
 */

const timeout = z.number().int().min(100).max(60_000).optional();
const value = z.string().max(2_000);

export const stepSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('NAVIGATE'), url: z.string().min(1).max(500), timeout_ms: timeout }),
  z.object({ action: z.literal('BACK') }),
  z.object({ action: z.literal('FORWARD') }),
  z.object({ action: z.literal('RELOAD') }),
  z.object({ action: z.literal('CLICK'), target: targetSchema, timeout_ms: timeout }),
  z.object({ action: z.literal('DOUBLE_CLICK'), target: targetSchema, timeout_ms: timeout }),
  z.object({ action: z.literal('HOVER'), target: targetSchema, timeout_ms: timeout }),
  z.object({ action: z.literal('FILL'), target: targetSchema, value, timeout_ms: timeout }),
  z.object({ action: z.literal('TYPE'), target: targetSchema, value, timeout_ms: timeout }),
  z.object({ action: z.literal('SELECT'), target: targetSchema, value, timeout_ms: timeout }),
  z.object({ action: z.literal('CHECK'), target: targetSchema, checked: z.boolean().default(true), timeout_ms: timeout }),
  z.object({ action: z.literal('PRESS'), key: z.string().regex(/^[A-Za-z0-9+ ]{1,40}$/), target: targetSchema.optional(), timeout_ms: timeout }),
  z.object({ action: z.literal('SCROLL'), target: targetSchema.optional(), dx: z.number().min(-5_000).max(5_000).default(0), dy: z.number().min(-5_000).max(5_000).default(0) }),
  z.object({ action: z.literal('SWIPE'), direction: z.enum(['UP', 'DOWN', 'LEFT', 'RIGHT']), distance: z.number().min(0.05).max(0.95).default(0.6) }),
  z.object({ action: z.literal('WAIT_FOR'), target: targetSchema.optional(), state: z.enum(['visible', 'hidden']).default('visible'), ms: z.number().int().min(0).max(30_000).optional(), timeout_ms: timeout }),
  z.object({ action: z.literal('UPLOAD'), target: targetSchema, file: z.string().regex(/^[a-f0-9-]{36}$/), timeout_ms: timeout }),
  z.object({ action: z.literal('ROTATE') }),
  z.object({ action: z.literal('SWITCH_TAB'), index: z.number().int().min(0).max(10) }),
  z.object({ action: z.literal('ASSERT_VISIBLE'), target: targetSchema, timeout_ms: timeout }),
  z.object({ action: z.literal('ASSERT_HIDDEN'), target: targetSchema, timeout_ms: timeout }),
  z.object({ action: z.literal('ASSERT_TEXT'), target: targetSchema, value, timeout_ms: timeout }),
  z.object({ action: z.literal('ASSERT_URL'), value, timeout_ms: timeout }),
]);

export type Step = z.infer<typeof stepSchema>;

export interface StepResult {
  index: number;
  action: Step['action'];
  ok: boolean;
  duration_ms: number;
  code: string;
  message: string;
}

/** Where an uploaded file was spooled, by the reference a step names. */
export type FileLookup = (file: string) => string;

const DEFAULT_TIMEOUT_MS = 10_000;

/** Keys that move, leave or erase. Any other one, however it is spelled (`a`, `KeyA`, `Shift+A`), writes. */
const KEYS_THAT_WRITE_NOTHING: ReadonlySet<string> = new Set([
  'Enter', 'Tab', 'Escape', 'Backspace', 'Delete', 'Home', 'End', 'PageUp', 'PageDown',
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Shift', 'Control', 'Alt', 'Meta',
]);

const writes = (key: string): boolean => !key.split('+').every((part) => KEYS_THAT_WRITE_NOTHING.has(part));

const optionsOf = (step: { timeout_ms?: number | undefined }): { timeout: number } => ({ timeout: step.timeout_ms ?? DEFAULT_TIMEOUT_MS });

async function refuseSensitive(locator: Locator, options: { timeout: number }): Promise<void> {
  const sensitive = await locator.evaluate((element, selector) => (element as Element).matches(selector), SENSITIVE_FIELDS, options);
  if (sensitive) throw new WorkerError('SENSITIVE_FIELD', 'Passwords, codes and card details are never typed by a step', 403);
}

async function type(session: BrowserSession, target: Target, step: { value: string; timeout_ms?: number | undefined }, keyByKey: boolean): Promise<void> {
  const locator = locate(session.page, target);
  const options = optionsOf(step);
  await refuseSensitive(locator, options);
  if (keyByKey) await locator.pressSequentially(step.value, { ...options, delay: 40 });
  else await locator.fill(step.value, options);
}

async function press(session: BrowserSession, step: Extract<Step, { action: 'PRESS' }>): Promise<void> {
  if (step.target) {
    const locator = locate(session.page, step.target);
    await refuseSensitive(locator, optionsOf(step));
    await locator.press(step.key, optionsOf(step));
    return;
  }
  // With no target the key goes wherever the cursor is, which may be a password box.
  if (writes(step.key)) {
    const focused = session.page.locator('*:focus');
    if ((await focused.count()) > 0) await refuseSensitive(focused.first(), optionsOf(step));
  }
  await session.page.keyboard.press(step.key);
}

async function scroll(session: BrowserSession, step: Extract<Step, { action: 'SCROLL' }>): Promise<void> {
  if (step.target) await locate(session.page, step.target).scrollIntoViewIfNeeded({ timeout: DEFAULT_TIMEOUT_MS });
  if (step.dx !== 0 || step.dy !== 0) await session.page.mouse.wheel(step.dx, step.dy);
}

async function waitFor(session: BrowserSession, step: Extract<Step, { action: 'WAIT_FOR' }>): Promise<void> {
  if (step.target) await locate(session.page, step.target).waitFor({ state: step.state, ...optionsOf(step) });
  if (step.ms) await session.page.waitForTimeout(step.ms);
}

async function assertText(session: BrowserSession, step: Extract<Step, { action: 'ASSERT_TEXT' }>): Promise<void> {
  const matching = locate(session.page, step.target).filter({ hasText: step.value }).first();
  await matching.waitFor({ state: 'visible', ...optionsOf(step) }).catch(() => {
    throw new WorkerError('ASSERTION_FAILED', 'The expected text was not found', 422);
  });
}

async function assertVisibility(session: BrowserSession, target: Target, state: 'visible' | 'hidden', options: { timeout: number }): Promise<void> {
  await locate(session.page, target)
    .first()
    .waitFor({ state, ...options })
    .catch(() => {
      throw new WorkerError('ASSERTION_FAILED', `The element was not ${state}`, 422);
    });
}

async function assertUrl(session: BrowserSession, step: Extract<Step, { action: 'ASSERT_URL' }>): Promise<void> {
  await session.page.waitForURL((url) => url.toString().includes(step.value), optionsOf(step)).catch(() => {
    throw new WorkerError('ASSERTION_FAILED', 'The page is not at the expected address', 422);
  });
}

type Runner<A extends Step['action']> = (session: BrowserSession, step: Extract<Step, { action: A }>, files: FileLookup) => Promise<unknown>;

const RUNNERS: { [A in Step['action']]: Runner<A> } = {
  NAVIGATE: (session, step) => session.goto(step.url, step.timeout_ms),
  BACK: (session) => session.back(),
  FORWARD: (session) => session.forward(),
  RELOAD: (session) => session.reload(),
  CLICK: (session, step) => locate(session.page, step.target).click(optionsOf(step)),
  DOUBLE_CLICK: (session, step) => locate(session.page, step.target).dblclick(optionsOf(step)),
  HOVER: (session, step) => locate(session.page, step.target).hover(optionsOf(step)),
  FILL: (session, step) => type(session, step.target, step, false),
  TYPE: (session, step) => type(session, step.target, step, true),
  SELECT: (session, step) => locate(session.page, step.target).selectOption({ label: step.value }, optionsOf(step)),
  CHECK: (session, step) => locate(session.page, step.target).setChecked(step.checked, optionsOf(step)),
  PRESS: press,
  SCROLL: scroll,
  SWIPE: (session, step) => swipe(session, step.direction, step.distance),
  WAIT_FOR: waitFor,
  UPLOAD: (session, step, files) => locate(session.page, step.target).setInputFiles(files(step.file), optionsOf(step)),
  ROTATE: (session) => session.rotate(),
  SWITCH_TAB: (session, step) => session.switchTab(step.index),
  ASSERT_VISIBLE: (session, step) => assertVisibility(session, step.target, 'visible', optionsOf(step)),
  ASSERT_HIDDEN: (session, step) => assertVisibility(session, step.target, 'hidden', optionsOf(step)),
  ASSERT_TEXT: assertText,
  ASSERT_URL: assertUrl,
};

/** A failed step in words that carry no page content. */
function failureOf(error: unknown): { code: string; message: string } {
  if (error instanceof WorkerError) return { code: error.code, message: error.message };
  if (error instanceof errors.TimeoutError) return { code: 'TIMEOUT', message: 'The element or page did not answer in time' };
  return { code: 'ACTION_FAILED', message: safeText(firstLine(error), 200) };
}

async function runStep(session: BrowserSession, step: Step, index: number, files: FileLookup): Promise<StepResult> {
  const started = Date.now();
  const target = 'target' in step && step.target ? describeTarget(step.target) : '';
  const runner = RUNNERS[step.action] as Runner<Step['action']>;
  let failure = { code: '', message: '' };
  try {
    await runner(session, step, files);
  } catch (error) {
    failure = failureOf(error);
  }
  const ok = failure.code === '';
  const duration_ms = Date.now() - started;
  session.events.add('AUTOMATION', step.action, session.actor, { index, ok, target: safeText(target, 120), duration_ms, code: failure.code });
  return { index, action: step.action, ok, duration_ms, ...failure };
}

/** Runs the steps in order and stops at the first that fails. */
export async function runSteps(session: BrowserSession, steps: readonly Step[], files: FileLookup): Promise<StepResult[]> {
  const results: StepResult[] = [];
  for (const [index, step] of steps.entries()) {
    const result = await runStep(session, step, index, files);
    results.push(result);
    if (!result.ok) break;
  }
  return results;
}
