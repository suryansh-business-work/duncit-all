import { describe, expect, it, vi } from 'vitest';
import { createGlobalErrorReporter, stripQuery } from '../src/global-errors';
import type { LevelFns } from '../src/types';

const logger = (): LevelFns => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() });

/** Stand-in for @duncit/utils' redactSensitive: hides email addresses. */
const redact = (text: string) => text.replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[email]');

function setup(overrides: { release?: string; maxEvents?: number; dedupeMs?: number } = {}) {
  const log = logger();
  let clock = 1_000;
  const report = createGlobalErrorReporter({
    logger: log,
    component: 'globalError',
    redact,
    now: () => clock,
    ...overrides,
  });
  return { log, report, tick: (ms: number) => (clock += ms) };
}

const loggedCall = (log: LevelFns, index = 0) => vi.mocked(log.error).mock.calls[index];

describe('createGlobalErrorReporter', () => {
  it('logs one error row with a scrubbed message and stack and the event facts', () => {
    const { log, report } = setup({ release: '4.2.0' });
    const error = new TypeError('No pod for priya@duncit.com');
    error.stack = 'TypeError: No pod for priya@duncit.com\n    at join (https://duncit.com/assets/app.js:4:9)';

    expect(report({ kind: 'error', error, fatal: false, page: '/pods/DUN-4821?token=abc#top', source: 'app.js:4:9' })).toBe(true);

    expect(log.error).toHaveBeenCalledTimes(1);
    const [page, component, detail] = loggedCall(log);
    expect(page).toBe('/pods/DUN-4821');
    expect(component).toBe('globalError');
    expect(detail).toMatchObject({
      kind: 'error',
      fatal: false,
      release: '4.2.0',
      app_version: '4.2.0',
      source: 'app.js:4:9',
    });
    const logged = detail?.error as Error;
    expect(logged).not.toBe(error);
    expect(logged.name).toBe('TypeError');
    expect(logged.message).toBe('No pod for [email]');
    expect(logged.stack).toBe('TypeError: No pod for [email]\n    at join (https://duncit.com/assets/app.js:4:9)');
  });

  it('leaves release and source out when they are unknown, and carries the fatal flag', () => {
    const { log, report } = setup();
    report({ kind: 'error', error: new Error('Render loop'), fatal: true, page: 'PodDetails' });
    const detail = loggedCall(log)[2];
    expect(detail).toMatchObject({ kind: 'error', fatal: true });
    expect(detail).not.toHaveProperty('release');
    expect(detail).not.toHaveProperty('app_version');
    expect(detail).not.toHaveProperty('source');
  });

  it('turns non-Error rejection reasons into a scrubbed error', () => {
    const { log, report } = setup();
    report({ kind: 'unhandledrejection', error: 'Refund failed for amit@duncit.com', fatal: false, page: '/wallet' });
    report({ kind: 'unhandledrejection', error: { code: 'PAYMENT_DECLINED' }, fatal: false, page: '/wallet' });
    report({ kind: 'unhandledrejection', error: undefined, fatal: false, page: '/wallet' });
    report({ kind: 'unhandledrejection', error: null, fatal: false, page: '/wallet' });

    const errors = vi.mocked(log.error).mock.calls.map(([, , detail]) => detail?.error as Error);
    expect(errors.map((e) => [e.name, e.message])).toEqual([
      ['string', 'Refund failed for [email]'],
      ['Object', '{"code":"PAYMENT_DECLINED"}'],
      ['Error', 'undefined'],
      ['Error', 'null'],
    ]);
    expect(errors.every((e) => e.stack === undefined)).toBe(true);
  });

  it('scrubs the page and falls back to / when it is empty', () => {
    const { log, report } = setup();
    report({ kind: 'error', error: new Error('a'), fatal: false, page: '/u/neha@duncit.com' });
    report({ kind: 'error', error: new Error('b'), fatal: false, page: '?q=1' });
    expect(loggedCall(log, 0)[0]).toBe('/u/[email]');
    expect(loggedCall(log, 1)[0]).toBe('/');
  });

  it('drops an identical error inside the dedupe window and logs it again after', () => {
    const { log, report, tick } = setup({ dedupeMs: 5_000 });
    const event = { kind: 'error' as const, error: new Error('Cannot read properties of undefined'), fatal: false, page: '/' };
    expect(report(event)).toBe(true);
    tick(4_999);
    expect(report(event)).toBe(false);
    // Same message as a rejection is a different error.
    expect(report({ ...event, kind: 'unhandledrejection' })).toBe(true);
    tick(1);
    expect(report(event)).toBe(true);
    expect(log.error).toHaveBeenCalledTimes(3);
  });

  it('stops after the per-load cap, even for new messages', () => {
    const { log, report } = setup({ maxEvents: 3 });
    const results = [1, 2, 3, 4, 5].map((n) =>
      report({ kind: 'error', error: new Error(`Failure ${n}`), fatal: false, page: '/' }),
    );
    expect(results).toEqual([true, true, true, false, false]);
    expect(log.error).toHaveBeenCalledTimes(3);
  });

  it('defaults to 20 rows per load and a real clock', () => {
    const log = logger();
    const report = createGlobalErrorReporter({ logger: log, component: 'globalError', redact });
    for (let n = 0; n < 25; n += 1) report({ kind: 'error', error: new Error(`E${n}`), fatal: false, page: '/' });
    expect(log.error).toHaveBeenCalledTimes(20);
  });
});

describe('stripQuery', () => {
  it('keeps the path and drops query and hash', () => {
    expect(stripQuery('/pods?id=1')).toBe('/pods');
    expect(stripQuery('/pods#reviews')).toBe('/pods');
    expect(stripQuery('/pods')).toBe('/pods');
  });
});
