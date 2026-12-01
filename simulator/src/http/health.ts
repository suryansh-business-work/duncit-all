import { statfs } from 'node:fs/promises';
import os from 'node:os';
import type { WorkerConfig } from '../config.ts';
import type { Route } from './app.ts';

/** What this container is using, for the Overview dashboard. */
export interface WorkerLoad {
  role: WorkerConfig['role'];
  version: string;
  uptime_s: number;
  cpu_percent: number;
  memory_mb: number;
  memory_limit_mb: number;
  disk_free_mb: number;
  active: number;
  capacity: number;
}

const MB = 1024 * 1024;

/** CPU since the last reading, as a share of one core. */
export function cpuMeter(): () => number {
  let last = process.cpuUsage();
  let at = process.hrtime.bigint();
  return () => {
    const now = process.hrtime.bigint();
    const used = process.cpuUsage(last);
    const elapsed = Number(now - at) / 1000;
    last = process.cpuUsage();
    at = now;
    return elapsed > 0 ? Math.round(((used.user + used.system) / elapsed) * 100) : 0;
  };
}

export function healthRoutes(config: Pick<WorkerConfig, 'role' | 'workDir' | 'maxSessions'>, version: string, active: () => number): Route[] {
  const cpu = cpuMeter();
  const load = async (): Promise<WorkerLoad> => {
    const disk = await statfs(config.workDir).catch(() => null);
    return {
      role: config.role,
      version,
      uptime_s: Math.round(process.uptime()),
      cpu_percent: cpu(),
      memory_mb: Math.round(process.memoryUsage().rss / MB),
      memory_limit_mb: Math.round((process.constrainedMemory() || os.totalmem()) / MB),
      disk_free_mb: disk ? Math.round((disk.bavail * disk.bsize) / MB) : 0,
      active: active(),
      capacity: config.role === 'render' ? 1 : config.maxSessions,
    };
  };
  return [
    { method: 'GET', path: '/health', open: true, handler: () => ({ ok: true }) },
    { method: 'GET', path: '/load', handler: load },
  ];
}
