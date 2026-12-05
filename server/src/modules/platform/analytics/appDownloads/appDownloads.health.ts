import { formatInTimeZone } from 'date-fns-tz';
import type { Environment } from '@modules/ai/askBot/askBot.links';
import { appInsightsStatus } from '../appInsights/appInsights.status';
import { AppInsightSyncLogModel, type IAppInsightSyncLog } from '../appInsights/appInsights.model';
import { syncLogRow } from '../appInsights/appInsights.read';
import { RETRY_AFTER_FAILURE_MS, SYNC_INTERVAL_MS } from '../appInsights/appInsights.sync';
import type { AppInsightStore } from '../appInsights/appInsights.metrics';
import { AppSessionModel } from '../appSession.model';
import { AppInstallModel, OBSERVED_PLATFORMS } from './appInstall.model';
import { loadCoverage, type StoreCoverage } from './appDownloads.coverage';
import { daysIn } from './appDownloads.days';
import type { Paging } from './appDownloads.daily';

/**
 * Is the download data healthy? Per store: configured, the last sync, how old
 * the newest published day is, and one health word —
 *
 * NOT_CONFIGURED — credentials missing (missing says which fields; setup_url opens them).
 * FAILING — the last sync failed (last_error says why, credential-free).
 * WAITING — configured, but the store has published nothing yet.
 * STALE — the newest published day is older than the store normally lags.
 * OK — none of the above.
 *
 * And for Duncit's own first-open tracking: how many installs it knows and
 * when it last saw one open.
 */

export type DownloadHealth = 'OK' | 'STALE' | 'FAILING' | 'WAITING' | 'NOT_CONFIGURED';

/** Days a store's newest published day may lag before it counts as stale. */
export const STALE_AFTER_DAYS: Readonly<Record<AppInsightStore, number>> = { GOOGLE_PLAY: 4, APP_STORE: 5 };

/** Whole days from the store's newest published day to today in the store's zone; null before any. */
export function dataAgeDays(coverage: Pick<StoreCoverage, 'reportedThrough' | 'zone'>, now = new Date()): number | null {
  if (!coverage.reportedThrough) return null;
  const todayThere = formatInTimeZone(now, coverage.zone, 'yyyy-MM-dd');
  return Math.max(0, daysIn({ from: coverage.reportedThrough, to: todayThere }) - 1);
}

export function healthOf(coverage: StoreCoverage, now = new Date()): DownloadHealth {
  if (!coverage.configured) return 'NOT_CONFIGURED';
  if (coverage.status === 'ERROR') return 'FAILING';
  const age = dataAgeDays(coverage, now);
  if (age === null) return 'WAITING';
  return age > STALE_AFTER_DAYS[coverage.store] ? 'STALE' : 'OK';
}

/** When the schedule will next try the store. */
export function nextSyncAt(coverage: StoreCoverage, now = new Date()): string | null {
  if (!coverage.configured) return null;
  const failed = coverage.status === 'ERROR';
  const from = failed ? coverage.lastAttemptAt : coverage.lastSuccessAt;
  if (!from) return now.toISOString();
  const at = from.getTime() + (failed ? RETRY_AFTER_FAILURE_MS : SYNC_INTERVAL_MS);
  return new Date(Math.max(at, now.getTime())).toISOString();
}

async function observedTracking() {
  const [installs, lastOpen, lastSession] = await Promise.all([
    AppInstallModel.estimatedDocumentCount(),
    AppInstallModel.findOne().sort({ first_seen_at: -1 }).select('first_seen_at').lean<{ first_seen_at: Date }>(),
    AppSessionModel.findOne({ platform: { $in: [...OBSERVED_PLATFORMS] } })
      .sort({ started_at: -1 })
      .select('started_at')
      .lean<{ started_at: Date }>(),
  ]);
  return {
    installs_tracked: installs,
    last_first_open_at: lastOpen?.first_seen_at.toISOString() ?? null,
    last_app_session_at: lastSession?.started_at.toISOString() ?? null,
  };
}

export async function integrationStatus(environment: Environment, now = new Date()) {
  const [coverage, statuses, observed] = await Promise.all([loadCoverage(), appInsightsStatus(environment), observedTracking()]);
  const stores = coverage.map((cov) => {
    const status = statuses.find((s) => s.store === cov.store);
    return {
      platform: cov.platform,
      store: cov.store,
      configured: cov.configured,
      missing: cov.missing,
      status: cov.status,
      health: healthOf(cov, now),
      last_success_at: cov.lastSuccessAt?.toISOString() ?? null,
      last_attempt_at: cov.lastAttemptAt?.toISOString() ?? null,
      last_error: cov.lastError || null,
      first_day: cov.firstDay,
      reported_through: cov.reportedThrough,
      report_zone: cov.zone,
      data_age_days: dataAgeDays(cov, now),
      next_sync_at: nextSyncAt(cov, now),
      setup_url: status?.setup_url ?? null,
    };
  });
  return { checked_at: now.toISOString(), stores, observed };
}

export async function downloadSyncLogs(
  filter: { store?: AppInsightStore | null; outcome?: IAppInsightSyncLog['outcome'] | null },
  page: Paging
) {
  const query = { ...(filter.store ? { store: filter.store } : {}), ...(filter.outcome ? { outcome: filter.outcome } : {}) };
  const [total, docs] = await Promise.all([
    AppInsightSyncLogModel.countDocuments(query),
    AppInsightSyncLogModel.find(query)
      .sort({ started_at: -1 })
      .skip((page.page - 1) * page.page_size)
      .limit(page.page_size)
      .lean<IAppInsightSyncLog[]>(),
  ]);
  return {
    total,
    ...page,
    rows: docs.map(syncLogRow),
  };
}
