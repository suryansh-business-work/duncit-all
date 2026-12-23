import { Types } from 'mongoose';
import { makeContext } from '@test/harness';
import { userContactMethods } from '@modules/access/user/user.contact';
import { UserContactActionModel } from '@modules/access/user/userContactAction.model';
import { AudienceListModel } from '@modules/crm/marketing/audienceList.model';
import { AudienceMemberModel } from '@modules/crm/marketing/audienceMember.model';
import { audienceListService } from '@modules/crm/marketing/audienceList.service';
import { EngagementPartnerModel } from '../../partnerEngagement.model';
import { refreshEngagementPartners } from '../../partnerEngagement.refresh';
import {
  engagementPartner,
  engagementPartnerActivity,
  engagementPartnerCalls,
  engagementPartnerIssues,
  engagementPartnerPods,
} from '../../partnerEngagement.detail';
import { createEngagementAudience, logEngagementCall, startEngagementCall } from '../../partnerEngagement.actions';
import { partnerEngagementResolvers, refreshOnce } from '../../partnerEngagement.resolver';
import { PodModel } from '@modules/pods/pod/pod.model';
import { seedPod } from '@modules/crm/strategic/__tests__/fixtures.lower';
import { NOW, daysAgo, oid, seedBrand, seedStaff, seedWorld, type World } from '../partnerEngagement.seed';

let world: World;
const idOf = async (kind: string) => String((await EngagementPartnerModel.findOne({ kind }).select('_id').lean())?._id);

beforeEach(async () => {
  world = await seedWorld();
  await refreshEngagementPartners(NOW);
});

describe('engagementPartner', () => {
  it('reads one row, inactive worked out from the settings', async () => {
    const row = await engagementPartner(await idOf('VENUE'), new Date(NOW.getTime() + 40 * 86_400_000));
    expect(row).toMatchObject({ kind: 'VENUE', name: 'Clay Barn', inactive: true, ref_id: world.venueId, user_id: world.venueOwner });
  });

  it.each(['nope', new Types.ObjectId().toString()])('refuses an unknown id %p', async (id) => {
    await expect(engagementPartner(id)).rejects.toThrow('Partner not found');
  });
});

describe('engagementPartnerPods', () => {
  it("lists a host's pods newest first, without cancelled or test pods, with a 12-month trend", async () => {
    const result = await engagementPartnerPods(await idOf('HOST'), NOW);
    expect(result.pods.map((p) => p.starts_at)).toEqual([daysAgo(-7), daysAgo(5), daysAgo(60)].map((d) => d.toISOString()));
    expect(result.pods[1]).toMatchObject({ title: 'Wheel throwing', completed_at: daysAgo(4).toISOString(), attendees: 0 });
    expect(result.months).toHaveLength(12);
    expect(result.months[11]).toEqual({ month: '2026-12', total: 2, conducted: 1 });
    expect(result.months[10]).toEqual({ month: '2026-11', total: 0, conducted: 0 });
    expect(result.products).toEqual([]);
  });

  it("reads a venue's pods by the venue and a club admin's by their clubs", async () => {
    expect((await engagementPartnerPods(await idOf('VENUE'), NOW)).pods).toHaveLength(1);
    // Who came, and a pod saved before the attendee list existed.
    await seedPod({ venue_id: world.venueId, pod_date_time: daysAgo(2), pod_attendees: [new Types.ObjectId(), new Types.ObjectId()] });
    await PodModel.collection.insertOne({ pod_id: 'legacy-1', club_id: new Types.ObjectId(), pod_title: 'Old one', venue_id: oid(world.venueId), pod_date_time: daysAgo(3), deleted_at: null });
    const venue = await engagementPartnerPods(await idOf('VENUE'), NOW);
    expect(venue.pods.map((p) => [p.title, p.attendees])).toEqual([['Wheel throwing', 2], ['Old one', 0], ['Wheel throwing', 0]]);
    expect((await engagementPartnerPods(await idOf('CLUB_ADMIN'), NOW)).pods).toHaveLength(3);
  });

  it("gives a brand its best sellers and no pods", async () => {
    const result = await engagementPartnerPods(await idOf('BRAND'), NOW);
    expect(result.pods).toEqual([]);
    expect(result.months.every((m) => m.total === 0)).toBe(true);
    expect(result.products).toEqual([{ id: '64b000000000000000000001', name: 'Chew toy', units: 3, revenue: 299.5 }]);
  });

  it('has no pods for a host or club admin with no linked account', async () => {
    await EngagementPartnerModel.updateMany({ kind: { $in: ['HOST', 'CLUB_ADMIN'] } }, { $set: { user_id: null } });
    expect((await engagementPartnerPods(await idOf('HOST'), NOW)).pods).toEqual([]);
    expect((await engagementPartnerPods(await idOf('CLUB_ADMIN'), NOW)).pods).toEqual([]);
  });
});

describe('engagementPartnerActivity', () => {
  it('reads the clickstream: events, sessions, a 30-day trend and the top screens', async () => {
    const result = await engagementPartnerActivity(await idOf('HOST'), NOW);
    expect(result.events).toHaveLength(4);
    expect(result.events[0]).toMatchObject({ type: 'PAGE_VIEW', name: 'open', screen: 'Home', platform: 'android', at: daysAgo(1).toISOString() });
    expect(result.events[2]).toMatchObject({ screen: '/pods' });
    expect(result.events[3]).toMatchObject({ type: 'EVENT', name: '', screen: '', platform: '' });
    expect(result.sessions[0]).toMatchObject({ started_at: daysAgo(1).toISOString(), events: 2, clicks: 1, errors: 0, platform: 'android' });
    expect(result.sessions[1]).toMatchObject({ ended_at: null, events: 0, clicks: 0, errors: 0, platform: '' });
    expect(result.days).toHaveLength(30);
    expect(result.days[29]).toEqual({ date: '2026-12-20', events: 0 });
    expect(result.days[28]).toEqual({ date: '2026-12-19', events: 1 });
    expect(result.top_screens).toEqual([{ screen: 'Home', views: 2 }]);
  });

  it('is empty for a partner with no account', async () => {
    await EngagementPartnerModel.updateOne({ kind: 'HOST' }, { $set: { user_id: null } });
    const result = await engagementPartnerActivity(await idOf('HOST'), NOW);
    expect(result).toMatchObject({ events: [], sessions: [], top_screens: [] });
    expect(result.days).toHaveLength(30);
  });
});

describe('engagementPartnerIssues', () => {
  it('reads app errors and warnings with personal data masked, tickets and problem reports', async () => {
    const result = await engagementPartnerIssues(await idOf('HOST'));
    expect(result.logs).toHaveLength(3);
    expect(result.logs[0]).toMatchObject({ level: 'error', page: 'Pod', component: 'Join' });
    expect(result.logs[0].message).not.toContain('ravi@example.test');
    expect(result.logs[1].message).toBe('');
    expect(result.tickets.map((t) => t.status)).toEqual(['OPEN', 'CLOSED']);
    expect(result.tickets[0]).toMatchObject({ subject: 'Payout late', last_message_at: daysAgo(5).toISOString() });
    expect(result.tickets[1]).toMatchObject({ priority: '', category: '', last_message_at: null });
    expect(result.reports).toEqual([expect.objectContaining({ impact: 'OTHER', status: 'NEW', message: 'Slow', page_url: '' })]);
  });

  it('is empty for a partner with no account', async () => {
    await EngagementPartnerModel.updateOne({ kind: 'HOST' }, { $set: { user_id: null } });
    expect(await engagementPartnerIssues(await idOf('HOST'))).toEqual({ logs: [], tickets: [], reports: [] });
  });
});

describe('calls', () => {
  it('logs a call against the partner own number and bumps the row at once', async () => {
    const staff = await seedStaff();
    const id = await idOf('HOST');
    const action = await logEngagementCall({ partner_id: id, outcome: 'CONNECTED', minutes: 4, notes: '  Will run two pods  ' }, staff);
    expect(action).toMatchObject({ type: 'CALL', target: '9811100001', status: 'CONNECTED', duration_seconds: 240, notes: 'Will run two pods' });
    expect(await EngagementPartnerModel.findById(id).lean()).toMatchObject({ calls_count: 1 });
    const calls = await engagementPartnerCalls(id);
    expect(calls[0]).toMatchObject({ type: 'CALL', status: 'CONNECTED', duration_seconds: 240, by: 'Neha Desk' });
    expect(calls[1]).toMatchObject({ type: 'EMAIL', by: '', recording_url: '' });
  });

  it('logs a call with no length or notes as 0 minutes', async () => {
    const action = await logEngagementCall({ partner_id: await idOf('VENUE'), outcome: 'NO_ANSWER' }, await seedStaff());
    expect(action).toMatchObject({ duration_seconds: 0, notes: '', target: '9811100002' });
  });

  it.each([
    [{ outcome: 'MAYBE' }, 'Choose how the call went'],
    [{ outcome: 'BUSY', minutes: -1 }, 'whole minutes'],
    [{ outcome: 'BUSY', minutes: 601 }, 'whole minutes'],
    [{ outcome: 'BUSY', minutes: 1.5 }, 'whole minutes'],
    [{ outcome: 'BUSY', notes: 'x'.repeat(1001) }, 'within 1000 characters'],
  ])('refuses %p', async (over, message) => {
    await expect(logEngagementCall({ partner_id: await idOf('HOST'), outcome: 'BUSY', ...over }, 'staff')).rejects.toThrow(message);
    expect(await UserContactActionModel.countDocuments({ type: 'CALL' })).toBe(0);
  });

  it('refuses a partner with no account or no phone', async () => {
    await EngagementPartnerModel.updateOne({ kind: 'BRAND' }, { $set: { user_id: null } });
    await expect(logEngagementCall({ partner_id: await idOf('BRAND'), outcome: 'BUSY' }, 'staff')).rejects.toThrow('no Duncit account');
    await EngagementPartnerModel.updateOne({ kind: 'VENUE' }, { $set: { phone: '' } });
    await expect(logEngagementCall({ partner_id: await idOf('VENUE'), outcome: 'BUSY' }, 'staff')).rejects.toThrow('no phone number');
  });

  it('has no calls for a partner with no account', async () => {
    await EngagementPartnerModel.updateOne({ kind: 'BRAND' }, { $set: { user_id: null } });
    expect(await engagementPartnerCalls(await idOf('BRAND'))).toEqual([]);
  });

  it("starts a recorded call to the partner's own number", async () => {
    const start = jest.spyOn(userContactMethods, 'startRecordedCall').mockResolvedValue({ id: 'a1', status: 'INITIATED' } as never);
    const id = await idOf('HOST');
    await expect(startEngagementCall(id, '  hi ', 'staff-1')).resolves.toMatchObject({ status: 'INITIATED' });
    expect(start).toHaveBeenCalledWith({ user_id: world.hostUser, target: '9811100001', notes: 'hi' }, 'staff-1');
    expect(await EngagementPartnerModel.findById(id).lean()).toMatchObject({ calls_count: 1 });
    await startEngagementCall(id, null, 'staff-1');
    expect(start).toHaveBeenLastCalledWith({ user_id: world.hostUser, target: '9811100001', notes: '' }, 'staff-1');
    await expect(startEngagementCall(id, 'x'.repeat(1001), 'staff-1')).rejects.toThrow('within 1000 characters');
    start.mockRestore();
  });
});

describe('createEngagementAudience', () => {
  it('makes a FIXED list of exactly the selected partners accounts, and nobody else', async () => {
    const staff = await seedStaff();
    await seedBrand(null, { brand_no: 'BRD-2' });
    await refreshEngagementPartners(new Date(NOW.getTime() + 1));
    const host = await idOf('HOST');
    const venue = await idOf('VENUE');
    const lone = String((await EngagementPartnerModel.findOne({ kind: 'BRAND', user_id: null }).lean())?._id);
    const result = await createEngagementAudience({ name: '  Quiet hosts  ', description: ' call them ', partner_ids: [host, venue, venue, lone, 'bad'] }, staff);
    // The repeated and the malformed id are dropped; the brand with no account is the one left out.
    expect(result).toMatchObject({ name: 'Quiet hosts', added: 2, skipped: 1 });
    const list = await AudienceListModel.findById(result.list_id).lean();
    expect(list).toMatchObject({ mode: 'FIXED', owner: 'Engagement', description: 'call them', filters: [] });
    const members = await AudienceMemberModel.find({ list_id: list?._id }).lean();
    expect(members.map((m) => String(m.entity_id)).sort()).toEqual([world.hostUser, world.venueOwner].sort());
    // A fixed list never takes anyone after.
    await expect(audienceListService.addMembers(result.list_id, [world.brandOwner])).rejects.toThrow('A fixed list never changes');
  });

  it.each([
    [{ name: ' ' }, 'Give the audience a name'],
    [{ name: 'x'.repeat(121) }, 'within 120 characters'],
    [{ description: 'x'.repeat(501) }, 'within 500 characters'],
    [{ partner_ids: [] }, 'Select at least one partner'],
    [{ partner_ids: Array.from({ length: 1001 }, () => new Types.ObjectId().toString()) }, 'at most 1000'],
  ])('refuses %p', async (over, message) => {
    await expect(createEngagementAudience({ name: 'List', partner_ids: [await idOf('HOST')], ...over }, 'staff')).rejects.toThrow(message);
    expect(await AudienceListModel.countDocuments()).toBe(0);
  });

  it('refuses when no selected partner has an account', async () => {
    await EngagementPartnerModel.updateOne({ kind: 'BRAND' }, { $set: { user_id: null } });
    await expect(createEngagementAudience({ name: 'L', partner_ids: [await idOf('BRAND')] }, 'staff')).rejects.toThrow('None of the selected partners');
  });

  it('refuses names a missing name or input from older callers', async () => {
    await expect(createEngagementAudience({ name: undefined as never, description: null, partner_ids: undefined as never }, 'staff')).rejects.toThrow('Give the audience a name');
    await expect(createEngagementAudience({ name: 'L', partner_ids: undefined as never }, 'staff')).rejects.toThrow('Select at least one partner');
  });
});

describe('audienceListService.createFixedFromUsers', () => {
  it('refuses a list with no name, or accounts that are all gone', async () => {
    await expect(audienceListService.createFixedFromUsers({ name: ' ', owner: 'Engagement' }, [world.hostUser])).rejects.toThrow('List name is required');
    await expect(audienceListService.createFixedFromUsers({ name: 'A', owner: 'Engagement' }, ['bad'])).rejects.toThrow('None of those accounts exist any more');
    await expect(audienceListService.createFixedFromUsers({ name: 'A', owner: 'Engagement' }, [new Types.ObjectId().toString()])).rejects.toThrow('None of those accounts');
  });

  it('keeps no description as empty and no owner account as null', async () => {
    const list = await audienceListService.createFixedFromUsers({ name: 'A', owner: 'Engagement' }, [world.hostUser]);
    expect(list).toMatchObject({ description: '', owner_user_id: null, member_count: 1, mode: 'FIXED' });
    expect(typeof list.members_synced_at).toBe('string');
  });
});

describe('partnerEngagementResolvers', () => {
  const desk = makeContext({ roles: ['ENGAGEMENT_MANAGER'] });
  const outsider = makeContext({ roles: ['CRM_MANAGER'] });
  const Q = partnerEngagementResolvers.Query;
  const M = partnerEngagementResolvers.Mutation;

  it('refuses every field to a seat that is not the Engagement desk', async () => {
    const id = await idOf('HOST');
    const calls = [
      () => Q.engagementPartnersTable(null, {}, outsider),
      () => Q.engagementDashboard(null, {}, outsider),
      () => Q.engagementPartner(null, { id }, outsider),
      () => Q.engagementPartnerPods(null, { id }, outsider),
      () => Q.engagementPartnerActivity(null, { id }, outsider),
      () => Q.engagementPartnerIssues(null, { id }, outsider),
      () => Q.engagementPartnerCalls(null, { id }, outsider),
      () => Q.engagementSettings(null, {}, outsider),
      () => M.logEngagementCall(null, { input: { partner_id: id, outcome: 'BUSY' } }, outsider),
      () => M.startEngagementCall(null, { partner_id: id }, outsider),
      () => M.createEngagementAudience(null, { input: { name: 'x', partner_ids: [id] } }, outsider),
      () => M.refreshEngagementPartners(null, {}, outsider),
      () => M.updateEngagementSettings(null, { input: {} }, outsider),
    ];
    for (const call of calls) {
      expect(() => call()).toThrow('Access Denied');
    }
    expect(() => Q.engagementDashboard(null, {}, makeContext(null))).toThrow();
  });

  it('answers the Engagement desk', async () => {
    const id = await idOf('HOST');
    expect((await Q.engagementPartnersTable(null, { inactive_only: false }, desk)).total).toBe(4);
    expect((await Q.engagementDashboard(null, {}, desk)).total.partners).toBe(4);
    expect(await Q.engagementPartner(null, { id }, desk)).toMatchObject({ kind: 'HOST' });
    expect((await Q.engagementPartnerPods(null, { id }, desk)).pods.length).toBeGreaterThan(0);
    expect((await Q.engagementPartnerActivity(null, { id }, desk)).events).toHaveLength(4);
    expect((await Q.engagementPartnerIssues(null, { id }, desk)).tickets).toHaveLength(2);
    expect(await Q.engagementPartnerCalls(null, { id }, desk)).toHaveLength(1);
    expect(await Q.engagementSettings(null, {}, desk)).toMatchObject({ inactive_after_days: 30 });
    expect(await M.logEngagementCall(null, { input: { partner_id: id, outcome: 'BUSY' } }, desk)).toMatchObject({ status: 'BUSY' });
    const start = jest.spyOn(userContactMethods, 'startRecordedCall').mockResolvedValue({ status: 'INITIATED' } as never);
    expect(await M.startEngagementCall(null, { partner_id: id }, desk)).toMatchObject({ status: 'INITIATED' });
    start.mockRestore();
    expect(await M.createEngagementAudience(null, { input: { name: 'L', partner_ids: [id] } }, desk)).toMatchObject({ added: 1 });
    expect(await M.updateEngagementSettings(null, { input: { inactive_after_days: 7 } }, desk)).toMatchObject({ inactive_after_days: 7 });
    expect(await M.updateEngagementSettings(null, { input: undefined as never }, desk)).toMatchObject({ inactive_after_days: 7 });
    expect(await M.refreshEngagementPartners(null, {}, desk)).toBe(4);
  });

  it('a refresh asked for while one runs joins it', async () => {
    const first = refreshOnce();
    const second = refreshOnce();
    expect(second).toBe(first);
    expect(await first).toBe(4);
    // Once it is done, the next one is a new run.
    expect(refreshOnce()).not.toBe(first);
    await new Promise((resolve) => setTimeout(resolve, 50));
  });
});
