import { Types } from 'mongoose';
import { logs } from '@observability/log';
import type { GeoPoint } from '@modules/platform/location/location.geo';
import { toGeoJson } from '@modules/crm/leadGeo/leadGeo.place';
import { leadModel, type StoredLead } from '@modules/crm/leadQuality/leadQuality.lead';
import { LEAD_NAME_FIELDS } from '@modules/crm/crm/leadModels';
import type { LeadCandidateDoc } from '@modules/crm/leadResearch/leadResearch.model';
import { StrategicMapModel, StrategicMatchModel } from '@modules/crm/strategicMap/strategicMap.model';
import { inSequence } from '@utils/in-sequence';
import { isStrategicType, RECORD_LEAD_TYPE, STRATEGIC_LIMITS, type RecordType, type StrategicType } from './strategic.constants';
import { notFound } from './strategic.config';
import {
  StrategicEntityModel,
  StrategicEvidenceModel,
  StrategicJobModel,
  StrategicRelationModel,
  StrategicScheduleModel,
  StrategicShortlistModel,
  type StrategicEntityDoc,
  type StrategicPlace,
} from './strategic.model';
import { categoryNames, duncitHistory, historyKeyOf, loadPartners, partnerVersions, type PartnerHistory, type PartnerRecord } from './strategic.partners';

/**
 * One entity per real host, venue or community, whatever it is known as today:
 * a candidate that becomes a lead, or a lead that becomes a partner, keeps its
 * entity (and so its connections) instead of starting a second one.
 */

const SYNC_BATCH = 500;
const str = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');
/** A stored reference as text; null when there is none. */
const refText = (value: unknown): string | null => (value ? (value as Types.ObjectId).toString() : null);
const list = (value: unknown): string[] => (Array.isArray(value) ? value.map((item) => (typeof item === 'string' ? item.trim() : String(item))).filter(Boolean) : []);
const topicsOf = (names: readonly string[]) => [...new Set(names.map((name) => name.trim().toLowerCase()).filter(Boolean))].slice(0, 40);

export const pointOf = (entity: Pick<StrategicEntityDoc, 'geo'> | null | undefined): GeoPoint | null => {
  const [lng, lat] = entity?.geo?.coordinates ?? [];
  return typeof lat === 'number' && typeof lng === 'number' ? { lat, lng } : null;
};

export interface Located {
  point: GeoPoint;
  place: StrategicPlace;
}

/** The `$set` that puts an entity on the map. */
export const locatedSet = (located: Located) => ({ geo: toGeoJson(located.point), place: located.place });

export async function entityById(id: string): Promise<StrategicEntityDoc> {
  const doc = Types.ObjectId.isValid(id) ? await StrategicEntityModel.findById(id).lean<StrategicEntityDoc>() : null;
  if (!doc) throw notFound('Strategic record');
  return doc;
}

export const entitiesByIds = (ids: readonly string[]) => StrategicEntityModel.find({ _id: { $in: [...ids] } }).lean<StrategicEntityDoc[]>();

type Ref = 'partner_id' | 'lead_id' | 'candidate_id';

/**
 * Create or update the entity a reference names. Two callers racing to create
 * the same one meet the unique index; the loser's write becomes the update.
 */
export async function upsertEntity(type: RecordType, ref: Ref, id: string, set: Record<string, unknown>): Promise<StrategicEntityDoc> {
  const write = () =>
    StrategicEntityModel.findOneAndUpdate({ entity_type: type, [ref]: id }, { $set: set }, { upsert: true, new: true, setDefaultsOnInsert: true }).lean<StrategicEntityDoc>();
  try {
    return (await write()) as StrategicEntityDoc;
  } catch (error) {
    if ((error as { code?: number }).code !== 11000) throw error;
    return (await write()) as StrategicEntityDoc;
  }
}

/* ------------------------------ partners ------------------------------ */

/** A venue's own saved coordinates, or the venue a host's or community's completed pods were mostly held at. */
export function partnerPlace(partner: PartnerRecord, history: PartnerHistory | undefined, now: Date): Located | null {
  const base = { district: '', verified_at: now, precision: 'EXACT' as const };
  if (partner.point) {
    const { address, state, postal_code, name } = partner;
    return { point: partner.point, place: { ...base, address, state, postal_code, label: name, source: 'BUSINESS_COORDINATES', centre_kind: 'PERMANENT' } };
  }
  const venue = history?.top_venue;
  if (!venue) return null;
  const { address, state, postal_code, name } = venue;
  return { point: venue.point, place: { ...base, address, state, postal_code, label: name, source: 'EVENT_VENUE', centre_kind: 'HISTORICAL_EVENT' } };
}

function partnerSet(partner: PartnerRecord, history: PartnerHistory | undefined, now: Date): Record<string, unknown> {
  const located = partnerPlace(partner, history, now);
  const { category_names } = partner;
  return {
    user_ids: partner.user_ids,
    name: partner.name,
    category: category_names.at(-1) ?? partner.venue_type,
    super_category_id: partner.super_category_id,
    category_ids: partner.category_ids,
    topics: topicsOf([...category_names, partner.venue_type]),
    city: partner.city || history?.top_venue?.city || '',
    area: partner.area || history?.top_venue?.area || '',
    onboarding_status: partner.status,
    synced_at: partner.updated_at,
    ...(located?.place.source === 'BUSINESS_COORDINATES' ? locatedSet(located) : {}),
  };
}

/** An event venue places a partner only until something better has: it never replaces an address of their own. */
async function placeAtEventVenue(entity: StrategicEntityDoc, partner: PartnerRecord, history: PartnerHistory | undefined, now: Date): Promise<StrategicEntityDoc> {
  const located = partner.point ? null : partnerPlace(partner, history, now);
  const replaceable = !entity.geo || ['EVENT_VENUE', 'LOCALITY'].includes(entity.place?.source ?? '');
  if (!located || !replaceable) return entity;
  const set = locatedSet(located);
  await StrategicEntityModel.updateOne({ _id: entity._id }, { $set: set });
  return { ...entity, ...set };
}

export async function syncPartnerRows(type: StrategicType, ids: readonly string[]): Promise<StrategicEntityDoc[]> {
  const partners = await loadPartners(type, ids);
  const history = await duncitHistory(type, partners.map((partner) => historyKeyOf(type, partner)));
  const now = new Date();
  return Promise.all(
    partners.map(async (partner) => {
      const seen = history.get(historyKeyOf(type, partner));
      return placeAtEventVenue(await upsertEntity(type, 'partner_id', partner.id, partnerSet(partner, seen, now)), partner, seen, now);
    })
  );
}

/**
 * Bring the partner entities of one type level with the partner records: new
 * and edited partners are copied again, and one that left onboarding (rejected,
 * switched off, deleted) stops being listed as an anchor.
 */
export async function syncPartners(type: StrategicType): Promise<number> {
  const [versions, known] = await Promise.all([
    partnerVersions(type),
    StrategicEntityModel.find({ entity_type: type, partner_id: { $ne: null } })
      .select('partner_id synced_at onboarding_status')
      .lean<Array<Pick<StrategicEntityDoc, 'partner_id' | 'synced_at' | 'onboarding_status'>>>(),
  ]);
  const syncedAt = new Map(known.map((row) => [String(row.partner_id), row.synced_at?.getTime() ?? 0]));
  const stale = versions.filter((row) => (syncedAt.get(row.id) ?? -1) < row.updated_at.getTime()).map((row) => row.id);
  const current = new Set(versions.map((row) => row.id));
  const gone = known.filter((row) => row.onboarding_status !== 'NOT_ONBOARDED' && !current.has(String(row.partner_id))).map((row) => row.partner_id);
  if (gone.length > 0) {
    await StrategicEntityModel.updateMany({ entity_type: type, partner_id: { $in: gone } }, { $set: { onboarding_status: 'NOT_ONBOARDED', synced_at: null } });
  }
  if (stale.length > 0) await syncPartnerRows(type, stale.slice(0, SYNC_BATCH));
  return stale.length;
}

/* -------------------------------- leads ------------------------------- */

const LEAD_TOPICS: Readonly<Record<RecordType, readonly string[]>> = {
  HOST: ['interests', 'tags'],
  VENUE: ['event_suitability', 'venue_types', 'tags'],
  COMMUNITY: ['interests', 'community_type', 'tags'],
  CREATOR: ['niches', 'tags'],
  ECOMM: ['product_categories', 'business_type', 'tags'],
};

const LEAD_PRECISION = { PIN: 'EXACT', AREA: 'AREA' } as const;

/** Where the CRM's own map places a lead. A lead it could only place by city has no place here. */
export function leadLocated(lead: StoredLead, now: Date): Located | null {
  const precision = LEAD_PRECISION[lead.geo_precision as keyof typeof LEAD_PRECISION];
  const point = pointOf(lead as unknown as StrategicEntityDoc);
  if (!precision || !point) return null;
  const address = str(lead.full_address) || [str(lead.area), str(lead.city)].filter(Boolean).join(', ');
  return {
    point,
    place: {
      address,
      district: '',
      state: '',
      postal_code: '',
      precision,
      source: precision === 'EXACT' ? 'CRM_ADDRESS' : 'LOCALITY',
      centre_kind: precision === 'EXACT' ? 'VERIFIED_VENUE' : 'APPROXIMATE',
      label: '',
      verified_at: now,
    },
  };
}

interface LeadQualitySummary {
  score?: number;
  qualification?: string;
}

function leadSet(type: RecordType, lead: StoredLead, names: ReadonlyMap<string, string>): Record<string, unknown> {
  const category_ids = [...new Set([...list(lead.category_ids), ...list(lead.sub_category_ids)])];
  const superId = refText(lead.super_category_id);
  const labels = [superId, ...category_ids].map((id) => names.get(id ?? '') ?? '').filter(Boolean);
  const words = LEAD_TOPICS[type].flatMap((field) => (Array.isArray(lead[field]) ? list(lead[field]) : [str(lead[field])])).filter(Boolean);
  const quality = (lead.quality ?? {}) as LeadQualitySummary;
  return {
    name: str(lead[LEAD_NAME_FIELDS[RECORD_LEAD_TYPE[type]]]) || 'Lead',
    category: labels.at(-1) ?? words[0] ?? '',
    super_category_id: superId,
    category_ids,
    topics: topicsOf([...labels, ...words]),
    city: str(lead.city),
    area: str(lead.area),
    quality_score: quality.score ?? null,
    qualification: quality.qualification ?? '',
  };
}

const onboardedPartner = (lead: StoredLead) => (lead.onboarded_partner as { partner_id?: string } | null | undefined)?.partner_id ?? null;

/**
 * The entity of each lead, made or refreshed. A lead already linked to a
 * partner answers with the partner's entity, and a place research proved more
 * exactly than the CRM's own is left alone.
 */
export async function syncLeads(type: RecordType, leads: readonly StoredLead[]): Promise<StrategicEntityDoc[]> {
  const names = await categoryNames([...new Set(leads.flatMap((lead) => [refText(lead.super_category_id), ...list(lead.category_ids), ...list(lead.sub_category_ids)]).filter((id) => id !== null))]);
  const known = await StrategicEntityModel.find({ entity_type: type, lead_id: { $in: leads.map((lead) => String(lead._id)) } }).lean<StrategicEntityDoc[]>();
  const byLead = new Map(known.map((entity) => [entity.lead_id, entity]));
  const now = new Date();
  return Promise.all(
    leads.map(async (lead) => {
      const id = String(lead._id);
      const set = leadSet(type, lead, names);
      const partnerId = onboardedPartner(lead);
      const { quality_score, qualification } = set;
      if (isStrategicType(type) && partnerId) return linkLead(type, partnerId, id, { quality_score, qualification });
      const entity = byLead.get(id);
      if (entity?.partner_id) return upsertEntity(type, 'lead_id', id, { quality_score, qualification });
      const located = entity?.place?.precision === 'EXACT' ? null : leadLocated(lead, now);
      return upsertEntity(type, 'lead_id', id, { ...set, ...(located ? locatedSet(located) : {}) });
    })
  );
}

export async function entityForLead(type: RecordType, leadId: string): Promise<StrategicEntityDoc> {
  const lead = Types.ObjectId.isValid(leadId) ? await leadModel(RECORD_LEAD_TYPE[type]).findById(leadId).lean() : null;
  if (!lead) throw notFound('CRM lead');
  const [entity] = await syncLeads(type, [lead]);
  return entity;
}

/* ----------------------------- candidates ----------------------------- */

export async function entityForCandidate(type: StrategicType, candidate: LeadCandidateDoc, located: Located | null, extra: Record<string, unknown> = {}): Promise<StrategicEntityDoc> {
  const result = (candidate.result ?? {}) as LeadQualitySummary;
  return upsertEntity(type, 'candidate_id', String(candidate._id), {
    name: candidate.name,
    category: candidate.category ?? '',
    topics: topicsOf([candidate.category ?? '']),
    city: candidate.city ?? '',
    area: candidate.area ?? '',
    quality_score: candidate.score ?? null,
    qualification: result.qualification ?? candidate.qualification ?? '',
    ...extra,
    ...(located ? locatedSet(located) : {}),
  });
}

/* ------------------------------- merging ------------------------------ */

export const pairOf = (one: string, two: string) => {
  const [a_id, b_id] = one < two ? [one, two] : [two, one];
  return { a_id, b_id, pair_key: `${a_id}:${b_id}` };
};

/** Re-point one connection at the surviving entity; joins the connection that is already there, if any. */
async function moveRelation(row: { _id: unknown; a_id: string; b_id: string; job_ids: string[] }, keep: string, drop: string): Promise<void> {
  const other = row.a_id === drop ? row.b_id : row.a_id;
  const twin = other === keep ? null : await StrategicRelationModel.findOne({ pair_key: pairOf(keep, other).pair_key }).select('_id').lean();
  if (other === keep || twin) {
    await StrategicRelationModel.deleteOne({ _id: row._id });
    if (twin) await StrategicRelationModel.updateOne({ _id: twin._id }, { $addToSet: { job_ids: { $each: row.job_ids } } });
    return;
  }
  // The scores named the old sides; the next scoring writes them for the new ones.
  await StrategicRelationModel.updateOne({ _id: row._id }, { $set: { ...pairOf(keep, other), a_to_b: null, b_to_a: null } });
}

/**
 * The map of nearby records follows the survivor unless it already has one, and
 * lists that named the other record name the survivor instead, once.
 */
async function moveNearbyMaps(keep: string, drop: string): Promise<void> {
  if (await StrategicMapModel.exists({ anchor_id: keep })) {
    await Promise.all([StrategicMapModel.deleteOne({ anchor_id: drop }), StrategicMatchModel.deleteMany({ anchor_id: drop })]);
  } else {
    await Promise.all([
      StrategicMapModel.updateOne({ anchor_id: drop }, { $set: { anchor_id: keep } }),
      StrategicMatchModel.updateMany({ anchor_id: drop }, { $set: { anchor_id: keep } }),
    ]);
  }
  // Two that were near each other are now one, and nobody is their own match.
  await StrategicMatchModel.deleteMany({ anchor_id: keep, target_id: { $in: [keep, drop] } });
  const listed = await StrategicMatchModel.find({ target_id: keep }).distinct('anchor_id');
  await StrategicMatchModel.deleteMany({ target_id: drop, anchor_id: { $in: listed } });
  await StrategicMatchModel.updateMany({ target_id: drop }, { $set: { target_id: keep } });
}

const KEPT_REFS = ['partner_id', 'lead_id', 'candidate_id'] as const;

/** Two entities turned out to be one: `drop`'s references, connections, evidence and history move to `keep`. */
export async function mergeEntities(keep: StrategicEntityDoc, drop: StrategicEntityDoc): Promise<StrategicEntityDoc> {
  const [keepId, dropId] = [String(keep._id), String(drop._id)];
  if (keepId === dropId) return keep;
  const relations = await StrategicRelationModel.find({ $or: [{ a_id: dropId }, { b_id: dropId }] })
    .select('a_id b_id job_ids')
    .lean<Array<{ _id: unknown; a_id: string; b_id: string; job_ids: string[] }>>();
  await inSequence(relations, (row) => moveRelation(row, keepId, dropId));
  const proof = await StrategicEvidenceModel.find({ entity_id: dropId }).select('_id').lean();
  await inSequence(proof, (row) =>
    // The same fact from the same page is already filed under the survivor.
    StrategicEvidenceModel.updateOne({ _id: row._id }, { $set: { entity_id: keepId } }).catch(() => StrategicEvidenceModel.deleteOne({ _id: row._id }))
  );
  // A list that already holds the survivor must not name it twice.
  await StrategicShortlistModel.updateMany({ entity_ids: { $all: [keepId, dropId] } }, { $pull: { entity_ids: dropId } });
  await Promise.all([
    StrategicShortlistModel.updateMany({ entity_ids: dropId }, { $set: { 'entity_ids.$': keepId } }),
    StrategicShortlistModel.updateMany({ anchor_id: dropId }, { $set: { anchor_id: keepId } }),
    StrategicJobModel.updateMany({ anchor_id: dropId, status: { $ne: 'RUNNING' } }, { $set: { anchor_id: keepId } }),
    StrategicScheduleModel.updateMany({ anchor_id: dropId }, { $set: { anchor_id: keepId } }).catch((error: unknown) => {
      logs.server.warn('strategic', 'merge', { error, msg: 'both records had a repeat schedule; the surviving one keeps its own' });
    }),
  ]);
  await moveNearbyMaps(keepId, dropId);
  await StrategicEntityModel.deleteOne({ _id: drop._id });
  const refs = Object.fromEntries(KEPT_REFS.filter((ref) => !keep[ref] && drop[ref]).map((ref) => [ref, drop[ref]]));
  const place = !keep.geo && drop.geo ? { geo: drop.geo, place: drop.place } : {};
  await StrategicEntityModel.updateOne({ _id: keep._id }, { $set: { ...refs, ...place } });
  return entityById(keepId);
}

/** The partner's entity, now also standing for this CRM lead. */
export async function linkLead(type: StrategicType, partnerId: string, leadId: string, extra: Record<string, unknown> = {}): Promise<StrategicEntityDoc> {
  let partner = await StrategicEntityModel.findOne({ entity_type: type, partner_id: partnerId }).lean<StrategicEntityDoc>();
  if (!partner) [partner] = await syncPartnerRows(type, [partnerId]);
  if (!partner) throw notFound('Onboarded partner');
  const lead = await StrategicEntityModel.findOne({ entity_type: type, lead_id: leadId }).lean<StrategicEntityDoc>();
  if (lead) partner = await mergeEntities(partner, lead);
  const set = { ...extra, ...(partner.lead_id ? {} : { lead_id: leadId }) };
  if (Object.keys(set).length > 0) await StrategicEntityModel.updateOne({ _id: partner._id }, { $set: set });
  return entityById(String(partner._id));
}

/** A candidate that became, or turned out to be, this lead. */
export async function candidateBecameLead(entity: StrategicEntityDoc, leadId: string): Promise<StrategicEntityDoc> {
  const type = entity.entity_type as StrategicType;
  const existing = await StrategicEntityModel.findOne({ entity_type: type, lead_id: leadId }).lean<StrategicEntityDoc>();
  if (existing) return mergeEntities(existing, entity);
  await StrategicEntityModel.updateOne({ _id: entity._id }, { $set: { lead_id: leadId } });
  return entityForLead(type, leadId);
}

/* ------------------------------ relations ----------------------------- */

export interface RelationInput {
  anchor: StrategicEntityDoc;
  target: StrategicEntityDoc;
  distance_km: number | null;
  job_id: string | null;
}

/** Record (or refresh) the one connection between two entities; returns its pair key. */
export async function connect({ anchor, target, distance_km, job_id }: RelationInput): Promise<string> {
  const pair = pairOf(String(anchor._id), String(target._id));
  const approximate = anchor.place?.precision !== 'EXACT' || target.place?.precision !== 'EXACT';
  const update = { $set: { ...pair, distance_km, approximate }, ...(job_id ? { $addToSet: { job_ids: job_id } } : {}) };
  const write = () => StrategicRelationModel.updateOne({ pair_key: pair.pair_key }, update, { upsert: true });
  await write().catch((error: { code?: number }) => {
    if (error.code !== 11000) throw error;
    return write();
  });
  return pair.pair_key;
}

/** How many connections an entity has, for the anchors table. */
export async function refreshConnectionCounts(ids: readonly string[]): Promise<void> {
  await inSequence(ids.slice(0, STRATEGIC_LIMITS.mapNodes), async (id) => {
    const connections = await StrategicRelationModel.countDocuments({ $or: [{ a_id: id }, { b_id: id }] });
    await StrategicEntityModel.updateOne({ _id: id }, { $set: { connections } });
  });
}
