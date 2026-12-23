import { DAY_MS, HEALTH_WINDOW_DAYS, MIN_SAMPLE, type MailboxStatus, type Placement } from './warmup.constants';
import { WarmupMailboxModel, WarmupMessageModel, type IWarmupMailbox, type IWarmupSettings } from './warmup.model';
import { dayNumber, failureRate, healthScore, statusFor } from './warmup.plan';

/**
 * Health of each sending mailbox, the way the warm-up vendors score it: of
 * the warm-up mail it sent in the last 7 days that the pool has looked for,
 * the share that did not land in Spam and was not lost. Promotions and the
 * other tabs count as delivered (they are not Spam), and are shown apart on
 * the dashboard.
 *
 * A mailbox whose sends keep failing is paused on its own, the safeguard every
 * vendor has: sending more through a broken or blocked account only hurts it.
 */

export type PlacementCounts = Record<Placement, number>;

const emptyCounts = (): PlacementCounts => ({ PENDING: 0, INBOX: 0, SPAM: 0, PROMOTIONS: 0, OTHER_TAB: 0, NOT_FOUND: 0 });

/** Placement counts of sent warm-up mail since `since`, per sending mailbox id. */
export async function placementCountsBySender(since: Date): Promise<Map<string, PlacementCounts>> {
  const rows = await WarmupMessageModel.aggregate<{ _id: { from: unknown; placement: Placement }; n: number }>([
    { $match: { status: 'SENT', sent_at: { $gte: since } } },
    { $group: { _id: { from: '$from_mailbox', placement: '$placement' }, n: { $sum: 1 } } },
  ]);
  const out = new Map<string, PlacementCounts>();
  for (const row of rows) {
    const key = String(row._id.from);
    const counts = out.get(key) ?? emptyCounts();
    counts[row._id.placement] += row.n;
    out.set(key, counts);
  }
  return out;
}

/** Delivered (not Spam, not lost) out of everything the pool has looked for. */
export function healthOf(counts: PlacementCounts): number | null {
  const checked = counts.INBOX + counts.PROMOTIONS + counts.OTHER_TAB + counts.SPAM + counts.NOT_FOUND;
  return healthScore(checked - counts.SPAM - counts.NOT_FOUND, checked);
}

/** Send attempts and failures in the last day, per sending mailbox id. */
async function failuresBySender(since: Date): Promise<Map<string, { attempts: number; failed: number }>> {
  const rows = await WarmupMessageModel.aggregate<{ _id: unknown; attempts: number; failed: number }>([
    { $match: { status: { $in: ['SENT', 'FAILED'] }, sent_at: { $gte: since } } },
    { $group: { _id: '$from_mailbox', attempts: { $sum: 1 }, failed: { $sum: { $cond: [{ $eq: ['$status', 'FAILED'] }, 1, 0] } } } },
  ]);
  return new Map(rows.map((r) => [String(r._id), { attempts: r.attempts, failed: r.failed }]));
}

export interface HealthUpdate {
  health: number | null;
  status: MailboxStatus;
  /** Set when this run paused the mailbox. */
  pausedReason: string;
}

/** What one mailbox's health, status and pause should now be. ERROR stays until it is reconnected. */
export function nextHealth(
  mailbox: IWarmupMailbox,
  counts: PlacementCounts | undefined,
  failures: { attempts: number; failed: number } | undefined,
  settings: IWarmupSettings,
  now: Date
): HealthUpdate {
  const health = healthOf(counts ?? emptyCounts());
  if (mailbox.status === 'ERROR') return { health, status: 'ERROR', pausedReason: '' };
  if (!mailbox.enabled) return { health, status: 'PAUSED', pausedReason: '' };
  const rate = failureRate(failures?.failed ?? 0, failures?.attempts ?? 0);
  if ((failures?.attempts ?? 0) >= MIN_SAMPLE && rate > settings.pause_failure_rate) {
    return { health, status: 'PAUSED', pausedReason: `Paused automatically: ${rate}% of sends failed in the last 24 hours.` };
  }
  return { health, status: statusFor(health, dayNumber(mailbox.started_at, now)), pausedReason: '' };
}

/** Recompute and save health and status for every mailbox. */
export async function refreshHealth(mailboxes: readonly IWarmupMailbox[], settings: IWarmupSettings, now = new Date()): Promise<void> {
  const [counts, failures] = await Promise.all([
    placementCountsBySender(new Date(now.getTime() - HEALTH_WINDOW_DAYS * DAY_MS)),
    failuresBySender(new Date(now.getTime() - DAY_MS)),
  ]);
  const ops = mailboxes.map((mailbox) => {
    const next = nextHealth(mailbox, counts.get(String(mailbox._id)), failures.get(String(mailbox._id)), settings, now);
    const set: Record<string, unknown> = { health: next.health, status: next.status };
    if (next.pausedReason) Object.assign(set, { enabled: false, last_error: next.pausedReason, last_error_at: now });
    return { updateOne: { filter: { _id: mailbox._id }, update: { $set: set } } };
  });
  if (ops.length) await WarmupMailboxModel.bulkWrite(ops);
}
