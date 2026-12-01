jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn(async () => '') }));

import mongoose, { Types } from 'mongoose';
import { makeContext } from '@test/harness';
import { CrmDynamicFieldModel } from '@modules/crm/crm/crm.model';
import { UserModel } from '@modules/access/user/user.model';
import { AudienceListModel } from '../../audienceList.model';
import { AudienceMemberModel } from '../../audienceMember.model';
import { audienceListService } from '../../audienceList.service';
import { marketingResolvers } from '../../marketing.resolver';
import { crmAudienceService } from '../../crmAudience/crmAudience.service';
import { define, venue } from '../../crmAudience/__tests__/fixtures';

/**
 * Lists as they are stored: saved before lists had kinds and modes, with people
 * added by hand, and read through the API by every seat that may.
 */

beforeAll(() => Promise.all(Object.values(mongoose.models).map((model) => model.init())), 60_000);

let seq = 0;
const user = (city = 'Pune') => {
  seq += 1;
  return UserModel.create({ auth: { email: `stored${seq}@x.com` }, profile: { first_name: 'Ana', city }, metadata: { status: 'ACTIVE', role_keys: ['USER'] } });
};

/** A list exactly as it lies in the database. */
async function stored(over: Record<string, unknown> = {}): Promise<string> {
  const now = new Date();
  const { insertedId } = await AudienceListModel.collection.insertOne({ name: 'Old list', owner: 'Asha', filters: [], created_at: now, updated_at: now, ...over } as never);
  return String(insertedId);
}

const NOTHING_SAID = { kind: null, mode: null, lead_types: null, crm_match: null, crm_groups: null, manual_user_ids: null, excluded_user_ids: null };

describe('a list from before lists had kinds', () => {
  it('is a live list of accounts, and reads as one everywhere', async () => {
    const ana = await user();
    const id = await stored(NOTHING_SAID);
    expect(await audienceListService.get(id)).toMatchObject({ kind: 'IN_APP', mode: 'LIVE', lead_types: [], crm_match: 'ALL', crm_groups: [], members_synced_at: null, manual_member_count: 0, excluded_member_count: 0, member_count: 1 });
    expect(await audienceListService.kindOf(id)).toBe('IN_APP');
    expect((await audienceListService.memberIds(id)).map(String)).toEqual([String(ana._id)]);
    expect(await audienceListService.matchesUser(id, String(ana._id))).toBe(true);
    expect((await audienceListService.duplicateAsFixed(id, 'Copy')).member_count).toBe(1);
  });
});

describe('a list that only grows', () => {
  it('stores who matches the first time it is read, and holds whoever was added by hand', async () => {
    const [pune, goa, out] = [await user('Pune'), await user('Goa'), await user('Pune')];
    const id = await stored({ kind: 'IN_APP', mode: 'GROWING', filters: [{ field: 'city', op: 'eq', value: 'Pune' }], members_synced_at: null, manual_user_ids: [goa._id], excluded_user_ids: [out._id] });
    const holds = async (one: { _id: Types.ObjectId }) => audienceListService.matchesUser(id, String(one._id));
    expect([await holds(pune), await holds(out)]).toEqual([true, false]);
    expect(await AudienceMemberModel.countDocuments({ list_id: new Types.ObjectId(id) })).toBeGreaterThan(0);
    // Added by hand, so it is held whether or not it was ever stored.
    await AudienceMemberModel.deleteMany({});
    await AudienceListModel.updateOne({ _id: id }, { $set: { members_synced_at: new Date() } });
    expect([await holds(goa), await holds(pune)]).toEqual([true, false]);
    // A fixed list holds nobody by hand.
    await AudienceListModel.collection.updateOne({ _id: new Types.ObjectId(id) }, { $set: { mode: 'FIXED' } });
    expect(await holds(goa)).toBe(false);
  });
});

describe('custom CRM fields', () => {
  it('offer the values they were given, by their label or by themselves', async () => {
    const field = (name: string, over: Record<string, unknown>) =>
      CrmDynamicFieldModel.collection.insertOne({ name, label: name, kind: 'select', is_active: true, sort_order: 1, applies_to_venue: true, ...over } as never);
    await field('tier', { options: [{ value: 'gold', label: 'Gold' }, { value: 'silver', label: '' }, { value: 'bronze', label: 3 }, { value: '' }, { label: 'no value' }, null, 'plain', ''] });
    await field('bare', {});
    const custom = (await crmAudienceService.fields()).filter((one) => one.group === 'CUSTOM');
    expect(custom.map(({ key, options }) => [key, options])).toEqual([
      ['custom:bare', []],
      [
        'custom:tier',
        [
          { value: 'gold', label: 'Gold' },
          { value: 'silver', label: 'silver' },
          { value: 'bronze', label: 'bronze' },
          { value: 'plain', label: 'plain' },
        ],
      ],
    ]);
  });
});

describe('through the API', () => {
  const { Query, Mutation } = marketingResolvers;
  const marketer = makeContext({ roles: ['MARKETING_MANAGER'] });

  it('a list is read, grown by hand, copied and deleted by the seats that run audiences', async () => {
    const [ana, bo] = [await user(), await user('Goa')];
    const list = await Mutation.createAudienceList(null, { input: { name: 'Pune', owner: 'Asha', filters: [{ field: 'city', op: 'eq', value: 'Pune' }] } } as never, marketer);
    const id = list.id;
    expect((await Query.audienceListsTable(null, {}, marketer)).rows.map((row) => row.id)).toEqual([id]);
    expect((await Query.audienceListsTable(null, { kind: 'CRM' }, marketer)).rows).toEqual([]);
    expect(await Query.audienceList(null, { id }, marketer)).toMatchObject({ member_count: 1 });
    expect((await Query.audienceListMembersTable(null, { list_id: id }, marketer)).rows.map((row) => row.id)).toEqual([String(ana._id)]);
    expect((await Query.audienceListCandidatesTable(null, { list_id: id }, marketer)).rows.map((row) => row.id)).toEqual([String(bo._id)]);
    expect((await Query.audienceTable(null, {}, marketer)).total).toBe(2);
    expect(await Query.audienceFilterOptions(null, null, marketer)).toBeTruthy();
    expect(await Query.audienceListOwners(null, null, marketer)).toBeInstanceOf(Array);
    expect((await Query.audienceLists(null, {}, marketer)).map((one) => one.id)).toEqual([id]);
    await Mutation.addAudienceListMembers(null, { id, user_ids: [String(bo._id)] }, marketer);
    expect((await Query.audienceListMembersTable(null, { list_id: id }, marketer)).total).toBe(2);
    await Mutation.removeAudienceListMember(null, { id, user_id: String(bo._id) }, marketer);
    expect((await Query.audienceListMembersTable(null, { list_id: id }, marketer)).total).toBe(1);
    const copy = await Mutation.duplicateAudienceListAsFixed(null, { id, name: 'Copy' }, marketer);
    expect(copy).toMatchObject({ mode: 'FIXED', member_count: 1 });
    expect(await Mutation.deleteAudienceList(null, { id: copy.id }, marketer)).toBe(true);
  });

  it('CRM lists are offered to nobody who may not send to leads', async () => {
    await venue('One');
    const crm = await audienceListService.createCrm({ name: 'Venues', owner: 'Asha', definition: define(['VENUE_LEAD']) });
    expect((await Query.audienceLists(null, { kinds: ['CRM'] }, marketer)).map((one) => one.id)).toEqual([crm.id]);
    expect(await Query.audienceLists(null, { kinds: ['CRM'] }, makeContext({ roles: ['CITY_ADMIN'] }))).toEqual([]);
  });

  it('the dashboard and its inbox are read by an editor too', async () => {
    const editor = makeContext({ roles: ['MARKETING_EDITOR'] });
    const board = await Query.marketingDashboard(null, {}, editor);
    expect(board).toBeTruthy();
    expect(await marketingResolvers.MarketingDashboard.inbox(board, null, editor)).toBeTruthy();
    expect(() => Query.marketingDashboard(null, { days: 7 }, makeContext({ roles: ['USER'] }))).toThrow(/access denied/i);
  });

  it('a campaign of the older API is previewed, listed and read through it', async () => {
    expect(await Query.marketingCampaigns(null, null, marketer)).toEqual([]);
    expect((await Query.marketingCampaignsTable(null, {}, marketer)).total).toBe(0);
    expect(await Query.marketingCampaignVariables(null, null, marketer)).toHaveLength(1);
    expect(await Query.marketingCampaignPreviewCards(null, { type: 'POD' }, marketer)).toEqual([]);
    expect(await Query.renderMarketingCampaign(null, { input: { subject: 'Hi', mjml: '<mjml><mj-body></mj-body></mjml>' } }, marketer)).toMatchObject({ subject: 'Hi' });
    const mjml = '<mjml><mj-body><mj-section><mj-column><mj-text>Hello there</mj-text></mj-column></mj-section></mj-body></mjml>';
    const made = await Mutation.createMarketingCampaign(null, { input: { name: 'October drop', channel: 'EMAIL', audience: 'NEWSLETTER_SUBSCRIBERS', subject: 'Hello there', mjml } }, marketer);
    expect(made.status).toBe('SENDING');
    expect((await Mutation.sendMarketingCampaign(null, { campaign_id: made.campaign_id }, marketer)).status).toBe('SENDING');
    await expect(async () => Mutation.deleteMarketingCampaign(null, { campaign_id: made.campaign_id }, marketer)).rejects.toThrow('sending right now');
    await expect(async () => Query.marketingCampaign(null, { campaign_id: 'x' }, marketer)).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
  });
});
