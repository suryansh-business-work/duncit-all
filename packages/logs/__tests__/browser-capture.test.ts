import { afterEach, describe, expect, it, vi } from 'vitest';
import { installBrowserErrorCapture, type CaptureWindow } from '../src/browser-capture';
import { configureLogs, logs } from '../src/logs';
import { consoleTransport } from '../src/transport';
import type { LevelFns, LogRecord } from '../src/types';

type Listener = (event: Event) => void;

/** A window double that keeps its listeners so a test can fire events at them. */
function fakeWindow(href = 'https://crm.duncit.com/leads/42?tab=notes') {
  const listeners = new Map<string, Set<Listener>>();
  const url = new URL(href);
  const win = {
    location: { pathname: url.pathname, origin: url.origin, href },
    addEventListener: vi.fn((type: string, listener: Listener) => {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type)?.add(listener);
    }),
    removeEventListener: vi.fn((type: string, listener: Listener) => listeners.get(type)?.delete(listener)),
    fire(type: string, props: Record<string, unknown>) {
      // Event's own `target` is a read-only getter, so props are defined, not assigned.
      const event = new Event(type, { cancelable: true });
      for (const [key, value] of Object.entries({ target: win, ...props })) {
        Object.defineProperty(event, key, { value });
      }
      listeners.get(type)?.forEach((listener) => listener(event));
      return event;
    },
    count: (type: string) => listeners.get(type)?.size ?? 0,
  };
  return win;
}

const logger = (): LevelFns => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() });
const redact = (text: string) => text.replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[email]');

let uninstall: () => void = () => undefined;

function install(win: CaptureWindow, log: LevelFns = logger()) {
  uninstall = installBrowserErrorCapture({ logger: log, component: 'globalError', redact, window: win });
  return log;
}

const element = (tagName: string, src?: string) => ({ tagName, src });

afterEach(() => {
  uninstall();
  configureLogs(consoleTransport, { platform: 'web' });
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('installBrowserErrorCapture — window errors', () => {
  it('writes exactly one redacted record through the configured transport', () => {
    const sink: LogRecord[] = [];
    configureLogs((record) => sink.push(record), { platform: 'web', client: () => ({ app_version: '4.2.0' }) });
    const win = fakeWindow();
    uninstall = installBrowserErrorCapture({
      logger: logs.mWeb,
      component: 'globalError',
      redact,
      release: '4.2.0',
      window: win,
    });
    const error = new Error('Lead owner meera@duncit.com missing');
    const consoleError = vi.spyOn(console, 'error');

    const event = win.fire('error', {
      error,
      message: error.message,
      filename: 'https://crm.duncit.com/assets/index-a1.js?v=3',
      lineno: 120,
      colno: 7,
    });

    expect(sink).toHaveLength(1);
    expect(sink[0]).toMatchObject({
      app: 'mWeb',
      level: 'error',
      page: '/leads/42',
      component: 'globalError',
      data: {
        kind: 'error',
        fatal: false,
        release: '4.2.0',
        app_version: '4.2.0',
        source: 'https://crm.duncit.com/assets/index-a1.js:120:7',
      },
      client: { app_version: '4.2.0' },
    });
    expect(sink[0].error?.message).toBe('Lead owner [email] missing');
    expect(sink[0].error?.stack).not.toContain('meera@duncit.com');
    // The browser keeps printing the error: nothing is suppressed or echoed.
    expect(event.defaultPrevented).toBe(false);
    expect(consoleError).not.toHaveBeenCalled();
  });

  it('falls back to the message when the event carries no error, and to no source without a file', () => {
    const win = fakeWindow();
    const log = install(win);
    win.fire('error', { message: 'Script error.', error: null, filename: '' });
    const [, , detail] = vi.mocked(log.error).mock.calls[0];
    expect((detail?.error as Error).message).toBe('Script error.');
    expect(detail).not.toHaveProperty('source');
  });

  it('ignores errors thrown inside browser extensions', () => {
    const win = fakeWindow();
    const log = install(win);
    win.fire('error', { message: 'x', error: new Error('x'), filename: 'chrome-extension://abc/content.js' });
    const fromStack = new Error('y');
    fromStack.stack = 'Error: y\n    at run (moz-extension://def/inject.js:1:1)\n    at https://crm.duncit.com/a.js:2:2';
    win.fire('error', { message: 'y', error: fromStack, filename: '' });
    win.fire('error', { message: 'z', error: 'not an Error', filename: '' });
    const noFrames = new Error('eval failure');
    noFrames.stack = 'Error: eval failure\n    at <anonymous>';
    win.fire('error', { message: 'eval failure', error: noFrames, filename: '' });
    const messages = vi.mocked(log.error).mock.calls.map(([, , detail]) => (detail?.error as Error).message);
    expect(messages).toEqual(['not an Error', 'eval failure']);
  });

  it('ignores a bare error event that is neither a script error nor a resource failure', () => {
    const win = fakeWindow();
    const log = install(win);
    win.fire('error', {});
    expect(log.error).not.toHaveBeenCalled();
  });
});

describe('installBrowserErrorCapture — resource load failures', () => {
  it('reports a same-origin script that failed to load, without its query', () => {
    const win = fakeWindow();
    const log = install(win);
    win.fire('error', { target: element('SCRIPT', '/assets/chunk-9f.js?v=2') });
    const [page, , detail] = vi.mocked(log.error).mock.calls[0];
    expect(page).toBe('/leads/42');
    expect(detail).toMatchObject({ kind: 'error', fatal: false, source: '/assets/chunk-9f.js' });
    expect((detail?.error as Error).message).toBe('Script failed to load: /assets/chunk-9f.js');
  });

  it('ignores images, cross-origin scripts, src-less scripts and unparsable URLs', () => {
    const win = fakeWindow();
    const log = install(win);
    win.fire('error', { target: element('IMG', '/img/avatar.png') });
    win.fire('error', { target: element('script', 'https://cdn.example.net/widget.js') });
    win.fire('error', { target: element('SCRIPT') });
    expect(log.error).not.toHaveBeenCalled();

    uninstall();
    const broken = fakeWindow();
    broken.location.href = 'not a url';
    const brokenLog = install(broken);
    broken.fire('error', { target: element('SCRIPT', 'chunk.js') });
    expect(brokenLog.error).not.toHaveBeenCalled();
  });
});

describe('installBrowserErrorCapture — unhandled rejections', () => {
  it('logs Error and non-Error reasons as unhandledrejection rows', () => {
    const win = fakeWindow();
    const log = install(win);
    win.fire('unhandledrejection', { reason: new Error('GraphQL timeout') });
    win.fire('unhandledrejection', { reason: { code: 'RATE_LIMITED' } });
    const details = vi.mocked(log.error).mock.calls.map(([, , detail]) => detail);
    expect(details.map((d) => [d?.kind, d?.fatal, (d?.error as Error).message])).toEqual([
      ['unhandledrejection', false, 'GraphQL timeout'],
      ['unhandledrejection', false, '{"code":"RATE_LIMITED"}'],
    ]);
  });

  it('ignores rejections raised from an extension', () => {
    const win = fakeWindow();
    const log = install(win);
    const reason = new Error('port closed');
    reason.stack = 'Error: port closed\n    at safari-web-extension://x/bg.js:1:1';
    win.fire('unhandledrejection', { reason });
    expect(log.error).not.toHaveBeenCalled();
  });

  it('dedupes a repeating error and caps the rows per page load', () => {
    const win = fakeWindow();
    const log = logger();
    uninstall = installBrowserErrorCapture({ logger: log, component: 'globalError', redact, window: win, maxEvents: 3 });
    for (let n = 0; n < 5; n += 1) win.fire('unhandledrejection', { reason: new Error('same') });
    expect(log.error).toHaveBeenCalledTimes(1);
    for (let n = 0; n < 5; n += 1) win.fire('unhandledrejection', { reason: new Error(`new ${n}`) });
    expect(log.error).toHaveBeenCalledTimes(3);
  });
});

describe('installBrowserErrorCapture — install lifecycle', () => {
  it('installs once, and the uninstall removes both listeners and allows a fresh install', () => {
    const win = fakeWindow();
    const log = install(win);
    const again = installBrowserErrorCapture({ logger: logger(), component: 'globalError', redact, window: win });
    expect(again).toBe(uninstall);
    expect(win.count('error')).toBe(1);
    expect(win.count('unhandledrejection')).toBe(1);

    uninstall();
    expect(win.count('error')).toBe(0);
    expect(win.count('unhandledrejection')).toBe(0);
    win.fire('unhandledrejection', { reason: new Error('after') });
    expect(log.error).not.toHaveBeenCalled();

    const first = uninstall;
    const fresh = install(win);
    expect(win.count('error')).toBe(1);
    // A stale uninstall must not forget the newer install.
    first();
    expect(installBrowserErrorCapture({ logger: logger(), component: 'globalError', redact, window: win })).toBe(uninstall);
    win.fire('unhandledrejection', { reason: new Error('still on') });
    expect(fresh.error).toHaveBeenCalledTimes(1);
  });

  it('uses the global window by default and does nothing without one', () => {
    const noWindow = installBrowserErrorCapture({ logger: logger(), component: 'globalError', redact });
    expect(noWindow()).toBeUndefined();

    const win = fakeWindow();
    vi.stubGlobal('window', win);
    const log = logger();
    uninstall = installBrowserErrorCapture({ logger: log, component: 'globalError', redact });
    win.fire('unhandledrejection', { reason: new Error('from global') });
    expect(log.error).toHaveBeenCalledTimes(1);
  });
});
