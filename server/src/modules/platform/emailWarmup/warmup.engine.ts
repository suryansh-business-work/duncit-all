import { logs } from '@observability/log';
import { startClusterJob } from '@utils/clusterJob';
import { DAY_MS } from './warmup.constants';
import { checkDomain } from './warmup.dns';
import { refreshHealth } from './warmup.health';
import { WarmupDomainCheckModel, WarmupMailboxModel, WarmupMessageModel, type IWarmupMailbox, type IWarmupSettings } from './warmup.model';
import { dailyQuota, dayNumber, isDue, startOfLocalDay, windowProgress } from './warmup.plan';
import { receiveFor } from './warmup.receive';
import { sendOne } from './warmup.send';
import { getSettings } from './warmup.settings';

/**
 * The warm-up engine, one run every few minutes on one server of the cluster:
 *  1. each switched-on mailbox sends at most one mail when its spread-out quota says one is due;
 *  2. each connected Gmail mailbox finds, files, rescues and answers the pool's mail sent to it;
 *  3. health and status are recomputed (and a mailbox whose sends keep failing is paused);
 *  4. each sending domain's DNS and blocklists are checked once a day.
 * One send per mailbox per run keeps the day's mail spread across the window.
 */

const TICK_MS = 5 * 60 * 1000;

const isLive = (m: IWarmupMailbox) => m.enabled && m.status !== 'ERROR';
const domainOf = (email: string) => email.slice(email.indexOf('@') + 1);
const reasonOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** New warm-up mail each mailbox has already sent (or tried to) today. */
async function sentTodayBySender(since: Date): Promise<Map<string, number>> {
  const rows = await WarmupMessageModel.aggregate<{ _id: unknown; n: number }>([
    { $match: { kind: 'SEND', sent_at: { $gte: since } } },
    { $group: { _id: '$from_mailbox', n: { $sum: 1 } } },
  ]);
  return new Map(rows.map((r) => [String(r._id), r.n]));
}

async function sendDue(live: IWarmupMailbox[], settings: IWarmupSettings, now: Date): Promise<number> {
  const progress = windowProgress(now, settings);
  if (progress === null) return 0;
  const receivers = live.filter((m) => m.kind === 'GMAIL');
  const sent = await sentTodayBySender(startOfLocalDay(now, settings.timezone));
  let count = 0;
  for (const sender of live) {
    const others = receivers.filter((r) => String(r._id) !== String(sender._id));
    if (others.length === 0) continue;
    const quota = dailyQuota(dayNumber(sender.started_at, now), settings, sender.max_per_day, sender.status === 'NEEDS_RECOVERY');
    if (!isDue(quota, sent.get(String(sender._id)) ?? 0, progress)) continue;
    await sendOne(sender, others, settings, now);
    count += 1;
  }
  return count;
}

async function receiveAll(live: IWarmupMailbox[], all: IWarmupMailbox[], settings: IWarmupSettings, now: Date): Promise<void> {
  const byId = new Map(all.map((m) => [String(m._id), m]));
  for (const mailbox of live.filter((m) => m.kind === 'GMAIL')) {
    try {
      await receiveFor(mailbox, settings, byId, now);
    } catch (error) {
      logs.server.warn('email-warmup', 'mailbox-receive-failed', { mailbox: mailbox.email, reason: reasonOf(error) });
    }
  }
}

/** Check each sending domain whose last check is a day old or missing. */
async function checkStaleDomains(live: IWarmupMailbox[], now: Date): Promise<void> {
  const domains = [...new Set(live.map((m) => domainOf(m.email)))];
  const fresh = await WarmupDomainCheckModel.find({ domain: { $in: domains }, checked_at: { $gt: new Date(now.getTime() - DAY_MS) } })
    .select('domain')
    .lean<{ domain: string }[]>();
  const skip = new Set(fresh.map((d) => d.domain));
  for (const domain of domains.filter((d) => !skip.has(d))) {
    try {
      await checkDomain(domain, now);
    } catch (error) {
      logs.server.warn('email-warmup', 'domain-check-failed', { domain, reason: reasonOf(error) });
    }
  }
}

let running = false;

/** One run of the engine. A second call while one is running on this server does nothing (a manual run beside the job). */
export async function runWarmupTick(now = new Date()): Promise<{ sent: number }> {
  if (running) return { sent: 0 };
  running = true;
  try {
    const all = await WarmupMailboxModel.find().lean<IWarmupMailbox[]>();
    if (all.length === 0) return { sent: 0 };
    const settings = await getSettings();
    const live = all.filter(isLive);
    const sent = await sendDue(live, settings, now);
    await receiveAll(live, all, settings, now);
    await refreshHealth(all, settings, now);
    await checkStaleDomains(live, now);
    return { sent };
  } finally {
    running = false;
  }
}

export function startEmailWarmupScheduler(): () => void {
  return startClusterJob({
    component: 'email-warmup',
    operation: 'tick',
    firstDelayMs: 60_000,
    intervalMs: TICK_MS,
    run: () => runWarmupTick(),
  });
}
