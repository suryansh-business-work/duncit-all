import { Types } from 'mongoose';
import { UserModel } from '@modules/access/user/user.model';
import { WaCommunityModel, WaContactModel, WaGroupModel, WaUserLeadModel } from '../../whatsapp.model';
import { compileLeadFilter, leadQueryFilter, selectionFilter, type WaFilterRule } from '../../whatsapp.filters';
import { waLeads } from '../../whatsapp.leads';
import { waLogs } from '../../whatsapp.logs';
import { whatsappData } from '../../whatsapp.data';
import { duncitUserIds } from '../../whatsapp.users';
import { buildLeadsWorkbook, parseLeadsWorkbook } from '../../whatsapp.excel';
import * as XLSX from 'xlsx';

/** Filters, lists, edits and imports at their edges, and rows an older release stored. */
const KEY = { connection_key: 'default' };
const badInput = { extensions: { code: 'BAD_USER_INPUT' } };
let seq = 0;
const nextPhone = () => {
  seq += 1;
  return `9192${String(10_000_000 + seq)}`;
};
const lead = (extra: Record<string, unknown> = {}) => WaUserLeadModel.create({ ...KEY, phone: nextPhone(), ...extra });
const contact = (extra: Record<string, unknown> = {}) => {
  const phone = nextPhone();
  return WaContactModel.create({ ...KEY, contact_jid: `${phone}@c.us`, phone, ...extra });
};
const rule = (extra: Partial<WaFilterRule> & Pick<WaFilterRule, 'field' | 'op'>) => compileLeadFilter({ match: 'ALL', rules: [extra as WaFilterRule] });
const names = async (rules: WaFilterRule[]) =>
  (await whatsappData.listUserLeads({ advanced: { match: 'ALL', rules } })).items.map((row: { name: string }) => row.name).sort();

afterEach(() => jest.restoreAllMocks());

describe('filter rules', () => {
  it('needs the value a rule compares with', () => {
    expect(() => rule({ field: 'city', op: 'eq' })).toThrow('Enter a value for city.');
    expect(() => rule({ field: 'city', op: 'in' })).toThrow('Choose at least one value for city.');
    expect(() => rule({ field: 'imported_at', op: 'gte', value: 'soon' })).toThrow('imported_at needs a date.');
  });

  it('compares dates and numbers from both sides', async () => {
    await lead({ name: 'few', messages_sent: 1, imported_at: new Date('2026-11-01T00:00:00Z') });
    await lead({ name: 'many', messages_sent: 9, imported_at: new Date('2026-11-20T00:00:00Z') });
    expect(await names([{ field: 'messages_sent', op: 'lte', value: '1' }])).toEqual(['few']);
    expect(await names([{ field: 'messages_sent', op: 'ne', value: '1' }])).toEqual(['many']);
    expect(await names([{ field: 'imported_at', op: 'gte', value: '2026-11-10' }])).toEqual(['many']);
    expect(await names([{ field: 'imported_at', op: 'lte', value: '2026-11-10' }])).toEqual(['few']);
  });

  it('reads a manual list by who is in it, and refuses a selection of nothing', async () => {
    const list = await waLeads.saveList(null, { name: 'VIP' }, new Types.ObjectId().toString());
    await lead({ name: 'in', list_ids: [list.id] });
    await lead({ name: 'out' });
    const inside = await whatsappData.listUserLeads({ list_id: list.id });
    expect(inside.items.map((row: { name: string }) => row.name)).toEqual(['in']);
    await expect(selectionFilter({}, leadQueryFilter)).rejects.toMatchObject(badInput);
  });
});

describe('adding contacts', () => {
  it('counts two rows of one number once, and adds nothing when every number is hidden', async () => {
    const first = await contact();
    const twin = await WaContactModel.create({ ...KEY, contact_jid: '55@lid', phone: first.phone });
    const result = await waLeads.addContacts({ selection: { ids: [String(first._id), String(twin._id)] } });
    expect(result).toEqual({ added: 1, already_leads: 0, skipped_hidden: 0, skipped_invalid: 0 });

    const hidden = await WaContactModel.create({ ...KEY, contact_jid: '56@lid', number_hidden: true });
    expect(await waLeads.addContacts({ selection: { ids: [String(hidden._id)] } })).toMatchObject({ added: 0, skipped_hidden: 1 });
    expect(await WaUserLeadModel.countDocuments()).toBe(1);
  });

  it('refuses more contacts than one call may add', async () => {
    const row = await contact();
    jest.spyOn(WaContactModel, 'countDocuments').mockResolvedValueOnce(1_000_000);
    await expect(waLeads.addContacts({ selection: { ids: [String(row._id)] } })).rejects.toMatchObject({ ...badInput, message: expect.stringContaining('Narrow the filter') });
    expect(await WaUserLeadModel.countDocuments()).toBe(0);
  });

  it('adds a contact an older release stored, with the new fields at their defaults', async () => {
    const phone = nextPhone();
    const { insertedId } = await WaContactModel.collection.insertOne({ ...KEY, contact_jid: `${phone}@c.us`, phone, groups: [{ jid: 'g1', name: 'Runners' }] } as never);
    const bare = nextPhone();
    const old = await WaContactModel.collection.insertOne({ ...KEY, contact_jid: `${bare}@c.us`, phone: bare } as never);

    const result = await waLeads.addContacts({ selection: { ids: [String(insertedId), String(old.insertedId)] } });

    expect(result).toMatchObject({ added: 2 });
    expect(await WaUserLeadModel.findOne({ phone }).lean()).toMatchObject({
      name: '',
      push_name: '',
      source_account: '',
      country: 'IN',
      is_group_admin: false,
      group_messages: 0,
      last_message_text: '',
      source_groups: [{ jid: 'g1', name: 'Runners', community_name: '' }],
    });
    expect((await WaUserLeadModel.findOne({ phone: bare }).lean())?.source_groups).toEqual([]);
  });

  it('labels a group with no name by its id in the pickers', async () => {
    await contact({ groups: [{ jid: 'g7@g.us', name: '', community_name: 'Lucknow' }] });
    expect((await waLeads.contactFacets()).groups).toEqual([{ value: 'g7@g.us', label: 'g7@g.us · Lucknow', count: 1 }]);
  });
});

describe('lists', () => {
  it('hands back a saved filter whole, with its groups even when it was saved without any', async () => {
    const rules = [{ field: 'city', op: 'in', values: ['Lucknow'] }];
    const saved = await waLeads.saveList(null, { name: 'Lucknow', kind: 'SMART', filter: { match: 'ALL', rules } }, new Types.ObjectId().toString());
    expect(saved).toMatchObject({ kind: 'SMART', description: '', filter: { match: 'ALL', rules, groups: [] }, updated_at: expect.any(String) });
  });
});

describe('editing and importing', () => {
  it('changes nothing when an edit names nothing, and puts a lead in lists when it names them', async () => {
    const row = await lead({ name: 'Asha' });
    const list = await waLeads.saveList(null, { name: 'VIP' }, new Types.ObjectId().toString());
    expect(await whatsappData.updateLead(String(row._id), {})).toMatchObject({ name: 'Asha', updated_at: row.get('updated_at') });
    const edited = await whatsappData.updateLead(String(row._id), { list_ids: [list.id] });
    expect(edited?.list_ids.map(String)).toEqual([list.id]);
  });

  it('passes on a database failure as it is', async () => {
    const row = await lead();
    jest.spyOn(WaUserLeadModel, 'updateOne').mockImplementationOnce(() => {
      throw new Error('db down');
    });
    await expect(whatsappData.updateLead(String(row._id), { name: 'X' })).rejects.toThrow('db down');
  });

  it('imports a number with no name, and touches nothing when no row has a usable number', async () => {
    expect(await whatsappData.importLeads([{ phone: '919822223333' }])).toEqual({ imported: 1, duplicates: 0, skipped: 0 });
    expect(await WaUserLeadModel.findOne({ phone: '919822223333' }).lean()).toMatchObject({ name: '', country: 'IN' });
    expect(await whatsappData.importLeads([{ phone: '12' }])).toEqual({ imported: 0, duplicates: 0, skipped: 1 });
    expect(await whatsappData.deleteLeads([new Types.ObjectId().toString()])).toBe(0);
    expect(await WaUserLeadModel.countDocuments()).toBe(1);
  });
});

describe('tables', () => {
  it('sorts groups by the column asked for, and by its own order for a column it does not have', async () => {
    await WaGroupModel.create([{ ...KEY, group_jid: 'a', name: 'A', members_count: 5 }, { ...KEY, group_jid: 'b', name: 'B', members_count: 2 }, { ...KEY, group_jid: 'c', name: 'C', members_count: 9 }]);
    const order = async (query: Record<string, unknown>) => (await whatsappData.listGroups(query)).items.map((row: { name: string }) => row.name).join('');
    expect(await order({ sort_by: 'members_count', sort_dir: 'asc' })).toBe('BAC');
    expect(await order({ sort_by: 'members_count', sort_dir: 'desc' })).toBe('CAB');
    expect(await order({ sort_by: 'nothing' })).toBe(await order({}));
  });

  it('closes logs without a note', async () => {
    await waLogs.add({ level: 'ERROR', source: 'session', code: 'X', message: 'm' });
    const [open] = (await waLogs.list({})).items;
    expect(await waLogs.resolve([open.id], null, { id: new Types.ObjectId().toString(), name: 'Agent' })).toBe(1);
    expect((await waLogs.list({})).items[0]).toMatchObject({ resolved_by_name: 'Agent', resolved_note: null, detail: '', action: 'NONE', count: 1 });
  });

  it('lists communities with their own counts', async () => {
    await WaCommunityModel.create({ ...KEY, community_jid: 'c1', name: 'Lucknow', groups_count: 2, members_count: 40 });
    expect((await whatsappData.listCommunities({ search: 'luck' })).items[0]).toMatchObject({ name: 'Lucknow', members_count: 40 });
  });
});

describe('Duncit accounts behind a number', () => {
  it('matches the whole number, never the same digits under another code', async () => {
    const account = (number: string, extension?: string) =>
      UserModel.collection.insertOne({ auth: { email: `${number}${extension}@example.com`, phone: { number, ...(extension ? { extension } : {}) } }, metadata: { deleted_at: null } } as never);
    const { insertedId } = await account('9811117777', '91');
    await account('9811117777', '1');
    await account('9811118888');

    const found = await duncitUserIds(['919811117777', '919811118888']);

    expect([...found]).toEqual([['919811117777', insertedId]]);
  });
});

describe('the export', () => {
  const sheet = (book: string) => XLSX.utils.sheet_to_json<Record<string, unknown>>(XLSX.read(book, { type: 'base64' }).Sheets['User Leads']);

  it('writes every fact of a lead, its groups with their communities, and reads the numbers back', () => {
    const book = buildLeadsWorkbook([
      {
        phone: '919811112222',
        name: 'Asha',
        source_account: '918791234693',
        source_communities: [{ name: 'Lucknow' }, {}],
        source_groups: [{ name: 'Runners', community_name: 'Lucknow' }, { name: 'Foodies' }, {}],
        imported_at: new Date('2026-11-01T00:00:00Z'),
        city: 'Lucknow',
        tags: ['vip'],
        ai_tags: ['running'],
        is_duncit_user: true,
        do_not_campaign: false,
        messages_sent: 2,
        opted_out_at: '2026-11-02T00:00:00.000Z',
      },
      { phone: '13122855528' },
    ]);
    expect(sheet(book)[0]).toMatchObject({
      Phone: '919811112222',
      Communities: 'Lucknow',
      Groups: 'Runners · Lucknow; Foodies',
      'Imported At': '2026-11-01T00:00:00.000Z',
      Tags: 'vip; running',
      'Uses Duncit': 'Yes',
      'Do Not Campaign': 'No',
      'Opted Out At': '2026-11-02T00:00:00.000Z',
      'Messages Sent': 2,
    });
    expect(sheet(book)[1]).toMatchObject({ Phone: '13122855528', 'Uses Duncit': 'No', 'Messages Sent': 0 });
    expect(parseLeadsWorkbook(book)).toEqual([{ phone: '919811112222', name: 'Asha' }, { phone: '13122855528', name: '' }]);
  });
});
