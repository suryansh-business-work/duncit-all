import {
  candidate, CLAY, community, communityLead, entity, host, hostLead, person, queued, quietWorld, strategicOn, switchFlag, venue, venueLead, ACTOR,
} from '../fixtures.upper';
import { setTimeout as pause } from 'node:timers/promises';
import { Types } from 'mongoose';
import { logs } from '@observability/log';
import { ClubModel } from '@modules/clubs/club/club.model';
import { CommunicationLogModel } from '@modules/crm/communicationLog/communicationLog.model';
import { HostLeadModel, VenueLeadModel } from '@modules/crm/crm/crm.model';
import * as duplicates from '@modules/crm/leadDuplicate/leadDuplicate.service';
import { LeadStageModel } from '@modules/crm/leadStage/leadStage.model';
import { leadStageService } from '@modules/crm/leadStage/leadStage.service';
import { leadStatusService } from '@modules/crm/leadStage/leadStage.status';
import { CommunityLeadModel } from '@modules/crm/prospectLead/prospectLead.model';
import { HostModel } from '@modules/venues/host/host.model';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { STRATEGIC_CRM_FLAG, type StrategicType } from '../../strategic.constants';
import { noticeCompletions, syncCompletions, syncPartnerNow, workCompletion } from '../../strategic.completion';
import { syncCandidate } from '../../strategic.crm';
import { StrategicAuditModel, StrategicCompletionModel, StrategicEntityModel, type StrategicCompletionDoc } from '../../strategic.model';

beforeEach(async () => {
  quietWorld();
  await strategicOn();
  for (const type of ['HOST_LEAD', 'VENUE_LEAD', 'COMMUNITY_LEAD'] as const) leadStageService.forget(type);
});
afterEach(() => jest.restoreAllMocks());

/** The feature has been live for a while: whoever is approved from here on is new. */
const live = () => noticeCompletions(new Date('2026-12-01T00:00:00.000Z'));
const completionOf = async (partner_id: string) => (await StrategicCompletionModel.findOne({ partner_id }).lean()) as unknown as StrategicCompletionDoc;
const hostLeads = () => HostLeadModel.find().sort({ _id: 1 }).lean();
const inMinutes = (minutes: number) => new Date(Date.now() + minutes * 60_000);

describe('noticing finished onboardings', () => {
  it('files everybody onboarded before the feature as known, and pushes none of them into the CRM', async () => {
    const meera = await host('Meera');
    await venue('The Barn');
    await community('Runners');
    await expect(syncCompletions()).resolves.toBe(0);
    await expect(StrategicCompletionModel.countDocuments({ status: 'BASELINE', completed_at: null })).resolves.toBe(3);
    await expect(syncCompletions()).resolves.toBe(0);
    expect((await completionOf(meera.id)).status).toBe('BASELINE');
    await expect(hostLeads()).resolves.toEqual([]);
  });

  it('changes nothing for a partial onboarding', async () => {
    await live();
    await hostLead('Meera', { contacts: [{ mobile_number: '9811100001' }] });
    await host('Meera', { status: 'SUBMITTED' });
    await host('Ravi', { status: 'APPROVED', is_active: false });
    await venue('The Barn', { status: 'DRAFT' });
    await community('Runners', { is_active: false });
    await expect(syncCompletions()).resolves.toBe(0);
    await expect(StrategicCompletionModel.countDocuments()).resolves.toBe(0);
    const [lead] = await hostLeads();
    expect(lead).toMatchObject({ lead_status: 'New', activity_log: [] });
    expect(lead.onboarded_partner).toBeUndefined();
  });

  it('passes on a failure to file them that is not another server doing the same', async () => {
    await live();
    await host('Meera');
    jest.spyOn(StrategicCompletionModel, 'insertMany').mockRejectedValueOnce(Object.assign(new Error('E11000'), { code: 11000 }));
    await expect(noticeCompletions()).resolves.toBe(1);
    jest.spyOn(StrategicCompletionModel, 'insertMany').mockRejectedValueOnce(new Error('disk full'));
    await expect(noticeCompletions()).rejects.toThrow('disk full');
  });

  it('files them but works none while the CRM sync switch is off', async () => {
    await live();
    await switchFlag(STRATEGIC_CRM_FLAG, false);
    const { id } = await host('Meera');
    await expect(syncCompletions()).resolves.toBe(0);
    expect(await completionOf(id)).toMatchObject({ status: 'PENDING', attempts: 0 });
    await switchFlag(STRATEGIC_CRM_FLAG, true);
    await expect(syncCompletions()).resolves.toBe(1);
  });
});

describe('a partner the CRM already had', () => {
  it('links the lead and moves it to Won, keeping its notes, activity, assignee and calls', async () => {
    await live();
    const agent = await person('Kiran', ['CRM_MANAGER']);
    const lead_id = await hostLead('Meera Clay', {
      lead_status: 'Contacted',
      notes: 'Prefers weekends',
      assigned_to: 'Kiran',
      assigned_user_id: agent,
      contacts: [{ name: 'Meera', mobile_number: '+91 98111 00001' }],
      activity_log: [{ type: 'NOTE', summary: 'First call', body_text: 'Interested' }],
    });
    const call = await CommunicationLogModel.create({ type: 'CALL', entity_type: 'HOST_LEAD', entity_id: new Types.ObjectId(lead_id), status: 'COMPLETED', contact_value: '9811100001' });
    const partner = await host('Meera');

    await expect(syncCompletions()).resolves.toBe(1);

    const [lead, ...others] = await hostLeads();
    expect(others).toEqual([]);
    expect(lead).toMatchObject({
      host_name: 'Meera Clay',
      lead_status: 'Won',
      notes: 'Prefers weekends',
      assigned_to: 'Kiran',
      assigned_user_id: agent,
      onboarded_partner: { type: 'HOST', partner_id: partner.id, user_id: partner.user_id },
    });
    expect(lead.contacts).toHaveLength(1);
    expect(lead.activity_log.map((row) => row.summary)).toEqual(['First call', 'Onboarding completed']);
    expect(lead.activity_log[1].body_text).toBe('Meera finished onboarding and this lead is now linked to the partner.');
    expect((await CommunicationLogModel.findById(call._id).lean())?.entity_id).toEqual(lead._id);
    expect(await completionOf(partner.id)).toMatchObject({ status: 'LINKED', lead_id, message: '' });
    expect(await StrategicEntityModel.find({ entity_type: 'HOST' }).lean()).toMatchObject([{ partner_id: partner.id, lead_id, onboarding_status: 'ONBOARDED', quality_score: expect.any(Number) }]);
    expect(await StrategicAuditModel.findOne({ action: 'ONBOARDING_SYNC' }).lean()).toMatchObject({ via: 'SYSTEM', actor: { name: 'Duncit' }, detail: `LINKED HOST_LEAD ${lead_id}. ` });
  });

  it('fills what the lead had blank from the partner record, and nothing somebody typed', async () => {
    await live();
    const lead_id = await venueLead('Barn', { area: 'Domlur', contacts: [] });
    await StrategicEntityModel.create({ entity_type: 'VENUE', name: 'Barn', lead_id, partner_id: await venue('The Barn') });
    await syncCompletions();
    const lead = await VenueLeadModel.findById(lead_id).lean();
    expect(lead).toMatchObject({ venue_name: 'Barn', area: 'Domlur', capacity_max: 40, amenities: ['Parking'], lead_status: 'Won', contacts: [{ name: 'Ravi Shetty', mobile_number: '9811100002', email: 'ravi@barn.in' }] });
    expect(lead?.map_link).toContain('12.9716,77.6412');
    expect(lead?.activity_log[0].body_text).toContain('Filled: ');
  });

  it('links a lead stored before leads had a list of contacts', async () => {
    await live();
    const lead_id = await hostLead('Meera');
    await HostLeadModel.collection.updateOne({ _id: new Types.ObjectId(lead_id) }, { $unset: { contacts: 1 } });
    await entity('HOST', 'Meera', { lead_id, partner_id: (await host('Meera')).id });
    await syncCompletions();
    expect((await hostLeads())[0]).toMatchObject({ lead_status: 'Won', contacts: [{ name: 'Meera', mobile_number: '9811100001', email: 'meera@clay.in' }] });
  });

  it('says why the stage stayed when the pipeline does not allow Won', async () => {
    await live();
    const lead_id = await hostLead('Meera', { lead_status: 'Lost', contacts: [{ email: 'meera@clay.in' }] });
    const { id } = await host('Meera');
    await syncCompletions();
    expect(await completionOf(id)).toMatchObject({ status: 'LINKED', lead_id, message: expect.stringMatching(/^Its stage was left as it is: A lead only moves forward/) });
    expect((await hostLeads())[0]).toMatchObject({ lead_status: 'Lost', onboarded_partner: { partner_id: id } });
  });

  it('works for a pipeline that has no Won stage', async () => {
    await live();
    await leadStageService.list('HOST_LEAD');
    await LeadStageModel.deleteOne({ entity_type: 'HOST_LEAD', outcome: 'WON' });
    leadStageService.forget('HOST_LEAD');
    await hostLead('Meera', { contacts: [{ email: 'meera@clay.in' }] });
    const [known, unknown] = [await host('Meera'), await host('Ravi', { phone: '9811100009', email: 'ravi@clay.in' })];
    await syncCompletions();
    expect(await completionOf(known.id)).toMatchObject({ status: 'LINKED', message: 'This lead type has no Won stage, so its stage was left as it is.' });
    expect((await completionOf(unknown.id)).status).toBe('CREATED');
    expect((await hostLeads()).map((lead) => lead.lead_status)).toEqual(['New', 'New']);
  });

  it('asks for a person when several leads could be the partner', async () => {
    await live();
    const ids = [await hostLead('Meera', { contacts: [{ mobile_number: '9811100001' }] }), await hostLead('Clay', { contacts: [{ email: 'meera@clay.in' }] })];
    const { id } = await host('Meera');
    await syncCompletions();
    const row = await completionOf(id);
    expect(row).toMatchObject({ status: 'REVIEW', lead_id: null, message: expect.stringContaining('Merge them, then sync again.') });
    for (const lead of ids) expect(row.message).toContain(lead);
    expect((await hostLeads()).map((lead) => lead.lead_status)).toEqual(['New', 'New']);
  });

  it('never takes a lead that already belongs to another partner', async () => {
    await live();
    const taken = { onboarded_partner: { type: 'HOST', partner_id: String(new Types.ObjectId()), completed_at: new Date(), linked_at: new Date() } };
    const lead_id = await hostLead('Meera', { contacts: [{ mobile_number: '9811100001', email: 'meera@clay.in' }], ...taken });
    const { id } = await host('Meera');
    await entity('HOST', 'Meera', { partner_id: id, lead_id });
    await syncCompletions();
    expect(await completionOf(id)).toMatchObject({ status: 'CREATED', message: 'Contact details already on Meera were left out.' });
    const [, made] = await hostLeads();
    expect(made.contacts).toEqual([]);
  });
});

describe('a partner the CRM never had', () => {
  it('creates exactly one lead, already Won, with who told Duncit what', async () => {
    await live();
    const admin = await person('Dev', [], { phone: '9811100003', email: 'dev@runners.in' });
    const [barn, runners] = [await venue('The Barn'), await community('Runners', { admin_user_ids: [admin] })];

    await expect(syncCompletions()).resolves.toBe(2);

    const leads = await VenueLeadModel.find().lean();
    expect(leads).toHaveLength(1);
    expect(leads[0]).toMatchObject({
      venue_name: 'The Barn',
      city: 'Bengaluru',
      area: 'Indiranagar',
      full_address: '12 100 Feet Road, Indiranagar, Bengaluru, Karnataka, 560038',
      lead_status: 'Won',
      lead_source: 'Partner',
      contacts: [{ name: 'Ravi Shetty', mobile_number: '9811100002' }],
      onboarded_partner: { type: 'VENUE', partner_id: barn },
    });
    expect(leads[0].activity_log[0]).toMatchObject({ summary: 'Onboarding completed', body_text: 'Created because The Barn finished onboarding and had no CRM lead.' });
    expect(await CommunityLeadModel.find().lean()).toMatchObject([{ community_name: 'Runners', lead_status: 'Won', contacts: [{ mobile_number: '9811100003' }], onboarded_partner: { partner_id: runners } }]);
    expect(await completionOf(barn)).toMatchObject({ status: 'CREATED', lead_id: String(leads[0]._id), message: '' });
  });

  it('says "Unknown" where the CRM insists on an address the venue never gave', async () => {
    await live();
    const id = await venue('The Barn');
    await VenueModel.collection.updateOne({ _id: new Types.ObjectId(id) }, { $unset: { city: 1, locality: 1, address_line1: 1, state: 1, postal_code: 1, lat: 1, lng: 1 } });
    await syncCompletions();
    expect(await VenueLeadModel.findOne().lean()).toMatchObject({ city: 'Unknown', full_address: 'Unknown', map_link: '' });
  });

  it('leaves out a phone another kind of lead owns, even one with no name', async () => {
    await live();
    const other = await venueLead('Loft', { contacts: [{ mobile_number: '9811100001' }] });
    await VenueLeadModel.collection.updateOne({ _id: new Types.ObjectId(other) }, { $unset: { venue_name: 1 } });
    const { id } = await host('Meera');
    await syncCompletions();
    expect((await completionOf(id)).message).toBe('Contact details already on another lead were left out.');
    const [lead] = await hostLeads();
    expect(lead.contacts).toMatchObject([{ mobile_number: '', email: 'meera@clay.in' }]);
    expect(lead.activity_log[0].body_text).toContain('Contact details already on another lead were left out.');
  });
});

describe('the same completion more than once', () => {
  it('gives one lead when several servers see it together, and when it is repeated later', async () => {
    await live();
    const { id } = await host('Meera');
    await Promise.all([syncCompletions(), syncCompletions(), syncCompletions()]);
    await syncPartnerNow('HOST', id);
    await Promise.all([syncPartnerNow('HOST', id), syncPartnerNow('HOST', id)]);
    const [lead, ...others] = await hostLeads();
    expect(others).toEqual([]);
    expect(lead.activity_log.filter((row) => row.summary === 'Onboarding completed')).toHaveLength(1);
    await expect(StrategicCompletionModel.countDocuments({ partner_id: id })).resolves.toBe(1);
    expect(await completionOf(id)).toMatchObject({ status: 'LINKED', lead_id: String(lead._id) });
  });

  it('gives one lead when two workers hold the very same completion', async () => {
    await live();
    const { id } = await host('Meera');
    await noticeCompletions();
    const row = await completionOf(id);
    await Promise.all([workCompletion(row), workCompletion(row)]);
    await syncCompletions(inMinutes(60));
    await expect(hostLeads()).resolves.toHaveLength(1);
    expect((await completionOf(id)).lead_id).toBe(String((await hostLeads())[0]._id));
  });

  it('gives one lead when the onboarding finishes while a research adds the same host', async () => {
    await live();
    const found = await queued(CLAY);
    const record = await entity('HOST', 'Clay Studio', { candidate_id: String(found._id) });
    const { id } = await host('Clay Studio', { phone: '9811122233', email: '' });

    await Promise.all([syncCandidate(record, ACTOR, 'job-1'), syncCompletions()]);
    await syncCompletions(inMinutes(60));

    const [lead, ...others] = await hostLeads();
    expect(others).toEqual([]);
    expect(lead).toMatchObject({ lead_status: 'Won', onboarded_partner: { partner_id: id } });
    expect(await completionOf(id)).toMatchObject({ lead_id: String(lead._id) });
    // The candidate, the lead and the partner are one record.
    expect(await StrategicEntityModel.find({ entity_type: 'HOST' }).lean()).toMatchObject([{ partner_id: id, lead_id: String(lead._id) }]);
  });

  it('gives one lead even when both look for it before either has made it', async () => {
    await live();
    const record = await entity('HOST', 'Clay Studio', { candidate_id: String((await queued(CLAY))._id) });
    const { id } = await host('Clay Studio', { phone: '9811122233', email: '' });
    // Each side is slow between its duplicate check and its write.
    const check = duplicates.assertNoLeadDuplicates;
    jest.spyOn(duplicates, 'assertNoLeadDuplicates').mockImplementation(async (...args) => {
      await check(...args);
      await pause(300);
    });

    await Promise.all([syncCandidate(record, ACTOR, 'job-1'), syncCompletions()]);
    await syncCompletions(inMinutes(60));

    expect(await hostLeads()).toMatchObject([{ lead_status: 'Won', onboarded_partner: { partner_id: id } }]);
  });

  it('links the lead a research added just before, and the one it wants to add just after', async () => {
    await live();
    const before = await entity('HOST', 'Clay Studio', { candidate_id: String((await queued(CLAY))._id) });
    expect((await syncCandidate(before, ACTOR, 'job-1')).outcome).toBe('CREATED');
    await host('Clay Studio', { phone: '9811122233', email: '' });
    await syncCompletions();
    expect(await hostLeads()).toMatchObject([{ lead_status: 'Won' }]);

    const partner = await host('Ravi', { phone: '9811100009', email: 'ravi@clay.in' });
    await syncCompletions();
    const after = await entity('HOST', 'Ravi', { candidate_id: String((await candidate('Ravi', { phones: ['9811100009'] }))._id) });
    expect((await syncCandidate(after, ACTOR, 'job-1')).outcome).not.toBe('CREATED');
    await expect(HostLeadModel.countDocuments({ 'onboarded_partner.partner_id': partner.id })).resolves.toBe(1);
    await expect(hostLeads()).resolves.toHaveLength(2);
  });
});

describe('a completion that fails', () => {
  it('waits and is tried again, longer each time, until it works', async () => {
    const warn = jest.spyOn(logs.server, 'warn').mockImplementation(() => undefined);
    await live();
    const lead_id = await hostLead('Meera', { contacts: [{ mobile_number: '9811100001' }] });
    const { id } = await host('Meera');
    const changed = Object.assign(new Error('This lead was changed by someone else a moment ago.'), { extensions: { reason: 'STATUS_CHANGED' } });
    jest.spyOn(leadStatusService, 'set').mockRejectedValueOnce(changed);

    const now = new Date();
    await expect(syncCompletions(now)).resolves.toBe(1);

    expect(await completionOf(id)).toMatchObject({ status: 'PENDING', attempts: 1, message: changed.message, next_attempt_at: new Date(now.getTime() + 2 * 60_000) });
    expect(warn).toHaveBeenCalledWith('strategic', 'completion', expect.objectContaining({ partner_id: id, attempts: 1 }));
    await expect(syncCompletions(now)).resolves.toBe(0);
    await expect(syncCompletions(inMinutes(3))).resolves.toBe(1);
    expect(await completionOf(id)).toMatchObject({ status: 'LINKED', attempts: 2, lead_id });
    expect((await hostLeads())[0].lead_status).toBe('Won');
  });

  it('does not link a lead another partner took between the look and the write', async () => {
    jest.spyOn(logs.server, 'warn').mockImplementation(() => undefined);
    await live();
    await hostLead('Meera', { contacts: [{ mobile_number: '9811100001' }] });
    const { id } = await host('Meera');
    jest.spyOn(HostLeadModel, 'updateOne').mockResolvedValueOnce({ modifiedCount: 0 } as never);
    await syncCompletions();
    expect(await completionOf(id)).toMatchObject({ status: 'PENDING', message: 'The lead was linked to another partner a moment ago.' });
  });

  it('gives up after eight tries and says why, until somebody syncs it by hand', async () => {
    jest.spyOn(logs.server, 'warn').mockImplementation(() => undefined);
    await live();
    const { id } = await host('Meera');
    await noticeCompletions();
    await StrategicCompletionModel.updateOne({ partner_id: id }, { $set: { attempts: 7 } });
    jest.spyOn(leadStageService, 'outcomeNames').mockRejectedValueOnce(new Error('stages are unreadable'));
    await syncCompletions();
    expect(await completionOf(id)).toMatchObject({ status: 'FAILED', attempts: 8, message: 'stages are unreadable' });
    await expect(syncCompletions(inMinutes(600))).resolves.toBe(0);
    expect(await syncPartnerNow('HOST', id)).toMatchObject({ status: 'CREATED', attempts: 1 });
  });

  it('is put aside when the partner is no longer onboarded', async () => {
    await live();
    const { id } = await host('Meera');
    await noticeCompletions();
    await HostModel.updateOne({ _id: id }, { $set: { status: 'REJECTED' } });
    await syncCompletions();
    expect(await completionOf(id)).toMatchObject({ status: 'REVIEW', message: 'This partner is not onboarded.' });
    await expect(hostLeads()).resolves.toEqual([]);
    expect(await syncPartnerNow('HOST', String(new Types.ObjectId()))).toMatchObject({ status: 'REVIEW' });
  });

  it('works twenty in one run and leaves the rest for the next', async () => {
    await live();
    const completion = (index: number) => ({ entity_type: 'COMMUNITY' as StrategicType, partner_id: String(new Types.ObjectId()), completed_at: new Date(), next_attempt_at: new Date(2026, 0, index + 1) });
    await StrategicCompletionModel.insertMany(Array.from({ length: 21 }, (_, index) => completion(index)));
    await expect(syncCompletions()).resolves.toBe(20);
    await expect(syncCompletions()).resolves.toBe(1);
  });
});

describe('syncing by hand', () => {
  it('links a partner onboarded before the feature, from when it was asked for', async () => {
    const id = await community('Runners');
    const lead_id = await communityLead('Runners Club');
    await StrategicEntityModel.create({ entity_type: 'COMMUNITY', name: 'Runners', partner_id: id, lead_id });
    await syncCompletions();
    expect((await completionOf(id)).status).toBe('BASELINE');
    expect(await syncPartnerNow('COMMUNITY', id)).toMatchObject({ status: 'LINKED', lead_id });
    const lead = await CommunityLeadModel.findById(lead_id).lean();
    expect(lead?.onboarded_partner?.completed_at).toEqual((await completionOf(id)).created_at);
    expect(await ClubModel.countDocuments()).toBe(1);
  });
});
