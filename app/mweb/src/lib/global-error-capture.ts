import { installBrowserErrorCapture, logs } from '@duncit/logs';
import { GLOBAL_ERROR_COMPONENT, redactSensitive } from '@duncit/utils';

/**
 * Errors no error boundary caught — an event handler, a timer, a promise
 * nobody awaited — logged as one scrubbed, flood-guarded row each, exactly as
 * every portal does through mountPortal. Imported once by main.tsx for its
 * side effect; the export is the uninstall, for tests.
 *
 * Installing before configureLogs runs is fine: the logger reads the
 * configured transport when a row is written, not when it is created.
 */
export const stopGlobalErrorCapture = installBrowserErrorCapture({
  logger: logs.mWeb,
  component: GLOBAL_ERROR_COMPONENT,
  redact: redactSensitive,
  release: __APP_VERSION__,
});
