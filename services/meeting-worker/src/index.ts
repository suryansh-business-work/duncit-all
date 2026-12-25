import { mkdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { captureWith } from './audio/capture.ts';
import { levelMeter } from './audio/level.ts';
import { pulseSinks } from './audio/pulse.ts';
import { readConfig } from './config.ts';
import { createApp } from './http/app.ts';
import { DEFAULT_SOURCES, healthRoutes } from './http/health.ts';
import { loginRoutes } from './http/loginRoutes.ts';
import { sessionRoutes } from './http/sessionRoutes.ts';
import { errorName, log } from './log.ts';
import { LoginMonitor } from './login.ts';
import { launchChromium, probeLogin } from './meet/chromium.ts';
import { clearProfileLocks } from './meet/profile.ts';
import { SessionManager } from './sessions/manager.ts';
import { TIMING } from './sessions/timing.ts';
import { pause } from './util/time.ts';

const JANITOR_MS = 5 * 60_000;
const HOUR_MS = 60 * 60_000;
const LOGIN_CHECK_MS = 6 * HOUR_MS;

const config = readConfig(process.env);

// Nothing recorded outlives the process that recorded it: a restart starts clean.
const sessionsDir = path.join(config.workDir, 'sessions');
await rm(sessionsDir, { recursive: true, force: true });
await mkdir(sessionsDir, { recursive: true });
// No browser is running yet, so a lock in the profile is a previous container's.
await clearProfileLocks(config.profileDir);

const browser = { executablePath: config.chromium, profileDir: config.profileDir, sandbox: config.chromiumSandbox, env: process.env };
const monitor = new LoginMonitor({ probe: () => probeLogin(browser), busy: () => manager.active > 0, now: Date.now });

const manager = new SessionManager({
  maxSessions: config.maxSessions,
  workDir: config.workDir,
  minFreeMb: config.minFreeMb,
  ttlMs: config.sessionTtlHours * HOUR_MS,
  deps: {
    // A sign-in check may hold the profile for a moment: one profile, one browser.
    launch: async (sink) => {
      await monitor.idle();
      return launchChromium(browser, sink);
    },
    sinks: pulseSinks(config.pactl),
    capture: captureWith(config.ffmpeg),
    listen: levelMeter,
    report: (code) => monitor.report(code),
    now: Date.now,
    sleep: pause,
    timing: TIMING,
  },
});

const server = createApp(
  [
    ...healthRoutes({ ...DEFAULT_SOURCES, workDir: config.workDir }, () => ({ active: manager.active, max: manager.max })),
    ...loginRoutes(monitor),
    ...sessionRoutes(manager),
  ],
  config.secret,
);

const janitor = setInterval(() => {
  manager.sweep().catch((error: unknown) => log.warn('janitor.failed', { name: errorName(error) }));
}, JANITOR_MS);

const checkLogin = (): void => {
  monitor.check().catch((error: unknown) => log.warn('login.check_failed', { name: errorName(error) }));
};
const loginTimer = setInterval(checkLogin, LOGIN_CHECK_MS);

let stopping = false;
const stop = async (): Promise<void> => {
  if (stopping) return;
  stopping = true;
  clearInterval(janitor);
  clearInterval(loginTimer);
  server.close();
  await manager.shutdown();
  process.exit(0);
};
for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.on(signal, () => {
    stop().catch(() => process.exit(1));
  });
}

server.listen(config.port, () => {
  log.info('started', { port: config.port, max_sessions: config.maxSessions });
  checkLogin();
});
