/**
 * mWeb's window-level capture: what no error boundary caught still reaches
 * /logs as one scrubbed row, marked as a global error and stamped with the
 * build — and the capture is live as soon as the module is imported.
 */
import { afterAll, describe, expect, it, vi } from 'vitest';
import { logs } from '@duncit/logs';
import { GLOBAL_ERROR_COMPONENT } from '@duncit/utils';
import pkg from '../../../package.json';

const error = vi.spyOn(logs.mWeb, 'error').mockImplementation(() => undefined);

const { stopGlobalErrorCapture } = await import('../global-error-capture');

afterAll(() => stopGlobalErrorCapture());

describe('mWeb global error capture', () => {
  it('logs an uncaught window error once, scrubbed, with the build version', () => {
    globalThis.history.pushState({}, '', '/pods/DUN-4821?ref=wa');
    const thrown = new Error('Join failed for kavya@duncit.com');
    globalThis.window.dispatchEvent(
      new ErrorEvent('error', { error: thrown, message: thrown.message, filename: `${location.origin}/assets/app.js?v=9`, lineno: 3, colno: 14 }),
    );

    expect(error).toHaveBeenCalledTimes(1);
    const [page, component, detail] = error.mock.calls[0];
    expect(page).toBe('/pods/DUN-4821');
    expect(component).toBe(GLOBAL_ERROR_COMPONENT);
    expect(detail).toMatchObject({
      kind: 'error',
      fatal: false,
      release: pkg.version,
      source: `${location.origin}/assets/app.js:3:14`,
    });
    expect((detail?.error as Error).message).toBe('Join failed for [email]');
  });

  it('logs an unhandled promise rejection', () => {
    error.mockClear();
    const event = new Event('unhandledrejection');
    Object.defineProperty(event, 'reason', { value: new Error('Wallet refresh timed out') });
    globalThis.window.dispatchEvent(event);

    expect(error).toHaveBeenCalledTimes(1);
    expect(error.mock.calls[0][2]).toMatchObject({ kind: 'unhandledrejection', fatal: false });
  });

  it('stops capturing once uninstalled', () => {
    error.mockClear();
    stopGlobalErrorCapture();
    const event = new Event('unhandledrejection');
    Object.defineProperty(event, 'reason', { value: new Error('after stop') });
    globalThis.window.dispatchEvent(event);
    expect(error).not.toHaveBeenCalled();
  });
});
