/**
 * The retention limit on usage analytics (GDPR storage limitation).
 *
 * Clickstream events, their sessions and daily-active pings used to be kept forever. They are
 * now kept for 13 months — long enough to compare a month with the same month
 * last year, which is the longest comparison the dashboards draw — and swept
 * once a day, the same shape as the short-link click sweep.
 *
 * A sweep rather than a TTL index: `occurred_at` already carries a plain
 * index, and swapping it for a TTL one is an index rebuild over the whole
 * collection on every server that boots this code.
 *
 * The windows for events and sessions are Clickstream's Basic Events and
 * Session Metadata retention (Analytics › Clickstream & Behaviour › Data
 * Retention, 395 days by default). This sweep is the safety net that always
 * holds them, even while the clickstream's own cleanup jobs are switched off;
 * the shorter windows of the newer data types are those jobs' work.
 *
 * No-ops under NODE_ENV=test.
 */
import { logs } from '@observability/log';
import { startClusterJob } from '@utils/clusterJob';
import { ActiveUserPingModel } from './activeUser.model';
import { AppEventModel } from './appEvent.model';
import { AppSessionModel } from './appSession.model';
import { getConfigState } from './clickstream/config/clickstreamConfig.store';

export const ANALYTICS_RETENTION_DAYS = 395;

const DAY_MS = 24 * 60 * 60_000;
/** Let the server finish booting before the first sweep. */
const FIRST_DELAY_MS = 15 * 60_000;

const ymd = (d: Date) => d.toISOString().slice(0, 10);

export async function purgeExpiredAnalytics(now: Date = new Date()): Promise<number> {
  const { retention } = await getConfigState();
  // The longest window any kind of event is kept: this sweep never deletes an event earlier than its own policy says.
  const eventDays = Math.max(retention.basic_events ?? ANALYTICS_RETENTION_DAYS, retention.raw_clickstream ?? 0, retention.performance_logs ?? 0, retention.error_sessions ?? 0);
  const cutoff = new Date(now.getTime() - eventDays * DAY_MS);
  const sessionCutoff = new Date(now.getTime() - (retention.session_metadata ?? ANALYTICS_RETENTION_DAYS) * DAY_MS);
  const [events, sessions, pings] = await Promise.all([
    AppEventModel.deleteMany({ occurred_at: { $lt: cutoff } }),
    // A session goes with its last event.
    AppSessionModel.deleteMany({ ended_at: { $lt: sessionCutoff } }),
    // Pings are keyed by a YYYY-MM-DD string, which sorts like the date it is.
    ActiveUserPingModel.deleteMany({ date_ymd: { $lt: ymd(cutoff) } }),
  ]);
  return events.deletedCount + sessions.deletedCount + pings.deletedCount;
}

async function sweep(): Promise<void> {
  const removed = await purgeExpiredAnalytics();
  if (removed > 0) {
    logs.server.info('analytics', 'retentionSweep', {
      removed,
      msg: `Deleted ${removed} analytics rows past their retention window`,
    });
  }
}

export function startAnalyticsRetentionScheduler(): () => void {
  return startClusterJob({
    component: 'analytics',
    operation: 'retentionSweep',
    firstDelayMs: FIRST_DELAY_MS,
    intervalMs: DAY_MS,
    run: sweep,
  });
}
