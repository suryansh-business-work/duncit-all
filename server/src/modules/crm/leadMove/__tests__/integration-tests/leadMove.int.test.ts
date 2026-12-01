import { Types } from 'mongoose';
import { makeContext } from '@test/harness';
import { crmService } from '@modules/crm/crm/crm.service';
import { HostLeadModel, VenueLeadModel } from '@modules/crm/crm/crm.model';
import { CommunityLeadModel } from '@modules/crm/prospectLead/prospectLead.model';
import { CommunicationLogModel } from '@modules/crm/communicationLog/communicationLog.model';
import { ReminderModel } from '@modules/crm/reminder/reminder.model';
import { CrmLeadMediaModel } from '@modules/crm/leadMedia/leadMedia.model';
import { LeadAiThreadModel } from '@modules/crm/leadAi/leadAi.model';
import { WebsitePageModel } from '@modules/crm/websitePage/websitePage.model';
import { LeadSurveyEntryModel } from '@modules/survey/leadSurveyEntry.model';
import { LeadQualityModel } from '@modules/crm/leadQuality/leadQuality.model';
import { leadQualityService } from '@modules/crm/leadQuality/leadQuality.service';
import { MarketingLeadModel } from '@modules/crm/marketing/leads/marketingLead.model';
import { marketingLeadService } from '@modules/crm/marketing/leads/marketingLead.service';
import { EmailCampaignRecipientModel } from '@modules/crm/marketing/emailCampaignRecipient.model';
import { chatHistory } from '@modules/crm/marketing/social/social.chat.match';
import { SocialConversationModel } from '@modules/crm/marketing/social/social.conversation.model';
import { conversationThread } from '@modules/crm/marketing/social/social.conversations';
import { WaCampaignRecipientModel } from '@modules/crm/marketing/waCampaignRecipient.model';
import { leadMoveResolvers } from '../../leadMove.resolver';
import type { MoveInput, MoveResult } from '../../leadMove.service';

/**
 * CRM › Tools › Move leads, end to end on a real database: a lead
 * changes type under the same id, everything that hangs off it follows,
 * what the new type cannot hold lands in its notes, and only the right people
 * may do it.
 */

const manager = makeContext({ id: new Types.ObjectId().toString(), roles: ['CRM_MANAGER'] });
const move = (input: MoveInput, ctx = manager) => leadMoveResolvers.Mutation.moveCrmLeads(null, { input }, ctx) as Promise<MoveResult>;
const list = (entity_type: string, query: Record<string, unknown> = {}, ctx = manager) => leadMoveResolvers.Query.crmLeadsToMove(null, { entity_type, query }, ctx);
const oid = (id: string) => new Types.ObjectId(id);

const badInput = (message: string) => ({ message, extensions: { code: 'BAD_USER_INPUT' } });

/** The first use of a collection builds its indexes, which a slow machine takes its time over. */
beforeAll(
  () => Promise.all([VenueLeadModel.init(), HostLeadModel.init(), CommunityLeadModel.init(), LeadQualityModel.init(), MarketingLeadModel.init(), SocialConversationModel.init()]),
  60_000
);

async function venueWithHistory() {
  const venue = await crmService.createVenueLead({
    venue_name: 'Clay Studio',
    city: 'Pune',
    area: 'Baner',
    full_address: '12 Lane, Baner',
    capacity_min: 20,
    amenities: ['Parking'],
    logo_url: 'https://cdn.example.com/logo.png',
    remarks: 'Called once',
    lead_status: 'Follow-up',
    priority: 'High',
    tags: ['pottery'],
    instagram_link: 'https://www.instagram.com/claystudio/',
    contacts: [{ name: 'Asha', mobile_number: '9876500001' }],
  });
  const id = String(venue?.id);
  const lead = { entity_type: 'VENUE_LEAD', lead_id: oid(id) };
  await CommunicationLogModel.create({ type: 'EMAIL', entity_type: 'VENUE_LEAD', entity_id: oid(id) });
  await ReminderModel.create({ ...lead, title: 'Call back', due_at: new Date('2026-12-01T10:00:00Z') });
  await CrmLeadMediaModel.create({ ...lead, kind: 'IMAGE', url: 'https://cdn.example.com/a.jpg' });
  await LeadAiThreadModel.create({ ...lead, user_id: 'agent-1' });
  await WebsitePageModel.create({ ...lead, url: 'https://claystudio.in/about' });
  await LeadSurveyEntryModel.create({ entity: 'VENUE_LEAD', lead_id: oid(id), survey_id: new Types.ObjectId(), source: 'MANUAL' });
  await leadQualityService.markOrigin('VENUE_LEAD', id, 'MANUAL', null);
  const marketing = await MarketingLeadModel.create({
    name: 'Clay Studio',
    source: 'MANUAL',
    promoted: true,
    crm_ref: { kind: 'VENUE', id, promoted_at: new Date(), promoted_by: 'u1' },
  });
  return { id, marketingId: String(marketing._id) };
}

describe('moveCrmLeads', () => {
  it('takes its campaigns with it: every row of theirs says what the lead is now', async () => {
    const { id } = await venueWithHistory();
    const lead = { person_type: 'VENUE_LEAD', person_id: oid(id), lead_type: 'VENUE_LEAD', lead_id: oid(id) } as const;
    const other = { person_type: 'VENUE_LEAD', person_id: oid(String(new Types.ObjectId())), lead_type: 'VENUE_LEAD' } as const;
    await EmailCampaignRecipientModel.create([
      { ...lead, campaign_id: 'c1', key: 'k1', slot: 'a@x.com', status: 'SENT' },
      { ...other, lead_id: other.person_id, campaign_id: 'c1', key: 'k2', slot: 'b@x.com', status: 'SENT' },
    ]);
    await WaCampaignRecipientModel.create({ ...lead, campaign_id: 'c2', slot: '919876500001', destination: '919876500001', status: 'SENT' });

    expect(await move({ from: 'VENUE_LEAD', to: 'HOST_LEAD', lead_ids: [id] })).toMatchObject({ moved: 1 });

    const now = { person_type: 'HOST_LEAD', lead_type: 'HOST_LEAD', person_id: oid(id), lead_id: oid(id) };
    expect(await EmailCampaignRecipientModel.findOne({ key: 'k1' }).lean()).toMatchObject(now);
    expect(await WaCampaignRecipientModel.findOne({ campaign_id: 'c2' }).lean()).toMatchObject(now);
    expect(await EmailCampaignRecipientModel.findOne({ key: 'k2' }).lean()).toMatchObject({ person_type: 'VENUE_LEAD', lead_type: 'VENUE_LEAD' });
  });

  it('takes the social chats mapped to it with it, and no other lead’s', async () => {
    const { id } = await venueWithHistory();
    const otherId = new Types.ObjectId();
    const chat = (person: string, lead_map: Record<string, unknown>) =>
      SocialConversationModel.create({ account_id: String(otherId), platform: 'INSTAGRAM', participant: { external_id: person, username: person }, lead_map: { auto: false, at: new Date(), ...lead_map } });
    const own = await chat('own', { type: 'VENUE_LEAD', id: oid(id) });
    const others = await chat('other', { type: 'VENUE_LEAD', id: otherId });
    const whatsapp = await chat('whatsapp', { type: 'WA_LEAD', id: oid(id) });

    expect(await move({ from: 'VENUE_LEAD', to: 'HOST_LEAD', lead_ids: [id] })).toMatchObject({ moved: 1 });

    expect((await SocialConversationModel.findById(own._id).lean())?.lead_map).toMatchObject({ type: 'HOST_LEAD', id: oid(id), auto: false });
    expect((await SocialConversationModel.findById(others._id).lean())?.lead_map).toMatchObject({ type: 'VENUE_LEAD', id: otherId });
    expect((await SocialConversationModel.findById(whatsapp._id).lean())?.lead_map).toMatchObject({ type: 'WA_LEAD' });
    // The lead's own Chats tab and the chat both know where it is now.
    expect((await chatHistory('HOST_LEAD', id)).map((one) => [one.conversation_id, one.mapped])).toEqual([[String(own._id), true]]);
    expect((await conversationThread(String(own._id))).conversation.mapped_lead).toMatchObject({ type: 'HOST_LEAD', lead_id: id, name: 'Clay Studio', image_url: 'https://cdn.example.com/logo.png' });
  });

  it('moves a venue lead to host leads under the same id, with everything that hangs off it', async () => {
    const { id, marketingId } = await venueWithHistory();
    const before = await VenueLeadModel.findById(id).lean();

    const result = await move({ from: 'VENUE_LEAD', to: 'HOST_LEAD', lead_ids: [id], reason: 'They host workshops' });

    expect(result).toMatchObject({ from: 'VENUE_LEAD', to: 'HOST_LEAD', moved: 1, skipped: 0, failed: 0 });
    // Carried in the order the venue schema stores its fields.
    expect(result.rows).toEqual([{ lead_id: id, name: 'Clay Studio', outcome: 'MOVED', reason: '', carried_fields: ['Capacity min', 'Full address', 'Amenities'] }]);
    expect(await VenueLeadModel.exists({ _id: id })).toBeNull();
    const host = await HostLeadModel.findById(id).lean();
    expect(host).toMatchObject({
      host_name: 'Clay Studio',
      city: 'Pune',
      area: 'Baner',
      lead_status: 'Follow-up',
      priority: 'High',
      tags: ['pottery'],
      profile_photo_url: 'https://cdn.example.com/logo.png',
      instagram_link: 'https://www.instagram.com/claystudio/',
      contacts: [expect.objectContaining({ name: 'Asha', mobile_number: '9876500001' })],
    });
    expect(host?.created_at?.toISOString()).toBe(before?.created_at?.toISOString());
    expect(host?.notes).toMatch(/^Called once\n\nMoved from Venue lead to Host lead on \d{4}-\d{2}-\d{2}/);
    expect(host?.notes).toContain('Reason: They host workshops');
    expect(host?.notes).toContain('- Capacity min: 20\n- Full address: 12 Lane, Baner\n- Amenities: Parking');

    const now = { entity_type: 'HOST_LEAD', lead_id: oid(id) };
    expect(await CommunicationLogModel.countDocuments({ entity_type: 'HOST_LEAD', entity_id: oid(id) })).toBe(1);
    expect(await ReminderModel.countDocuments(now)).toBe(1);
    expect(await CrmLeadMediaModel.countDocuments(now)).toBe(1);
    expect(await LeadAiThreadModel.countDocuments(now)).toBe(1);
    expect(await WebsitePageModel.countDocuments(now)).toBe(1);
    expect(await LeadSurveyEntryModel.countDocuments({ entity: 'HOST_LEAD', lead_id: oid(id) })).toBe(1);
    expect(await LeadQualityModel.countDocuments({ entity_type: 'VENUE_LEAD', lead_id: id })).toBe(0);
    // The marketing lead still says what it was promoted as, and now links to where the record lives.
    expect((await marketingLeadService.get(marketingId)).crm_ref).toMatchObject({ kind: 'VENUE', id, lead_type: 'HOST_LEAD' });
  });

  it('reports a lead that already moved as skipped, and an unknown or malformed id as failed', async () => {
    const { id } = await venueWithHistory();
    await move({ from: 'VENUE_LEAD', to: 'HOST_LEAD', lead_ids: [id] });
    const missing = new Types.ObjectId().toString();

    const again = await move({ from: 'VENUE_LEAD', to: 'HOST_LEAD', lead_ids: [id, missing, 'junk', id] });

    expect(again).toMatchObject({ moved: 0, skipped: 1, failed: 2 });
    expect(again.rows.map((row) => [row.outcome, row.reason])).toEqual([
      ['SKIPPED', 'Already one of the host leads.'],
      ['FAILED', 'Not found among the venue leads.'],
      ['FAILED', 'Not a valid lead id.'],
    ]);
    expect(again.rows[0].name).toBe('Clay Studio');
    expect(await HostLeadModel.countDocuments({ _id: id })).toBe(1);
  });

  it('unlinks a host that stops being a host, keeps survey answers and website pages for a move back', async () => {
    const host = await crmService.createHostLead({
      host_name: 'Run Club',
      city: 'Pune',
      notes: 'Weekly runs',
      lead_status: 'Qualified',
      organization_name: 'Run Co',
      community_size: 300,
      contacts: [{ name: 'Dev', mobile_number: '9876500002' }],
    });
    const hostId = String(host?.id);
    const venue = await crmService.createVenueLead({ venue_name: 'Arena', city: 'Pune', full_address: '1 Stadium Road', linked_host_ids: [hostId], contacts: [] });
    await WebsitePageModel.create({ entity_type: 'HOST_LEAD', lead_id: oid(hostId), url: 'https://runclub.in' });
    await LeadSurveyEntryModel.create({ entity: 'HOST_LEAD', lead_id: oid(hostId), survey_id: new Types.ObjectId(), source: 'LINK' });

    const out = await move({ from: 'HOST_LEAD', to: 'COMMUNITY_LEAD', lead_ids: [hostId] });

    expect(out.rows[0]).toMatchObject({ outcome: 'MOVED', carried_fields: ['Organization name'] });
    const community = await CommunityLeadModel.findById(hostId).lean<{ community_name?: string; member_count?: number; lead_status?: string; notes?: string }>();
    expect(community).toMatchObject({ community_name: 'Run Club', member_count: 300, lead_status: 'Qualified' });
    expect(community?.notes).toContain('Weekly runs\n\nMoved from Host lead to Community lead');
    expect(community?.notes).toContain('Was linked to venue leads: Arena.');
    expect(community?.notes).toContain('- Organization name: Run Co');
    expect(community?.notes).toContain('Not shown on a community lead: website pages (1), survey answers (1). They come back if it is moved back.');
    expect((await VenueLeadModel.findById(venue?.id).lean())?.linked_host_ids).toEqual([]);
    expect(await WebsitePageModel.countDocuments({ entity_type: 'HOST_LEAD', lead_id: oid(hostId) })).toBe(1);

    const back = await move({ from: 'COMMUNITY_LEAD', to: 'HOST_LEAD', lead_ids: [hostId] });

    expect(back.moved).toBe(1);
    expect(await HostLeadModel.findById(hostId).lean()).toMatchObject({ host_name: 'Run Club', community_size: 300 });
    expect(await LeadSurveyEntryModel.countDocuments({ entity: 'HOST_LEAD', lead_id: oid(hostId) })).toBe(1);
  });

  it('turns a qualified host into a contacted venue lead, and refuses one without a city', async () => {
    const withCity = await crmService.createHostLead({ host_name: 'Book Nook', city: 'Pune', area: 'Aundh', lead_status: 'Qualified', contacts: [] });
    const noCity = await crmService.createHostLead({ host_name: 'Nomad', contacts: [] });

    const out = await move({ from: 'HOST_LEAD', to: 'VENUE_LEAD', lead_ids: [String(withCity?.id), String(noCity?.id)] });

    expect(out).toMatchObject({ moved: 1, failed: 1 });
    expect(out.rows[1]).toMatchObject({ name: 'Nomad', outcome: 'FAILED', reason: 'A venue lead needs a city. Add the city to this lead, then move it.' });
    const venue = await VenueLeadModel.findById(withCity?.id).lean();
    expect(venue).toMatchObject({ venue_name: 'Book Nook', lead_status: 'Contacted', full_address: 'Aundh, Pune' });
    expect(venue?.remarks).toContain('Status was Qualified.');
    expect(await HostLeadModel.exists({ _id: noCity?.id })).not.toBeNull();
  });

  it('refuses a request it cannot run, before touching a lead', async () => {
    const id = new Types.ObjectId().toString();
    await expect(move({ from: 'HOST_LEAD', to: 'HOST_LEAD', lead_ids: [id] })).rejects.toMatchObject(badInput('Pick a different lead type to move the leads to.'));
    await expect(move({ from: 'HOST_LEAD', to: 'VENUE_LEAD', lead_ids: [' '] })).rejects.toMatchObject(badInput('Pick at least one lead to move.'));
    const many = Array.from({ length: 101 }, () => new Types.ObjectId().toString());
    await expect(move({ from: 'HOST_LEAD', to: 'VENUE_LEAD', lead_ids: many })).rejects.toMatchObject(badInput('Move at most 100 leads at a time.'));
    await expect(move({ from: 'HOST_LEAD', to: 'VENUE_LEAD', lead_ids: ['x'.repeat(65)] })).rejects.toMatchObject(badInput('One of the lead ids is not valid.'));
    await expect(move({ from: 'HOST_LEAD', to: 'VENUE_LEAD', lead_ids: [id], reason: 'r'.repeat(301) })).rejects.toMatchObject(
      badInput('Keep the reason under 300 characters.')
    );
    await expect(move({ from: 'SHOP_LEAD', to: 'VENUE_LEAD', lead_ids: [id] })).rejects.toMatchObject(badInput('from: "SHOP_LEAD" is not a CRM lead type.'));
  });

  it.each(['MARKETING_MANAGER', 'MARKETING_EDITOR', 'CITY_ADMIN', 'SUPPORT_USER', 'USER'])('is refused to %s: moving leads is for CRM staff', async (role) => {
    const ctx = makeContext({ roles: [role] });
    await expect(move({ from: 'HOST_LEAD', to: 'VENUE_LEAD', lead_ids: ['a'] }, ctx)).rejects.toMatchObject({ extensions: { code: 'FORBIDDEN' } });
    expect(() => list('HOST_LEAD', {}, ctx)).toThrow('Access Denied');
  });

  it('is refused to a signed-out caller, and allowed to a CRM manager and a super admin', async () => {
    await expect(move({ from: 'HOST_LEAD', to: 'VENUE_LEAD', lead_ids: ['a'] }, makeContext(null))).rejects.toMatchObject({
      extensions: { code: 'UNAUTHENTICATED' },
    });
    for (const role of ['CRM_MANAGER', 'SUPER_ADMIN']) {
      const out = await move({ from: 'HOST_LEAD', to: 'VENUE_LEAD', lead_ids: ['junk'] }, makeContext({ roles: [role] }));
      expect(out.failed).toBe(1);
    }
  });
});

describe('crmLeadsToMove', () => {
  it('lists one type’s leads to pick from, searchable and sortable, without contact details', async () => {
    await crmService.createHostLead({ host_name: 'Zumba Zone', city: 'Pune', area: 'Kothrud', lead_status: 'Contacted', contacts: [{ name: 'Z', mobile_number: '9876500003' }] });
    await crmService.createHostLead({ host_name: 'Art Hive', city: 'Mumbai', contacts: [] });

    const page = await list('HOST_LEAD', { sort_by: 'name', sort_dir: 'asc' });

    expect(page.total).toBe(2);
    expect(page.rows.map((row) => row.name)).toEqual(['Art Hive', 'Zumba Zone']);
    const zumba = page.rows[1];
    expect(Object.keys(zumba).sort()).toEqual(['area', 'assigned_to', 'city', 'created_at', 'entity_type', 'id', 'lead_status', 'name', 'quality_score']);
    expect(zumba).toMatchObject({ id: expect.any(String), entity_type: 'HOST_LEAD', name: 'Zumba Zone', city: 'Pune', area: 'Kothrud', lead_status: 'Contacted', assigned_to: '' });
    expect(zumba.created_at).toEqual(expect.any(String));
    expect(zumba.quality_score === null || typeof zumba.quality_score === 'number').toBe(true);
    expect((await list('HOST_LEAD', { search: 'zumba' })).rows.map((row) => row.name)).toEqual(['Zumba Zone']);
    expect((await list('VENUE_LEAD')).total).toBe(0);
    expect(() => list('SHOP_LEAD')).toThrow('entity_type: "SHOP_LEAD" is not a CRM lead type.');
  });
});
