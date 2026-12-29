/**
 * Stop cleanly when the container is told to: queue jobs in flight finish
 * first, so a deploy does not cut an email or a push in half.
 *
 * A signal listener switches off Node's own exit (the telemetry modules add one
 * too), so this is also what ends the process.
 */
import { closeWorkers } from '@config/queue';
import { logs } from '@observability/log';

/** Shorter than the 30 s `deploy/redeploy.sh` waits before it kills. */
export const DRAIN_MS = 25_000;

async function drain(signal: string): Promise<void> {
  let timer: NodeJS.Timeout | undefined;
  const late = new Promise<boolean>((resolve) => {
    timer = setTimeout(() => resolve(true), DRAIN_MS);
  });
  const timedOut = await Promise.race([closeWorkers().then(() => false), late]);
  clearTimeout(timer);
  if (timedOut) {
    logs.server.warn('shutdown', 'drain', { msg: 'Jobs still running, exiting anyway', signal });
  }
  process.exit(0);
}

/** Call once, after the workers have started. */
export function drainOnShutdown(): void {
  for (const signal of ['SIGTERM', 'SIGINT'] as const) {
    process.once(signal, () => {
      drain(signal).catch((error: unknown) => {
        logs.server.error('shutdown', 'drain', { error, signal });
        process.exit(1);
      });
    });
  }
}
