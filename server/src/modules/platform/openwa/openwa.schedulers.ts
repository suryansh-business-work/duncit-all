import { logs } from '@observability/log';
import { startClusterJob } from '@utils/clusterJob';
import { pruneAudit } from './openwa.audit';
import { pruneEvents } from './openwa.events';
import { getOpenWaSettings } from './openwa.settings';
import { ensureWebhooks, webhookTarget } from './openwa.webhooks';

/**
 * On the scheduler leader only: keep Duncit's webhook registered on every linked account (a newly
 * linked account gets it within ten minutes), and drop events and audit rows past their retention.
 */

const WEBHOOK_TICK_MS = 10 * 60_000;
const PRUNE_TICK_MS = 24 * 60 * 60_000;

export async function runWebhookTick(): Promise<void> {
  if (!webhookTarget()) return;
  const failed = (await ensureWebhooks()).filter((state) => state.status === 'FAILED');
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
