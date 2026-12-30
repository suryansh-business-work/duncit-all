import { GraphQLError } from 'graphql';
import type { QualityActor } from '@modules/crm/leadQuality/leadQualityConfig.service';
import { leadStageService } from '@modules/crm/leadStage/leadStage.service';
import { stageKey, type StageOutcome } from '@modules/crm/leadStage/leadStage.rules';
import { categoryFilter, inCategory } from '@modules/crm/strategic/strategic.category';
import { badInput } from '@modules/crm/strategic/strategic.config';
import { RECORD_LEAD_TYPE, type RecordType } from '@modules/crm/strategic/strategic.constants';
import type { StrategicEntityDoc } from '@modules/crm/strategic/strategic.model';
import { hasContact, loadProfile, sideOf, type StrategicProfile } from '@modules/crm/strategic/strategic.profile';
import { inSequence } from '@utils/in-sequence';
import { areaScope, countAreaUsers } from './strategicMap.area';
import { centreOptions, defaultCentre, placeCentre, type InstagramRead } from './strategicMap.centres';
import { MAP_LIMITS, NEARBY_TYPES, type NearbyType } from './strategicMap.constants';
import { recordsNear, type NearbyRecord } from './strategicMap.find';
import { identityKeys, withoutDuplicates, wholeRecord } from './strategicMap.identity';
import { StrategicMapModel, StrategicMatchModel, type MapArea, type MapCentre, type MapDoc, type MatchDoc } from './strategicMap.model';
import { levelOf } from './strategicMap.readiness';
import { ruleScore } from './strategicMap.score';
import { mapSettings } from './strategicMap.settings';

/**
 * Making, or making again, the list of who is around one record. Every write is
 * an update of the same row for the same pair, so doing it twice changes
 * nothing, and a row that no longer belongs is taken out. The CRM is only read.
 */

export interface MapRequest {
  /** Null keeps the address chosen before, or picks the first that can be placed. */
  centre_key?: string | null;
  radius_km?: number | null;
  types?: readonly NearbyType[] | null;
  category_ids?: readonly string[] | null;
}

export interface MapRun {
  actor: QualityActor;
  instagram: InstagramRead;
  default_radius_km: number;
  run_id?: string;
}

const busy = () => new GraphQLError('This list is being updated right now. Try again in a moment.', { extensions: { code: 'CONFLICT' } });

/** Take the map for one writer. A lock left behind by a crash runs out by itself. */
async function lockMap(anchor_id: string): Promise<MapDoc> {
  const now = new Date();
  try {
    return (await StrategicMapModel.findOneAndUpdate(
      { anchor_id, $or: [{ locked_until: null }, { locked_until: { $lt: now } }] },
      { $set: { locked_until: new Date(now.getTime() + MAP_LIMITS.lockMs) } },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    ).lean<MapDoc>()) as MapDoc;
  } catch (error) {
    // The row exists and is taken, so the upsert tried to add a second one.
    if ((error as { code?: number }).code === 11000) throw busy();
    throw error;
  }
}

async function chooseCentre(entity: StrategicEntityDoc, before: MapCentre | null, key: string | null, read: InstagramRead): Promise<MapCentre | null> {
  const wanted = key ?? before?.key ?? null;
  const { options } = await centreOptions(entity, wanted?.startsWith('instagram:') ? read : 'SKIP');
  if (!wanted) return defaultCentre(options);
  const option = options.find((row) => row.key === wanted);
  // An address picked earlier stays usable after its post or lead field is gone.
  const kept = before?.key === wanted ? before : null;
  if (!option && !kept) throw badInput('That address is no longer on this record. Pick another one.');
  return (option ? await placeCentre(option) : null) ?? kept;
}

/** The outcome each stage name of a lead type stands for. */
export async function stageOutcomes(type: RecordType): Promise<(status: unknown) => StageOutcome> {
  const stages = new Map((await leadStageService.cached(RECORD_LEAD_TYPE[type])).map((stage) => [stageKey(stage.name), stage.outcome as StageOutcome]));
  // A stage renamed away is still a lead somebody has to close.
  return (status) => stages.get(stageKey(typeof status === 'string' ? status : '')) ?? 'OPEN';
}

export const leadQualityScore = ({ lead, entity }: StrategicProfile): number | null => (lead?.quality as { score?: number } | null | undefined)?.score ?? entity.quality_score ?? null;

/** The centre's own facts, as exact as the address that was picked. */
export const centreSide = (anchor: StrategicProfile, centre: Pick<MapCentre, 'precision'>) => ({ ...sideOf(anchor), precision: centre.precision });

export function scoreRecord(anchor: ReturnType<typeof centreSide>, profile: StrategicProfile, spot: Pick<NearbyRecord, 'precision' | 'distance_km'>, outcomeOf: (status: unknown) => StageOutcome) {
  const { lead, entity } = profile;
  return ruleScore(anchor, { ...sideOf(profile), precision: spot.precision }, spot.distance_km, {
    quality_score: leadQualityScore(profile),
    onboarding_status: entity.onboarding_status,
    outcome: lead ? outcomeOf(lead.lead_status) : null,
  });
}

interface Found {
  kept: NearbyRecord;
  same: NearbyRecord[];
}

type Near = (type: NearbyType) => ReturnType<typeof recordsNear>;

/** Each type is read once for one mapping, however many ask for it. */
function nearReader(centre: MapCentre, radiusKm: number): Near {
  const read = new Map<NearbyType, ReturnType<typeof recordsNear>>();
  return (type) => {
    const before = read.get(type);
    if (before) return before;
    const next = recordsNear(type, centre, radiusKm);
    read.set(type, next);
    return next;
  };
}

/** The businesses of one type around the anchor, each once and without the anchor itself. */
async function businessesNear(type: NearbyType, anchor: StrategicProfile, centre: MapCentre, near: Near) {
  const { records, truncated } = await near(type);
  const anchorId = String(anchor.entity._id);
  const own = type === anchor.type ? (await identityKeys(type, [anchor]))[0] : new Set<string>();
  // The anchor stands among its own kind, so its duplicates are recognised and left out with it.
  const self = { id: anchorId, partner_id: anchor.entity.partner_id ?? null, keys: own, point: centre, precision: centre.precision };
  const others = records.filter((record) => record.id !== anchorId);
  const found = withoutDuplicates<NearbyRecord | typeof self>([self, ...others])
    .map(({ kept, same }) => [kept, ...same])
    .filter((group): group is NearbyRecord[] => group.every((record) => record.id !== anchorId));
  return { groups: found, truncated };
}

async function findType(type: NearbyType, anchor: StrategicProfile, centre: MapCentre, map: Pick<MapDoc, 'category_ids'>, near: Near) {
  const [{ groups, truncated }, filter] = await Promise.all([businessesNear(type, anchor, centre, near), categoryFilter(map)]);
  const found = groups
    .filter((group) => group.some((record) => inCategory(record.entity, filter)))
    .map(([kept, ...same]): Found => ({ kept, same }))
    .sort((one, two) => one.kept.distance_km - two.kept.distance_km);
  return { found: found.slice(0, MAP_LIMITS.perType), truncated: truncated || found.length > MAP_LIMITS.perType };
}

/**
 * Onboarded hosts or venues in the zone, the anchor among them when it is one,
 * and the leads still to be onboarded. The list's own type and category choices
 * do not change what a zone holds.
 */
async function zoneSupply(type: 'HOST' | 'VENUE', anchor: StrategicProfile, centre: MapCentre, near: Near) {
  const { groups } = await businessesNear(type, anchor, centre, near);
  const onboarded = groups.filter((group) => group.some((record) => record.entity.onboarding_status === 'ONBOARDED')).length;
  const itself = anchor.type === type && anchor.entity.onboarding_status === 'ONBOARDED' ? 1 : 0;
  return { ready: onboarded + itself, leads: groups.length - onboarded };
}

async function countZone(anchor: StrategicProfile, centre: MapCentre, radiusKm: number, near: Near, now: Date): Promise<MapArea> {
  const [hosts, venues, scope, settings] = [await zoneSupply('HOST', anchor, centre, near), await zoneSupply('VENUE', anchor, centre, near), await areaScope(centre, radiusKm), await mapSettings(now)];
  const people = await countAreaUsers(scope);
  const counts = { hosts: hosts.ready, venues: venues.ready, users: people.users };
  return { ...counts, ...people, host_leads: hosts.leads, venue_leads: venues.leads, level: levelOf(counts, settings), counted_at: now };
}

const fixed = (value: number) => value.toFixed(5);
export const routeKey = (centre: { lat: number; lng: number }, target: { lat: number; lng: number }) => [centre.lat, centre.lng, target.lat, target.lng].map(fixed).join(',');

/** One found record as its row. Travel times are kept while both ends stay where they were. */
function rowOf({ kept, same }: Found, context: { anchorId: string; side: ReturnType<typeof centreSide>; centre: MapCentre; outcomeOf: (status: unknown) => StageOutcome; before: ReadonlyMap<string, MatchDoc>; now: Date }) {
  const { entity, profile, point, precision, distance_km } = kept;
  const { anchorId, side, centre, outcomeOf, before, now } = context;
  const { score, breakdown, rules_version } = scoreRecord(side, profile, kept, outcomeOf);
  const leads = [...new Set([kept, ...same].map((record) => record.entity.lead_id).filter((id) => id !== null && id !== undefined))];
  const [lead_id = null, ...also_lead_ids] = leads;
  const route_key = routeKey(centre, point);
  const routes = before.get(kept.id)?.route_key === route_key ? {} : { driving: null, walking: null, route_key };
  const set: Record<string, unknown> = {
    entity_type: entity.entity_type,
    lead_id,
    partner_id: entity.partner_id ?? null,
    also_lead_ids,
    name: entity.name,
    category: entity.category,
    topics: [...entity.topics],
    city: entity.city,
    area: entity.area,
    address: entity.place?.address || [entity.area, entity.city].filter(Boolean).join(', '),
    ...point,
    precision,
    onboarding_status: entity.onboarding_status,
    distance_km: Math.round(distance_km * 1000) / 1000,
    approximate: precision !== 'EXACT' || centre.precision !== 'EXACT',
    score,
    breakdown,
    rules_version,
    has_contact: hasContact(profile),
    last_seen_at: now,
    ...routes,
  };
  return { updateOne: { filter: { anchor_id: anchorId, target_id: kept.id }, update: { $set: set, $setOnInsert: { first_seen_at: now } }, upsert: true } };
}

async function writeMatches(anchor: StrategicProfile, centre: MapCentre, map: Pick<MapDoc, 'radius_km' | 'category_ids' | 'types'>, now: Date) {
  const anchorId = String(anchor.entity._id);
  const side = centreSide(anchor, centre);
  const before = new Map((await StrategicMatchModel.find({ anchor_id: anchorId }).select('target_id route_key').lean<MatchDoc[]>()).map((row) => [row.target_id, row]));
  const near = nearReader(centre, map.radius_km);
  const perType = await inSequence(NEARBY_TYPES.filter((type) => map.types.includes(type)), async (type) => {
    const [{ found, truncated }, outcomeOf] = await Promise.all([findType(type, anchor, centre, map, near), stageOutcomes(type)]);
    return { ops: found.map((row) => rowOf(row, { anchorId, side, centre, outcomeOf, before, now })), truncated };
  });
  const ops = perType.flatMap((row) => row.ops);
  if (ops.length > 0) await StrategicMatchModel.bulkWrite(ops, { ordered: false });
  await StrategicMatchModel.deleteMany({ anchor_id: anchorId, target_id: { $nin: ops.map((op) => op.updateOne.filter.target_id) } });
  const area = await countZone(anchor, centre, map.radius_km, near, now);
  return { total: ops.length, truncated: perType.some((row) => row.truncated), area };
}

/**
 * Map one record. An address picked before stays usable when Google is silent;
 * with none that can be placed the map says the location needs checking and
 * nothing is guessed.
 */
export async function refreshMap(record: StrategicEntityDoc, request: MapRequest, run: MapRun): Promise<{ map: MapDoc; anchor: StrategicEntityDoc }> {
  const anchor = await wholeRecord(record);
  const anchor_id = String(anchor._id);
  const before = await lockMap(anchor_id);
  const save = async (set: Record<string, unknown>) =>
    (await StrategicMapModel.findOneAndUpdate({ anchor_id }, { $set: { ...set, locked_until: null, ...(run.run_id ? { run_id: run.run_id } : {}) } }, { new: true }).lean<MapDoc>()) as MapDoc;
  const now = new Date();
  try {
    const centre = await chooseCentre(anchor, before.centre ?? null, request.centre_key ?? null, run.instagram);
    if (!centre) return { anchor, map: await save({ status: 'UNRESOLVED', message: 'LOCATION_UNVERIFIED', attempted_at: now }) };
    const config = {
      radius_km: request.radius_km ?? (before.refreshed_at ? before.radius_km : run.default_radius_km),
      types: [...(request.types ?? (before.types as NearbyType[]))],
      category_ids: [...(request.category_ids ?? before.category_ids)],
    };
    const result = await writeMatches(await loadProfile(anchor), centre, config, now);
    return { anchor, map: await save({ ...config, ...result, centre, status: 'READY', message: '', attempted_at: now, refreshed_at: now, refreshed_by: run.actor }) };
  } catch (error) {
    await StrategicMapModel.updateOne({ anchor_id }, { $set: { locked_until: null } });
    throw error;
  }
}
