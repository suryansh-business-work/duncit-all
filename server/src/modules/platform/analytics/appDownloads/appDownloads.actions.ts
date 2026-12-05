import { GraphQLError } from 'graphql';
import { logs } from '@observability/log';
import { APP_INSIGHT_STORES, type AppInsightStore } from '../appInsights/appInsights.metrics';
import { startBackfill, startManualSync } from '../appInsights/appInsights.sync';
import { seedInstallsFromSessions } from './appInstall.record';

/**
 * Sync now and Backfill for App Downloads — the App Insights sync underneath,
 * so the page, the App Insights page and the MCP share one lock, one cooldown
 * and one sync log.
 */

const storesOf = (store?: AppInsightStore | null) => (store ? [store] : APP_INSIGHT_STORES);

export const syncDownloads = (store: AppInsightStore | null | undefined, by: string) => startManualSync(storesOf(store), by);

/**
 * Starts each store's full re-read and, unless told not to, rebuilds first
 * opens from stored sessions. Refused only when nothing at all could start;
 * a store that could not is named in \`skipped\`.
 */
export async function backfillDownloads(store: AppInsightStore | null | undefined, includeObserved: boolean, by: string) {
  const started: AppInsightStore[] = [];
  const skipped: string[] = [];
  for (const one of storesOf(store)) {
    try {
      await startBackfill([one], by);
      started.push(one);
    } catch (err) {
      if (!(err instanceof GraphQLError)) throw err;
      skipped.push(err.message);
    }
  }
  let seeded: number | null = null;
  if (includeObserved) {
    seeded = await seedInstallsFromSessions();
    logs.server.info('appDownloads', 'seedInstalls', { seeded, by });
  }
  if (started.length === 0 && seeded === null) {
    throw new GraphQLError(skipped.join(' '), { extensions: { code: 'BAD_USER_INPUT' } });
  }
  return { stores_started: started, skipped, observed_installs_seeded: seeded };
}
