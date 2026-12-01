import type { IIntelConnector } from '../connectors/intelConnector.model';
import type { IntelSettings } from '../settings/intelSettings.types';

/**
 * When a connector syncs by itself. The reconciliation job (intelSync.queue)
 * runs every few minutes and syncs what is due; these rules say what that is,
 * for the job and for the "next sync" shown on every connector.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

export type SyncSchedule = 'ON' | 'PAUSED' | 'PAUSED_ALL' | 'OFF' | 'DISABLED';

type Timed = Pick<IIntelConnector, 'enabled' | 'sync_paused' | 'last_sync_at'>;

export function scheduleOf(c: Timed, settings: Pick<IntelSettings, 'sync' | 'general'>): SyncSchedule {
  if (!c.enabled) return 'DISABLED';
  if (!settings.general.auto_sync) return 'OFF';
  if (settings.sync.paused) return 'PAUSED_ALL';
  return c.sync_paused ? 'PAUSED' : 'ON';
}

/** When the next scheduled sync is due — now, for a connector that never synced. Null when it does not sync by itself. */
export function nextSyncAt(c: Timed, settings: Pick<IntelSettings, 'sync' | 'general'>, now = Date.now()): Date | null {
  if (scheduleOf(c, settings) !== 'ON') return null;
  const due = c.last_sync_at ? c.last_sync_at.getTime() + settings.sync.interval_minutes * 60_000 : now;
  return new Date(Math.max(due, now));
}

/**
 * Whether the next sync reads everything again, which is what removes documents
 * deleted upstream. GitHub does not need it daily: its incremental sync is told
 * about deleted files, and a repository is far too much to read every day.
 */
export function isFullDue(c: Pick<IIntelConnector, 'kind' | 'last_success_at' | 'last_full_at'>, now = Date.now()): boolean {
  if (!c.last_success_at) return true;
  return c.kind !== 'GITHUB' && now - (c.last_full_at?.getTime() ?? 0) > DAY_MS;
}
