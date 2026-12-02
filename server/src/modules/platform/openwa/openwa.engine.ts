import { logs } from '@observability/log';
import type { WaClient } from '@modules/crm/whatsapp/whatsapp.client';

/**
 * Which WhatsApp engine the gateway runs (whatsapp-web.js or Baileys). It decides which capabilities
 * answer at all, so a call the engine cannot do is answered UNSUPPORTED without bothering WhatsApp.
 * Asked at most once a minute; when the gateway does not say, nothing is refused on its account.
 */

const TTL_MS = 60_000;
let cached: { engine: string | null; at: number } | null = null;

export async function currentEngine(client: WaClient, now = Date.now()): Promise<string | null> {
  if (cached && now - cached.at < TTL_MS) return cached.engine;
  let engine: string | null = null;
  try {
    const answer = await client.call({ method: 'GET', path: '/infra/engines/current' });
    const type = (answer.data as { engineType?: unknown } | null)?.engineType;
    engine = answer.status === 200 && typeof type === 'string' ? type : null;
  } catch (error) {
    logs.server.warn('platform.openwa', 'currentEngine', { error });
  }
  cached = { engine, at: now };
  return engine;
}

/** Forget the cached answer (tests, and after an engine switch). */
export function forgetEngine(): void {
  cached = null;
}
