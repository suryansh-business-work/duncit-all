import { addDays } from 'date-fns';
import { fromZonedTime } from 'date-fns-tz';
import type { QualityActor } from '@modules/crm/leadQuality/leadQualityConfig.service';
import { appFormat, getAppTimeZone } from '@utils/app-time';
import { MAP_LIMITS } from './strategicMap.constants';
import type { MapSettingsInput } from './strategicMap.config';
import { StrategicMapModel, StrategicMapSettingsModel, type MapArea, type MapSettingsDoc } from './strategicMap.model';
import { levelOf, targetsOf } from './strategicMap.readiness';

/** How often every list is made again, at what time of day, and the radius a new one starts with. */

const KEY = 'default';

/** `days` from `from`, at HH:mm in the time zone set in Admin. Zero days is the next time that clock is reached. */
export function runAt(from: Date, days: number, time: string): Date {
  const at = (date: Date) => fromZonedTime(`${appFormat(date, 'yyyy-MM-dd')}T${time}:00`, getAppTimeZone());
  const wanted = at(addDays(from, days));
  return wanted > from ? wanted : at(addDays(from, days + 1));
}

/** The settings, with the first run booked the first time anybody reads them. */
export async function mapSettings(now = new Date()): Promise<MapSettingsDoc> {
  const found = await StrategicMapSettingsModel.findOne({ key: KEY }).lean<MapSettingsDoc>();
  if (found?.next_run_at) return found;
  const next_run_at = runAt(now, 0, found?.run_time ?? MAP_LIMITS.runTime);
  return (await StrategicMapSettingsModel.findOneAndUpdate({ key: KEY }, { $set: { next_run_at } }, { upsert: true, new: true, setDefaultsOnInsert: true }).lean<MapSettingsDoc>()) as MapSettingsDoc;
}

/** New targets change what every counted zone is worth, so each stored level follows at once. */
async function relevel(settings: MapSettingsDoc): Promise<void> {
  const maps = await StrategicMapModel.find({ area: { $ne: null } }).select('area').lean<Array<{ _id: unknown; area: MapArea }>>();
  const ops = maps.map((map) => ({ updateOne: { filter: { _id: map._id }, update: { $set: { 'area.level': levelOf(map.area, settings) } } } }));
  if (ops.length > 0) await StrategicMapModel.bulkWrite(ops, { ordered: false });
}

/** A new rhythm counts from the last run, and never books one in the past. A target left out stays as it was. */
export async function saveMapSettings(input: MapSettingsInput, actor: QualityActor, now = new Date()): Promise<MapSettingsDoc> {
  const before = await mapSettings(now);
  const { last_started_at } = before;
  const kept = targetsOf(before);
  const targets = {
    target_hosts: input.target_hosts ?? kept.target_hosts,
    target_venues: input.target_venues ?? kept.target_venues,
    target_users: input.target_users ?? kept.target_users,
  };
  const due = last_started_at ? runAt(last_started_at, input.every_days, input.run_time) : now;
  const next_run_at = due > now ? due : runAt(now, 0, input.run_time);
  const saved = (await StrategicMapSettingsModel.findOneAndUpdate({ key: KEY }, { $set: { ...input, ...targets, next_run_at, updated_by: actor } }, { new: true }).lean<MapSettingsDoc>()) as MapSettingsDoc;
  await relevel(saved);
  return saved;
}
