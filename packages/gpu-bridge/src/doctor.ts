import { ALLOWED_NODES } from './allowlist.js';
import { Unpaired, type DuncitClient } from './client.js';
import { t } from './copy.js';
import type { Report } from './hardware.js';
import { messageOf } from './util.js';

/** Every thing the bridge needs, checked in the order a person would fix it, each with its fix. */

export interface Check {
  ok: boolean;
  name: string;
  detail: string;
}

/** The kinds of device ComfyUI renders video on here; the server's gate uses the same. */
const COMPATIBLE = new Set(['cuda', 'xpu']);
const MIN_VRAM_MB = 7600;
const MIN_RAM_MB = 8000;
const NODE_MAJOR = 22;

const check = (ok: boolean, name: string, detail: string): Check => ({ ok, name, detail });

function nodeCheck(version: string): Check {
  const ok = Number(version.split('.')[0]) >= NODE_MAJOR;
  return check(ok, 'Node.js', ok ? version : t('gpuBridge.doctor.node', { version, major: NODE_MAJOR }));
}

function comfyCheck({ comfy }: Report): Check {
  const found = comfy.state === 'CONNECTED';
  return check(found, 'ComfyUI', found ? t('gpuBridge.doctor.comfyAt', { version: comfy.version ?? '', url: comfy.url }) : t('gpuBridge.doctor.comfy', { url: comfy.url }));
}

function gpuCheck({ hardware, comfy }: Report): Check {
  if (comfy.state !== 'CONNECTED') return check(hardware.vram_total_mb >= MIN_VRAM_MB, t('gpuBridge.doctor.gpuName'), t('gpuBridge.doctor.gpuUnsure', { name: hardware.gpu_name || t('gpuBridge.doctor.noGpu') }));
  const ok = COMPATIBLE.has(hardware.gpu_kind) && hardware.vram_total_mb >= MIN_VRAM_MB;
  const what = t('gpuBridge.doctor.gpuSize', { name: hardware.gpu_name || hardware.gpu_kind, size: hardware.vram_total_mb });
  return check(ok, t('gpuBridge.doctor.gpuName'), ok ? what : t('gpuBridge.doctor.gpu', { what }));
}

function ramCheck({ hardware }: Report): Check {
  const ok = hardware.ram_free_mb >= MIN_RAM_MB;
  const what = t('gpuBridge.doctor.ramFree', { free: hardware.ram_free_mb, total: hardware.ram_total_mb });
  return check(ok, t('gpuBridge.doctor.ramName'), ok ? what : t('gpuBridge.doctor.ram', { what }));
}

function modelsCheck({ comfy }: Report): Check {
  const models = comfy.models ?? [];
  const nodes = new Set(comfy.nodes);
  const missing = ALLOWED_NODES.filter((name) => !nodes.has(name));
  const detail = missing.length > 0 ? t('gpuBridge.doctor.modelsNodes', { count: models.length, nodes: missing.join(', ') }) : t('gpuBridge.doctor.models', { count: models.length });
  return check(models.length > 0, t('gpuBridge.doctor.modelsName'), models.length > 0 ? detail : t('gpuBridge.doctor.noModels'));
}

async function serverCheck(client: DuncitClient | null, report: Report): Promise<Check> {
  if (!client) return check(false, 'Duncit', t('gpuBridge.doctor.notPaired'));
  try {
    const { reasons } = await client.sync(report, true);
    return check(reasons.length === 0, 'Duncit', reasons.length === 0 ? t('gpuBridge.doctor.ready') : t('gpuBridge.doctor.notReady', { reasons: reasons.join(', ') }));
  } catch (error) {
    if (error instanceof Unpaired) return check(false, 'Duncit', t('gpuBridge.doctor.removed'));
    return check(false, 'Duncit', t('gpuBridge.doctor.network', { reason: messageOf(error) }));
  }
}

export async function diagnose(report: Report, client: DuncitClient | null, nodeVersion = process.versions.node): Promise<Check[]> {
  const local = [nodeCheck(nodeVersion), comfyCheck(report), gpuCheck(report), ramCheck(report)];
  const models = report.comfy.state === 'CONNECTED' ? [modelsCheck(report)] : [];
  return [...local, ...models, await serverCheck(client, report)];
}

export const checkLine = (item: Check): string => `${item.ok ? 'OK  ' : 'FIX '} ${item.name}: ${item.detail}`;
