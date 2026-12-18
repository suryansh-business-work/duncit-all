import { ACTOR, candidate, CLAY, communityLead, entity, geoOf, at, hostLead, INSTAGRAM_PAGE, outside, placeOf, queued, quietWorld, readEntity, venueLead } from '../fixtures.upper';
import { HostLeadModel, VenueLeadModel } from '@modules/crm/crm/crm.model';
import { CommunityLeadModel } from '@modules/crm/prospectLead/prospectLead.model';
import * as duplicates from '@modules/crm/leadDuplicate/leadDuplicate.service';
import { LeadQualityModel } from '@modules/crm/leadQuality/leadQuality.model';
import { LeadCandidateModel } from '@modules/crm/leadResearch/leadResearch.model';
import { leadResearchService } from '@modules/crm/leadResearch/leadResearch.service';
import { enrichLead, fillBlanks, syncCandidate } from '../../strategic.crm';
import { StrategicEntityModel } from '../../strategic.model';
import { loadProfile } from '../../strategic.profile';

beforeEach(quietWorld);

describe('fillBlanks', () => {
  it('fills what is blank and leaves every typed value alone', async () => {
    const id = await venueLead('The Barn', { capacity_max: 80, amenities: ['Parking'] });
    const filled = await fillBlanks('VENUE_LEAD', id, [
      { field: 'capacity_min', value: 20 },
      { field: 'capacity_max', value: 60 },
      { field: 'website', value: 'https://barn.in/' },
      { field: 'amenities', value: ['AC'] },
      { field: 'pricing_models', value: ['Hourly'] },
      { field: 'area', value: '' },
      { field: 'tags', value: [] },
    ]);
    expect(filled).toEqual(['capacity_min', 'website', 'pricing_models']);
    expect(await VenueLeadModel.findById(id).lean()).toMatchObject({ capacity_min: 20, capacity_max: 80, website: 'https://barn.in/', amenities: ['Parking'], pricing_models: ['Hourly'] });
  });
});

describe('enrichLead', () => {
  it('does nothing for a record that is not a lead', async () => {
    const record = await entity('HOST', 'Meera');
    await expect(enrichLead(await loadProfile(record), null, ACTOR)).resolves.toEqual([]);
  });

  it('gives a venue lead its proven size, price and pin, notes it once and scores it again', async () => {
    const lead_id = await venueLead('The Barn');
    const record = await entity('VENUE', 'The Barn', { lead_id, geo: geoOf(at(0)), place: placeOf(), facts: { capacity_min: 10, capacity_max: 45, hourly_charge: 1500 } });

    const filled = await enrichLead(await loadProfile(record), null, ACTOR);

    expect(filled).toEqual(['capacity_min', 'capacity_max', 'map_link', 'expected_charges', 'pricing_models']);
    const lead = await VenueLeadModel.findById(lead_id).lean();
    expect(lead).toMatchObject({ capacity_min: 10, capacity_max: 45, expected_charges: 1500, pricing_models: ['Hourly'], map_link: 'https://www.google.com/maps/search/?api=1&query=12.9716,77.6412' });
    expect(lead?.activity_log).toHaveLength(1);
    expect(lead?.activity_log[0]).toMatchObject({ summary: 'Strategic Onboarding research', body_text: `Filled from public sources: ${filled.join(', ')}.` });
    expect((await readEntity(record)).quality_score).toEqual((await LeadQualityModel.findOne({ lead_id }).lean())?.result?.score);

    // A second reading of the same facts changes nothing and adds no second note.
    await expect(enrichLead(await loadProfile(await readEntity(record)), null, ACTOR)).resolves.toEqual([]);
    expect((await VenueLeadModel.findById(lead_id).lean())?.activity_log).toHaveLength(1);
  });

  it('writes a charge only together with what it is charged for', async () => {
    const perHead = await venueLead('Loft');
    const lead = async (id: string) => VenueLeadModel.findById(id).lean();
    await enrichLead(await loadProfile(await entity('VENUE', 'Loft', { lead_id: perHead, facts: { per_person_price: 600 } })), null, ACTOR);
    expect(await lead(perHead)).toMatchObject({ expected_charges: 600, pricing_models: ['Per Head'] });

    const typed = await venueLead('Attic', { pricing_models: ['Full Day'] });
    await enrichLead(await loadProfile(await entity('VENUE', 'Attic', { lead_id: typed, facts: { hourly_charge: 600 } })), null, ACTOR);
    expect(await lead(typed)).toMatchObject({ expected_charges: null, pricing_models: ['Full Day'] });

    const nothing = await venueLead('Cellar');
    await expect(enrichLead(await loadProfile(await entity('VENUE', 'Cellar', { lead_id: nothing, place: placeOf({ precision: 'AREA' }), geo: geoOf(at(0)) })), null, ACTOR)).resolves.toEqual([]);
  });

  it('gives a community lead its member count', async () => {
    const lead_id = await communityLead('Indiranagar Runners');
    await expect(enrichLead(await loadProfile(await entity('COMMUNITY', 'Indiranagar Runners', { lead_id, facts: { member_count: 420 } })), null, ACTOR)).resolves.toEqual(['member_count']);
    expect((await CommunityLeadModel.findById(lead_id).lean())?.member_count).toBe(420);
  });

  it('ticks "previous events hosted" once events are proven', async () => {
    const lead_id = await hostLead('Meera');
    const facts = { events: [{ title: 'Clay night', state: 'COMPLETED' }] };
    const record = await entity('HOST', 'Meera', { lead_id, facts });
    await expect(enrichLead(await loadProfile(record), null, ACTOR)).resolves.toEqual(['previous_events_hosted']);
    expect((await HostLeadModel.findById(lead_id).lean())?.previous_events_hosted).toBe(true);
    await expect(enrichLead(await loadProfile(record), null, ACTOR)).resolves.toEqual([]);
  });

  it('copies public contacts to a lead that has none', async () => {
    const lead_id = await hostLead('Clay Studio');
    const found = await candidate('Clay Studio', { phones: ['9811122233'], website: 'https://claystudio.in/', instagram_handle: 'claystudio' });
    const filled = await enrichLead(await loadProfile(await entity('HOST', 'Clay Studio', { lead_id })), found, ACTOR);
    expect(filled).toEqual(['website', 'instagram_link', 'contacts']);
    const lead = await HostLeadModel.findById(lead_id).lean();
    expect(lead).toMatchObject({ website: 'https://claystudio.in/', instagram_link: INSTAGRAM_PAGE });
    expect(lead?.contacts[0].mobile_number).toContain('9811122233');
  });

  it('reads a lead stored before leads had a list of contacts as one nobody can reach yet', async () => {
    const lead_id = await hostLead('Clay Studio');
    await HostLeadModel.collection.updateOne({ host_name: 'Clay Studio' }, { $unset: { contacts: 1 } });
    const found = await candidate('Clay Studio', { phones: ['9811122233'] });
    await expect(enrichLead(await loadProfile(await entity('HOST', 'Clay Studio', { lead_id })), found, ACTOR)).resolves.toEqual(['contacts']);
  });

  it('leaves out a contact another lead owns, and never adds to a lead somebody can already reach', async () => {
    await hostLead('Somebody Else', { website: 'https://claystudio.in/' });
    const lead_id = await hostLead('Clay Studio', { contacts: [{ name: 'Asha', mobile_number: '9800000001' }] });
    const found = await candidate('Clay Studio', { phones: ['9811122233'], website: 'https://claystudio.in/' });
    await expect(enrichLead(await loadProfile(await entity('HOST', 'Clay Studio', { lead_id })), found, ACTOR)).resolves.toEqual([]);
    const byEmail = await hostLead('Mud Studio', { contacts: [{ name: 'Dev', email: 'dev@mud.in' }] });
    await expect(enrichLead(await loadProfile(await entity('HOST', 'Mud Studio', { lead_id: byEmail })), found, ACTOR)).resolves.toEqual([]);
    const lead = await HostLeadModel.findById(lead_id).lean();
    expect(lead?.website).toBe('');
    expect(lead?.contacts).toHaveLength(1);
  });

  it('does not hide a duplicate check that failed for another reason', async () => {
    const broken = jest.spyOn(duplicates, 'assertNoLeadDuplicates').mockRejectedValue(new Error('database is away'));
    const record = await entity('HOST', 'Clay Studio', { lead_id: await hostLead('Clay Studio') });
    const found = await candidate('Clay Studio', { website: 'https://claystudio.in/' });
    await expect(enrichLead(await loadProfile(record), found, ACTOR)).rejects.toThrow('database is away');
    broken.mockRestore();
  });
});

describe('syncCandidate', () => {
  it('reuses an existing lead instead of creating another', async () => {
    const lead_id = await hostLead('Clay Studio');
    const record = await entity('HOST', 'Clay Studio', { lead_id });
    await expect(syncCandidate(record, ACTOR, 'job-1')).resolves.toMatchObject({ outcome: 'LINKED', message: 'Already in the CRM.' });
    await expect(HostLeadModel.countDocuments()).resolves.toBe(1);
  });

  it('creates a genuinely new qualified lead once, with its evidence', async () => {
    const found = await queued(CLAY);
    expect(found.qualification).toBe('QUALIFIED');
    const record = await entity('HOST', 'Clay Studio', { candidate_id: String(found._id) });

    const first = await syncCandidate(record, ACTOR, 'job-1');
    const second = await syncCandidate(await readEntity(record), ACTOR, 'job-2');

    expect(first).toMatchObject({ outcome: 'CREATED', message: 'Added to the CRM.' });
    expect(second.outcome).toBe('LINKED');
    const [lead, ...more] = await HostLeadModel.find().lean();
    expect(more).toEqual([]);
    expect(lead).toMatchObject({ host_name: 'Clay Studio', lead_source: 'Lead Research' });
    expect(await readEntity(record)).toMatchObject({ lead_id: String(lead._id), added_job_id: 'job-1' });
    const quality = await LeadQualityModel.findOne({ lead_id: String(lead._id) }).lean();
    expect(quality).toMatchObject({ origin: 'RESEARCH', candidate_id: String(found._id) });
    expect(quality?.items.find((item) => item.item_key === 'hosting_evidence.past_event_posts')).toMatchObject({ status: 'VERIFIED', source_url: INSTAGRAM_PAGE });
  });

  it('keeps an unqualified candidate pending, with the reason', async () => {
    const found = await queued({ ...CLAY, evidence: [] });
    const record = await entity('HOST', 'Clay Studio', { candidate_id: String(found._id) });
    const answer = await syncCandidate(record, ACTOR, 'job-1');
    expect(answer.outcome).toBe('PENDING');
    expect(answer.message).toMatch(/Scored \d+\/100/);
    await expect(HostLeadModel.countDocuments()).resolves.toBe(0);
  });

  it('keeps an ambiguous candidate pending until its identity is confirmed', async () => {
    const found = await queued(CLAY);
    const branch = await entity('HOST', 'Clay Studio', { candidate_id: String(found._id), identity_pending: true, identity_note: 'Shares WEBSITE with Clay One.' });
    await expect(syncCandidate(branch, ACTOR, null)).resolves.toMatchObject({ outcome: 'PENDING', message: 'Shares WEBSITE with Clay One.' });
    await expect(syncCandidate(await entity('HOST', 'No source'), ACTOR, null)).resolves.toMatchObject({ outcome: 'PENDING', message: 'Its identity still has to be confirmed.' });
    await expect(HostLeadModel.countDocuments()).resolves.toBe(0);
  });

  it('links a candidate somebody else already added, without calling it new', async () => {
    const found = await queued(CLAY);
    const record = await entity('HOST', 'Clay Studio', { candidate_id: String(found._id) });
    await leadResearchService.approveCandidates([String(found._id)], ACTOR, {});
    await expect(syncCandidate(record, ACTOR, 'job-1')).resolves.toMatchObject({ outcome: 'LINKED', message: 'Already ADDED.' });
    expect((await readEntity(record)).added_job_id).toBeNull();
    await expect(HostLeadModel.countDocuments()).resolves.toBe(1);
  });

  it('links a candidate that turns out to be one existing lead of its kind', async () => {
    const found = await queued(CLAY);
    const lead_id = await hostLead('Clay Studio BLR', { contacts: [{ name: 'Meera', mobile_number: '9811122233' }] });
    const record = await entity('HOST', 'Clay Studio', { candidate_id: String(found._id) });
    const answer = await syncCandidate(record, ACTOR, 'job-1');
    expect(answer).toMatchObject({ outcome: 'LINKED', entity: { lead_id } });
    await expect(HostLeadModel.countDocuments()).resolves.toBe(1);
    await expect(StrategicEntityModel.countDocuments()).resolves.toBe(1);
  });

  it('leaves it pending when several leads, or only one of another kind, match', async () => {
    const found = await queued(CLAY);
    const record = await entity('HOST', 'Clay Studio', { candidate_id: String(found._id) });
    await venueLead('Clay Cafe', { contacts: [{ name: 'Meera', mobile_number: '9811122233' }] });
    await expect(syncCandidate(record, ACTOR, 'job-1')).resolves.toMatchObject({ outcome: 'PENDING', message: expect.stringContaining('Clay Cafe') });

    const other = await queued({ ...CLAY, name: 'Mud Studio', phones: ['9811122244'], instagram: 'https://www.instagram.com/mudstudio/' });
    await HostLeadModel.create([{ host_name: 'Mud One', contacts: [{ mobile_number: '9811122244' }] }, { host_name: 'Mud Two', contacts: [{ mobile_number: '9811122244' }] }]);
    await expect(syncCandidate(await entity('HOST', 'Mud Studio', { candidate_id: String(other._id) }), ACTOR, 'job-1')).resolves.toMatchObject({ outcome: 'PENDING' });
  });

  it('stays pending when the candidate goes away while its duplicate is looked up', async () => {
    const found = await queued(CLAY);
    await hostLead('Clay Studio BLR', { contacts: [{ name: 'Meera', mobile_number: '9811122233' }] });
    const record = await entity('HOST', 'Clay Studio', { candidate_id: String(found._id) });
    const gone = jest.spyOn(leadResearchService, 'candidate').mockResolvedValueOnce(null);
    await expect(syncCandidate(record, ACTOR, 'job-1')).resolves.toMatchObject({ outcome: 'PENDING' });
    expect((await readEntity(record)).lead_id).toBeNull();
    gone.mockRestore();
  });

  it('stays pending when the candidate itself is gone', async () => {
    const found = await queued(CLAY);
    const record = await entity('HOST', 'Clay Studio', { candidate_id: String(found._id) });
    await LeadCandidateModel.deleteOne({ _id: found._id });
    await expect(syncCandidate(record, ACTOR, 'job-1')).resolves.toMatchObject({ outcome: 'PENDING', message: 'Candidate not found.' });
    expect(outside.places).not.toHaveBeenCalled();
  });
});
