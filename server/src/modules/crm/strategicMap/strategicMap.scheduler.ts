import { randomUUID } from 'node:crypto';
import { logs } from '@observability/log';
import { isFeatureEnabled } from '@modules/platform/settings/featureFlag.gate';
import { STRATEGIC_FLAG, STRATEGIC_TYPES } from '@modules/crm/strategic/strategic.constants';
import { syncPartners } from '@modules/crm/strategic/strategic.entities';
import { StrategicEntityModel, type StrategicEntityDoc } from '@modules/crm/strategic/strategic.model';
import { startClusterJob } from '@utils/clusterJob';
import { inSequence } from '@utils/in-sequence';
import { MAP_LIMITS } from './strategicMap.constants';
import { StrategicMapModel, StrategicMapSettingsModel, type MapDoc, type MapSettingsDoc } from './strategicMap.model';
import { refreshMap } from './strategicMap.refresh';
import { mapSettings, runAt } from './strategicMap.settings';

/**
 * Every few days each list is made again from the CRM as it is now. A run goes
 * a few maps at a time, and what is left is found by its run id, so a restart
 * in the middle carries on instead of starting over. It reads the CRM and
 * Google Maps only: Instagram answers from what was read before, and no AI is
 * ever asked.
 */

const SCHEDULER = { id: null, name: 'Scheduler' } as const;

/** Every onboarded partner has a map to refresh, whether or not somebody has opened it. */
async function ensureMaps(): Promise<void> {
  await inSequence(STRATEGIC_TYPES, (type) => syncPartners(type));
  const partners = await StrategicEntityModel.find({ partner_id: { $type: 'string' }, onboarding_status: 'ONBOARDED' }).select('_id').lean<Array<{ _id: unknown }>>();
  if (partners.length === 0) return;
  const ops = partners.map((partner) => ({ updateOne: { filter: { anchor_id: String(partner._id) }, update: { $setOnInsert: { anchor_id: String(partner._id) } }, upsert: true } }));
  await StrategicMapModel.bulkWrite(ops, { ordered: false });
}

async function startRun(settings: MapSettingsDoc, now: Date): Promise<MapSettingsDoc | null> {
  const run = { run_id: randomUUID(), last_started_at: now, last_mapped: 0, last_failed: 0, next_run_at: runAt(now, settings.every_days, settings.run_time) };
  // The date moves in the same write that starts the run, so one due date starts one run.
  const claimed = await StrategicMapSettingsModel.findOneAndUpdate({ _id: settings._id, run_id: null, next_run_at: settings.next_run_at }, { $set: run }, { new: true }).lean<MapSettingsDoc>();
  if (claimed) await ensureMaps();
  return claimed;
}

async function refreshOne(map: MapDoc, settings: MapSettingsDoc): Promise<boolean> {
  const run_id = String(settings.run_id);
  const anchor = await StrategicEntityModel.findById(map.anchor_id).lean<StrategicEntityDoc>();
  if (!anchor) {
    await StrategicMapModel.deleteOne({ _id: map._id });
    return true;
  }
  try {
    const { map: done } = await refreshMap(anchor, {}, { actor: SCHEDULER, instagram: 'CACHED', default_radius_km: settings.default_radius_km, run_id });
    return done.message === '';
  } catch (error) {
    logs.server.warn('strategic-map', 'scheduled-refresh', { error, anchor_id: map.anchor_id, msg: 'one map could not be refreshed; its list stays as it was' });
    await StrategicMapModel.updateOne({ _id: map._id }, { $set: { run_id, attempted_at: new Date() } });
    return false;
  }
}

/** One tick: start the run that is due, or do the next few maps of the one in progress. */
export async function runDueMaps(now = new Date()): Promise<number> {
  if (!(await isFeatureEnabled(STRATEGIC_FLAG))) return 0;
  const settings = await mapSettings(now);
  const due = settings.auto_refresh && settings.next_run_at && settings.next_run_at <= now;
  let run: MapSettingsDoc | null = settings.run_id ? settings : null;
  if (!run && due) run = await startRun(settings, now);
  if (!run) return 0;
  const maps = await StrategicMapModel.find({ run_id: { $ne: run.run_id } }).sort({ refreshed_at: 1, _id: 1 }).limit(MAP_LIMITS.mapsPerTick).lean<MapDoc[]>();
  const current = run;
  const results = await inSequence(maps, (map) => refreshOne(map, current));
  const last_mapped = results.filter(Boolean).length;
  const finished = maps.length < MAP_LIMITS.mapsPerTick ? { run_id: null, last_finished_at: new Date() } : {};
  await StrategicMapSettingsModel.updateOne({ _id: run._id }, { $inc: { last_mapped, last_failed: results.length - last_mapped }, $set: finished });
  return maps.length;
}

export const startStrategicMapScheduler = (): (() => void) =>
  startClusterJob({ component: 'strategic-map', operation: 'refresh', firstDelayMs: 150_000, intervalMs: 60_000, run: () => runDueMaps() });
