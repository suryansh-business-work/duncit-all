import type { ReadScope } from '@middleware/rbac';
import { activeNow, type ActiveNow } from './liveUsers.active';
import { liveDownloads } from './liveUsers.downloads';
import { loadPlaces, memberMatch, narrowsMembers, type LiveFilter, type LivePlace } from './liveUsers.place';
import { cellsFor, growthSeries, registrationCells, sumCells, type RegistrationCell, type LiveSignupPlatform } from './liveUsers.registrations';
import { growthPct, liveWindow, type LiveRange, type LiveWindow } from './liveUsers.window';

/**
 * Admin > User Management > Real-Time Dashboard — one reading of everything
 * the screen shows, for one set of filters. Registrations (real time, from
 * the users collection), active users (last five minutes of sessions) and
 * store downloads (official, delayed — see liveUsers.downloads.ts) are kept
 * as separate figures and never added to one another.
 *
 * Readings are kept LIVE_CACHE_MS per filter and reader scope: a room of TVs
 * and laptops on the same filters costs one read, and the live signal
 * (liveUsers.socket.ts) never refreshes faster than that anyway.
 */

export interface LiveRequest extends LiveFilter {
  range?: LiveRange | null;
}

export const LIVE_CACHE_MS = 15_000;
const MAX_LOCATIONS = 200;
const cache = new Map<string, { at: number; value: Promise<LiveDashboard> }>();

const PLATFORM_ROWS: readonly LiveSignupPlatform[] = ['ANDROID', 'IOS', 'MWEB', 'OTHER', 'UNKNOWN'];

export interface LiveLocationRow {
  location_id: string | null;
  city: string;
  state: string;
  country: string;
  country_code: string;
  lat: number | null;
  lng: number | null;
  total: number;
  android: number;
  ios: number;
  mweb: number;
  other: number;
  unknown: number;
  in_range: number;
  previous: number;
  growth_pct: number | null;
  active_now: number;
}

export type LiveDashboard = Awaited<ReturnType<typeof readDashboard>>;

const keyOf = (request: LiveRequest, scope: ReadScope) =>
  JSON.stringify([request.range ?? 'TODAY', request.country ?? '', request.state ?? '', request.location_id ?? '', request.platform ?? '', scope]);

export function liveUsersDashboard(request: LiveRequest, scope: ReadScope, now = new Date()): Promise<LiveDashboard> {
  const key = keyOf(request, scope);
  const hit = cache.get(key);
  if (hit && now.getTime() - hit.at < LIVE_CACHE_MS) return hit.value;
  const value = readDashboard(request, scope, now);
  value.catch(() => cache.delete(key));
  cache.set(key, { at: now.getTime(), value });
  if (cache.size > 500) cache.delete(cache.keys().next().value as string);
  return value;
}

/** Test seam: forget cached readings. */
export function resetLiveCache(): void {
  cache.clear();
}

async function readDashboard(request: LiveRequest, scope: ReadScope, now: Date) {
  const window = liveWindow(request.range ?? 'TODAY', now);
  const places = await loadPlaces(now.getTime());
  const match = memberMatch(request, places, scope);
  const narrowed = narrowsMembers(request, scope);
  const [cells, active, downloads] = await Promise.all([
    registrationCells(match, window),
    activeNow({ now, platform: request.platform, members: narrowed ? match : null }),
    scope ? null : liveDownloads(window, request.platform),
  ]);
  const chosen = cellsFor(cells, request.platform);
  const totals = sumCells(chosen);
  const seriesMatch = request.platform ? { ...match, 'signup.platform': request.platform } : match;
  const growth = await growthSeries(seriesMatch, window, window.start ? totals.total - totals.in_range : 0);
  const previous = window.previousStart ? totals.previous : null;

  return {
    generated_at: now.toISOString(),
    zone: window.zone,
    range: window.range,
    granularity: window.granularity,
    scoped: Boolean(scope),
    window_from: window.start?.toISOString() ?? null,
    registrations: {
      total: totals.total,
      in_range: totals.in_range,
      today: totals.today,
      previous,
      growth_pct: growthPct(totals.in_range, previous),
      unknown_platform: sumCells(chosen.filter((cell) => cell.platform === 'UNKNOWN')).total,
    },
    platforms: platformRows(cells, active),
    active_now: {
      people: active.people,
      devices: active.devices,
      window_minutes: active.window_minutes,
      visitors_included: active.visitors_included,
    },
    growth,
    locations: locationRows(cells, chosen, places, active, window),
    downloads,
    options: places
      .filter((place) => place.city)
      .map((place) => ({ location_id: place.id, country: place.country, state: place.state, city: place.city }))
      .sort((a, b) => a.country.localeCompare(b.country) || a.state.localeCompare(b.state) || a.city.localeCompare(b.city)),
  };
}

/** Registrations per sign-up platform (every platform, so the donut shows the whole split) and who is active on each now. */
function platformRows(cells: readonly RegistrationCell[], active: ActiveNow) {
  return PLATFORM_ROWS.map((platform) => {
    const sum = sumCells(cells.filter((cell) => cell.platform === platform));
    const live = platform === 'ANDROID' || platform === 'IOS' || platform === 'MWEB' ? active.by_platform[platform] : null;
    return { platform, total: sum.total, in_range: sum.in_range, today: sum.today, active_now: live };
  });
}

function locationRows(
  all: readonly RegistrationCell[],
  chosen: readonly RegistrationCell[],
  places: readonly LivePlace[],
  active: ActiveNow,
  window: LiveWindow
): LiveLocationRow[] {
  const byId = new Map(places.map((place) => [place.id, place]));
  const rows = new Map<string, LiveLocationRow>();
  const rowOf = (id: string): LiveLocationRow => {
    const existing = rows.get(id);
    if (existing) return existing;
    const place = byId.get(id);
    const row: LiveLocationRow = {
      location_id: place ? id : null,
      city: place?.city ?? '',
      state: place?.state ?? '',
      country: place?.country ?? '',
      country_code: place?.country_code ?? '',
      lat: place?.lat ?? null,
      lng: place?.lng ?? null,
      total: 0,
      android: 0,
      ios: 0,
      mweb: 0,
      other: 0,
      unknown: 0,
      in_range: 0,
      previous: 0,
      growth_pct: null,
      active_now: active.by_place.get(id) ?? 0,
    };
    rows.set(id, row);
    return row;
  };
  // A Location that no longer exists keeps its members under "no city" rather than vanishing.
  const idOf = (place: string) => (byId.has(place) ? place : '');
  for (const cell of all) {
    const row = rowOf(idOf(cell.place));
    row[cell.platform.toLowerCase() as 'android' | 'ios' | 'mweb' | 'other' | 'unknown'] += cell.total;
  }
  for (const cell of chosen) {
    const row = rowOf(idOf(cell.place));
    row.total += cell.total;
    row.in_range += cell.in_range;
    row.previous += cell.previous;
  }
  return [...rows.values()]
    .map((row) => ({ ...row, growth_pct: window.previousStart ? growthPct(row.in_range, row.previous) : null }))
    .filter((row) => row.total > 0 || row.active_now > 0)
    .sort((a, b) => b.total - a.total || b.active_now - a.active_now || a.city.localeCompare(b.city))
    .slice(0, MAX_LOCATIONS);
}
