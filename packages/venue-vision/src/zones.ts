import { anchorOf, pointInPolygon } from './geometry';
import type { AnchorPoint, Point, Track, ZoneChange } from './types';

/** One table's area on the camera image, a normalized polygon. */
export interface TableZone {
  tableId: string;
  polygon: Point[];
}

export interface ZoneConfig {
  /** Which point of a person decides whether they are at a table. */
  anchor: AnchorPoint;
  /**
   * ONE person (one track) staying inside this long without a break marks the
   * table occupied. A stream of different people walking through never does,
   * however busy the aisle is.
   */
  occupiedAfterMs: number;
  /**
   * No guest who stayed (see `occupiedAfterMs`) seen at the table for this
   * long marks it vacant again. Passers-by do not hold a table, and a seated
   * guest whose track restarts is caught up within `occupiedAfterMs`, so keep
   * this at least that long.
   */
  vacantAfterMs: number;
  /**
   * A miss shorter than this does not break a person's stay — a seated
   * guest's detection flickers when a waiter walks past.
   */
  graceMs: number;
}

/**
 * Fallbacks only: the venue's own thresholds come from its server settings
 * and are passed in per call.
 */
export const DEFAULT_ZONE_CONFIG: ZoneConfig = {
  anchor: 'center',
  occupiedAfterMs: 10_000,
  vacantAfterMs: 60_000,
  graceMs: 2_000,
};

/** One track's unbroken stay inside a zone. */
export interface ZoneDweller {
  trackId: number;
  /** When this stay began. */
  since: number;
  /** The last frame the track was inside. */
  lastSeenAt: number;
}

export interface ZoneOccupancy {
  tableId: string;
  occupied: boolean;
  /** People inside the zone in the latest frame. */
  people: number;
  /** Start of the longest unbroken stay among the people here (gaps up to graceMs bridged), or null. */
  presentSince: number | null;
  /** Last frame anyone was inside, or null if nobody ever was. */
  lastPresentAt: number | null;
  /** Last frame a guest who had stayed `occupiedAfterMs` was inside: the vacancy clock runs from here. */
  lastSettledAt: number | null;
  /** Each track inside (or missed for at most graceMs) and since when. */
  dwellers: ZoneDweller[];
}

export interface ZonesState {
  zones: ZoneOccupancy[];
}

export function createZonesState(): ZonesState {
  'worklet';
  return { zones: [] };
}

/**
 * The stays after this frame. A track still in `prev` continues its stay
 * (stays missed for longer than graceMs were already dropped on the empty
 * frames); anyone else starts one now.
 */
function nextDwellers(prev: readonly ZoneDweller[], insideIds: readonly number[], at: number, graceMs: number): ZoneDweller[] {
  'worklet';
  const next: ZoneDweller[] = insideIds.map((trackId) => {
    const known = prev.find((d) => d.trackId === trackId);
    return { trackId, since: known ? known.since : at, lastSeenAt: at };
  });
  for (const d of prev) {
    if (!insideIds.includes(d.trackId) && at - d.lastSeenAt <= graceMs) next.push(d);
  }
  return next;
}

function nextOccupancy(prev: ZoneOccupancy, insideIds: readonly number[], at: number, config: ZoneConfig): ZoneOccupancy {
  'worklet';
  const dwellers = nextDwellers(prev.dwellers, insideIds, at, config.graceMs);
  const settled = dwellers.some((d) => d.lastSeenAt === at && at - d.since >= config.occupiedAfterMs);
  const lastSettledAt = settled ? at : prev.lastSettledAt;
  const heldUntil = lastSettledAt === null ? at : lastSettledAt + config.vacantAfterMs;
  const presentSince = dwellers.length > 0 ? Math.min(...dwellers.map((d) => d.since)) : null;
  return {
    tableId: prev.tableId,
    occupied: settled || (prev.occupied && at < heldUntil),
    people: insideIds.length,
    presentSince,
    lastPresentAt: insideIds.length > 0 ? at : prev.lastPresentAt,
    lastSettledAt,
    dwellers,
  };
}

function emptyZone(tableId: string): ZoneOccupancy {
  'worklet';
  return { tableId, occupied: false, people: 0, presentSince: null, lastPresentAt: null, lastSettledAt: null, dwellers: [] };
}

export interface ZonesStep {
  state: ZonesState;
  changes: ZoneChange[];
}

/**
 * One frame of table occupancy. `zones` is the current layout: a table added
 * starts vacant, a table removed is dropped. Occupancy follows each TRACK's
 * stay, so it needs the tracker's ids: a table is occupied once one person has
 * stayed `occupiedAfterMs`, not when the zone is merely never empty. Times are
 * injected (`at`, ms), so the same frames always give the same answer.
 */
export function stepZones(state: ZonesState, zones: readonly TableZone[], tracks: readonly Track[], at: number, config: ZoneConfig): ZonesStep {
  'worklet';
  const anchored = tracks.map((t) => ({ id: t.id, point: anchorOf(t.box, config.anchor) }));
  const changes: ZoneChange[] = [];
  const next = zones.map((zone) => {
    const prev = state.zones.find((z) => z.tableId === zone.tableId) ?? emptyZone(zone.tableId);
    const insideIds = anchored.filter((a) => pointInPolygon(a.point, zone.polygon)).map((a) => a.id);
    const updated = nextOccupancy(prev, insideIds, at, config);
    if (updated.occupied !== prev.occupied) changes.push({ tableId: zone.tableId, occupied: updated.occupied, at });
    return updated;
  });
  return { state: { zones: next }, changes };
}
