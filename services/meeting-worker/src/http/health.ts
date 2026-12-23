import { readFile, statfs } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { Route } from './app.ts';

/** What this container is using, so the API server can pick a worker with room. */
export interface WorkerLoad {
  active: number;
  max: number;
  cpu_percent: number | null;
  memory_percent: number | null;
  disk_free_gb: number | null;
}

export interface LoadSources {
  /** The container's cgroup v2 directory. */
  cgroupDir: string;
  workDir: string;
  read: (file: string) => Promise<string>;
  now: () => number;
  totalMemory: () => number;
  cores: () => number;
}

export const DEFAULT_SOURCES: Omit<LoadSources, 'workDir'> = {
  cgroupDir: '/sys/fs/cgroup',
  read: (file) => readFile(file, 'utf8'),
  now: () => performance.now(),
  totalMemory: () => os.totalmem(),
  cores: () => os.availableParallelism(),
};

const GB = 1024 ** 3;
const round1 = (value: number): number => Math.round(value * 10) / 10;

/** memory.current against memory.max ("max" means the machine's memory). */
async function memoryPercent(sources: LoadSources): Promise<number | null> {
  const [current, max] = await Promise.all([
    sources.read(path.join(sources.cgroupDir, 'memory.current')),
    sources.read(path.join(sources.cgroupDir, 'memory.max')),
  ]).catch(() => [null, null]);
  if (current === null || max === null) return null;
  const limit = max.trim() === 'max' ? sources.totalMemory() : Number(max);
  const used = Number(current);
  return limit > 0 && Number.isFinite(used) ? round1((used / limit) * 100) : null;
}

/** The cores this container may use: its cpu.max quota, else the machine's. */
async function coresOf(sources: LoadSources): Promise<number> {
  const raw = await sources.read(path.join(sources.cgroupDir, 'cpu.max')).catch(() => 'max');
  const [quota, period] = raw.trim().split(/\s+/).map(Number);
  return quota && period ? quota / period : sources.cores();
}

/** CPU used since the previous reading, as a share of what the container may use. Null on the first. */
export function cpuMeter(sources: LoadSources): () => Promise<number | null> {
  let last: { usage: number; at: number } | null = null;
  return async () => {
    const stat = await sources.read(path.join(sources.cgroupDir, 'cpu.stat')).catch(() => '');
    const usage = Number(/^usage_usec (\d+)$/m.exec(stat)?.[1] ?? Number.NaN);
    if (!Number.isFinite(usage)) return null;
    const at = sources.now();
    const previous = last;
    last = { usage, at };
    if (!previous || at <= previous.at) return null;
    const elapsedUsec = (at - previous.at) * 1000;
    return round1(((usage - previous.usage) / elapsedUsec / (await coresOf(sources))) * 100);
  };
}

async function diskFreeGb(dir: string): Promise<number | null> {
  const disk = await statfs(dir).catch(() => null);
  return disk ? Math.round(((disk.bavail * disk.bsize) / GB) * 100) / 100 : null;
}

export function healthRoutes(sources: LoadSources, capacity: () => { active: number; max: number }): Route[] {
  const cpu = cpuMeter(sources);
  const load = async (): Promise<WorkerLoad> => {
    const [cpuPercent, memory, disk] = await Promise.all([cpu(), memoryPercent(sources), diskFreeGb(sources.workDir)]);
    return { ...capacity(), cpu_percent: cpuPercent, memory_percent: memory, disk_free_gb: disk };
  };
  return [
    { method: 'GET', path: '/health', open: true, handler: () => ({ ok: true }) },
    { method: 'GET', path: '/load', handler: load },
  ];
}
