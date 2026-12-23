import { mkdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { captureWith } from './audio/capture.ts';
import { pulseSinks } from './audio/pulse.ts';
import { readConfig } from './config.ts';
import { createApp } from './http/app.ts';
import { DEFAULT_SOURCES, healthRoutes } from './http/health.ts';
import { sessionRoutes } from './http/sessionRoutes.ts';
import { errorName, log } from './log.ts';
import { launchChromium } from './meet/chromium.ts';
import { SessionManager } from './sessions/manager.ts';
import { TIMING } from './sessions/timing.ts';
import { pause } from './util/time.ts';

const JANITOR_MS = 5 * 60_000;
const HOUR_MS = 60 * 60_000;

const config = readConfig(process.env);

// Nothing recorded outlives the process that recorded it: a restart starts clean.
const sessionsDir = path.join(config.workDir, 'sessions');
await rm(sessionsDir, { recursive: true, force: true });
await mkdir(sessionsDir, { recursive: true });

const manager = new SessionManager({
  maxSessions: config.maxSessions,
  workDir: config.workDir,
  minFreeMb: config.minFreeMb,
  ttlMs: config.sessionTtlHours * HOUR_MS,
  deps: {
    launch: (sink) => launchChromium({ executablePath: config.chromium, sandbox: config.chromiumSandbox, env: process.env }, sink),
    sinks: pulseSinks(config.pactl),
    capture: captureWith(config.ffmpeg),
    now: Date.now,
    sleep: pause,
    timing: TIMING,
  },
});

const server = createApp(
  [...healthRoutes({ ...DEFAULT_SOURCES, workDir: config.workDir }, () => ({ active: manager.active, max: manager.max })), ...sessionRoutes(manager)],
  config.secret,
);

const janitor = setInterval(() => {
  manager.sweep().catch((error: unknown) => log.warn('janitor.failed', { name: errorName(error) }));
}, JANITOR_MS);

let stopping = false;
const stop = async (): Promise<void> => {
  if (stopping) return;
  stopping = true;
  clearInterval(janitor);
  server.close();
  await manager.shutdown();
  process.exit(0);
};
for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.on(signal, () => {
    stop().catch(() => process.exit(1));
  });
}

server.listen(config.port, () => log.info('started', { port: config.port, max_sessions: config.maxSessions }));
