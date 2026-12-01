import { errors } from 'playwright-core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { runSteps, stepSchema, type StepResult } from '../../src/browser/actions.ts';
import { EventLog } from '../../src/browser/events.ts';
import { SENSITIVE_FIELDS } from '../../src/browser/pageGuard.ts';
import type { BrowserSession } from '../../src/browser/session.ts';
import { WorkerError } from '../../src/errors.ts';
import { FakeLocator } from '../helpers/locator.ts';

const FILE = '11111111-2222-3333-4444-555555555555';

let element: FakeLocator;
let focused: FakeLocator;
let address: string;

const page = {
  getByText: vi.fn((..._args: unknown[]) => element),
  getByRole: vi.fn((..._args: unknown[]) => element),
  locator: vi.fn((_selector: string) => focused),
  keyboard: { press: vi.fn(async (_key: string) => undefined) },
  mouse: { wheel: vi.fn(async (_dx: number, _dy: number) => undefined) },
  waitForTimeout: vi.fn(async (_ms: number) => undefined),
  waitForURL: vi.fn(async (matches: (url: URL) => boolean, _options: unknown) => {
    if (!matches(new URL(address))) throw new errors.TimeoutError('page.waitForURL: Timeout');
  }),
};

const doing = {
  goto: vi.fn(async (_url: string, _timeout?: number) => undefined),
  back: vi.fn(async () => undefined),
  forward: vi.fn(async () => undefined),
  reload: vi.fn(async () => undefined),
  rotate: vi.fn(async () => ({ width: 1, height: 2 })),
  switchTab: vi.fn(async (_index: number) => undefined),
  info: vi.fn(async () => ({ width: 400, height: 800 })),
  cdp: vi.fn(async () => ({ send: touched })),
};
const touched = vi.fn(async (_method: string, _params: unknown) => undefined);

let events: EventLog;
let session: BrowserSession;

/** Runs steps written the way the API server sends them. */
const run = (...steps: unknown[]): Promise<StepResult[]> =>
  runSteps(
    session,
    steps.map((step) => stepSchema.parse(step)),
    (file) => `/work/files/${file}`,
  );

const runOne = async (step: unknown): Promise<StepResult> => {
  const [result] = await run(step);
  if (!result) throw new Error('The step gave no result');
  return result;
};

const save = { text: 'Save' };

beforeEach(() => {
  vi.clearAllMocks();
  element = new FakeLocator();
  focused = new FakeLocator();
  address = 'https://app.duncit.test/pods/42';
  events = new EventLog();
  session = { page, events, actor: 'AI', ...doing } as unknown as BrowserSession;
});

describe('stepSchema', () => {
  it.each([
    ['an unknown action', { action: 'EVALUATE', script: 'alert(1)' }],
    ['a click on nothing', { action: 'CLICK' }],
    ['a timeout past a minute', { action: 'CLICK', target: save, timeout_ms: 60_001 }],
    ['a key with a symbol in it', { action: 'PRESS', key: 'a;b' }],
    ['a file that is not a reference', { action: 'UPLOAD', target: save, file: '../../etc/passwd' }],
    ['a swipe past the screen', { action: 'SWIPE', direction: 'UP', distance: 1 }],
    ['a wait past 30 seconds', { action: 'WAIT_FOR', ms: 30_001 }],
  ])('refuses %s', (_what, step) => {
    expect(stepSchema.safeParse(step).success).toBe(false);
  });

  it('fills in what a step leaves out', () => {
    expect(stepSchema.parse({ action: 'SCROLL' })).toMatchObject({ dx: 0, dy: 0 });
    expect(stepSchema.parse({ action: 'SWIPE', direction: 'UP' })).toMatchObject({ distance: 0.6 });
    expect(stepSchema.parse({ action: 'CHECK', target: save })).toMatchObject({ checked: true });
    expect(stepSchema.parse({ action: 'WAIT_FOR' })).toMatchObject({ state: 'visible' });
  });
});

describe('moving about', () => {
  it('navigates, goes back and forward, reloads, rotates and switches tab', async () => {
    const results = await run(
      { action: 'NAVIGATE', url: '/pods' },
      { action: 'NAVIGATE', url: '/venues', timeout_ms: 2_000 },
      { action: 'BACK' },
      { action: 'FORWARD' },
      { action: 'RELOAD' },
      { action: 'ROTATE' },
      { action: 'SWITCH_TAB', index: 1 },
    );
    expect(results.every((result) => result.ok)).toBe(true);
    expect(doing.goto.mock.calls).toEqual([
      ['/pods', undefined],
      ['/venues', 2_000],
    ]);
    for (const call of [doing.back, doing.forward, doing.reload, doing.rotate]) expect(call).toHaveBeenCalledOnce();
    expect(doing.switchTab).toHaveBeenCalledExactlyOnceWith(1);
  });

  it('swipes the distance it is told', async () => {
    await run({ action: 'SWIPE', direction: 'UP', distance: 0.5 });
    expect(touched).toHaveBeenCalledWith('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 200, y: 600, id: 0 }] });
  });

  it('scrolls to an element, by a distance, or both', async () => {
    await run({ action: 'SCROLL', target: save });
    expect(element.scrollIntoViewIfNeeded).toHaveBeenCalledExactlyOnceWith({ timeout: 10_000 });
    expect(page.mouse.wheel).not.toHaveBeenCalled();
    await run({ action: 'SCROLL', dy: 300 }, { action: 'SCROLL', dx: -50 });
    expect(page.mouse.wheel.mock.calls).toEqual([
      [0, 300],
      [-50, 0],
    ]);
  });

  it('waits for an element, for a time, or both', async () => {
    await run({ action: 'WAIT_FOR', target: save, state: 'hidden', timeout_ms: 700 });
    expect(element.waitFor).toHaveBeenCalledExactlyOnceWith({ state: 'hidden', timeout: 700 });
    expect(page.waitForTimeout).not.toHaveBeenCalled();
    await run({ action: 'WAIT_FOR', ms: 250 });
    expect(page.waitForTimeout).toHaveBeenCalledExactlyOnceWith(250);
  });
});

describe('acting on an element', () => {
  it('clicks, double-clicks and hovers within the time it is given', async () => {
    await run({ action: 'CLICK', target: save }, { action: 'DOUBLE_CLICK', target: save, timeout_ms: 500 }, { action: 'HOVER', target: save });
    expect(element.click).toHaveBeenCalledExactlyOnceWith({ timeout: 10_000 });
    expect(element.dblclick).toHaveBeenCalledExactlyOnceWith({ timeout: 500 });
    expect(element.hover).toHaveBeenCalledExactlyOnceWith({ timeout: 10_000 });
  });

  it('fills at once and types key by key', async () => {
    await run({ action: 'FILL', target: save, value: 'Yoga' }, { action: 'TYPE', target: save, value: 'Delhi' });
    expect(element.fill).toHaveBeenCalledExactlyOnceWith('Yoga', { timeout: 10_000 });
    expect(element.pressSequentially).toHaveBeenCalledExactlyOnceWith('Delhi', { timeout: 10_000, delay: 40 });
  });

  it('selects by label, checks, unchecks and uploads the file the reference stands for', async () => {
    await run(
      { action: 'SELECT', target: save, value: 'Lucknow' },
      { action: 'CHECK', target: save },
      { action: 'CHECK', target: save, checked: false },
      { action: 'UPLOAD', target: save, file: FILE },
    );
    expect(element.selectOption).toHaveBeenCalledExactlyOnceWith({ label: 'Lucknow' }, { timeout: 10_000 });
    expect(element.setChecked.mock.calls.map(([checked]) => checked)).toEqual([true, false]);
    expect(element.setInputFiles).toHaveBeenCalledExactlyOnceWith(`/work/files/${FILE}`, { timeout: 10_000 });
  });

  it('presses a key on an element, or wherever the cursor is', async () => {
    await run({ action: 'PRESS', key: 'Enter', target: save }, { action: 'PRESS', key: 'Tab' });
    expect(element.press).toHaveBeenCalledExactlyOnceWith('Enter', { timeout: 10_000 });
    expect(page.keyboard.press).toHaveBeenCalledExactlyOnceWith('Tab');
  });
});

describe('sensitive fields', () => {
  beforeEach(() => {
    element.matches = SENSITIVE_FIELDS;
    focused.matches = SENSITIVE_FIELDS;
  });

  it.each([
    { action: 'FILL', target: save, value: 'hunter2' },
    { action: 'TYPE', target: save, value: 'hunter2' },
    { action: 'PRESS', target: save, key: 'h' },
  ])('are never written by $action', async (step) => {
    expect(await runOne(step)).toMatchObject({ ok: false, code: 'SENSITIVE_FIELD' });
    expect(element.fill).not.toHaveBeenCalled();
    expect(element.pressSequentially).not.toHaveBeenCalled();
    expect(element.press).not.toHaveBeenCalled();
  });

  it.each(['a', '7', '+', ' ', 'KeyA', 'Digit7', 'Space', 'Shift+A', 'Shift+KeyA', 'Control+V', 'Numpad1'])(
    'are never written by pressing %j while the cursor is in one',
    async (key) => {
      expect(await runOne({ action: 'PRESS', key })).toMatchObject({ ok: false, code: 'SENSITIVE_FIELD' });
      expect(page.keyboard.press).not.toHaveBeenCalled();
    },
  );

  it.each(['Enter', 'Tab', 'Shift+Tab', 'Escape', 'ArrowDown', 'Backspace'])('may be left or submitted with %s', async (key) => {
    expect(await runOne({ action: 'PRESS', key })).toMatchObject({ ok: true });
    expect(page.keyboard.press).toHaveBeenCalledExactlyOnceWith(key);
  });

  it('do not stop a letter typed into an ordinary field, or when nothing has the cursor', async () => {
    focused.matches = null;
    expect(await runOne({ action: 'PRESS', key: 'a' })).toMatchObject({ ok: true });
    focused.matches = SENSITIVE_FIELDS;
    focused.present = 0;
    expect(await runOne({ action: 'PRESS', key: 'a' })).toMatchObject({ ok: true });
    expect(page.keyboard.press).toHaveBeenCalledTimes(2);
  });
});

describe('checking', () => {
  it('passes when the page is as expected', async () => {
    const results = await run(
      { action: 'ASSERT_VISIBLE', target: save },
      { action: 'ASSERT_HIDDEN', target: save, timeout_ms: 300 },
      { action: 'ASSERT_TEXT', target: save, value: 'Saved' },
      { action: 'ASSERT_URL', value: '/pods/42' },
    );
    expect(results.map((result) => result.ok)).toEqual([true, true, true, true]);
    expect(element.waitFor.mock.calls).toEqual([
      [{ state: 'visible', timeout: 10_000 }],
      [{ state: 'hidden', timeout: 300 }],
      [{ state: 'visible', timeout: 10_000 }],
    ]);
    expect(element.filter).toHaveBeenCalledExactlyOnceWith({ hasText: 'Saved' });
  });

  it.each([
    [{ action: 'ASSERT_VISIBLE', target: save }, 'The element was not visible'],
    [{ action: 'ASSERT_HIDDEN', target: save }, 'The element was not hidden'],
    [{ action: 'ASSERT_TEXT', target: save, value: 'Paid 499' }, 'The expected text was not found'],
    [{ action: 'ASSERT_URL', value: '/checkout' }, 'The page is not at the expected address'],
  ])('%j fails in words that carry no page content', async (step, message) => {
    element.waitFor.mockRejectedValue(new errors.TimeoutError('Timeout 10000ms exceeded: secret text'));
    expect(await runOne(step)).toMatchObject({ ok: false, code: 'ASSERTION_FAILED', message });
  });
});

describe('runSteps', () => {
  it('answers for each step in order, and files each under who is driving', async () => {
    vi.useFakeTimers();
    element.click.mockImplementation(async () => {
      vi.advanceTimersByTime(120);
    });
    const results = await run({ action: 'CLICK', target: { role: 'button', name: 'Pay rahul@duncit.com' } }, { action: 'BACK' });
    vi.useRealTimers();
    expect(results).toEqual([
      { index: 0, action: 'CLICK', ok: true, duration_ms: 120, code: '', message: '' },
      { index: 1, action: 'BACK', ok: true, duration_ms: 0, code: '', message: '' },
    ]);
    expect(events.after(0, 10)).toMatchObject([
      { category: 'AUTOMATION', type: 'CLICK', actor: 'AI', data: { index: 0, ok: true, target: 'button Pay [contact]', duration_ms: 120, code: '' } },
      { category: 'AUTOMATION', type: 'BACK', actor: 'AI', data: { index: 1, ok: true, target: '', code: '' } },
    ]);
  });

  it('names no target for a step that could have one and does not', async () => {
    await run({ action: 'SCROLL', dy: 10 });
    expect(events.after(0, 10)[0]?.data).toMatchObject({ target: '' });
  });

  it('stops at the first step that fails', async () => {
    element.click.mockRejectedValueOnce(new errors.TimeoutError('locator.click: Timeout 10000ms exceeded.\nCall log: rahul@duncit.com'));
    const results = await run({ action: 'BACK' }, { action: 'CLICK', target: save }, { action: 'RELOAD' });
    expect(results).toHaveLength(2);
    expect(results[1]).toMatchObject({ index: 1, ok: false, code: 'TIMEOUT', message: 'The element or page did not answer in time' });
    expect(doing.reload).not.toHaveBeenCalled();
    expect(events.after(0, 10).map((event) => event.data.code)).toEqual(['', 'TIMEOUT']);
  });

  it('passes on the worker’s own refusals', async () => {
    doing.goto.mockRejectedValueOnce(new WorkerError('BLOCKED_NAVIGATION', 'That address is not on an allowed host', 403));
    expect(await runOne({ action: 'NAVIGATE', url: 'https://evil.test' })).toMatchObject({
      ok: false,
      code: 'BLOCKED_NAVIGATION',
      message: 'That address is not on an allowed host',
    });
  });

  it('refuses a file nobody sent, and a selector that is not plain CSS', async () => {
    const lost = await runSteps(session, [stepSchema.parse({ action: 'UPLOAD', target: save, file: FILE })], () => {
      throw new WorkerError('NOT_FOUND', 'File not found', 404);
    });
    expect(lost[0]).toMatchObject({ ok: false, code: 'NOT_FOUND' });
    expect(await runOne({ action: 'CLICK', target: { css: 'a >> b' } })).toMatchObject({ ok: false, code: 'INVALID_TARGET' });
  });

  it('gives any other failure in one line, with contacts removed', async () => {
    element.hover.mockRejectedValueOnce(new Error('Element for rahul@duncit.com is covered\nCall log:\n - more'));
    expect(await runOne({ action: 'HOVER', target: save })).toMatchObject({
      ok: false,
      code: 'ACTION_FAILED',
      message: 'Element for [contact] is covered',
    });
  });
});
