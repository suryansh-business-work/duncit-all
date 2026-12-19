import { STRATEGIC_LIMITS } from '@modules/crm/strategic/strategic.constants';
import { badInput } from '@modules/crm/strategic/strategic.config';
import { routesFrom, type TravelMode } from '@modules/crm/strategic/strategic.routes';
import { MAP_LIMITS } from './strategicMap.constants';
import { StrategicMatchModel, type MapDoc, type MapRoute, type MatchDoc } from './strategicMap.model';

/**
 * Driving and walking, asked of Google Routes for the rows somebody wants them
 * for and kept for a month. When Google does not answer, the straight line
 * stays and the reason is returned; one is never shown as the other.
 */

const FIELD = { DRIVE: 'driving', WALK: 'walking' } as const satisfies Record<TravelMode, keyof MatchDoc>;

const isFresh = (route: MapRoute | null | undefined, now: Date) => Boolean(route && now.getTime() - route.at.getTime() < MAP_LIMITS.routeMs);

async function measure(map: MapDoc, rows: readonly MatchDoc[], mode: TravelMode, now: Date): Promise<string[]> {
  const wanted = rows.filter((row) => !isFresh(row[FIELD[mode]], now) && (mode === 'DRIVE' || row.distance_km <= STRATEGIC_LIMITS.walkingMaxKm));
  if (wanted.length === 0 || !map.centre) return [];
  const answer = await routesFrom(map.centre, wanted, mode);
  if (!answer.ok) return [answer.reason];
  const ops = wanted.flatMap((row, index) => {
    const leg = answer.legs[index];
    // The row may have been measured from somewhere else since; its key says from where.
    return leg ? [{ updateOne: { filter: { _id: row._id, route_key: row.route_key }, update: { $set: { [FIELD[mode]]: { ...leg, at: now } } } } }] : [];
  });
  if (ops.length > 0) await StrategicMatchModel.bulkWrite(ops as Parameters<typeof StrategicMatchModel.bulkWrite>[0], { ordered: false });
  const missing = wanted.length - ops.length;
  return missing > 0 ? [`Google has no ${mode === 'DRIVE' ? 'driving' : 'walking'} route to ${missing} of these places.`] : [];
}

/** Measure these rows of one map, and say why any of them still has no route. */
export async function measureRoutes(map: MapDoc, targetIds: readonly string[], now = new Date()): Promise<string[]> {
  const ids = [...new Set(targetIds)];
  if (ids.length === 0 || ids.length > MAP_LIMITS.routes) throw badInput(`Pick 1 to ${MAP_LIMITS.routes} places to measure.`);
  const rows = await StrategicMatchModel.find({ anchor_id: map.anchor_id, target_id: { $in: ids } }).lean<MatchDoc[]>();
  const notes = await Promise.all((['DRIVE', 'WALK'] as const).map((mode) => measure(map, rows, mode, now)));
  return [...new Set(notes.flat())];
}
