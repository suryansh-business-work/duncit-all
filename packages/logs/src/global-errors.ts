import { serializeError } from './logs';
import type { LevelFns } from './types';

/**
 * Errors no error boundary caught — a window `error` / `unhandledrejection` on
 * the web, React Native's global handler or a stray promise rejection on a
 * phone — turned into ONE `error` log row each.
 *
 * Shared by the browser and the native capture so both write the same row, and
 * both obey the same flood guard: an identical error inside the dedupe window
 * is dropped, and after `maxEvents` rows nothing more is sent this page load /
 * app launch, so an error thrown in a loop cannot flood `/logs`.
 *
 * This package depends on nothing, so the marker and the scrubber come from
 * the caller (`GLOBAL_ERROR_COMPONENT` and `redactSensitive` in
 * `@duncit/utils`) rather than being imported here.
 */

export type GlobalErrorKind = 'error' | 'unhandledrejection';

export interface GlobalErrorReporterOptions {
  /** The surface's bound logger — `logs.mWeb`, `createLogger('portal', key)`, `logs.mobileApp`. */
  logger: LevelFns;
  /** Marker the row carries: pass `GLOBAL_ERROR_COMPONENT` from `@duncit/utils`. */
  component: string;
  /** Scrubs secrets and personal data: pass `redactSensitive` from `@duncit/utils`. */
  redact: (text: string) => string;
  /** The shipped build, copied into `data.release` / `data.app_version` when known. */
  release?: string;
  /** Rows allowed per page load / launch. Defaults to 20. */
  maxEvents?: number;
  /** An identical error inside this many milliseconds is dropped. Defaults to 10 s. */
  dedupeMs?: number;
  /** Clock, for tests. */
  now?: () => number;
}

export interface GlobalErrorEvent {
  kind: GlobalErrorKind;
  /** The thrown value or rejection reason — any type. */
  error: unknown;
  /** True only when the runtime says the app is going down. */
  fatal: boolean;
  /** Where it happened: a path (web) or a route name (native). Query and hash are dropped. */
  page: string;
  /** `file:line:col` of a window `error` (the file without its query), when the browser gives one. */
  source?: string;
}

/** Logs the event; false when the flood guard dropped it. */
export type GlobalErrorReporter = (event: GlobalErrorEvent) => boolean;

const DEFAULT_MAX_EVENTS = 20;
const DEFAULT_DEDUPE_MS = 10_000;

/** Path only — query strings and hashes can carry tokens. */
export const stripQuery = (text: string): string => text.replace(/[?#][\s\S]*$/, '');

/** The thrown value as an Error whose message and stack were scrubbed. */
function scrubbedError(error: unknown, redact: (text: string) => string): Error {
  // serializeError declines only null and undefined.
  const serialized = serializeError(error) ?? { name: 'Error', message: error === null ? 'null' : 'undefined' };
  const scrubbed = new Error(redact(serialized.message));
  scrubbed.name = serialized.name;
  scrubbed.stack = serialized.stack ? redact(serialized.stack) : undefined;
  return scrubbed;
}

export function createGlobalErrorReporter(options: GlobalErrorReporterOptions): GlobalErrorReporter {
  const { logger, component, redact, release } = options;
  const maxEvents = options.maxEvents ?? DEFAULT_MAX_EVENTS;
  const dedupeMs = options.dedupeMs ?? DEFAULT_DEDUPE_MS;
  const now = options.now ?? Date.now;
  const lastSeen = new Map<string, number>();
  let sent = 0;

  return (event) => {
    if (sent >= maxEvents) return false;
    const error = scrubbedError(event.error, redact);
    const key = `${event.kind}|${error.name}|${error.message}`;
    const at = now();
    const previous = lastSeen.get(key);
    if (previous !== undefined && at - previous < dedupeMs) return false;
    lastSeen.set(key, at);
    sent += 1;

    const data: Record<string, unknown> = { kind: event.kind, fatal: event.fatal };
    if (release) {
      data.release = release;
      data.app_version = release;
    }
    if (event.source) data.source = redact(event.source);
    logger.error(redact(stripQuery(event.page)) || '/', component, { error, ...data });
    return true;
  };
}
