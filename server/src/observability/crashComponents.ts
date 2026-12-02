/**
 * The `component` values that mark a crash in a log record. The server half of
 * the wire contract whose client half is `BOUNDARY_LOG_COMPONENT` and
 * `GLOBAL_ERROR_COMPONENT` in packages/utils/src/crash-report.ts — the server
 * takes no `@duncit/*` dependency, so keep the two identical.
 *
 *  - errorBoundary: a page's Error Boundary; `data.event` is CAUGHT (it fell
 *    over) or REPORTED (the person pressed Report an Issue).
 *  - globalError: a global handler (window.onerror, unhandledrejection, the
 *    native ErrorUtils hook, this server's process handlers); `data.fatal` says
 *    whether the surface went down with it.
 */
export const BOUNDARY_LOG_COMPONENT = 'errorBoundary';
export const GLOBAL_ERROR_COMPONENT = 'globalError';
export const BOUNDARY_CAUGHT_EVENT = 'CAUGHT';
