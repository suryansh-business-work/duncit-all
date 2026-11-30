jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn(async () => '') }));

import mongoose, { Types } from 'mongoose';
import { makeContext } from '@test/harness';
import { CommunicationLogModel } from '@modules/crm/communicationLog/communicationLog.model';
import { leadMoveResolvers } from '@modules/crm/leadMove/leadMove.resolver';
import { notificationService } from '@modules/engagement/notification/notification.service';
import { offerGroups, resolveTargets } from '@modules/engagement/commissionOffer/commissionOffer.audience';
import { recipientsFor } from '../../../marketing.service';
import { audienceListService, type CrmAudienceListInput } from '../../../audienceList.service';
import { AudienceListModel } from '../../../audienceList.model';
import { AudienceMemberModel } from '../../../audienceMember.model';
import { EmailCampaignRecipientModel } from '../../../emailCampaignRecipient.model';
import { WaCampaignRecipientModel } from '../../../waCampaignRecipient.model';
import type { CrmAudienceRule } from '../../crmAudience.types';
import { contact, creator, define, holds, host, isIn, rewrite, rule, venue, yes } from '../fixtures';

/**
 * A saved list of CRM leads: what is stored, how LIVE, FIXED and GROWING each
 * move, what a moved or deleted lead does to them, and that nothing meant for
 * accounts can be pointed at one.
 */

// This suite reaches notifications, offers and lead moves, so many models build their
// indexes on the first connection; they are built before the clock of any test starts.
beforeAll(() => Promise.all(Object.values(mongoose.models).map((model) => model.init())), 60_000);

const HIGH = isIn('priority', 'High');
const save = (over: Partial<CrmAudienceListInput> = {}) =>
  audienceListService.createCrm({ name: 'High venues', owner: 'Asha', definition: define(['VENUE_LEAD'], [HIGH]), ...over });
const high = (name: string) => venue(name, { priority: 'High', contacts: [contact({ email: `${name.toLowerCase().replaceAll(' ', '-')}@x.com` })] });
const cool = (id: unknown) => rewrite('VENUE_LEAD', id, { priority: 'Low' });

/** The names every read of the list agrees it holds. */
async function names(id: string): Promise<string[]> {
  const page = await audienceListService.crmMembersTable(id, true, { page_size: 100, sort_by: 'name', sort_dir: 'asc' });
  const found = page.rows.map((row) => row.name);
  expect(page.total).toBe(found.length);
  expect((await audienceListService.get(id))?.member_count).toBe(found.length);
  expect((await audienceListService.crmCounts(id)).total).toBe(found.length);
  return found;
}

const longAgo = (id: string) => AudienceListModel.updateOne({ _id: id }, { $set: { members_synced_at: new Date(Date.now() - 11 * 60_000) } });

describe('saving one', () => {
  it('stores the cleaned definition and reports its size', async () => {
    await high('One');
    await venue('Low');
    const by = new Types.ObjectId();
    const owner = new Types.ObjectId();
    const list = await audienceListService.createCrm(
      {
        name: '  High venues ',
        description: ' The good ones ',
        owner: ' Asha ',
        owner_user_id: String(owner),
        definition: { lead_types: ['HOST_LEAD', 'VENUE_LEAD'], match: 'ANY', groups: [{ match: 'ANY', rules: [HIGH, rule('area', 'contains', { value: ' Baner ' })] }, { rules: [] }] },
      },
      String(by)
    );

    expect(list).toMatchObject({
      name: 'High venues',
      description: 'The good ones',
      owner: 'Asha',
      owner_user_id: String(owner),
      kind: 'CRM',
      mode: 'LIVE',
      lead_types: ['VENUE_LEAD', 'HOST_LEAD'],
      crm_match: 'ANY',
      members_synced_at: null,
      member_count: 1,
      filters: [],
    });
    expect(list.crm_groups.map((group: { match: string; rules: CrmAudienceRule[] }) => ({ match: group.match, rules: group.rules.map((one) => ({ ...one, values: [...(one.values ?? [])] })) }))).toEqual([
      {
        match: 'ANY',
        rules: [
          { field: 'priority', op: 'in', value: null, values: ['High'] },
          { field: 'area', op: 'contains', value: 'Baner', values: [] },
        ],
      },
    ]);
    expect(String((await AudienceListModel.findById(list.id))?.created_by)).toBe(String(by));
    expect(await audienceListService.kindOf(list.id)).toBe('CRM');
  });

  it.each<[Partial<CrmAudienceListInput>, string]>([
    [{ name: '  ' }, 'List name is required'],
    [{ owner: ' ' }, 'List owner is required'],
    [{ mode: 'SOMETIMES' }, 'Pick how the list updates'],
    [{ definition: { lead_types: [] } }, 'Pick at least one lead type'],
    [{ definition: define(['VENUE_LEAD'], [rule('nope', 'in', { values: ['x'] })]) }, 'Group 1, filter 1: that filter no longer exists'],
    [{ definition: define(['VENUE_LEAD'], [rule('priority', 'in')]) }, 'Group 1, filter 1: pick at least one value'],
  ])('%p is refused and nothing is saved', async (over, message) => {
    await expect(save(over)).rejects.toMatchObject({ message, extensions: { code: 'BAD_USER_INPUT' } });
    expect(await AudienceListModel.countDocuments()).toBe(0);
    expect(await AudienceMemberModel.countDocuments()).toBe(0);
  });

  it('is listed among lists of its own kind, and nowhere a list of accounts is asked for', async () => {
    const crm = await save();
    const accounts = await audienceListService.create({ name: 'Members', owner: 'Asha' });
    expect((await audienceListService.table(null, 'CRM')).rows.map((row) => row.id)).toEqual([crm.id]);
    expect((await audienceListService.table(null)).rows.map((row) => row.id)).toEqual([accounts.id]);
    expect((await audienceListService.list()).map((list) => list.id)).toEqual([accounts.id]);
    expect((await audienceListService.list(['CRM'])).map((list) => list.id)).toEqual([crm.id]);
    expect((await audienceListService.list(['IN_APP', 'CRM'])).map((list) => list.id)).toEqual([accounts.id, crm.id]);
    // Asking for no kind is asking for nothing, never for the other one.
    expect(await audienceListService.list([])).toEqual([]);
  });

  it('can be found in the table by the lead types it draws from', async () => {
    await save();
    await save({ name: 'Hosts', definition: define(['HOST_LEAD', 'CREATOR_LEAD']) });
    const found = await audienceListService.table({ filters: [{ field: 'lead_types', op: 'in', values: ['CREATOR_LEAD'] }] }, 'CRM');
    expect(found.rows.map((row) => row.name)).toEqual(['Hosts']);
  });
});

describe('a LIVE list', () => {
  it('follows its filters as leads change, arrive and go', async () => {
    const leaves = await high('Leaves');
    const deleted = await high('Deleted');
    await high('Stays');
    const list = await save();
    expect(await names(list.id)).toEqual(['Deleted', 'Leaves', 'Stays']);

    await high('Joins');
    await cool(leaves._id);
    await deleted.deleteOne();
    expect(await names(list.id)).toEqual(['Joins', 'Stays']);
    expect(await AudienceMemberModel.countDocuments()).toBe(0);
  });

  it('joins its groups as it was told to, over every lead type at once', async () => {
    await venue('Big Pune', { capacity_min: 100 });
    await venue('Small Pune', { capacity_min: 5 });
    await venue('Big Goa', { city: 'Goa', capacity_min: 100 });
    await host('Host Pune');
    await host('Host Goa', { city: 'Goa' });
    const groups = [{ rules: [rule('capacity_min', 'gte', { value: '50' })] }, { rules: [isIn('city', 'Pune')] }];
    const both = await save({ definition: { lead_types: ['VENUE_LEAD', 'HOST_LEAD'], match: 'ALL', groups } });
    const either = await save({ definition: { lead_types: ['VENUE_LEAD', 'HOST_LEAD'], match: 'ANY', groups } });
    expect(await names(both.id)).toEqual(['Big Pune', 'Host Pune']);
    expect(await names(either.id)).toEqual(['Big Goa', 'Big Pune', 'Host Pune', 'Small Pune']);
  });

  it('a custom field removed since it was saved empties it rather than widening it', async () => {
    await high('One');
    const list = await save();
    await AudienceListModel.updateOne({ _id: list.id }, { $push: { 'crm_groups.0.rules': { field: 'custom:gone', op: 'set' } } });
    expect(await names(list.id)).toEqual([]);
  });
});

describe('a FIXED list', () => {
  it('holds the leads that matched when it was saved, as they are now', async () => {
    const changed = await high('Changed');
    const deleted = await high('Deleted');
    const list = await save({ mode: 'FIXED' });
    expect(list).toMatchObject({ mode: 'FIXED', member_count: 2 });
    expect(list.members_synced_at).not.toBeNull();

    await high('Late');
    await rewrite('VENUE_LEAD', changed._id, { priority: 'Low', venue_name: 'Renamed' });
    await deleted.deleteOne();
    await audienceListService.growAll();
    // A lead that no longer exists is not one, and a send cannot reach it.
    expect(await names(list.id)).toEqual(['Renamed']);
    expect((await audienceListService.emailLeads(list.id)).map((lead) => lead.email)).toEqual(['changed@x.com']);
  });

  it('keeps holding a lead that moved to another type, under its new one', async () => {
    const moved = await high('Moved');
    await high('Stays');
    const list = await save({ mode: 'FIXED' });
    const manager = makeContext({ roles: ['CRM_MANAGER'] });
    const result = await leadMoveResolvers.Mutation.moveCrmLeads(null, { input: { from: 'VENUE_LEAD', to: 'HOST_LEAD', lead_ids: [String(moved._id)] } }, manager);
    expect(result).toMatchObject({ moved: 1 });

    expect(await names(list.id)).toEqual(['Moved', 'Stays']);
    const counts = await audienceListService.crmCounts(list.id);
    expect(counts.by_type).toEqual([
      { lead_type: 'VENUE_LEAD', count: 1 },
      { lead_type: 'HOST_LEAD', count: 1 },
    ]);
    expect((await audienceListService.emailLeads(list.id)).map((lead) => [lead.lead_type, lead.email]).sort()).toEqual([
      ['HOST_LEAD', 'moved@x.com'],
      ['VENUE_LEAD', 'stays@x.com'],
    ]);
  });
});

describe('a GROWING list', () => {
  it('gains new matches and keeps everybody who ever matched', async () => {
    const first = await high('First');
    const list = await save({ mode: 'GROWING' });
    await cool(first._id);
    await high('Late');
    expect(await names(list.id)).toEqual(['First']);

    await longAgo(list.id);
    expect(await names(list.id)).toEqual(['First', 'Late']);
  });

  it('looks again before every send, and on the hourly job', async () => {
    const list = await save({ mode: 'GROWING' });
    await high('Mail');
    expect((await audienceListService.emailLeads(list.id)).map((lead) => lead.email)).toEqual(['mail@x.com']);

    const brief = await venue('Brief', { priority: 'High', contacts: [contact({ mobile_number: '9876500001' })] });
    await audienceListService.growAll();
    await cool(brief._id);
    expect((await audienceListService.numberLeads(list.id)).map((lead) => lead.number)).toEqual(['9876500001']);
    expect(await names(list.id)).toEqual(['Brief', 'Mail']);
  });

  it('a moved lead stays in it, and is not held twice when both types are drawn from', async () => {
    const moved = await high('Moved');
    const list = await save({ mode: 'GROWING', definition: define(['VENUE_LEAD', 'HOST_LEAD'], [HIGH]) });
    await leadMoveResolvers.Mutation.moveCrmLeads(null, { input: { from: 'VENUE_LEAD', to: 'HOST_LEAD', lead_ids: [String(moved._id)] } }, makeContext({ roles: ['CRM_MANAGER'] }));
    await audienceListService.growAll();
    expect(await names(list.id)).toEqual(['Moved']);
    expect(await AudienceMemberModel.countDocuments({ list_id: list.id })).toBe(1);
  });
});

describe('duplicateAsFixed', () => {
  it('keeps the leads of every type the list holds now, and its filters as the record', async () => {
    const venueLead = await high('Venue');
    await creator('Creator', { priority: 'High' });
    const list = await save({ definition: define(['VENUE_LEAD', 'CREATOR_LEAD'], [HIGH]) });
    const copy = await audienceListService.duplicateAsFixed(list.id, 'Frozen');
    expect(copy).toMatchObject({ kind: 'CRM', mode: 'FIXED', lead_types: ['VENUE_LEAD', 'CREATOR_LEAD'], member_count: 2 });
    expect(copy.crm_groups[0].rules[0]).toMatchObject({ field: 'priority', op: 'in' });

    await high('Late');
    await cool(venueLead._id);
    expect(await names(copy.id)).toEqual(['Creator', 'Venue']);
    expect(await names(list.id)).toEqual(['Creator', 'Late']);
  });

  it('of a FIXED list takes a lead that moved type along', async () => {
    const moved = await high('Moved');
    const list = await save({ mode: 'FIXED' });
    await leadMoveResolvers.Mutation.moveCrmLeads(null, { input: { from: 'VENUE_LEAD', to: 'HOST_LEAD', lead_ids: [String(moved._id)] } }, makeContext({ roles: ['CRM_MANAGER'] }));
    const copy = await audienceListService.duplicateAsFixed(list.id, 'Frozen');
    expect(await names(copy.id)).toEqual(['Moved']);
  });
});

describe('deleting one', () => {
  it('forgets the leads it stored and leaves the leads alone', async () => {
    await high('One');
    const list = await save({ mode: 'FIXED' });
    expect(await AudienceMemberModel.countDocuments()).toBe(1);
    await audienceListService.remove(list.id);
    expect(await AudienceMemberModel.countDocuments()).toBe(0);
    await expect(audienceListService.crmCounts(list.id)).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
    const again = await save();
    expect(await names(again.id)).toEqual(['One']);
  });
});

describe('everything that needs an account', () => {
  const refused = { message: 'This list holds CRM leads, who have no Duncit account', extensions: { code: 'BAD_USER_INPUT' } };

  it('refuses it: members, hand-picking, notifications, commission offers and a member campaign', async () => {
    await high('One');
    const list = await save();
    const someone = String(new Types.ObjectId());
    await expect(audienceListService.memberIds(list.id)).rejects.toMatchObject(refused);
    await expect(audienceListService.membersTable(list.id, null)).rejects.toMatchObject(refused);
    await expect(audienceListService.candidatesTable(list.id, null)).rejects.toMatchObject(refused);
    await expect(audienceListService.addMembers(list.id, [someone])).rejects.toMatchObject(refused);
    await expect(audienceListService.removeMember(list.id, someone)).rejects.toMatchObject(refused);
    await expect(notificationService.resolveTargetUsers({ scope: 'AUDIENCE_LIST', audience_list_id: list.id })).rejects.toMatchObject(refused);
    await expect(resolveTargets({ audience_list_ids: [list.id] } as never)).rejects.toMatchObject(refused);
    await expect(recipientsFor('AUDIENCE_LIST', list.id)).rejects.toMatchObject(refused);
  });

  it('holds no account, so a popup aimed at one shows to nobody', async () => {
    const list = await save({ definition: define(['VENUE_LEAD']) });
    expect(await audienceListService.matchesUser(list.id, String(new Types.ObjectId()))).toBe(false);
  });

  it('is not among the lists a commission offer can pick', async () => {
    await save();
    const members = await audienceListService.create({ name: 'Members', owner: 'Asha' });
    const { audience_lists } = await offerGroups();
    expect(audience_lists.map((list) => list.id)).toEqual([members.id]);
  });
});

describe('a lead’s campaign history', () => {
  it('follows it when it moves to another type', async () => {
    const lead = await high('One');
    const sent = { lead_type: 'VENUE_LEAD', lead_id: lead._id, status: 'SENT' };
    await EmailCampaignRecipientModel.create({ ...sent, campaign_id: 'c1', key: 'k1', email: 'one@x.com', clicked_at: new Date() });
    await WaCampaignRecipientModel.create({ ...sent, campaign_id: 'w1', destination: '919876500001' });
    await leadMoveResolvers.Mutation.moveCrmLeads(null, { input: { from: 'VENUE_LEAD', to: 'HOST_LEAD', lead_ids: [String(lead._id)] } }, makeContext({ roles: ['CRM_MANAGER'] }));

    const hosts = (...rules: CrmAudienceRule[]) => holds(define(['HOST_LEAD'], rules));
    expect(await hosts(rule('campaign_email', 'ever'), yes('campaign_clicked'))).toEqual(['One']);
    expect(await hosts(rule('campaign_whatsapp', 'ever'))).toEqual(['One']);
    expect(await hosts(rule('campaign_email', 'never'))).toEqual([]);
  });

  it('a campaign email shows on the lead it went to, and is its last email', async () => {
    const lead = await high('One');
    await CommunicationLogModel.create({ type: 'EMAIL', entity_type: 'VENUE_LEAD', entity_id: lead._id, status: 'SENT', metadata: { campaign_id: 'c1' } });
    const list = await save({ definition: define(['VENUE_LEAD'], [rule('last_email', 'last_days', { value: '1' }), yes('has_email')]) });
    expect(await names(list.id)).toEqual(['One']);
  });
});
