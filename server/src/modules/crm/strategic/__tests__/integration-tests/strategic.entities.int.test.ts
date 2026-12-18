import { HostModel } from '@modules/venues/host/host.model';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { CommunityLeadModel } from '@modules/crm/prospectLead/prospectLead.model';
import { HostLeadModel, VenueLeadModel } from '@modules/crm/crm/crm.model';
import type { LeadCandidateDoc } from '@modules/crm/leadResearch/leadResearch.model';
import type { StoredLead } from '@modules/crm/leadQuality/leadQuality.lead';
import {
  candidateBecameLead,
  connect,
  entitiesByIds,
  entityById,
  entityForCandidate,
  entityForLead,
  leadLocated,
  linkLead,
  mergeEntities,
  pairOf,
  pointOf,
  refreshConnectionCounts,
  syncLeads,
  syncPartnerRows,
  syncPartners,
  upsertEntity,
} from '../../strategic.entities';
import {
  StrategicCompletionModel,
  StrategicEntityModel,
  StrategicEvidenceModel,
  StrategicJobModel,
  StrategicRelationModel,
  StrategicScheduleModel,
  StrategicSearchCacheModel,
  StrategicSettingsModel,
  StrategicShortlistModel,
} from '../../strategic.model';
import { DEFAULT_WEIGHTS } from '../../strategic.constants';
import {
  AREA,
  CENTRE,
  CITY,
  entityDoc,
  entityRow,
  geoOf,
  kmNorth,
  newId,
  placeOf,
  seedCategory,
  seedClub,
  seedEntity,
  seedHost,
  seedPod,
  seedVenue,
} from '../fixtures.lower';

/** One entity per real host, venue or community, and one connection per pair, whatever each is known as today. */

const NOW = new Date('2026-12-18T00:00:00Z');
const evidence = (entity_id: string, value: string) =>
  StrategicEvidenceModel.create({ entity_id, field: 'capacity_max', value, source_url: 'https://claybarn.in/', source_type: 'WEB', read_at: NOW });
const job = (anchor_id: string, status: 'RUNNING' | 'COMPLETED') => StrategicJobModel.create({ anchor_id, anchor_type: 'HOST', config: {}, status });
const schedule = (anchor_id: string) => StrategicScheduleModel.create({ anchor_id, config: {}, every_days: 7, next_run_at: NOW, created_by: { id: 'crm-1' } });
const candidateDoc = (over: Record<string, unknown> = {}) =>
  ({
    _id: newId(),
    name: 'Clay Work',
    category: 'Pottery',
    city: CITY,
    area: AREA,
    score: 41,
    result: { qualification: 'QUALIFIED' },
    ...over,
  }) as unknown as LeadCandidateDoc;

describe('the collections', () => {
  it('a fresh settings record carries the default weights, and there is only one', async () => {
    const settings = await StrategicSettingsModel.create({});
    expect(settings.toObject()).toMatchObject({ key: 'default', weights: DEFAULT_WEIGHTS, weights_version: 1, baseline_at: null });
    await expect(StrategicSettingsModel.create({})).rejects.toMatchObject({ code: 11000 });
  });

  it('runs one research per anchor at a time, and any number of finished ones', async () => {
    await job('a1', 'COMPLETED');
    await job('a1', 'COMPLETED');
    await job('a1', 'RUNNING');
    await expect(job('a1', 'RUNNING')).rejects.toMatchObject({ code: 11000 });
    expect((await job('a2', 'RUNNING')).toObject()).toMatchObject({ phase: 'LOCATE', cursor: 0, stats: { searches: 0, connections: 0 } });
  });

  it('forgets a search answer after a day', async () => {
    const indexes = await StrategicSearchCacheModel.collection.indexes();
    expect(indexes.find((index) => index.expireAfterSeconds !== undefined)).toMatchObject({ key: { created_at: 1 }, expireAfterSeconds: 86_400 });
  });

  it('a finished onboarding is filed once per partner, waiting and due now', async () => {
    const partner = { entity_type: 'HOST', partner_id: newId() };
    const filed = await StrategicCompletionModel.create(partner);
    expect(filed.toObject()).toMatchObject({ status: 'PENDING', attempts: 0, lead_id: null });
    expect(Math.abs(filed.next_attempt_at.getTime() - Date.now())).toBeLessThan(60_000);
    await expect(StrategicCompletionModel.create(partner)).rejects.toMatchObject({ code: 11000 });
  });

  it('has no city-level place: a city centre is refused as a location', async () => {
    const place = { ...placeOf(), precision: 'CITY' };
    await expect(StrategicEntityModel.create({ entity_type: 'HOST', name: 'X', place })).rejects.toThrow(/precision/);
  });
});

describe('upsertEntity', () => {
  it('concurrent upserts make one entity', async () => {
    const id = newId();
    const written = await Promise.all(Array.from({ length: 12 }, (_value, index) => upsertEntity('VENUE', 'candidate_id', id, { name: `Clay Barn ${index}` })));
    expect(new Set(written.map((entity) => String(entity._id))).size).toBe(1);
    expect(await StrategicEntityModel.countDocuments({ candidate_id: id })).toBe(1);
  });

  it('a lost race on the unique index becomes an update of the winner', async () => {
    const id = newId();
    const winner = await upsertEntity('VENUE', 'candidate_id', id, { name: 'First' });
    const lost = { lean: () => Promise.reject(Object.assign(new Error('duplicate key'), { code: 11000 })) };
    const spy = jest.spyOn(StrategicEntityModel, 'findOneAndUpdate').mockReturnValueOnce(lost as never);
    const loser = await upsertEntity('VENUE', 'candidate_id', id, { name: 'Second' });
    spy.mockRestore();
    expect(String(loser._id)).toBe(String(winner._id));
    expect(loser.name).toBe('Second');
  });

  it('any other database error is not swallowed', async () => {
    const broken = { lean: () => Promise.reject(new Error('connection lost')) };
    const spy = jest.spyOn(StrategicEntityModel, 'findOneAndUpdate').mockReturnValueOnce(broken as never);
    await expect(upsertEntity('VENUE', 'candidate_id', newId(), { name: 'X' })).rejects.toThrow('connection lost');
    spy.mockRestore();
  });

  it('the same id under another type is another entity', async () => {
    const id = newId();
    const host = await upsertEntity('HOST', 'lead_id', id, { name: 'A' });
    const venue = await upsertEntity('VENUE', 'lead_id', id, { name: 'B' });
    expect(String(host._id)).not.toBe(String(venue._id));
  });
});

describe('reading', () => {
  it('finds an entity by id, and says so when there is none', async () => {
    const entity = await seedEntity('HOST');
    expect((await entityById(String(entity._id))).name).toBe('Clay Barn');
    expect(await entitiesByIds([String(entity._id), newId()])).toHaveLength(1);
    await expect(entityById('nope')).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
    await expect(entityById(newId())).rejects.toThrow('Strategic record not found');
  });

  it('pointOf needs both halves of a point', () => {
    expect(pointOf(entityDoc('HOST'))).toEqual(CENTRE);
    expect(pointOf(entityDoc('HOST', { geo: undefined }))).toBeNull();
    expect(pointOf({ geo: { type: 'Point', coordinates: [81] } })).toBeNull();
    expect(pointOf(null)).toBeNull();
  });
});

describe('partners', () => {
  it('copies a venue with its own coordinates as a permanent, exact place', async () => {
    const id = await seedVenue({
      venue_categories: [{ super_category_id: newId(), super_category_name: 'Arts', category_id: newId(), category_name: 'Pottery' }],
    });
    const [entity] = await syncPartnerRows('VENUE', [id]);
    expect(entity).toMatchObject({
      partner_id: id,
      name: 'Clay Barn',
      category: 'Pottery',
      topics: ['arts', 'pottery', 'studio'],
      city: CITY,
      area: AREA,
      onboarding_status: 'ONBOARDED',
      geo: geoOf(CENTRE),
      place: { source: 'BUSINESS_COORDINATES', centre_kind: 'PERMANENT', precision: 'EXACT', label: 'Clay Barn', postal_code: '226010' },
    });
  });

  it('a host without a permanent place stands at the venue of their past pods, and the centre kind says so', async () => {
    const { id, user_id } = await seedHost();
    await seedPod({ pod_hosts_id: [user_id], venue_id: await seedVenue({ ...kmNorth(2) }) });
    const [entity] = await syncPartnerRows('HOST', [id]);
    expect(entity).toMatchObject({
      city: CITY,
      area: AREA,
      geo: geoOf(kmNorth(2)),
      place: { source: 'EVENT_VENUE', centre_kind: 'HISTORICAL_EVENT', precision: 'EXACT', label: 'Clay Barn' },
    });
    expect(await entityRow(entity._id)).toMatchObject({ geo: geoOf(kmNorth(2)) });
    expect(JSON.stringify(entity)).not.toContain('Private Lane');
  });

  it('a host with neither is listed with no place at all; nothing is invented', async () => {
    const [entity] = await syncPartnerRows('HOST', [(await seedHost()).id]);
    expect(entity).toMatchObject({ city: '', area: '', category: '', place: null });
    expect(entity.geo).toBeUndefined();
  });

  it('an event venue never replaces a better address, but does replace a locality', async () => {
    const { id, user_id } = await seedHost();
    const [entity] = await syncPartnerRows('HOST', [id]);
    const put = (set: Record<string, unknown>) => StrategicEntityModel.updateOne({ _id: entity._id }, { $set: set });
    await put({ geo: geoOf(kmNorth(9)), place: placeOf({ source: 'WEBSITE' }) });
    await seedPod({ pod_hosts_id: [user_id], venue_id: await seedVenue() });
    expect((await syncPartnerRows('HOST', [id]))[0].place).toMatchObject({ source: 'WEBSITE' });
    await put({ place: placeOf({ source: 'LOCALITY', precision: 'AREA' }) });
    expect((await syncPartnerRows('HOST', [id]))[0].place).toMatchObject({ source: 'EVENT_VENUE' });
    // A point that does not say where it came from is left alone.
    await put({ geo: geoOf(kmNorth(3)), place: null });
    expect((await syncPartnerRows('HOST', [id]))[0].geo).toEqual(geoOf(kmNorth(3)));
  });

  it('syncPartners copies the new and the edited only, and drops one that left onboarding until it is back', async () => {
    const stays = await seedVenue();
    const leaves = await seedVenue({ venue_name: 'Loft' });
    expect(await syncPartners('VENUE')).toBe(2);
    expect(await syncPartners('VENUE')).toBe(0);
    await VenueModel.updateOne({ _id: stays }, { $set: { venue_name: 'Clay Barn Two' } });
    await VenueModel.updateOne({ _id: leaves }, { $set: { status: 'REJECTED' } });
    expect(await syncPartners('VENUE')).toBe(1);
    expect(await StrategicEntityModel.findOne({ partner_id: stays }).lean()).toMatchObject({ name: 'Clay Barn Two', onboarding_status: 'ONBOARDED' });
    expect(await StrategicEntityModel.findOne({ partner_id: leaves }).lean()).toMatchObject({ onboarding_status: 'NOT_ONBOARDED', synced_at: null });
    expect(await syncPartners('VENUE')).toBe(0);
    await VenueModel.collection.updateOne({ venue_name: 'Loft' }, { $set: { status: 'APPROVED' } });
    expect(await syncPartners('VENUE')).toBe(1);
    expect(await StrategicEntityModel.findOne({ partner_id: leaves }).lean()).toMatchObject({ onboarding_status: 'ONBOARDED' });
  });

  it('a club with a community is copied like any other partner', async () => {
    const id = await seedClub();
    await seedClub({ club_whats_app_community_link: '' });
    expect(await syncPartners('COMMUNITY')).toBe(1);
    expect(await StrategicEntityModel.findOne({ entity_type: 'COMMUNITY' }).lean()).toMatchObject({ partner_id: id, name: 'Lucknow Potters' });
  });
});

describe('leads', () => {
  const venueLead = (over: Record<string, unknown> = {}) =>
    VenueLeadModel.create({ venue_name: 'Barn Cafe', city: CITY, area: AREA, full_address: '12 Vibhuti Khand', ...over });

  it('is placed by its own pin, and by its area as approximate', () => {
    const lead = (geo_precision: string, over: Record<string, unknown> = {}): StoredLead => ({
      _id: 'l1',
      geo: geoOf(CENTRE),
      geo_precision,
      city: CITY,
      area: AREA,
      ...over,
    });
    expect(leadLocated(lead('PIN', { full_address: ' 12 Vibhuti Khand ' }), NOW)).toMatchObject({
      point: CENTRE,
      place: { precision: 'EXACT', source: 'CRM_ADDRESS', centre_kind: 'VERIFIED_VENUE', address: '12 Vibhuti Khand' },
    });
    expect(leadLocated(lead('AREA'), NOW)).toMatchObject({
      place: { precision: 'AREA', source: 'LOCALITY', centre_kind: 'APPROXIMATE', address: 'Gomti Nagar, Lucknow' },
    });
    expect(leadLocated(lead('PIN', { geo: undefined }), NOW)).toBeNull();
  });

  it('a lead the CRM could only place by its city has no place here', () => {
    expect(leadLocated({ _id: 'l1', geo: geoOf(CENTRE), geo_precision: 'CITY', city: CITY }, NOW)).toBeNull();
  });

  it('copies its categories, topics, place and score', async () => {
    const superId = await seedCategory('Arts', 'SUPER');
    const category = await seedCategory('Pottery');
    const sub = await seedCategory('Raku', 'SUB');
    const lead = await venueLead({
      super_category_id: superId,
      category_ids: [category],
      sub_category_ids: [sub, category],
      event_suitability: ['Workshops'],
      venue_types: ['Cafe'],
      tags: ['Cafe', ' '],
      geo: geoOf(CENTRE),
      geo_precision: 'PIN',
      quality: { score: 62, qualification: 'QUALIFIED' },
    });
    expect(await entityForLead('VENUE', String(lead._id))).toMatchObject({
      lead_id: String(lead._id),
      name: 'Barn Cafe',
      category: 'Raku',
      super_category_id: superId,
      category_ids: [category, sub],
      topics: ['arts', 'pottery', 'raku', 'workshops', 'cafe'],
      geo: geoOf(CENTRE),
      place: { source: 'CRM_ADDRESS' },
      quality_score: 62,
      qualification: 'QUALIFIED',
      onboarding_status: 'NOT_ONBOARDED',
    });
  });

  it('falls back to its own words for a category, and to a plain name', async () => {
    const community = await CommunityLeadModel.create({ community_name: 'Potters', community_type: 'Hobby club' });
    expect(await entityForLead('COMMUNITY', String(community._id))).toMatchObject({
      category: 'Hobby club',
      topics: ['hobby club'],
      quality_score: null,
      qualification: '',
    });
    const [bare] = await syncLeads('HOST', [{ _id: newId() }]);
    expect(bare).toMatchObject({ name: 'Lead', category: '', city: '', area: '', topics: [], category_ids: [] });
  });

  it('a place research proved exactly is not overwritten by the CRM, but a locality is', async () => {
    const id = String((await venueLead({ geo: geoOf(CENTRE), geo_precision: 'PIN' }))._id);
    const entity = await entityForLead('VENUE', id);
    await StrategicEntityModel.updateOne({ _id: entity._id }, { $set: { geo: geoOf(kmNorth(4)), place: placeOf({ source: 'WEBSITE' }) } });
    expect((await entityForLead('VENUE', id)).geo).toEqual(geoOf(kmNorth(4)));
    await StrategicEntityModel.updateOne({ _id: entity._id }, { $set: { place: placeOf({ source: 'LOCALITY', precision: 'AREA' }) } });
    expect((await entityForLead('VENUE', id)).geo).toEqual(geoOf(CENTRE));
  });

  it('a lead that became a partner answers with the partner, taking only its score', async () => {
    const partner_id = await seedVenue();
    const lead = await venueLead({ onboarded_partner: { type: 'VENUE', partner_id, completed_at: NOW, linked_at: NOW }, quality: { score: 70 } });
    const id = String(lead._id);
    expect(await entityForLead('VENUE', id)).toMatchObject({ partner_id, lead_id: id, name: 'Clay Barn', quality_score: 70 });
    await VenueLeadModel.updateOne({ _id: lead._id }, { $set: { 'quality.score': 80 }, $unset: { onboarded_partner: 1 } });
    expect(await entityForLead('VENUE', id)).toMatchObject({ partner_id, name: 'Clay Barn', quality_score: 80 });
    expect(await StrategicEntityModel.countDocuments({})).toBe(1);
  });

  it('says when the lead is not there', async () => {
    await expect(entityForLead('HOST', 'nope')).rejects.toThrow('CRM lead not found');
    await expect(entityForLead('HOST', newId())).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
  });
});

describe('candidates', () => {
  it('carries what Lead Research found, where it was found and what is doubtful about it', async () => {
    const candidate = candidateDoc();
    expect(await entityForCandidate('HOST', candidate, { point: kmNorth(1), place: placeOf() }, { identity_pending: true })).toMatchObject({
      candidate_id: String(candidate._id),
      name: 'Clay Work',
      topics: ['pottery'],
      quality_score: 41,
      qualification: 'QUALIFIED',
      geo: geoOf(kmNorth(1)),
      identity_pending: true,
    });
  });

  it('a candidate not scored or placed yet stays that way', async () => {
    const blank = candidateDoc({
      category: undefined,
      city: undefined,
      area: undefined,
      score: undefined,
      result: undefined,
      qualification: 'PENDING_VERIFICATION',
    });
    expect(await entityForCandidate('HOST', blank, null)).toMatchObject({
      category: '',
      city: '',
      area: '',
      topics: [],
      quality_score: null,
      qualification: 'PENDING_VERIFICATION',
      place: null,
    });
    expect(await entityForCandidate('HOST', candidateDoc({ result: {}, qualification: undefined }), null)).toMatchObject({ qualification: '' });
  });
});

describe('connections', () => {
  it('one connection record per pair whichever side is the anchor', async () => {
    const [host, venue] = [await seedEntity('HOST'), await seedEntity('VENUE')];
    const first = await connect({ anchor: host, target: venue, distance_km: 2.5, job_id: 'job-1' });
    const second = await connect({ anchor: venue, target: host, distance_km: 2.5, job_id: 'job-2' });
    expect(second).toBe(first);
    const rows = await StrategicRelationModel.find({}).lean();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ distance_km: 2.5, approximate: false, job_ids: ['job-1', 'job-2'] });
    expect(rows[0].a_id < rows[0].b_id).toBe(true);
    expect(pairOf('b', 'a')).toEqual(pairOf('a', 'b'));
  });

  it('is approximate while either end is only known to its locality, and needs no research behind it', async () => {
    const [host, venue] = [await seedEntity('HOST'), await seedEntity('VENUE', { place: placeOf({ precision: 'AREA' }) })];
    await connect({ anchor: host, target: venue, distance_km: 1, job_id: null });
    expect(await StrategicRelationModel.findOne({}).lean()).toMatchObject({ approximate: true, job_ids: [] });
    await connect({ anchor: venue, target: host, distance_km: 1, job_id: null });
    expect(await StrategicRelationModel.findOne({}).lean()).toMatchObject({ approximate: true });
  });

  it('researches connecting one pair at once write one record', async () => {
    const [host, venue] = [await seedEntity('HOST'), await seedEntity('VENUE')];
    const write = (index: number) =>
      connect({ ...(index % 2 ? { anchor: host, target: venue } : { anchor: venue, target: host }), distance_km: 1, job_id: `job-${index}` });
    await Promise.all(Array.from({ length: 8 }, (_value, index) => write(index)));
    expect(await StrategicRelationModel.countDocuments({})).toBe(1);
  });

  it('retries a lost race once and reports any other failure', async () => {
    const input = { anchor: await seedEntity('HOST'), target: await seedEntity('VENUE'), distance_km: 1, job_id: 'job-1' };
    const spy = jest.spyOn(StrategicRelationModel, 'updateOne');
    spy.mockReturnValueOnce(Promise.reject(Object.assign(new Error('duplicate key'), { code: 11000 })) as never);
    await connect(input);
    expect(await StrategicRelationModel.countDocuments({})).toBe(1);
    spy.mockReturnValueOnce(Promise.reject(new Error('connection lost')) as never);
    await expect(connect(input)).rejects.toThrow('connection lost');
    spy.mockRestore();
  });

  it('counts the connections of each entity from either side', async () => {
    const [host, venue, club] = [await seedEntity('HOST'), await seedEntity('VENUE'), await seedEntity('COMMUNITY')];
    await connect({ anchor: host, target: venue, distance_km: 1, job_id: null });
    await connect({ anchor: club, target: host, distance_km: 1, job_id: null });
    await refreshConnectionCounts([host, venue].map((entity) => String(entity._id)));
    const counted = await Promise.all([host, venue, club].map((entity) => entityRow(entity._id)));
    expect(counted.map((entity) => entity.connections)).toEqual([2, 1, 0]);
  });
});

describe('mergeEntities', () => {
  it('moves connections, evidence, shortlists, history and references to the survivor', async () => {
    const keep = await seedEntity('HOST', { candidate_id: null, partner_id: newId(), geo: undefined, place: null });
    const drop = await seedEntity('HOST', { lead_id: newId(), geo: geoOf(kmNorth(3)) });
    const [shared, own] = [await seedEntity('VENUE'), await seedEntity('VENUE')];
    const [keepId, dropId, sharedId, ownId] = [keep, drop, shared, own].map((entity) => String(entity._id));
    await connect({ anchor: keep, target: shared, distance_km: 1, job_id: 'job-1' });
    await connect({ anchor: drop, target: shared, distance_km: 1, job_id: 'job-2' });
    await connect({ anchor: drop, target: own, distance_km: 2, job_id: 'job-2' });
    await connect({ anchor: keep, target: drop, distance_km: 0, job_id: 'job-1' });
    await evidence(keepId, '40');
    await evidence(dropId, '40');
    await evidence(dropId, '60');
    await StrategicShortlistModel.create({ name: 'June', anchor_id: dropId, entity_ids: [sharedId, dropId, ownId] });
    await job(dropId, 'COMPLETED');
    const running = await job(dropId, 'RUNNING');
    await schedule(dropId);

    const merged = await mergeEntities(keep, drop);
    expect(merged).toMatchObject({ partner_id: keep.partner_id, lead_id: drop.lead_id, candidate_id: drop.candidate_id, geo: geoOf(kmNorth(3)) });
    expect(await StrategicEntityModel.findById(dropId)).toBeNull();

    const pairs = await StrategicRelationModel.find({}).lean();
    const sharedKey = pairOf(keepId, sharedId).pair_key;
    expect(pairs.map((row) => row.pair_key).sort()).toEqual([sharedKey, pairOf(keepId, ownId).pair_key].sort());
    expect(pairs.find((row) => row.pair_key === sharedKey)?.job_ids.sort()).toEqual(['job-1', 'job-2']);

    const proof = await StrategicEvidenceModel.find({}).lean();
    expect(proof.map((row) => [row.entity_id, row.value]).sort()).toEqual([
      [keepId, '40'],
      [keepId, '60'],
    ]);
    expect(await StrategicShortlistModel.findOne({ name: 'June' }).lean()).toMatchObject({ anchor_id: keepId, entity_ids: [sharedId, keepId, ownId] });
    expect(await StrategicJobModel.countDocuments({ anchor_id: keepId })).toBe(1);
    expect(await StrategicJobModel.findById(running._id).lean()).toMatchObject({ anchor_id: dropId });
    expect(await StrategicScheduleModel.countDocuments({ anchor_id: keepId })).toBe(1);
  });

  it('a shortlist holding both records lists the survivor once', async () => {
    const [keep, drop] = [await seedEntity('HOST'), await seedEntity('HOST')];
    await StrategicShortlistModel.create({ name: 'July', anchor_id: newId(), entity_ids: [String(drop._id), String(keep._id)] });
    await mergeEntities(keep, drop);
    expect((await StrategicShortlistModel.findOne({ name: 'July' }).lean())?.entity_ids).toEqual([String(keep._id)]);
  });

  it("keeps the survivor's own references, place and schedule, and clears scores that named the old side", async () => {
    const keep = await seedEntity('HOST');
    const drop = await seedEntity('HOST', { geo: geoOf(kmNorth(3)) });
    const pair_key = await connect({ anchor: drop, target: await seedEntity('VENUE'), distance_km: 1, job_id: null });
    const score = { score: 50, rules_version: 1, weights_version: 1, calculated_at: NOW };
    await StrategicRelationModel.updateOne({ pair_key }, { $set: { a_to_b: score, b_to_a: score } });
    await schedule(String(keep._id));
    await schedule(String(drop._id));
    expect(await mergeEntities(keep, drop)).toMatchObject({ candidate_id: keep.candidate_id, geo: geoOf(CENTRE) });
    expect(await StrategicRelationModel.findOne({}).lean()).toMatchObject({ a_to_b: null, b_to_a: null });
    expect(await StrategicScheduleModel.countDocuments({ anchor_id: String(keep._id) })).toBe(1);
  });

  it('merging an entity with itself changes nothing', async () => {
    const entity = await seedEntity('HOST');
    expect(await mergeEntities(entity, entity)).toBe(entity);
    expect(await StrategicEntityModel.countDocuments({})).toBe(1);
  });
});

describe('linkLead and candidateBecameLead', () => {
  it('the partner takes over the lead, making its entity first when there is none, and keeps its first lead', async () => {
    const { id } = await seedHost();
    const leadId = String((await HostLeadModel.create({ host_name: 'Ravi', city: CITY }))._id);
    const old = await entityForLead('HOST', leadId);
    const linked = await linkLead('HOST', id, leadId);
    expect(linked).toMatchObject({ partner_id: id, lead_id: leadId, name: 'Ravi Verma' });
    expect(await StrategicEntityModel.findById(old._id)).toBeNull();
    expect(String((await linkLead('HOST', id, leadId))._id)).toBe(String(linked._id));
    expect(await linkLead('HOST', id, newId(), { quality_score: 33 })).toMatchObject({ lead_id: leadId, quality_score: 33 });
  });

  it('refuses a partner that does not exist', async () => {
    await expect(linkLead('HOST', newId(), newId())).rejects.toThrow('Onboarded partner not found');
    expect(await HostModel.countDocuments({})).toBe(0);
  });

  it('a candidate keeps its entity when it becomes a lead, and joins the one the lead already has', async () => {
    const leadId = String((await HostLeadModel.create({ host_name: 'Clay Work', city: CITY }))._id);
    const candidate = await entityForCandidate('HOST', candidateDoc(), null);
    const became = await candidateBecameLead(candidate, leadId);
    expect([String(became._id), became.lead_id]).toEqual([String(candidate._id), leadId]);
    const twin = await entityForCandidate('HOST', candidateDoc(), null);
    expect(String((await candidateBecameLead(twin, leadId))._id)).toBe(String(candidate._id));
    expect(await StrategicEntityModel.countDocuments({})).toBe(1);
  });
});
