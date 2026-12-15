import WebSocket from 'ws';
import { getWebhookBaseUrl } from '../webhookBase';
import { streamUrl } from '../vobiz/vobiz.config';
import { purposeDef } from './purposes';
import { hookView, HOOKS } from './telephonyApps.rows';
import { findApp } from './telephonyApps.service';

/**
 * "Test" on an application: is each of its URLs reachable, and does it refuse
 * an unsigned caller? The probe sends no Vobiz signature and no real call id,
 * so a signed Duncit route turns it away (403) before any call logic runs:
 * nothing is dialled, logged or routed. An AI application also opens its
 * audio stream WebSocket without a token, which the server answers with 401.
 */

const TIMEOUT_MS = 8_000;

export interface ProbeCheck {
  name: string;
  url: string;
  ok: boolean;
  status: number | null;
  message: string;
}

export async function probeHttp(name: string, url: string, method: 'POST' | 'GET', signed: boolean): Promise<ProbeCheck> {
  if (!url) return { name, url, ok: false, status: null, message: 'No URL to test' };
  try {
    const res = await fetch(url, {
      method,
      headers: method === 'POST' ? { 'Content-Type': 'application/x-www-form-urlencoded' } : undefined,
      body: method === 'POST' ? 'CallUUID=duncit-webhook-test' : undefined,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (signed && res.status === 403) return { name, url, ok: true, status: 403, message: 'Reachable, and it refuses calls without a Vobiz signature' };
    const ok = res.status < 400;
    return { name, url, ok, status: res.status, message: ok ? 'Reachable' : `Answered HTTP ${res.status}` };
  } catch (error) {
    return { name, url, ok: false, status: null, message: `Not reachable: ${String(error)}` };
  }
}

export function probeWebSocket(url: string): Promise<ProbeCheck> {
  const name = 'stream';
  return new Promise((resolve) => {
    const ws = new WebSocket(url, { handshakeTimeout: TIMEOUT_MS });
    const done = (check: Omit<ProbeCheck, 'name' | 'url'>) => {
      ws.removeAllListeners();
      ws.on('error', () => undefined);
      ws.terminate();
      resolve({ name, url, ...check });
    };
    ws.on('unexpected-response', (_req, res) => {
      const status = Number(res.statusCode);
      done({ ok: status === 401, status, message: status === 401 ? 'Reachable, and it refuses a stream without a call token' : `Answered HTTP ${status}` });
    });
    ws.on('open', () => done({ ok: true, status: 101, message: 'Reachable (opened)' }));
    ws.on('error', (error) => done({ ok: false, status: null, message: `Not reachable: ${error.message}` }));
  });
}

export async function testTelephonyApp(id: string): Promise<{ ok: boolean; checks: ProbeCheck[] }> {
  const app = await findApp(id);
  const baseUrl = await getWebhookBaseUrl();
  const def = purposeDef(app.purpose);
  const checks = await Promise.all(
    HOOKS.map((hook) => {
      const view = hookView(app, hook, baseUrl);
      // Only this server's own inbound routes check a signature; an Override can point anywhere.
      return probeHttp(hook, view.url, view.method, !view.override_url && view.path !== null);
    })
  );
  if (def.streams) checks.push(await probeWebSocket(streamUrl(baseUrl)));
  return { ok: checks.every((check) => check.ok), checks };
}
