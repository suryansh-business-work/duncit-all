import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  installNativeErrorCapture,
  type ErrorUtilsLike,
  type HermesLike,
  type NavigationLike,
  type RejectionTrackerOptions,
} from '../src/native-capture';
import type { LevelFns } from '../src/types';

type Handler = (error: unknown, isFatal?: boolean) => void;

const logger = (): LevelFns => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() });
const redact = (text: string) => text.replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[email]');

/** React Native's ErrorUtils: one global handler, replaceable. */
function fakeErrorUtils(previous: Handler) {
  let current = previous;
  const utils: ErrorUtilsLike = {
    getGlobalHandler: () => current,
    setGlobalHandler: (handler) => {
      current = handler;
    },
  };
  return { utils, throwGlobal: (error: unknown, isFatal?: boolean) => current(error, isFatal), handler: () => current };
}

/** Hermes' tracker: remembers the options so a test can play an unhandled rejection. */
function fakeHermes() {
  let options: RejectionTrackerOptions | undefined;
  const hermes: HermesLike = {
    enablePromiseRejectionTracker: vi.fn((o: RejectionTrackerOptions) => {
      options = o;
    }),
  };
  return { hermes, options: () => options };
}

/** A navigation container ref showing a route — or not ready yet. */
const navigationAt = (name?: string, ready = true): NavigationLike => ({
  isReady: () => ready,
  getCurrentRoute: () => (name ? { name } : undefined),
});

let uninstall: () => void = () => undefined;

afterEach(() => {
  uninstall();
  vi.unstubAllGlobals();
});

function setup(extra: { navigation?: NavigationLike; isDev?: boolean } = {}) {
  const order: string[] = [];
  const previous = vi.fn<Handler>(() => order.push('previous'));
  const log = logger();
  vi.mocked(log.error).mockImplementation(() => order.push('logged'));
  const errors = fakeErrorUtils(previous);
  const tracker = fakeHermes();
  uninstall = installNativeErrorCapture({
    logger: log,
    component: 'globalError',
    redact,
    release: '7.1.0',
    errorUtils: errors.utils,
    hermes: tracker.hermes,
    ...extra,
  });
  return { order, previous, log, errors, tracker };
}

describe('installNativeErrorCapture — global handler', () => {
  it('logs a fatal error before chaining to the previous handler', () => {
    const { order, previous, log, errors } = setup({ navigation: navigationAt('LeadDetails') });
    const error = new Error('Call log for ravi@duncit.com unreadable');

    errors.throwGlobal(error, true);

    expect(order).toEqual(['logged', 'previous']);
    expect(previous).toHaveBeenCalledWith(error, true);
    const [page, component, detail] = vi.mocked(log.error).mock.calls[0];
    expect(page).toBe('LeadDetails');
    expect(component).toBe('globalError');
    expect(detail).toMatchObject({ kind: 'error', fatal: true, release: '7.1.0' });
    expect((detail?.error as Error).message).toBe('Call log for [email] unreadable');
  });

  it('logs non-fatal errors with fatal false and the app page when no route is known', () => {
    const navigation = { ...navigationAt(undefined, false) };
    const { previous, log, errors } = setup({ navigation });
    errors.throwGlobal('plain string', false);
    navigation.isReady = () => true;
    errors.throwGlobal(new Error('no flag'));
    const details = vi.mocked(log.error).mock.calls.map(([page, , detail]) => [page, detail?.fatal]);
    expect(details).toEqual([
      ['app', false],
      ['app', false],
    ]);
    expect(previous).toHaveBeenCalledTimes(2);
  });

  it('applies the dedupe and cap to repeating errors but always chains', () => {
    const { previous, log, errors } = setup();
    for (let n = 0; n < 30; n += 1) errors.throwGlobal(new Error('Render loop'), false);
    for (let n = 0; n < 30; n += 1) errors.throwGlobal(new Error(`Distinct ${n}`), false);
    expect(log.error).toHaveBeenCalledTimes(20);
    expect(previous).toHaveBeenCalledTimes(60);
  });

  it('installs once, and the uninstall restores the previous handler and stops logging', () => {
    const { previous, log, errors } = setup();
    const again = installNativeErrorCapture({ logger: logger(), component: 'globalError', redact });
    expect(again).toBe(uninstall);

    const wrapper = errors.handler();
    uninstall();
    expect(errors.handler()).toBe(previous);
    // A handler installed on top of ours keeps calling it; it must stay silent.
    wrapper(new Error('late'), false);
    expect(log.error).not.toHaveBeenCalled();
    expect(previous).toHaveBeenCalledTimes(1);

    // A stale uninstall must not forget a newer install.
    const stale = uninstall;
    const fresh = setup();
    stale();
    expect(installNativeErrorCapture({ logger: logger(), component: 'globalError', redact })).toBe(uninstall);
    fresh.errors.throwGlobal(new Error('still on'), false);
    expect(fresh.log.error).toHaveBeenCalledTimes(1);
  });

  it('works without ErrorUtils or Hermes on the global object', () => {
    const log = logger();
    uninstall = installNativeErrorCapture({ logger: log, component: 'globalError', redact });
    expect(() => uninstall()).not.toThrow();
  });

  it('skips rejection tracking on an engine without the Hermes tracker', () => {
    const previous = vi.fn<Handler>();
    const errors = fakeErrorUtils(previous);
    const log = logger();
    uninstall = installNativeErrorCapture({ logger: log, component: 'globalError', redact, errorUtils: errors.utils, hermes: {} });
    errors.throwGlobal(new Error('still captured'), false);
    expect(log.error).toHaveBeenCalledTimes(1);
  });

  it('reads ErrorUtils and HermesInternal from the global object by default', () => {
    const previous = vi.fn<Handler>();
    const errors = fakeErrorUtils(previous);
    const tracker = fakeHermes();
    vi.stubGlobal('ErrorUtils', errors.utils);
    vi.stubGlobal('HermesInternal', tracker.hermes);
    const log = logger();
    uninstall = installNativeErrorCapture({ logger: log, component: 'globalError', redact });
    errors.throwGlobal(new Error('global'), true);
    tracker.options()?.onUnhandled(1, new Error('global rejection'));
    expect(log.error).toHaveBeenCalledTimes(2);
    expect(previous).toHaveBeenCalledWith(expect.any(Error), true);
  });
});

describe('installNativeErrorCapture — promise rejections', () => {
  it('tracks every unhandled rejection through Hermes, Error or not', () => {
    const { log, tracker } = setup({ navigation: navigationAt('Dialer') });
    const options = tracker.options();
    expect(options?.allRejections).toBe(true);

    options?.onUnhandled(1, new Error('Sync failed'));
    options?.onUnhandled(2, 'offline');
    options?.onHandled(1);

    const rows = vi.mocked(log.error).mock.calls.map(([page, , detail]) => [
      page,
      detail?.kind,
      detail?.fatal,
      (detail?.error as Error).message,
    ]);
    expect(rows).toEqual([
      ['Dialer', 'unhandledrejection', false, 'Sync failed'],
      ['Dialer', 'unhandledrejection', false, 'offline'],
    ]);
  });

  it('keeps React Native’s own tracker in a dev build', () => {
    const { tracker } = setup({ isDev: true });
    expect(tracker.hermes.enablePromiseRejectionTracker).not.toHaveBeenCalled();
  });

  it('stops reporting rejections after the uninstall', () => {
    const { log, tracker } = setup();
    uninstall();
    tracker.options()?.onUnhandled(3, new Error('after uninstall'));
    expect(log.error).not.toHaveBeenCalled();
  });
});
