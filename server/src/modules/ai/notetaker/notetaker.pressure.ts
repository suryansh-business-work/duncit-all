/**
 * Backpressure: no new meeting is joined while the shared host or the worker is
 * short of CPU, memory or disk, or the worker is full. A meeting already being
 * recorded is never cut; it is only new joins that wait (and say why).
 */
import { buildDisk, buildMemory, cpuUsagePercent } from '@modules/platform/tech/tech.service';
import type { NotetakerSettingsValues } from './notetakerSettings.model';
import type { WorkerLoad } from './notetaker.worker.client';

export interface HostReading {
  cpu_percent: number;
  memory_percent: number;
  disk_free_gb: number;
}

const GB = 1024 ** 3;

export async function readHost(): Promise<HostReading> {
  const [cpu, disk] = await Promise.all([cpuUsagePercent(), buildDisk()]);
  return { cpu_percent: cpu, memory_percent: buildMemory().usagePercent, disk_free_gb: Math.round((disk.freeBytes / GB) * 10) / 10 };
}

type Limits = Pick<NotetakerSettingsValues, 'pause_cpu_percent' | 'pause_memory_percent' | 'min_free_disk_gb' | 'max_concurrent'>;

/** Why a new join must wait right now, or '' when it may go. */
export function pauseReason(host: HostReading, worker: WorkerLoad | null, limits: Limits): string {
  if (host.cpu_percent >= limits.pause_cpu_percent) return `The server CPU is at ${host.cpu_percent}% (limit ${limits.pause_cpu_percent}%).`;
  if (host.memory_percent >= limits.pause_memory_percent) return `The server memory is at ${host.memory_percent}% (limit ${limits.pause_memory_percent}%).`;
  if (host.disk_free_gb < limits.min_free_disk_gb) return `Only ${host.disk_free_gb} GB of disk is free (at least ${limits.min_free_disk_gb} GB needed).`;
  if (!worker) return 'The meeting worker is not reachable.';
  if (worker.active >= Math.min(worker.max, limits.max_concurrent)) return `The worker is busy with ${worker.active} meeting(s).`;
  if (worker.memory_percent !== null && worker.memory_percent >= limits.pause_memory_percent) return `The worker memory is at ${worker.memory_percent}%.`;
  return '';
}
