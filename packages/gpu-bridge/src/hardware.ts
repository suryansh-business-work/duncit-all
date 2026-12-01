import { execFile } from 'node:child_process';
import os from 'node:os';
import { Comfy } from './comfy.js';
import { t } from './copy.js';
import { detectComfy } from './detect.js';
import { list, messageOf, record, text, toMb, type Json, type Log } from './util.js';

/** What this computer is and what its ComfyUI can do, as the server reads it. */

export interface Hardware {
  gpu_name: string;
  gpu_kind: string;
  vram_total_mb: number;
  vram_free_mb: number;
  driver: string;
  cpu_name: string;
  cpu_cores: number;
  ram_total_mb: number;
  ram_free_mb: number;
  os: string;
}

export interface ComfyReport {
  state: 'CONNECTED' | 'NOT_DETECTED';
  url: string;
  version?: string;
  queue_running?: number;
  queue_pending?: number;
  models?: string[];
  nodes?: string[];
}

export interface Report {
  hardware: Hardware;
  comfy: ComfyReport;
}

interface Gpu {
  name: string;
  total: number;
  free: number;
  driver: string;
}

/** nvidia-smi's answer, or '' when it is not there. Run as a program with arguments, never through a shell. */
export type NvidiaSmi = () => Promise<string>;

const QUERY = ['--query-gpu=name,memory.total,memory.free,driver_version', '--format=csv,noheader,nounits'];
const SMI_MS = 5000;

const nvidiaSmi: NvidiaSmi = () =>
  new Promise((resolve) => {
    execFile('nvidia-smi', QUERY, { timeout: SMI_MS, windowsHide: true }, (error, stdout) => resolve(error ? '' : stdout));
  });

/** The cards nvidia-smi lists, the largest first. */
export function parseGpus(csv: string): Gpu[] {
  const gpus = csv
    .split('\n')
    .map((row) => row.split(',').map((cell) => cell.trim()))
    .filter((cells) => cells.length >= 4)
    .map(([name = '', total = '', free = '', driver = '']) => ({ name, total: Number(total) || 0, free: Number(free) || 0, driver }));
  return gpus.sort((a, b) => b.total - a.total);
}

/** "cuda:0 NVIDIA GeForce RTX 5060 Ti : cudaMallocAsync" is the card's name with ComfyUI's notes around it. */
export const cleanDeviceName = (name: string): string =>
  (name.split(' : ')[0] ?? '').replace(/^\w+:\d+\s+/, '').trim();

/** The card ComfyUI renders on, its name and driver taken from nvidia-smi when that lists it too. */
function gpuOf(stats: Json | null, gpus: readonly Gpu[]) {
  const device = record(list(stats?.devices)[0]);
  const named = cleanDeviceName(text(device.name));
  // Only when ComfyUI names no card is the largest one taken to be it.
  const listed = named ? gpus.find((gpu) => named.includes(gpu.name)) : gpus[0];
  return {
    gpu_name: listed?.name || named,
    gpu_kind: text(device.type),
    vram_total_mb: toMb(device.vram_total) || (listed?.total ?? 0),
    vram_free_mb: toMb(device.vram_free) || (listed?.free ?? 0),
    driver: listed?.driver ?? '',
  };
}

export function hardwareOf(stats: Json | null, gpus: readonly Gpu[]): Hardware {
  const cpus = os.cpus();
  return {
    ...gpuOf(stats, gpus),
    cpu_name: cpus[0]?.model.trim() ?? '',
    cpu_cores: cpus.length,
    ram_total_mb: toMb(os.totalmem()),
    ram_free_mb: toMb(os.freemem()),
    os: `${os.version()} (${os.release()})`,
  };
}

/** How long a list of models and nodes is believed; they change when somebody installs one. */
const LISTS_MS = 30_000;

export interface ProbeOptions {
  addresses: readonly string[];
  log: Log;
  smi?: NvidiaSmi;
  now?: () => number;
}

/** Measures this computer for each report, remembering where ComfyUI was and what it had. */
export class Probe {
  private url = '';
  private lists: { models: string[]; nodes: string[]; version: string; at: number } | null = null;

  constructor(private readonly options: ProbeOptions) {}

  /** ComfyUI, when it is running; null when it is not. */
  async comfy(): Promise<Comfy | null> {
    const url = await detectComfy(this.options.addresses, this.url);
    this.url = url ?? this.url;
    return url ? new Comfy(url) : null;
  }

  private async listsOf(comfy: Comfy, version: string): Promise<{ models: string[]; nodes: string[] }> {
    const now = (this.options.now ?? Date.now)();
    if (this.lists?.version === version && now - this.lists.at < LISTS_MS) return this.lists;
    const [models, nodes] = await Promise.all([comfy.models(), comfy.nodes()]);
    this.lists = { models, nodes, version, at: now };
    return this.lists;
  }

  private async comfyReport(comfy: Comfy, stats: Json): Promise<ComfyReport> {
    const version = text(record(stats.system).comfyui_version);
    const [queue, lists] = await Promise.all([comfy.queueCounts(), this.listsOf(comfy, version)]);
    return {
      state: 'CONNECTED',
      url: comfy.url,
      version,
      queue_running: queue.running,
      queue_pending: queue.pending,
      models: lists.models,
      nodes: lists.nodes,
    };
  }

  async measure(): Promise<Report> {
    const gpus = parseGpus(await (this.options.smi ?? nvidiaSmi)());
    const comfy = await this.comfy();
    const missing: ComfyReport = { state: 'NOT_DETECTED', url: this.options.addresses[0] ?? '' };
    if (!comfy) return { hardware: hardwareOf(null, gpus), comfy: missing };
    try {
      const stats = await comfy.stats();
      return { hardware: hardwareOf(stats, gpus), comfy: await this.comfyReport(comfy, stats) };
    } catch (error) {
      this.options.log(t('gpuBridge.log.comfyQuiet', { reason: messageOf(error) }));
      return { hardware: hardwareOf(null, gpus), comfy: missing };
    }
  }
}
