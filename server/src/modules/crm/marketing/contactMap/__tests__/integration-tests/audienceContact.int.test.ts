jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn(async () => '') }));

import { Types } from 'mongoose';
import type { GraphQLContext } from '@context';
import { logs } from '@observability/log';
import { UserModel } from '@modules/access/user/user.model';
import { AudienceListModel } from '../../../audienceList.model';
import { growAudienceLists } from '../../../audienceList.scheduler';
import { audienceListService } from '../../../audienceList.service';
import { contact, venue as venueLead, waLead } from '../../../crmAudience/__tests__/fixtures';
import { crmAudienceResolvers } from '../../../crmAudience/crmAudience.resolver';
import { marketingResolvers } from '../../../marketing.resolver';
import { AudienceContactModel } from '../../audienceContact.model';
import { audienceContactService } from '../../audienceContact.service';
import { contactMapResolvers } from '../../contactMap.resolver';
import { account, accountList, leadList, marketingLead } from '../fixtures';

/** What a saved list keeps of the mapping, says about it, and to whom. */

const PHONE = '9876543210';
const FULL = `91${PHONE}`;
const NOBODY = new Types.ObjectId().toHexString();

const as = (...roles: string[]): GraphQLContext => ({ user: { id: NOBODY, roles } }) as unknown as GraphQLContext;
const CRM = as('CRM_MANAGER');
const MARKETER = as('MARKETING_MANAGER');
const CITY = as('CITY_ADMIN');
const { Query, Mutation, AudienceList } = contactMapResolvers;

/** A WhatsApp lead whose number an account and a venue lead hold too. */
async function mapped(): Promise<string> {
  await waLead(FULL, { name: 'Asha' });
  await account({ phone: PHONE, email: 'asha@x.com', name: 'Asha Rao' });
  await venueLead('Clay Studio', { contacts: [contact({ mobile_number: PHONE })], instagram_link: 'claystudio' });
  return leadList('WA_USER_LEAD');
}

const longAgo = (id: string) => AudienceListModel.updateOne({ _id: id }, { $set: { contacts_checked_at: new Date(Date.now() - 61 * 60_000) } });

describe('opening a list', () => {
  it('looks everybody up the first time, and says what was found, where, and that it is new', async () => {
    const list = await mapped();
    expect(await AudienceList.contact_map({ id: list })).toEqual({ list_id: list, checked_at: null, people: 0, new_people: 0, found: [], sources: [] });
    expect(await Query.audienceContactMap(null, { list_id: list }, MARKETER)).toEqual({
      list_id: list,
      checked_at: expect.any(String),
      people: 1,
      new_people: 1,
      found: [
        { found: 'EMAIL', count: 1 },
        { found: 'INSTAGRAM', count: 1 },
        { found: 'ACCOUNT', count: 1 },
      ],
      sources: [
        { source: 'USER', count: 2 },
        { source: 'VENUE_LEAD', count: 1 },
      ],
    });
    // The lists page reads the same, and does not look again.
    expect(await AudienceList.contact_map({ id: list })).toMatchObject({ people: 1, new_people: 1 });
  });

  it('looks again only when what it keeps is an hour old', async () => {
    const list = await mapped();
    const first = await audienceContactService.opened(list);
    await marketingLead({ phones: [PHONE], emails: ['second@x.com'] });
    await UserModel.collection.deleteMany({});
    expect(await audienceContactService.opened(list)).toEqual(first);
    await longAgo(list);
    // The account is gone, so its address goes with it and the next best takes its place.
    expect(await audienceContactService.opened(list)).toMatchObject({ found: [{ found: 'EMAIL', count: 1 }, { found: 'INSTAGRAM', count: 1 }] });
    expect(await AudienceContactModel.findOne({ found: 'EMAIL' }).lean()).toMatchObject({ value: 'second@x.com', source: 'MARKETING_LEAD' });
  });

  it('does not make a list look edited', async () => {
    const list = await mapped();
    const before = await AudienceListModel.findById(list).lean();
    await audienceContactService.opened(list);
    await audienceContactService.seen(list);
    expect((await AudienceListModel.findById(list).lean())?.updated_at).toEqual(before?.updated_at);
  });
});

describe('what is new', () => {
  it('is what was found since somebody marked it as read', async () => {
    const list = await mapped();
    await Mutation.refreshAudienceContacts(null, { list_id: list }, MARKETER);
    expect(await Mutation.markAudienceContactsSeen(null, { list_id: list }, MARKETER)).toMatchObject({ people: 1, new_people: 0 });
    // Found again is not found anew.
    expect(await Mutation.refreshAudienceContacts(null, { list_id: list }, MARKETER)).toMatchObject({ people: 1, new_people: 0 });
    await waLead('919000000001', { name: 'Ravi' });
    await account({ phone: '9000000001', email: 'ravi@x.com' });
    expect(await Mutation.refreshAudienceContacts(null, { list_id: list }, MARKETER)).toMatchObject({ people: 2, new_people: 1 });
  });

  it('keeps when it was first found', async () => {
    const list = await mapped();
    await audienceContactService.lookAgain(list);
    const first = await AudienceContactModel.findOne({ found: 'EMAIL' }).lean();
    await audienceContactService.lookAgain(list);
    const second = await AudienceContactModel.findOne({ found: 'EMAIL' }).lean();
    expect(second?.found_at).toEqual(first?.found_at);
    expect(second?.checked_at.getTime()).toBeGreaterThanOrEqual(first?.checked_at.getTime() ?? Infinity);
  });

  it('is gone with whoever left the list, and with the list', async () => {
    const list = await mapped();
    await audienceContactService.lookAgain(list);
    await AudienceListModel.updateOne({ _id: list }, { $set: { lead_types: ['HOST_LEAD'] } });
    expect(await audienceContactService.lookAgain(list)).toMatchObject({ people: 0, found: [] });
    await AudienceListModel.updateOne({ _id: list }, { $set: { lead_types: ['WA_USER_LEAD'] } });
    await audienceContactService.lookAgain(list);
    expect(await AudienceContactModel.countDocuments()).toBe(3);
    await audienceListService.remove(list);
    expect(await AudienceContactModel.countDocuments()).toBe(0);
  });
});

describe('the contacts of a list', () => {
  const rowsFor = async (list: string, ctx: GraphQLContext) => (await Query.audienceContactsTable(null, { list_id: list, query: { sort_by: 'found', sort_dir: 'asc' } }, ctx)).rows;

  it('are shown in full to whoever may read the CRM', async () => {
    const list = await mapped();
    await audienceContactService.lookAgain(list);
    const rows = await rowsFor(list, CRM);
    expect(rows.map(({ found, value, source_name }) => [found, value, source_name])).toEqual([
      ['ACCOUNT', expect.any(String), 'Asha Rao'],
      ['EMAIL', 'asha@x.com', 'Asha Rao'],
      ['INSTAGRAM', 'claystudio', 'Clay Studio'],
    ]);
    expect(rows[1]).toMatchObject({ name: 'Asha', member_type: 'WA_USER_LEAD', via: 'NUMBER', source: 'USER', source_id: expect.any(String), found_at: expect.any(String) });
  });

  it('are masked for a marketer, whose Instagram handles are public anyway', async () => {
    const list = await mapped();
    await audienceContactService.lookAgain(list);
    expect((await rowsFor(list, MARKETER)).map(({ value }) => value).slice(1)).toEqual(['a***@x.com', 'claystudio']);
  });

  it('on a list of accounts hide the number and which lead it was on from a seat with no CRM audience', async () => {
    await account({ email: 'asha@x.com', name: 'Asha' });
    await venueLead('Clay Studio', { contacts: [contact({ email: 'asha@x.com', mobile_number: PHONE })] });
    const list = await accountList();
    await audienceContactService.lookAgain(list);
    expect(await rowsFor(list, CITY)).toEqual([expect.objectContaining({ found: 'NUMBER', value: '******3210', source: 'VENUE_LEAD', source_id: null, source_name: '' })]);
    expect(await rowsFor(list, MARKETER)).toEqual([expect.objectContaining({ value: '******3210', source_id: expect.any(String), source_name: 'Clay Studio' })]);
  });

  it('can be searched by name, not by a contact, and filtered by what and where', async () => {
    const list = await mapped();
    await audienceContactService.lookAgain(list);
    const total = async (query: Record<string, unknown>) => (await audienceContactService.table(list, { full: true, crm: true }, query)).total;
    expect(await total({ search: 'ash' })).toBe(3);
    expect(await total({ search: 'asha@x.com' })).toBe(0);
    expect(await total({ filters: [{ field: 'source', op: 'in', values: ['VENUE_LEAD'] }] })).toBe(1);
    expect(await total({ filters: [{ field: 'found', op: 'in', values: ['EMAIL', 'ACCOUNT'] }] })).toBe(2);
  });

  it('stand beside the members they belong to', async () => {
    const list = await mapped();
    await waLead('919000000001', { name: 'Ravi' });
    await audienceContactService.lookAgain(list);
    const page = await crmAudienceResolvers.Query.crmAudienceMembersTable(null, { list_id: list, query: { sort_by: 'name', sort_dir: 'asc' } }, MARKETER);
    expect(page.total).toBe(2);
    expect(page.rows.map((row) => [row.name, row.found_contacts.map(({ found }) => found)])).toEqual([
      ['Asha', ['ACCOUNT', 'EMAIL', 'INSTAGRAM']],
      ['Ravi', []],
    ]);
  });

  it('stand beside the accounts of a list too, and beside nobody in the open audience', async () => {
    const id = await account({ email: 'asha@x.com', name: 'Asha' });
    await marketingLead({ emails: ['asha@x.com'], phones: [PHONE] });
    const list = await accountList();
    await audienceContactService.lookAgain(list);
    const page = await marketingResolvers.Query.audienceListMembersTable(null, { list_id: list }, CITY);
    expect(page.rows.find((row: { id: string }) => row.id === String(id))?.found_contacts).toEqual([expect.objectContaining({ found: 'NUMBER', value: '******3210', source_name: 'Marketing Mia' })]);
    const open = await marketingResolvers.Query.audienceTable(null, {}, CITY);
    expect(open.rows[0]).not.toHaveProperty('found_contacts');
  });
});

describe('who may ask', () => {
  const calls = (list_id: string, ctx: GraphQLContext) => [
    () => Query.audienceContactMap(null, { list_id }, ctx),
    () => Query.audienceContactsTable(null, { list_id }, ctx),
    () => Mutation.refreshAudienceContacts(null, { list_id }, ctx),
    () => Mutation.markAudienceContactsSeen(null, { list_id }, ctx),
  ];

  it('is refused to a seat with no CRM audience on a list of leads, and to anybody else on any list', async () => {
    const leads = await leadList('WA_USER_LEAD');
    const accounts = await accountList();
    for (const call of [...calls(leads, CITY), ...calls(leads, as('USER')), ...calls(accounts, as('CRM_MANAGER')), ...calls(accounts, as('USER')), ...calls(accounts, {} as GraphQLContext)]) {
      await expect(call()).rejects.toThrow();
    }
    expect(await AudienceContactModel.countDocuments()).toBe(0);
    expect((await AudienceListModel.findById(leads).lean())?.contacts_checked_at).toBeNull();
  });

  it('answers NOT_FOUND for a list that is gone', async () => {
    for (const call of [...calls(NOBODY, MARKETER), ...calls('not-an-id', MARKETER)]) {
      await expect(call()).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
    }
  });
});

describe('the hourly job', () => {
  it('looks up every list, so one nobody opened has what is new to say', async () => {
    const list = await mapped();
    await growAudienceLists();
    expect(await AudienceList.contact_map({ id: list })).toMatchObject({ people: 1, new_people: 1 });
  });

  it('reports a list it could not look up, and looks up the others', async () => {
    const broken = await mapped();
    const fine = await leadList('WA_USER_LEAD');
    await AudienceListModel.collection.updateOne({ _id: new Types.ObjectId(broken) }, { $set: { crm_groups: [{ match: 'ALL', rules: null }] } });
    const reported = jest.spyOn(logs.server, 'error').mockImplementation(() => undefined);
    try {
      expect(await audienceContactService.refreshAll()).toBe(1);
      expect(reported).toHaveBeenCalledWith('audienceContact', 'refresh', { error: expect.anything(), list_id: broken });
      expect(await audienceContactService.summary(fine)).toMatchObject({ people: 1 });
    } finally {
      reported.mockRestore();
    }
  });

  it('has nothing to do with no lists', async () => {
    expect(await audienceContactService.refreshAll()).toBe(0);
  });
});
