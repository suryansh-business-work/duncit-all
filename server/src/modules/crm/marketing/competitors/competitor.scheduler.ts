import { logs } from '@observability/log';
import { startClusterJob } from '@utils/clusterJob';
import { serperReady } from '../igLeads/igLead.serper';
import { analysisPass, discoveryPass, syncPass } from './competitor.jobs';
import { loadCompetitorSettings } from './competitor.settings';

/**
 * Every fifteen minutes, on the scheduler leader: read what is due, then at most
 * one comparison and one search of the internet. Each is switched off on its
 * own in Competitors › Settings, and one failing never holds back the others.
 */
export const TICK_MS = 15 * 60_000;
/** Let the server settle after boot before calling out to the networks and the AI. */
export const FIRST_DELAY_MS = 4 * 60_000;
const COMPONENT = 'marketing-competitors';

async function attempt(operation: string, work: () => Promise<unknown>): Promise<void> {
  try {
    await work();
  } catch (error) {
    logs.server.warn(COMPONENT, operation, { error, msg: `${operation} failed; the next pass tries again` });
  }
}

export async function competitorPass(now: Date = new Date()): Promise<void> {
  const settings = await loadCompetitorSettings();
  if (settings.sync_enabled) await attempt('sync', () => syncPass(settings, now));
  if (settings.analysis_enabled) await attempt('analysis', () => analysisPass(now));
  // Without the key there is nothing to search with, which is a setting to add and not a failure.
  if (settings.discovery_enabled && (await serperReady())) await attempt('discovery', () => discoveryPass(settings, now));
}

export function startCompetitorScheduler(): () => void {
  return startClusterJob({ component: COMPONENT, operation: 'pass', firstDelayMs: FIRST_DELAY_MS, intervalMs: TICK_MS, run: () => competitorPass() });
}
