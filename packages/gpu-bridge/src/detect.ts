import { t } from './copy.js';
import { requestJson } from './http.js';
import { isLoopback, record, text } from './util.js';

/** Finding ComfyUI on this computer: the address it was given, else the ports its builds use. */

const PROBE_MS = 2000;
/** ComfyUI's own default, then the range the older desktop app picked from. */
export const DEFAULT_PORTS: readonly number[] = [8188, 8000, 8001, 8002, 8003, 8004, 8005, 8006, 8007, 8008, 8009];

/** A ComfyUI address, refused unless it is this computer: a workflow is never sent to another machine. */
export function comfyUrl(value: string): string {
  let url: URL;
  try {
    url = new URL(value.includes('://') ? value : `http://${value}`);
  } catch {
    throw new Error(t('gpuBridge.error.comfyAddress', { value }));
  }
  if (url.protocol !== 'http:' || !isLoopback(url)) throw new Error(t('gpuBridge.error.comfyLocal'));
  return url.origin;
}

async function answers(url: string): Promise<boolean> {
  try {
    const stats = record(await requestJson(`${url}/system_stats`, { timeoutMs: PROBE_MS }));
    return text(record(stats.system).comfyui_version) !== '';
  } catch {
    return false;
  }
}

/** The first of these addresses where ComfyUI answers, the last one that did tried first; null when none does. */
export async function detectComfy(addresses: readonly string[], lastGood = ''): Promise<string | null> {
  if (lastGood && addresses.includes(lastGood) && (await answers(lastGood))) return lastGood;
  const found = await Promise.all(addresses.map(answers));
  return addresses[found.indexOf(true)] ?? null;
}

/** Where to look: only the given address when there is one. */
export const candidates = (given: string | undefined, ports: readonly number[] = DEFAULT_PORTS): string[] =>
  given ? [comfyUrl(given)] : ports.map((port) => `http://127.0.0.1:${port}`);
