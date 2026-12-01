import { mkdir, readFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { launchBrowser } from './browser/launch.ts';
import { SessionManager } from './browser/manager.ts';
import { readConfig } from './config.ts';
import { createApp, type Route } from './http/app.ts';
import { browserRoutes } from './http/browserRoutes.ts';
import { healthRoutes } from './http/health.ts';
import { renderRoutes } from './http/renderRoutes.ts';
import { log } from './log.ts';
import { mediaTools } from './recording/ffmpeg.ts';
import { remotionRenderer } from './render/remotion.ts';
import { RenderManager } from './render/renderManager.ts';

const SWEEP_MS = 15_000;

const config = readConfig(process.env);
const { version } = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8')) as { version: string };

// Nothing in the work directory outlives the process that made it.
await rm(path.join(config.workDir, config.role), { recursive: true, force: true });
const workDir = path.join(config.workDir, config.role);
await mkdir(workDir, { recursive: true });

const tools = mediaTools(config);

interface Job {
  routes: Route[];
  active: () => number;
  sweep: () => Promise<void>;
  shutdown: () => Promise<void>;
}

function browserJob(): Job {
  const manager = new SessionManager({
    maxSessions: config.maxSessions,
    allowPrivateNetwork: config.allowPrivateNetwork,
    workDir,
    tools,
    launch: (spec, proxyUrl) => launchBrowser(spec, proxyUrl, config),
  });
  return { routes: browserRoutes(manager), active: () => manager.count, sweep: () => manager.sweep(), shutdown: () => manager.shutdown() };
}

function renderJob(): Job {
  const manager = new RenderManager(remotionRenderer(config), tools, workDir);
  return { routes: renderRoutes(manager), active: () => Number(manager.busy), sweep: () => manager.sweep(), shutdown: async () => undefined };
}

const job = config.role === 'render' ? renderJob() : browserJob();
const server = createApp([...healthRoutes({ ...config, workDir }, version, job.active), ...job.routes], config.secret);

const sweeper = setInterval(() => {
  job.sweep().catch((error: unknown) => log.warn('sweep.failed', { name: error instanceof Error ? error.name : 'unknown' }));
}, SWEEP_MS);

let stopping = false;
const stop = async (): Promise<void> => {
  if (stopping) return;
  stopping = true;
  clearInterval(sweeper);
  server.close();
  await job.shutdown();
  process.exit(0);
};
for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.on(signal, () => {
    stop().catch(() => process.exit(1));
  });
}

server.listen(config.port, () => log.info('started', { role: config.role, port: config.port, version }));
