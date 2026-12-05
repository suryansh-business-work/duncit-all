import type { LiveUsersLocationRow } from './documents';

/** The smallest and largest circle, in metres: a one-member city stays visible, the largest never swallows its neighbours. */
export const MIN_RADIUS_M = 4_000;
export const MAX_RADIUS_M = 30_000;
/** Degrees around a lone city, so the map does not zoom to street level. */
export const LONE_SPAN_DEG = 0.5;

export interface CityCircle {
  key: string;
  center: { lat: number; lng: number };
  radius: number;
  total: number;
}

/** One circle per city with coordinates, its area following the members (radius by square root). */
export function cityCircles(rows: readonly LiveUsersLocationRow[]): CityCircle[] {
  const placed = rows.flatMap((row) =>
    typeof row.lat === 'number' && typeof row.lng === 'number' && row.total > 0 ? [{ row, center: { lat: row.lat, lng: row.lng } }] : []
  );
  const largest = Math.max(1, ...placed.map(({ row }) => row.total));
  return placed.map(({ row, center }) => ({
    key: row.location_id ?? `${row.city}-${row.state}`,
    center,
    radius: MIN_RADIUS_M + (MAX_RADIUS_M - MIN_RADIUS_M) * Math.sqrt(row.total / largest),
    total: row.total,
  }));
}

/** The box around every circle (a bounds literal Maps fits), with room around a lone city. */
export function boundsOf(circles: readonly CityCircle[]) {
  const lats = circles.map((circle) => circle.center.lat);
  const lngs = circles.map((circle) => circle.center.lng);
  const pad = circles.length === 1 ? LONE_SPAN_DEG : 0;
  return {
    north: Math.max(...lats) + pad,
    south: Math.min(...lats) - pad,
    east: Math.max(...lngs) + pad,
    west: Math.min(...lngs) - pad,
  };
}
