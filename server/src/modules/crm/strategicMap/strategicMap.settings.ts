import { addDays } from 'date-fns';
import { fromZonedTime } from 'date-fns-tz';
import type { QualityActor } from '@modules/crm/leadQuality/leadQualityConfig.service';
import { appFormat, getAppTimeZone } from '@utils/app-time';
import { MAP_LIMITS } from './strategicMap.constants';
import type { MapSettingsInput } from './strategicMap.config';
import { StrategicMapSettingsModel, type MapSettingsDoc } from './strategicMap.model';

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

/** A new rhythm counts from the last run, and never books one in the past. */
export async function saveMapSettings(input: MapSettingsInput, actor: QualityActor, now = new Date()): Promise<MapSettingsDoc> {
  const { last_started_at } = await mapSettings(now);
  const due = last_started_at ? runAt(last_started_at, input.every_days, input.run_time) : now;
  const next_run_at = due > now ? due : runAt(now, 0, input.run_time);
  return (await StrategicMapSettingsModel.findOneAndUpdate({ key: KEY }, { $set: { ...input, next_run_at, updated_by: actor } }, { new: true }).lean<MapSettingsDoc>()) as MapSettingsDoc;
}
