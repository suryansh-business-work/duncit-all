import { logs } from '@observability/log';
import { startClusterJob } from '@utils/clusterJob';
import { pruneAudit } from './openwa.audit';
import { pruneEvents } from './openwa.events';
import { getOpenWaSettings } from './openwa.settings';
import { ensureWebhooks, webhookTarget, type WebhookState } from './openwa.webhooks';

/**
 * On the scheduler leader only: keep Duncit's webhook registered on every linked account (a newly
 * linked account gets it within ten minutes), and drop events and audit rows past their retention.
 */

const WEBHOOK_TICK_MS = 10 * 60_000;
const PRUNE_TICK_MS = 24 * 60 * 60_000;

/**
 * The waits before each retry of the accounts a tick could not register. A gateway restart or a network
 * blip then heals within the tick instead of ten minutes later; what still fails after the last retry is
 * logged and tried again on the next tick.
 */
export const webhookRetry: { delaysMs: readonly number[] } = { delaysMs: [15_000, 60_000] };

const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const failedOnly = (states: WebhookState[]) => states.filter((state) => state.status === 'FAILED');

export async function runWebhookTick(): Promise<void> {
  if (!webhookTarget()) return;
  let failed = failedOnly(await ensureWebhooks());
  for (const delay of webhookRetry.delaysMs) {
    if (failed.length === 0) break;
    await pause(delay);
    failed = failedOnly(await ensureWebhooks(failed.map((state) => state.account_id)));
  }
  if (failed.length > 0) logs.server.warn('platform.openwa', 'webhooks', { failed: failed.map((s) => ({ account: s.account_id, message: s.message })) });
}

export async function runPruneTick(now = new Date()): Promise<{ events: number; audit: number }> {
  const settings = await getOpenWaSettings();
  const [events, audit] = await Promise.all([pruneEvents(settings.event_retention_days, now), pruneAudit(settings.audit_retention_days, now)]);
  return { events, audit };
}

export function startOpenWaSchedulers(): () => void {
  const stopWebhooks = startClusterJob({ component: 'platform.openwa', operation: 'webhooks', firstDelayMs: 90_000, intervalMs: WEBHOOK_TICK_MS, run: runWebhookTick });
  const stopPrune = startClusterJob({ component: 'platform.openwa', operation: 'prune', firstDelayMs: 15 * 60_000, intervalMs: PRUNE_TICK_MS, run: runPruneTick });
  return () => {
    stopWebhooks();
    stopPrune();
  };
}
