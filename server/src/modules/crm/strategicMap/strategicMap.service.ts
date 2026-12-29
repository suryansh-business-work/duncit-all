import type { CrmLeadEntityType } from '@modules/crm/crm/crm.constants';
import { actorOfViewer, assertInCity, isInCity, type StrategicViewer } from '@modules/crm/strategic/strategic.access';
import { badInput, notFound } from '@modules/crm/strategic/strategic.config';
import type { StrategicType } from '@modules/crm/strategic/strategic.constants';
import { entitiesByIds, entityForLead } from '@modules/crm/strategic/strategic.entities';
import type { ExportFormat } from '@modules/crm/strategic/strategic.export';
import type { StrategicEntityDoc, StrategicShortlistDoc } from '@modules/crm/strategic/strategic.model';
import { loadProfile } from '@modules/crm/strategic/strategic.profile';
import { auditFor, seenRecord } from '@modules/crm/strategic/strategic.service';
import { saveShortlist, shortlistsOf } from '@modules/crm/strategic/strategic.shortlist';
import { distanceKm } from '@modules/platform/location/location.geo';
import type { TableQueryInput } from '@utils/table-query';
import { areaScope, areaUserRows } from './strategicMap.area';
import { centreOptions, firstPlaced } from './strategicMap.centres';
import { checkedFind, checkedSettings } from './strategicMap.config';
import { MAP_LIMITS, TYPE_OF_LEAD } from './strategicMap.constants';
import { contactOfMatch } from './strategicMap.contact';
import { exportNearby } from './strategicMap.export';
import { spotOf } from './strategicMap.find';
import { wholeRecord } from './strategicMap.identity';
import { readNearbyPdf } from './strategicMap.import';
import { StrategicMapModel, type MapCentre, type MapDoc } from './strategicMap.model';
import { centreSide, refreshMap, scoreRecord, stageOutcomes, type MapRequest } from './strategicMap.refresh';
import { measureRoutes } from './strategicMap.routes';
import { mapSettings, saveMapSettings } from './strategicMap.settings';
import { allMatches, anchorRows, matchFacets, matchRows, matchesOf, stageTones } from './strategicMap.tables';
import { areaUserView, centreView, isLocated, mapView, matchView, optionView, pinView, recordView, settingsView } from './strategicMap.view';

/**
 * Everything the Onboarding portal, the CRM, the CRM app and the MCP tools ask
 * of nearby mapping. They all call these functions, so a rule here holds
 * everywhere.
 */

type Query = TableQueryInput | null | undefined;

const mapOf = (anchorId: string) => StrategicMapModel.findOne({ anchor_id: anchorId }).lean<MapDoc>();

async function viewOf(viewer: StrategicViewer, anchor: StrategicEntityDoc, map: MapDoc | null) {
  return mapView(anchor, map, viewer, await mapSettings(), map ? await matchFacets(map.anchor_id, viewer) : undefined);
}

/** A map somebody has already made, with a centre to measure from. */
async function madeMap(viewer: StrategicViewer, anchorId: string): Promise<{ anchor: StrategicEntityDoc; map: MapDoc; centre: MapCentre }> {
  const anchor = await seenRecord(viewer, anchorId);
  const map = await mapOf(anchorId);
  if (!map?.centre) throw badInput('Find nearby matches first; this record has no mapping centre yet.');
  return { anchor, map, centre: map.centre };
}

async function refreshed(viewer: StrategicViewer, anchorId: string, request: MapRequest, action: string) {
  const record = await seenRecord(viewer, anchorId);
  const { default_radius_km } = await mapSettings();
  const { map, anchor } = await refreshMap(record, request, { actor: await actorOfViewer(viewer), instagram: 'READ', default_radius_km });
  await auditFor(viewer, { action, entity_id: String(anchor._id), detail: map.message || `${map.radius_km} km around ${map.centre?.source}: ${map.total}` });
  return viewOf(viewer, anchor, map);
}

async function shortlistViews(viewer: StrategicViewer, rows: readonly StrategicShortlistDoc[]) {
  const found = await entitiesByIds(rows.flatMap((row) => row.entity_ids));
  const records = new Map(found.filter((entity) => isInCity(viewer, entity)).map((entity) => [String(entity._id), recordView(entity)]));
  return rows.map((row) => ({
    id: String(row._id),
    name: row.name,
    anchor_id: row.anchor_id,
    note: row.note,
    records: row.entity_ids.map((id) => records.get(id)).filter((record) => record !== undefined),
    created_by: row.created_by?.name ?? '',
    created_at: row.created_at.toISOString(),
  }));
}

export interface NearbyShortlistInput {
  id?: string | null;
  name: string;
  anchor_id: string;
  record_ids: readonly string[];
  note?: string | null;
}

export const strategicMapService = {
  /* ------------------------------- reading ------------------------------ */

  async anchors(viewer: StrategicViewer, type: StrategicType, query: Query) {
    const { docs, total, page, page_size } = await anchorRows(type, query, viewer);
    const rows = docs.map((row) => ({
      record: recordView(row),
      status: row.status,
      location_verified: isLocated(row.map),
      centre_label: row.map?.centre?.label ?? '',
      centre_source: row.map?.centre?.source ?? null,
      radius_km: row.map?.refreshed_at ? row.map.radius_km : null,
      total: row.total,
      level: row.map?.area?.level ?? null,
      users: row.map?.area?.users ?? null,
      refreshed_at: row.map?.refreshed_at?.toISOString() ?? null,
    }));
    return { rows, total, page, page_size };
  },

  async map(viewer: StrategicViewer, anchorId: string) {
    return viewOf(viewer, await seenRecord(viewer, anchorId), await mapOf(anchorId));
  },

  /** The map of the record a CRM lead is, for its Nearby tab. Opening it looks for nothing new. */
  async forLead(viewer: StrategicViewer, leadType: CrmLeadEntityType, leadId: string) {
    const entity = await entityForLead(TYPE_OF_LEAD[leadType], leadId);
    assertInCity(viewer, entity);
    return viewOf(viewer, entity, await mapOf(String(entity._id)));
  },

  async matches(viewer: StrategicViewer, anchorId: string, query: Query) {
    await seenRecord(viewer, anchorId);
    const [{ docs, total, page, page_size }, toneOf] = await Promise.all([matchRows(anchorId, query, viewer), stageTones()]);
    return { rows: docs.map((row) => matchView(row, toneOf)), total, page, page_size };
  },

  async pins(viewer: StrategicViewer, anchorId: string, query: Query) {
    const anchor = await seenRecord(viewer, anchorId);
    const map = await mapOf(anchorId);
    const { rows, total } = await allMatches(anchorId, query, viewer, MAP_LIMITS.pins);
    return { anchor: recordView(anchor), centre: map?.centre ? centreView(map.centre, viewer) : null, radius_km: map?.radius_km ?? MAP_LIMITS.radiusKm.default, pins: rows.map(pinView), total };
  },

  /** Who the zone's user count is made of. Names are personal, so it is for managers and every read is recorded. */
  async areaUsers(viewer: StrategicViewer, anchorId: string, query: Query) {
    const { map, centre } = await madeMap(viewer, anchorId);
    const { docs, total, page, page_size } = await areaUserRows(await areaScope(centre, map.radius_km), query);
    await auditFor(viewer, { action: 'VIEW_AREA_USERS', entity_id: anchorId, detail: `${total} members within ${map.radius_km} km` });
    return { rows: docs.map(areaUserView), total, page, page_size };
  },

  /* ------------------------------- centre ------------------------------- */

  /** Every address on offer. It can show a person's own address, so reading it is recorded. */
  async centres(viewer: StrategicViewer, anchorId: string, refresh: boolean) {
    const anchor = await wholeRecord(await seenRecord(viewer, anchorId));
    const id = String(anchor._id);
    const { options, instagram } = await centreOptions(anchor, refresh ? 'REFRESH' : 'READ');
    await auditFor(viewer, { action: 'VIEW_ADDRESSES', entity_id: id, detail: `${options.length} addresses` });
    const map = await mapOf(id);
    return { anchor: recordView(anchor), options: options.map((option) => optionView(option, map?.centre?.key ?? null)), instagram };
  },

  /** Where one of those addresses is. The list itself is not touched until somebody maps from it. */
  async resolveCentre(viewer: StrategicViewer, anchorId: string, key: string | null) {
    const anchor = await wholeRecord(await seenRecord(viewer, anchorId));
    const { options } = await centreOptions(anchor, key?.startsWith('instagram:') ? 'READ' : 'SKIP');
    const wanted = key ? options.filter((option) => option.key === key) : options;
    if (key && wanted.length === 0) throw badInput('That address is no longer on this record. Pick another one.');
    const centre = await firstPlaced(wanted);
    await auditFor(viewer, { action: 'RESOLVE_CENTRE', entity_id: String(anchor._id), detail: centre?.source ?? 'not found' });
    return { anchor: recordView(anchor), resolved: centre !== null, centre: centre && centreView(centre, viewer) };
  },

  /* ------------------------------- finding ------------------------------ */

  async find(viewer: StrategicViewer, input: unknown) {
    const { anchor_id, ...request } = checkedFind(input);
    return refreshed(viewer, anchor_id, request, 'FIND_NEARBY');
  },

  /** The same question again, against the CRM as it is now. */
  refresh: (viewer: StrategicViewer, anchorId: string) => refreshed(viewer, anchorId, {}, 'REFRESH_NEARBY'),

  async measure(viewer: StrategicViewer, anchorId: string, recordIds: readonly string[]) {
    const { map } = await madeMap(viewer, anchorId);
    const notes = await measureRoutes(map, recordIds);
    await auditFor(viewer, { action: 'MEASURE_NEARBY', entity_id: anchorId, detail: `${recordIds.length} places` });
    const [rows, toneOf] = await Promise.all([matchesOf(anchorId, recordIds, viewer), stageTones()]);
    return { matches: rows.map((row) => matchView(row, toneOf)), notes };
  },

  /** The rule-based score of any record against a map's centre, worked out from the CRM as it is now. */
  async score(viewer: StrategicViewer, anchorId: string, recordId: string) {
    if (anchorId === recordId) throw badInput('Pick two different records.');
    const { anchor, map, centre } = await madeMap(viewer, anchorId);
    const profile = await loadProfile(await seenRecord(viewer, recordId));
    const spot = spotOf(profile);
    if (!spot) throw badInput('Location verification required: this record has no verified location to measure to.');
    const distance_km = distanceKm(centre, spot.point);
    const result = scoreRecord(centreSide(await loadProfile(anchor), centre), profile, { ...spot, distance_km }, await stageOutcomes(profile.type));
    return {
      anchor: recordView(anchor),
      record: recordView(profile.entity),
      distance_km: Math.round(distance_km * 1000) / 1000,
      distance_approximate: spot.precision !== 'EXACT' || centre.precision !== 'EXACT',
      inside_radius: distance_km <= map.radius_km,
      ...result,
    };
  },

  /* ------------------------------- contact ------------------------------ */

  /** Opening a contact is recorded with who opened it before it is shown. */
  async contact(viewer: StrategicViewer, anchorId: string, recordId: string) {
    await seenRecord(viewer, anchorId);
    const [match] = await matchesOf(anchorId, [recordId], viewer);
    if (!match) throw notFound('Nearby record');
    await auditFor(viewer, { action: 'VIEW_CONTACT', entity_id: recordId });
    return { match: matchView(match, await stageTones()), ...(await contactOfMatch(match)) };
  },

  /* -------------------------------- files ------------------------------- */

  async export(viewer: StrategicViewer, anchorId: string, format: ExportFormat, query: Query) {
    const anchor = await seenRecord(viewer, anchorId);
    return exportNearby(viewer, anchor, await mapOf(anchorId), { query, format }, (detail) => auditFor(viewer, { action: 'EXPORT_NEARBY', entity_id: anchorId, detail }));
  },

  async readPdf(viewer: StrategicViewer, anchorId: string, base64: string) {
    const anchor = await seenRecord(viewer, anchorId);
    const answer = await readNearbyPdf(viewer, anchor, await mapOf(anchorId), base64);
    await auditFor(viewer, { action: 'READ_NEARBY_PDF', entity_id: anchorId, detail: `${answer.rows.length} known, ${answer.unmatched_total} unknown` });
    return answer;
  },

  /* ----------------------------- shortlists ----------------------------- */

  async shortlists(viewer: StrategicViewer, anchorId: string) {
    await seenRecord(viewer, anchorId);
    return shortlistViews(viewer, await shortlistsOf(anchorId));
  },

  async saveShortlist(viewer: StrategicViewer, { record_ids, ...input }: NearbyShortlistInput) {
    return (await shortlistViews(viewer, [await saveShortlist(viewer, { ...input, entity_ids: record_ids }, seenRecord)]))[0];
  },

  /* ------------------------------ settings ------------------------------ */

  async settings() {
    return settingsView(await mapSettings());
  },

  async saveSettings(viewer: StrategicViewer, input: unknown) {
    const saved = await saveMapSettings(checkedSettings(input), await actorOfViewer(viewer));
    const rhythm = saved.auto_refresh ? `every ${saved.every_days} days at ${saved.run_time}` : 'off';
    await auditFor(viewer, { action: 'UPDATE_NEARBY_SETTINGS', detail: `${rhythm}, ${saved.default_radius_km} km` });
    return settingsView(saved);
  },
};
