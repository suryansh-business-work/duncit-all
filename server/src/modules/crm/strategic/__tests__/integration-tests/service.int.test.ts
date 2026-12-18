import {
  at, candidate, cityViewer, CLAY, entity, geoOf, host, hostLead, jobAt, outside, person, placed, queued, quietWorld, readEntity, relation, routesAnswer, strategicOn, switchFlag, USER_ID, venue, viewer,
} from '../fixtures.upper';
import { Types } from 'mongoose';
import { HostLeadModel } from '@modules/crm/crm/crm.model';
import { DEFAULT_WEIGHTS, STRATEGIC_CRM_FLAG } from '../../strategic.constants';
import { StrategicAuditModel, StrategicEvidenceModel, StrategicJobModel, StrategicRelationModel, StrategicScheduleModel, type StrategicEntityDoc } from '../../strategic.model';
import { strategicService as service } from '../../strategic.service';

beforeEach(async () => {
  quietWorld();
  await strategicOn();
  await person('Asha', ['ONBOARDING_MANAGER'], { id: USER_ID });
});

const idOf = (doc: StrategicEntityDoc) => String(doc._id);
const newId = () => String(new Types.ObjectId());
const NOT_FOUND = { extensions: { code: 'NOT_FOUND' } };
const INPUT = { targets: ['HOST'] };
const audited = async () => (await StrategicAuditModel.find().sort({ _id: 1 }).lean()).map(({ action, entity_id, detail }) => [action, entity_id, detail]);

describe('finding where a record is', () => {
  it('answers with the place and records who asked and what was found', async () => {
    const anchor = await entity('VENUE', 'The Barn', { partner_id: await venue('The Barn') });
    await expect(service.resolveLocation(viewer(), idOf(anchor), false)).resolves.toMatchObject({ resolved: true, entity: { lat: 12.9716, location_source: 'BUSINESS_COORDINATES' } });
    const lost = await entity('HOST', 'Meera', { city: '', area: '' });
    await expect(service.resolveLocation(viewer(), idOf(lost), true)).resolves.toMatchObject({ resolved: false, entity: { lat: null } });
    await expect(audited()).resolves.toEqual([['RESOLVE_LOCATION', idOf(anchor), 'BUSINESS_COORDINATES'], ['RESOLVE_LOCATION', idOf(lost), 'not found']]);
  });
});

describe('running researches', () => {
  it('starts one per anchor, each recorded with what was asked', async () => {
    const [one, two] = [await placed('VENUE', 'The Barn', 0), await placed('HOST', 'Meera', 1)];
    const jobs = await service.start(viewer(), [idOf(one), idOf(two)], { ...INPUT, radius_km: 8 });
    expect(jobs.map((job) => [job.anchor_name, job.status, job.requested_by])).toEqual([['The Barn', 'RUNNING', 'Asha Rao'], ['Meera', 'RUNNING', 'Asha Rao']]);
    await expect(audited()).resolves.toEqual([['START_RESEARCH', idOf(one), '8 km, HOST'], ['START_RESEARCH', idOf(two), '8 km, HOST']]);
  });

  it('checks the request and every anchor before any of them starts', async () => {
    const one = await placed('VENUE', 'The Barn', 0);
    await expect(service.start(viewer(), [idOf(one)], { targets: [] })).rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } });
    await expect(service.start(viewer(), [idOf(one), newId()], INPUT)).rejects.toMatchObject(NOT_FOUND);
    await expect(StrategicJobModel.countDocuments()).resolves.toBe(0);
  });

  it('shows, cancels, retries and lists one', async () => {
    const anchor = await placed('VENUE', 'The Barn', 0);
    const [{ id }] = await service.start(viewer(), [idOf(anchor)], INPUT);
    await expect(service.job(viewer(), id)).resolves.toMatchObject({ id, status: 'RUNNING' });
    await expect(service.cancel(viewer(), id)).resolves.toMatchObject({ status: 'CANCELLED' });
    await expect(service.retry(viewer(), id)).resolves.toMatchObject({ status: 'RUNNING', retries: 1 });
    await expect(service.history(viewer(), idOf(anchor), 20)).resolves.toMatchObject([{ id, retries: 1 }]);
    expect((await audited()).slice(1)).toEqual([['CANCEL_RESEARCH', idOf(anchor), id], ['RETRY_RESEARCH', idOf(anchor), id]]);
  });

  it('refreshes all results, or one, connecting the two first when no research ever did', async () => {
    const [anchor, target] = [await placed('VENUE', 'The Barn', 0), await placed('HOST', 'Meera', 1)];
    const all = await service.refresh(viewer(), idOf(anchor), null);
    expect(all.only_entity_id).toBeNull();
    await service.cancel(viewer(), all.id);
    const one = await service.refresh(viewer(), idOf(anchor), idOf(target));
    expect(one.only_entity_id).toBe(idOf(target));
    expect((await relation(anchor, target)).distance_km).toBeCloseTo(1, 1);
    expect((await readEntity(target)).connections).toBe(1);
    expect((await audited()).filter(([action]) => action === 'REFRESH_RESEARCH').map(([, , detail]) => detail)).toEqual(['all results', idOf(target)]);
    await expect(service.refresh(viewer(), idOf(anchor), idOf(anchor))).rejects.toThrow('Pick two different records.');
  });

  it('keeps and deletes a repeat schedule', async () => {
    const anchor = await placed('VENUE', 'The Barn', 0);
    const row = await service.schedule(viewer(), idOf(anchor), 14, INPUT);
    await expect(service.schedules()).resolves.toEqual([row]);
    await expect(service.deleteSchedule(viewer(), row.id)).resolves.toBe(true);
    for (const gone of [row.id, 'nonsense']) await expect(service.deleteSchedule(viewer(), gone)).rejects.toMatchObject({ message: 'Schedule not found', ...NOT_FOUND });
    await expect(StrategicScheduleModel.countDocuments()).resolves.toBe(0);
    await expect(audited()).resolves.toEqual([['SCHEDULE_RESEARCH', idOf(anchor), 'every 14 days'], ['UNSCHEDULE_RESEARCH', idOf(anchor), '']]);
  });
});

describe('contacts', () => {
  it('come with where each was read, after the reading was recorded', async () => {
    const found = await candidate('Clay Studio', { phones: ['9811122233'], website: 'https://claystudio.in/', instagram_handle: 'claystudio' });
    const enriched_at = new Date('2026-12-01T00:00:00.000Z');
    const record = await entity('HOST', 'Clay Studio', { candidate_id: String(found._id), enriched_at, facts: { booking_links: ['https://book.in/clay'] } });
    await expect(service.contact(viewer(), idOf(record))).resolves.toMatchObject({
      contacts: [{ phone: '9811122233', source: 'RESEARCH', source_url: 'https://claystudio.in/' }],
      website: 'https://claystudio.in/',
      instagram_url: 'https://www.instagram.com/claystudio/',
      booking_links: ['https://book.in/clay'],
      last_verified_at: enriched_at.toISOString(),
    });
    await expect(audited()).resolves.toEqual([['VIEW_CONTACT', idOf(record), '']]);
  });

  it('are dated by the last sync, or the last change, when nothing was read on the web', async () => {
    const synced_at = new Date('2026-11-01T00:00:00.000Z');
    const synced = await entity('HOST', 'Meera', { synced_at });
    await expect(service.contact(viewer(), idOf(synced))).resolves.toMatchObject({ contacts: [], website: '', instagram_url: '', booking_links: [], last_verified_at: synced_at.toISOString() });
    const plain = await entity('HOST', 'Ravi', { facts: null });
    await expect(service.contact(viewer(), idOf(plain))).resolves.toMatchObject({ booking_links: [], last_verified_at: plain.updated_at.toISOString() });
  });
});

describe('scores and routes of one pair', () => {
  it('are worked out on the spot, both ways, with the pages behind them', async () => {
    const [anchor, target] = [await placed('VENUE', 'The Barn', 0, { topics: ['pottery'] }), await placed('HOST', 'Meera', 1, { topics: ['pottery'] })];
    const read_at = new Date('2026-12-01T00:00:00.000Z');
    const proof = { field: 'event', value: 'Clay night', quote: 'Clay night sold out', source_url: 'https://events.in/clay', source_type: 'WEB' };
    await StrategicEvidenceModel.create({ entity_id: idOf(target), ...proof, read_at });
    await expect(service.scoreEvidence(viewer(), idOf(anchor), idOf(target))).rejects.toMatchObject({ message: 'Connection not found', ...NOT_FOUND });

    const answer = await service.calculateCompatibility(viewer(), idOf(anchor), idOf(target));

    expect(answer).toMatchObject({ anchor: { name: 'The Barn' }, target: { name: 'Meera' }, matching_topics: ['pottery'], walking: null, evidence: [{ ...proof, read_at: read_at.toISOString() }] });
    expect(answer.forward?.breakdown).toHaveLength(6);
    const other = await service.scoreEvidence(viewer(), idOf(target), idOf(anchor));
    expect([other.forward, other.backward]).toEqual([answer.backward, answer.forward]);
  });

  it('keep a distance nobody knows unknown', async () => {
    const [anchor, target] = [await entity('VENUE', 'The Barn'), await entity('HOST', 'Meera')];
    await expect(service.calculateCompatibility(viewer(), idOf(anchor), idOf(target))).resolves.toMatchObject({ distance_km: null, distance_approximate: true });
    await expect(service.route(viewer(), idOf(anchor), idOf(target))).resolves.toMatchObject({ distance_km: null, walking: null, driving: null });
  });

  it('take a route from the routing provider, or say why there is none', async () => {
    const [anchor, target] = [await placed('VENUE', 'The Barn', 0), await placed('HOST', 'Meera', 1)];
    await expect(service.route(viewer(), idOf(anchor), idOf(target))).resolves.toMatchObject({ walking: null, driving: null, notes: ['The Google Maps key is not set in the Tech portal.'] });
    routesAnswer(1400, '360s');
    await expect(service.route(viewer(), idOf(anchor), idOf(target))).resolves.toMatchObject({ driving: { distance_km: 1.4, minutes: 6 }, walking: { distance_km: 1.4 }, notes: [] });
    await expect(StrategicRelationModel.countDocuments()).resolves.toBe(1);
  });

  it('are weighed as the settings say, and a change of the weights is recorded', async () => {
    await expect(service.settings()).resolves.toEqual({ ...DEFAULT_WEIGHTS, version: 1 });
    const weights = { ...DEFAULT_WEIGHTS, category: 30, proximity: 15 };
    await expect(service.saveSettings(viewer(), weights)).resolves.toEqual({ ...weights, version: 2 });
    await expect(audited()).resolves.toEqual([['UPDATE_WEIGHTS', null, JSON.stringify(weights)]]);
  });
});

describe('putting one record in step with the CRM', () => {
  it('adds a qualified candidate and says what was filled', async () => {
    const found = await queued(CLAY);
    const record = await entity('HOST', 'Clay Studio', { candidate_id: String(found._id), facts: { events: [{ title: 'Clay night', state: 'COMPLETED' }] } });
    const answer = await service.syncCrm(viewer(), idOf(record));
    expect(answer).toMatchObject({ outcome: 'CREATED', message: expect.stringMatching(/^Added to the CRM\. Filled: .*previous_events_hosted/), entity: { crm_status: 'EXISTING' } });
    const [lead, ...more] = await HostLeadModel.find().lean();
    expect(more).toEqual([]);
    expect(answer.entity.crm_lead_id).toBe(String(lead._id));
    expect((await audited())[0].slice(0, 2)).toEqual(['SYNC_CRM', idOf(record)]);
  });

  it('only links a record that is already a lead', async () => {
    const record = await entity('HOST', 'Meera', { lead_id: await hostLead('Meera') });
    await expect(service.syncCrm(viewer(), idOf(record))).resolves.toMatchObject({ outcome: 'LINKED', message: 'Already in the CRM.' });
  });

  it('closes the lead of an onboarded partner as won', async () => {
    const partner = await host('Meera');
    const record = await entity('HOST', 'Meera', { partner_id: partner.id, onboarding_status: 'ONBOARDED' });
    await expect(service.syncCrm(viewer(), idOf(record))).resolves.toMatchObject({ outcome: 'CREATED', entity: { onboarding_status: 'ONBOARDED' } });
    expect(await HostLeadModel.find().lean()).toMatchObject([{ lead_status: 'Won' }]);
  });

  it('is refused while the CRM sync switch is off', async () => {
    const record = await entity('HOST', 'Meera');
    await switchFlag(STRATEGIC_CRM_FLAG, false);
    await expect(service.syncCrm(viewer(), idOf(record))).rejects.toMatchObject({ extensions: { code: 'FEATURE_DISABLED', flag: STRATEGIC_CRM_FLAG } });
  });

  it('tells a duplicate before anything is added', async () => {
    const lead_id = await hostLead('Meera', { contacts: [{ mobile_number: '9811122233' }] });
    await expect(service.checkDuplicates('HOST', { name: 'Clay', phones: ['+91 98111 22233'] })).resolves.toMatchObject({ lead_type: 'HOST_LEAD', is_duplicate: true, crm_matches: [{ lead_id }] });
    await expect(service.checkDuplicates('VENUE', { name: 'Loft', phones: ['9811100099'] })).resolves.toMatchObject({ is_duplicate: false });
  });
});

describe('the network of a CRM lead and of an account', () => {
  it('opens the record a lead is without starting a research', async () => {
    const lead_id = await hostLead('Meera');
    await expect(service.leadNetwork(viewer(), 'HOST', lead_id)).resolves.toMatchObject({ name: 'Meera', crm_lead_id: lead_id, research_status: 'NEVER' });
    await expect(service.leadNetwork(cityViewer('Pune'), 'HOST', lead_id)).rejects.toThrow('Out of city scope');
    await expect(service.leadNetwork(viewer(), 'HOST', newId())).rejects.toMatchObject({ message: 'CRM lead not found', ...NOT_FOUND });
    expect(outside.places).not.toHaveBeenCalled();
    await expect(StrategicJobModel.countDocuments()).resolves.toBe(0);
  });

  it('lists every partner one account stands behind', async () => {
    const owner = newId();
    await host('Meera', { user_id: owner });
    await venue('Barn', { owner_user_id: owner });
    await venue('Attic', { owner_user_id: owner, city: 'Pune' });
    await venue('Somebody else');
    expect((await service.userNetwork(viewer(), owner)).map((row) => row.name)).toEqual(['Meera', 'Attic', 'Barn']);
    expect((await service.userNetwork(cityViewer('Pune'), owner)).map((row) => row.name)).toEqual(['Attic']);
    await expect(service.userNetwork(viewer(), 'asha')).rejects.toThrow('That is not a Duncit user id.');
  });

  it('shows one record as it stands', async () => {
    const record = await entity('HOST', 'Meera', { geo: geoOf(at(0)) });
    await expect(service.entity(viewer(), idOf(record))).resolves.toMatchObject({ name: 'Meera', lat: 12.9716, crm_status: 'PENDING' });
    for (const id of [newId(), 'nonsense']) await expect(service.entity(viewer(), id)).rejects.toMatchObject({ message: 'Strategic record not found', ...NOT_FOUND });
  });
});

describe("a research outside the viewer's city", () => {
  it('is as closed to them as its anchor', async () => {
    const job = await jobAt(await placed('VENUE', 'The Barn', 0), 'PLAN');
    await expect(service.job(cityViewer('Pune'), String(job._id))).rejects.toMatchObject({ extensions: { code: 'FORBIDDEN' } });
    await expect(service.job(cityViewer('Bengaluru'), String(job._id))).resolves.toMatchObject({ anchor_name: 'The Barn' });
  });
});
