import { logs } from '@duncit/logs';
import { GLOBAL_ERROR_COMPONENT } from '@duncit/utils';

import { installGlobalErrorCapture } from '../global-errors';

jest.mock('@/navigation/navigationRef', () => ({
  navigationRef: { isReady: () => true, getCurrentRoute: () => ({ name: 'LeadDetails' }) },
}));
jest.mock('@/services/feedback', () => ({ appVersion: () => '9.4.1' }));

type Handler = (error: unknown, isFatal?: boolean) => void;
interface Tracker {
  allRejections: boolean;
  onUnhandled: (id: number, rejection: unknown) => void;
}
const globals = globalThis as unknown as {
  ErrorUtils?: unknown;
  HermesInternal?: unknown;
  __DEV__: boolean;
};
const saved = {
  ErrorUtils: globals.ErrorUtils,
  HermesInternal: globals.HermesInternal,
  dev: globals.__DEV__,
};

/** React Native's globals as the capture sees them, recording what it installs. */
function stubRuntime() {
  const order: string[] = [];
  const previous = jest.fn<void, Parameters<Handler>>(() => order.push('previous'));
  let handler: Handler = previous;
  let tracker: Tracker | undefined;
  globals.ErrorUtils = {
    getGlobalHandler: () => handler,
    setGlobalHandler: (next: Handler) => (handler = next),
  };
  const enablePromiseRejectionTracker = jest.fn((options: Tracker) => (tracker = options));
  globals.HermesInternal = { enablePromiseRejectionTracker };
  return {
    order,
    previous,
    throwGlobal: (e: unknown, fatal?: boolean) => handler(e, fatal),
    tracker: () => tracker,
    enablePromiseRejectionTracker,
  };
}

let uninstall: () => void = () => undefined;
/** The nth row the capture wrote; fails the test when there is none. */
const row = (index = 0) => {
  const call = logged.mock.calls[index];
  if (!call) throw new Error(`no log row at index ${index}`);
  return call;
};
const logged = jest.spyOn(logs.crmApp, 'error');

afterEach(() => {
  uninstall();
  logged.mockReset();
  globals.ErrorUtils = saved.ErrorUtils;
  globals.HermesInternal = saved.HermesInternal;
  globals.__DEV__ = saved.dev;
});

describe('installGlobalErrorCapture (CRM app)', () => {
  it('logs a fatal error, scrubbed, on the current screen, then hands it to React Native', () => {
    const runtime = stubRuntime();
    logged.mockImplementation(() => runtime.order.push('logged'));
    uninstall = installGlobalErrorCapture();
    const error = new Error('Call note for asha@duncit.com failed');

    runtime.throwGlobal(error, true);

    expect(runtime.order).toEqual(['logged', 'previous']);
    expect(runtime.previous).toHaveBeenCalledWith(error, true);
    const [page, component, detail] = row();
    expect(page).toBe('LeadDetails');
    expect(component).toBe(GLOBAL_ERROR_COMPONENT);
    expect(detail).toMatchObject({ kind: 'error', fatal: true, release: '9.4.1' });
    expect((detail?.error as Error).message).toBe('Call note for [email] failed');
  });

  it('logs non-fatal errors too, with fatal false', () => {
    const runtime = stubRuntime();
    uninstall = installGlobalErrorCapture();
    runtime.throwGlobal(new TypeError('undefined is not a function'), false);
    expect(logged).toHaveBeenCalledTimes(1);
    expect(row()[2]).toMatchObject({ fatal: false });
    expect(runtime.previous).toHaveBeenCalledTimes(1);
  });

  it('tracks unhandled rejections in a release build', () => {
    globals.__DEV__ = false;
    const runtime = stubRuntime();
    uninstall = installGlobalErrorCapture();
    runtime.tracker()?.onUnhandled(7, 'Network request failed');
    expect(runtime.tracker()?.allRejections).toBe(true);
    expect(row()[2]).toMatchObject({ kind: 'unhandledrejection', fatal: false });
  });

  it('leaves React Native’s own rejection tracker alone in a dev build', () => {
    globals.__DEV__ = true;
    const runtime = stubRuntime();
    uninstall = installGlobalErrorCapture();
    expect(runtime.enablePromiseRejectionTracker).not.toHaveBeenCalled();
  });
});
