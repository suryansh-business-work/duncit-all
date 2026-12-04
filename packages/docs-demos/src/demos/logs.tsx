import { createGlobalErrorReporter, detectEnvironment, fireAndForget, logs, serializeError } from '@duncit/logs';
import type { LevelFns } from '@duncit/logs';
import { GLOBAL_ERROR_COMPONENT, redactSensitive } from '@duncit/utils';
import { defineDemo, defineDemos } from '../types';

interface GlobalErrorMock {
  /** The path the error happened on, query string included. */
  page: string;
  error_message: string;
  /** How many times the same error fires in a row (an error loop). */
  repeats: number;
}

/** Runs the shared reporter against a logger that keeps rows instead of sending them. */
function globalErrorRows(mock: GlobalErrorMock) {
  const rows: unknown[] = [];
  const keep = (page: string, component: string, detail?: Record<string, unknown>) =>
    rows.push({ page, component, ...detail, error: serializeError(detail?.error) });
  const logger: LevelFns = { debug: keep, info: keep, warn: keep, error: keep };
  const report = createGlobalErrorReporter({ logger, component: GLOBAL_ERROR_COMPONENT, redact: redactSensitive, release: '4.2.0' });
  for (let n = 0; n < mock.repeats; n += 1) {
    report({ kind: 'unhandledrejection', error: new Error(mock.error_message), fatal: false, page: mock.page });
  }
  return rows;
}

interface LogMock {
  /** Where the surface is running — the URL the logger reads. */
  url: string;
  page: string;
  component: string;
  error_message: string;
}

export default defineDemos('logs', [
  defineDemo<LogMock>({
    id: 'structured',
    title: 'What a log line carries before anyone adds a field',
    note:
      "Change url to https://staging.admin.duncit.com and the environment moves with it — nothing in a call site names its own environment, which is how a staging error stopped being filed under production.",
    mock: {
      url: 'https://admin.duncit.com/categories',
      page: 'CategoriesPage',
      component: 'CategoryFormDialog',
      error_message: 'A sibling with that name already exists',
    },
    compute: (mock) => ({
      'detectEnvironment(url)': detectEnvironment(mock.url),
      'serializeError(new Error(...))': serializeError(new Error(mock.error_message)),
      'serializeError of a thrown string': serializeError(mock.error_message),
      'serializeError(null)': serializeError(null),
      'The call a page actually writes': `logs.admin.error('${mock.page}', '${mock.component}', { error })`,
    }),
  }),
  defineDemo<LogMock>({
    id: 'fire-and-forget',
    title: 'Starting async work from a click without dropping its failure',
    note:
      'fireAndForget returns nothing, so a handler stays synchronous — but a rejected promise becomes an error record filed against the page and component you name. Open the browser console: this demo rejects on purpose.',
    mock: {
      url: 'https://mweb.duncit.com/pods/DUN-POD-4821',
      page: 'PodDetailsPage',
      component: 'joinPod',
      error_message: 'This pod is full',
    },
    compute: (mock) => ({
      'fireAndForget(Promise.reject(...))': fireAndForget(
        Promise.reject(new Error(mock.error_message)),
        logs.mWeb,
        mock.page,
        mock.component
      ),
      'The call a handler actually writes': `onClick={() => fireAndForget(join(), logs.mWeb, '${mock.page}', '${mock.component}')}`,
    }),
  }),
  defineDemo<GlobalErrorMock>({
    id: 'global-errors',
    title: 'An error no boundary caught, fired in a loop',
    note:
      'installBrowserErrorCapture and installNativeErrorCapture both write through this reporter. Raise repeats: the same error inside 10 seconds is still one row, the email and phone number never leave, and the query string is gone from the page.',
    mock: {
      page: '/wallet?token=abc123',
      error_message: 'Refund for neha@duncit.com (+91 98765 43210) timed out',
      repeats: 5,
    },
    compute: (mock) => ({
      'Rows written': globalErrorRows(mock),
      'The call a surface writes once at boot': 'installBrowserErrorCapture({ logger: logs.mWeb, component: GLOBAL_ERROR_COMPONENT, redact: redactSensitive })',
    }),
  }),
]);
