import { logs } from '@observability/log';
import { AisensyWebhookLogModel } from '@modules/platform/aisensy/aisensy.logs.model';
import { isProjectApiConfigured } from '@modules/platform/aisensy/aisensy.project';
import { getRuntimeEnvValue } from '@config/runtimeEnv';
import { WaMessageLogModel } from '../waMessageLog.model';
import { dueFilter } from './delivery.reconcile';

/**
 * Whether delivery tracking is working, as checks a person can act on: is the
 * webhook secret set, is AiSensy posting, are its posts being applied, is the
 * reconciler able to ask. Each check is OK, WARN or FAIL with the figure behind
 * it — nothing here guesses that a message arrived.
 *
 * `watchHealth` runs on the campaign tick and writes one structured error log
 * when a check turns FAIL (and one info log when it recovers); the log
 * pipeline's alerting is what reaches a person.
 */

export type CheckLevel = 'OK' | 'WARN' | 'FAIL';

export interface HealthCheck {
  key: string;
  level: CheckLevel;
  /** The figure the level was decided on, e.g. a count or a time. */
  value: string;
}

const HOUR_MS = 3_600_000;
/** No receipt for this long while messages went out reads as a silent webhook. */
const SILENT_AFTER_MS = 6 * HOUR_MS;
const FAILED_WARN = 1;
const FAILED_FAIL = 10;

const iso = (value: Date | null | undefined) => (value instanceof Date ? value.toISOString() : '');

async function lastAt(filter: Record<string, unknown>): Promise<Date | null> {
  const row = await AisensyWebhookLogModel.findOne(filter).sort({ at: -1 }).select('at').lean();
  return row?.at ?? null;
}

/** How bad the failed receipts of the last 24 hours are. */
function failureLevel(failed: number): CheckLevel {
  if (failed >= FAILED_FAIL) return 'FAIL';
  return failed >= FAILED_WARN ? 'WARN' : 'OK';
}

/** The worst level any check reached. */
function worstLevel(levels: readonly CheckLevel[]): CheckLevel {
  const seen = new Set(levels);
  if (seen.has('FAIL')) return 'FAIL';
  return seen.has('WARN') ? 'WARN' : 'OK';
}

export async function webhookHealth(now = new Date()) {
  const since = new Date(now.getTime() - 24 * HOUR_MS);
  const [secret, projectApi, lastEvent, lastReceipt, byStatus, rejected, pending, sentRecently, lastCheck] = await Promise.all([
    getRuntimeEnvValue('AISENSY_WEBHOOK_SECRET'),
    isProjectApiConfigured(),
    lastAt({}),
    lastAt({ result: 'ACCEPTED', receipt_status: { $gt: '' } }),
    AisensyWebhookLogModel.aggregate<{ _id: string; count: number }>([
      { $match: { at: { $gte: since }, result: 'ACCEPTED' } },
      {
        $group: {
          _id: { $ifNull: ['$processing_status', ''] },
          count: { $sum: 1 },
        },
      },
    ]),
    AisensyWebhookLogModel.countDocuments({
      at: { $gte: since },
      result: 'REJECTED',
    }),
    WaMessageLogModel.countDocuments(dueFilter(now)),
    WaMessageLogModel.countDocuments({
      status: 'SENT',
      created_at: { $gte: new Date(now.getTime() - SILENT_AFTER_MS) },
    }),
    WaMessageLogModel.findOne({ last_checked_at: { $ne: null } })
      .sort({ last_checked_at: -1 })
      .select('last_checked_at check_error')
      .lean(),
  ]);
  const counts = Object.fromEntries(byStatus.map((row) => [row._id || 'UNTRACKED', row.count])) as Record<string, number>;
  const failed = counts.FAILED ?? 0;
  const silent = sentRecently > 0 && (!lastReceipt || now.getTime() - lastReceipt.getTime() > SILENT_AFTER_MS);
  const checks: HealthCheck[] = [
    {
      key: 'SECRET_CONFIGURED',
      level: secret ? 'OK' : 'FAIL',
      value: secret ? 'yes' : 'no',
    },
    {
      key: 'PROJECT_API_CONFIGURED',
      level: projectApi ? 'OK' : 'WARN',
      value: projectApi ? 'yes' : 'no',
    },
    {
      key: 'RECEIPTS_ARRIVING',
      level: silent ? 'WARN' : 'OK',
      value: iso(lastReceipt),
    },
    {
      key: 'PROCESSING_FAILURES',
      level: failureLevel(failed),
      value: String(failed),
    },
    {
      key: 'REJECTED_POSTS',
      level: rejected > 0 ? 'WARN' : 'OK',
      value: String(rejected),
    },
    {
      key: 'RECONCILER',
      level: lastCheck?.check_error ? 'WARN' : 'OK',
      value: lastCheck?.check_error ?? '',
    },
  ];
  return {
    status: worstLevel(checks.map((check) => check.level)),
    checked_at: now.toISOString(),
    last_event_at: iso(lastEvent),
    last_receipt_at: iso(lastReceipt),
    received_24h: Object.values(counts).reduce((sum, count) => sum + count, 0),
    processed_24h: counts.PROCESSED ?? 0,
    duplicate_24h: counts.DUPLICATE ?? 0,
    unmatched_24h: counts.UNMATCHED ?? 0,
    failed_24h: failed,
    rejected_24h: rejected,
    pending_reconcile: pending,
    last_reconcile_at: iso(lastCheck?.last_checked_at),
    project_api_configured: projectApi,
    secret_configured: Boolean(secret),
    checks,
  };
}

let failing = new Set<string>();

/** Log a check the moment it turns FAIL, and again when it recovers. Never throws. */
export async function watchHealth(now = new Date()): Promise<number> {
  try {
    const health = await webhookHealth(now);
    const nowFailing = new Set(health.checks.filter((check) => check.level === 'FAIL').map((check) => check.key));
    for (const check of health.checks) {
      if (nowFailing.has(check.key) && !failing.has(check.key))
        logs.server.error('whatsapp', 'deliveryHealthFail', {
          check: check.key,
          value: check.value,
        });
      if (!nowFailing.has(check.key) && failing.has(check.key))
        logs.server.info('whatsapp', 'deliveryHealthRecovered', {
          check: check.key,
        });
    }
    failing = nowFailing;
    return nowFailing.size;
  } catch (error) {
    logs.server.warn('whatsapp', 'deliveryHealth', { error });
    return -1;
  }
}

/** For tests: forget which checks were failing. */
export function resetHealthWatch(): void {
  failing = new Set();
}
