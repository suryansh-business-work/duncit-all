/**
 * The process-wide safety net: every rejection nobody awaited and every throw
 * nobody caught is logged through the one structured funnel (so it reaches
 * SigNoz and the Telemetry views) with component `globalError`, the release
 * and whether it was fatal.
 *
 * An unhandled rejection is logged and the process carries on — Node's default
 * would kill it, and one stray promise must not take the API down.
 *
 * An uncaught exception leaves the process in a state nobody can vouch for, so
 * after logging (and giving the log exporters a moment to flush) it exits with
 * code 1 and Docker's restart policy brings up a clean one.
 */
import { logs as logsApi } from '@opentelemetry/api-logs';
import { logs } from './log';
import { GLOBAL_ERROR_COMPONENT } from './crashComponents';
import { currentRelease } from './release';

const PAGE = 'process';
/** Longest an exit waits for the log exporters before it goes anyway. */
export const FLUSH_TIMEOUT_MS = 2_000;
/** Time for the Mongo telemetry write (fire-and-forget) to land. */
export const PERSIST_GRACE_MS = 500;

const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** The SDK's LoggerProvider can flush; the API's no-op default cannot. */
function flushProvider(provider: object): Promise<unknown> {
  if (!('forceFlush' in provider) || typeof provider.forceFlush !== 'function') return Promise.resolve();
  return Promise.resolve(provider.forceFlush()).catch(() => undefined);
}

/** Push buffered OTel log records out, bounded by FLUSH_TIMEOUT_MS. Never throws. */
export async function flushLogs(): Promise<void> {
  const flush = flushProvider(logsApi.getLoggerProvider());
  await Promise.all([Promise.race([flush, pause(FLUSH_TIMEOUT_MS)]), pause(PERSIST_GRACE_MS)]);
}

export interface ProcessHandlerOptions {
  exit?: (code: number) => void;
  target?: NodeJS.EventEmitter;
}

let registered = false;

export function registerProcessHandlers(options: ProcessHandlerOptions = {}): void {
  const target = options.target ?? process;
  if (target === process && registered) return;
  if (target === process) registered = true;
  const exit = options.exit ?? ((code: number) => process.exit(code));
  let exiting = false;

  target.on('unhandledRejection', (reason: unknown) => {
    logs.server.error(PAGE, GLOBAL_ERROR_COMPONENT, {
      error: reason,
      event: 'unhandledRejection',
      fatal: false,
      release: currentRelease(),
    });
  });

  target.on('uncaughtException', (error: Error) => {
    // A second throw while the first is still flushing: stop now.
    if (exiting) {
      exit(1);
      return;
    }
    exiting = true;
    logs.server.error(PAGE, GLOBAL_ERROR_COMPONENT, {
      error,
      event: 'uncaughtException',
      fatal: true,
      release: currentRelease(),
    });
    // The structured logger ships to SigNoz only; `docker logs` needs a line too.
    console.error('Uncaught exception — exiting', error);
    // flushLogs never rejects, so this always reaches the exit.
    flushLogs().then(() => exit(1));
  });
}
