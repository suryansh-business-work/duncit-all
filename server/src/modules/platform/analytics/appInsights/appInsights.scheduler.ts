/**
 * The clock behind Analytics → App Insights.
 *
 * Ticks hourly and syncs each configured store whose last success is six
 * hours old (an hour after a failure), so a day the store publishes reaches
 * the dashboard within hours, without anyone pressing Sync now. Reports
 * already read are skipped without being downloaded.
 *
 * No-ops under NODE_ENV=test (startClusterJob).
 */
import { startClusterJob } from '@utils/clusterJob';
import { scheduledSync } from './appInsights.sync';

const TICK_MS = 60 * 60_000;
const FIRST_TICK_DELAY_MS = 4 * 60_000;

export function startAppInsightsScheduler(): () => void {
  return startClusterJob({
    component: 'appInsights',
    operation: 'scheduledSync',
    firstDelayMs: FIRST_TICK_DELAY_MS,
    intervalMs: TICK_MS,
    run: () => scheduledSync(),
  });
}
