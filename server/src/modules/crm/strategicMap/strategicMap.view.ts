import { leadPageUrl } from '@modules/crm/crm/leadLinks';
import type { StrategicViewer } from '@modules/crm/strategic/strategic.access';
import { RECORD_LEAD_TYPE } from '@modules/crm/strategic/strategic.constants';
import type { StrategicEntityDoc } from '@modules/crm/strategic/strategic.model';
import { leadUrlOf, partnerUrlOf, strategicUrlOf } from '@modules/crm/strategic/strategic.profile';
import { routeView } from '@modules/crm/strategic/strategic.view';
import type { AreaUserRow } from './strategicMap.area';
import type { CentreOption } from './strategicMap.centres';
import type { MapCentre, MapDoc, MapSettingsDoc } from './strategicMap.model';
import { levelOf, READINESS_LEVELS, targetsOf, type ZoneTargets } from './strategicMap.readiness';
import type { Facets, LiveMatch } from './strategicMap.tables';

/** Nearby mapping as the API returns it: ids as text, dates as ISO, links instead of references. */

const iso = (value: Date | null | undefined) => value?.toISOString() ?? null;

export const recordView = (entity: StrategicEntityDoc) => ({
  id: String(entity._id),
  entity_type: entity.entity_type,
  name: entity.name,
  category: entity.category,
  city: entity.city,
  area: entity.area,
  onboarding_status: entity.onboarding_status,
  partner_id: entity.partner_id ?? null,
  partner_url: partnerUrlOf(entity),
  crm_lead_id: entity.lead_id ?? null,
  crm_url: leadUrlOf(entity),
  onboarding_url: entity.partner_id ? strategicUrlOf(entity) : null,
  quality_score: entity.quality_score ?? null,
});

/** One address on offer. `lat` stays empty until it has been placed. */
export const optionView = (option: CentreOption, chosenKey: string | null) => ({
  key: option.key,
  group: option.group,
  source: option.source,
  label: option.label,
  address: option.address,
  city: option.city,
  uses: option.uses,
  last_used_at: iso(option.last_used_at),
  source_url: option.source_url,
  is_private: option.is_private,
  lat: option.spot?.point.lat ?? null,
  lng: option.spot?.point.lng ?? null,
  precision: option.spot?.precision ?? null,
  selected: option.key === chosenKey,
});

const coarse = (value: number) => Math.round(value * 100) / 100;

/** A person's own address is shown only to those who may open contacts; others see its neighbourhood on the map and nothing written. */
export function centreView(centre: MapCentre, viewer: Pick<StrategicViewer, 'canWrite'>) {
  const hide = centre.is_private && !viewer.canWrite;
  return {
    key: centre.key,
    group: centre.group,
    source: centre.source,
    label: centre.label,
    address: hide ? '' : centre.address,
    city: centre.city,
    uses: 0,
    last_used_at: null,
    source_url: '',
    is_private: centre.is_private,
    lat: hide ? coarse(centre.lat) : centre.lat,
    lng: hide ? coarse(centre.lng) : centre.lng,
    precision: hide ? 'AREA' : centre.precision,
    selected: true,
  };
}

/** False says "Location verification required": no address of the record could be placed. */
export const isLocated = (map: Pick<MapDoc, 'centre'> | null): boolean => Boolean(map?.centre);

const NO_FACETS: Facets = { counts: { HOST: 0, VENUE: 0, CREATOR: 0, COMMUNITY: 0 }, in_progress: 0, crm_statuses: [], categories: [] };

type ViewSettings = Pick<MapSettingsDoc, 'auto_refresh' | 'default_radius_km' | 'next_run_at'> & Partial<ZoneTargets>;

/** The zone as last counted, measured against today's targets; null until a list has counted it. */
function areaView(area: MapDoc['area'] | undefined, settings: Partial<ZoneTargets>) {
  if (!area) return null;
  return {
    level: levelOf(area, settings),
    levels: READINESS_LEVELS,
    hosts: area.hosts,
    venues: area.venues,
    host_leads: area.host_leads,
    venue_leads: area.venue_leads,
    users: area.users,
    booked_users: area.booked_users,
    selected_users: area.selected_users,
    city_only_users: area.city_only_users,
    city_only_city: area.city_only_city,
    ...targetsOf(settings),
    counted_at: area.counted_at.toISOString(),
  };
}

/** A record's map; one that was never made is an empty map with the settings' radius. */
export function mapView(anchor: StrategicEntityDoc, map: MapDoc | null, viewer: StrategicViewer, settings: ViewSettings, facets: Facets = NO_FACETS) {
  return {
    anchor: recordView(anchor),
    status: map?.status ?? 'NEVER',
    location_verified: isLocated(map),
    centre: map?.centre ? centreView(map.centre, viewer) : null,
    radius_km: map?.refreshed_at ? map.radius_km : settings.default_radius_km,
    types: map ? [...map.types] : Object.keys(NO_FACETS.counts),
    category_ids: [...(map?.category_ids ?? [])],
    total: Object.values(facets.counts).reduce((sum, count) => sum + count, 0),
    hosts: facets.counts.HOST,
    venues: facets.counts.VENUE,
    creators: facets.counts.CREATOR,
    communities: facets.counts.COMMUNITY,
    in_progress: facets.in_progress,
    crm_statuses: facets.crm_statuses,
    categories: facets.categories,
    truncated: map?.truncated ?? false,
    refreshed_at: iso(map?.refreshed_at),
    attempted_at: iso(map?.attempted_at),
    refreshed_by: map?.refreshed_by?.name ?? '',
    next_refresh_at: map && settings.auto_refresh ? iso(settings.next_run_at) : null,
    can_manage: viewer.canWrite,
    area: areaView(map?.area, settings),
  };
}

const directions = (lat: number, lng: number) => `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;

export function matchView(row: LiveMatch, toneOf: (type: string, status: string) => string) {
  const { lead } = row;
  return {
    id: String(row._id),
    record_id: row.target_id,
    entity_type: row.entity_type,
    name: row.name,
    category: row.category,
    city: row.city,
    area: row.area,
    address: row.address,
    lat: row.lat,
    lng: row.lng,
    location_precision: row.precision,
    directions_url: directions(row.lat, row.lng),
    distance_km: row.distance_km,
    distance_approximate: row.approximate,
    driving: routeView(row.driving),
    walking: routeView(row.walking),
    quality_score: row.quality_score,
    compatibility_score: row.score,
    breakdown: row.breakdown,
    rules_version: row.rules_version,
    onboarding_status: row.onboarding_status,
    crm_status: row.crm_status,
    crm_tone: lead ? toneOf(row.entity_type, row.crm_status) : '',
    assigned_to: lead?.assigned_to ?? '',
    last_activity_at: iso(row.last_activity_at),
    next_follow_up_at: iso(lead?.next_follow_up_date),
    in_progress: row.in_progress,
    crm_lead_id: lead ? row.lead_id : null,
    crm_url: lead && row.lead_id ? leadPageUrl(RECORD_LEAD_TYPE[row.entity_type], row.lead_id) : null,
    partner_id: row.partner_id ?? null,
    partner_url: partnerUrlOf(row),
    other_leads: row.also_lead_ids.length,
    has_contact: row.has_contact,
    first_seen_at: row.first_seen_at.toISOString(),
    last_seen_at: row.last_seen_at.toISOString(),
  };
}

export const areaUserView = (row: AreaUserRow) => ({
  id: String(row._id),
  name: row.name,
  username: row.username,
  city: row.city,
  area: row.area,
  booked: row.booked,
  selected: row.selected,
  bookings: row.bookings,
  last_booked_at: iso(row.last_booked_at),
});

export const pinView = (row: LiveMatch) => ({
  record_id: row.target_id,
  entity_type: row.entity_type,
  name: row.name,
  category: row.category,
  lat: row.lat,
  lng: row.lng,
  distance_km: row.distance_km,
  compatibility_score: row.score,
  crm_status: row.crm_status,
  onboarding_status: row.onboarding_status,
});

export const settingsView = (settings: MapSettingsDoc) => ({
  auto_refresh: settings.auto_refresh,
  every_days: settings.every_days,
  run_time: settings.run_time,
  default_radius_km: settings.default_radius_km,
  ...targetsOf(settings),
  next_run_at: settings.auto_refresh ? iso(settings.next_run_at) : null,
  running: settings.run_id !== null && settings.run_id !== undefined,
  last_started_at: iso(settings.last_started_at),
  last_finished_at: iso(settings.last_finished_at),
  last_mapped: settings.last_mapped,
  last_failed: settings.last_failed,
  updated_by: settings.updated_by?.name ?? '',
});
