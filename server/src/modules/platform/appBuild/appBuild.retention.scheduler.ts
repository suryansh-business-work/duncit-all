/**
 * The clock behind build retention (appBuild.retention.ts): staging alone stores
 * about 250 build files a day, so the store is pruned every six hours, first ten
 * minutes after start so a deploy is not slowed by it.
 *
 * No-ops under NODE_ENV=test.
 */
import { startClusterJob } from '@utils/clusterJob';
import { pruneOldBuilds } from './appBuild.retention';

const TICK_MS = 6 * 60 * 60_000;
const FIRST_TICK_DELAY_MS = 10 * 60_000;

export function startBuildRetentionScheduler(): () => void {
  return startClusterJob({
    component: 'appBuild',
    operation: 'retention',
    firstDelayMs: FIRST_TICK_DELAY_MS,
    intervalMs: TICK_MS,
    run: () => pruneOldBuilds(),
  });
}
