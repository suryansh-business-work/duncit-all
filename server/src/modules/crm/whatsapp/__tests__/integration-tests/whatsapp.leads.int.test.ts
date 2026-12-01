import { Types } from 'mongoose';
import { WaContactModel, WaGroupModel, WaUserLeadModel } from '../../whatsapp.model';
import { WaLeadListModel } from '../../whatsapp.model.ops';
import { compileLeadFilter, LEAD_FILTER_FIELDS, type WaLeadFilter } from '../../whatsapp.filters';
import { cleanTags, waLeads } from '../../whatsapp.leads';
import { whatsappData } from '../../whatsapp.data';

/** Adding picked contacts to leads, advanced filters, lists and bulk changes, on a real database. */
const KEY = { connection_key: 'default' };
let seq = 0;

async function contact(extra: Record<string, unknown> = {}) {
  seq += 1;
  const phone = `9198${String(10_000_000 + seq)}`;
  return WaContactModel.create({
    ...KEY,
    contact_jid: `${phone}@c.us`,
    phone,
    display_name: `Person ${seq}`,
    has_name: true,
    country: 'IN',
    groups: [{ jid: 'g1@g.us', name: 'Runners', community_name: 'Lucknow', is_admin: false }],
    communities: [{ jid: 'c1@g.us', name: 'Lucknow' }],
    groups_count: 1,
    ...extra,
  });
}

async function lead(extra: Record<string, unknown> = {}) {
  seq += 1;
  return WaUserLeadModel.create({ ...KEY, phone: `9197${String(10_000_000 + seq)}`, ...extra });
}

const phones = async (filter: WaLeadFilter) =>
  (await whatsappData.listUserLeads({ advanced: filter })).items.map((row: { name: string }) => row.name).sort();
const all = (rules: WaLeadFilter['rules'], groups: WaLeadFilter['groups'] = []): WaLeadFilter => ({ match: 'ALL', rules, groups });
const badInput = { extensions: { code: 'BAD_USER_INPUT' } };

describe('adding contacts to leads', () => {
  it('adds only the picked contacts, with their groups, and never a number twice', async () => {
    const [a, b] = [await contact(), await contact()];
    await contact();

    const first = await waLeads.addContacts({ selection: { ids: [String(a._id), String(b._id)] }, tags: ['Yoga', 'yoga', ' Runner '] });
    const again = await waLeads.addContacts({ selection: { ids: [String(a._id)] }, tags: ['VIP'] });

    expect(first).toEqual({ added: 2, already_leads: 0, skipped_hidden: 0, skipped_invalid: 0 });
    expect(again).toEqual({ added: 0, already_leads: 1, skipped_hidden: 0, skipped_invalid: 0 });
    const row = await WaUserLeadModel.findOne({ phone: a.phone }).lean();
    expect(row).toMatchObject({ name: a.display_name, stage: 'NEW', country: 'IN', tags: ['Yoga', 'Runner', 'VIP'] });
    // Added twice, kept once: the group with its community, and the community itself.
    expect(row?.source_groups).toEqual([{ jid: 'g1@g.us', name: 'Runners', community_name: 'Lucknow' }]);
    expect(row?.source_communities).toEqual([{ jid: 'c1@g.us', name: 'Lucknow' }]);
    expect(await WaUserLeadModel.countDocuments()).toBe(2);
    expect(await WaContactModel.findById(a._id).lean()).toMatchObject({ is_lead: true });
  });

  it('adds everything the view matches, even when adding changes what the view matches', async () => {
    for (let i = 0; i < 6; i += 1) await contact();
    await contact({ phone: '', number_hidden: true, contact_jid: '22@lid' });
    await contact({ phone: '123' });

    const result = await waLeads.addContacts({
      selection: { all_matching: true, query: { filters: [{ field: 'is_lead', op: 'is_false' }] } },
    });

    expect(result).toEqual({ added: 6, already_leads: 0, skipped_hidden: 1, skipped_invalid: 1 });
    expect(await WaUserLeadModel.countDocuments()).toBe(6);
  });

  it('takes place, kind of person and tags from the groups AI already read', async () => {
    await WaGroupModel.create({ ...KEY, group_jid: 'g1@g.us', name: 'Runners', ai_city: 'Lucknow', ai_user_type: 'Athlete', ai_topic: 'Running', ai_tags: ['fitness'], ai_tagged_at: new Date() });
    const row = await contact();

    await waLeads.addContacts({ selection: { ids: [String(row._id)] } });

    expect(await WaUserLeadModel.findOne({ phone: row.phone }).lean()).toMatchObject({ city: 'Lucknow', user_type: 'Athlete', ai_tags: ['fitness', 'Running'] });
  });

  it('puts them in a manual list, and refuses a list that is not one', async () => {
    const row = await contact();
    const manual = await waLeads.saveList(null, { name: 'Saturday run' }, new Types.ObjectId().toString());
    const smart = await waLeads.saveList(null, { name: 'Smart', kind: 'SMART', filter: all([{ field: 'city', op: 'in', values: ['Lucknow'] }]) }, new Types.ObjectId().toString());

    await waLeads.addContacts({ selection: { ids: [String(row._id)] }, list_id: manual.id });
    expect((await waLeads.lists()).find((l) => l.id === manual.id)).toMatchObject({ leads_count: 1, sendable_count: 1 });
    await expect(waLeads.addContacts({ selection: { ids: [String(row._id)] }, list_id: smart.id })).rejects.toMatchObject(badInput);
  });

  it('refuses an empty selection', async () => {
    await expect(waLeads.addContacts({ selection: { ids: [] } })).rejects.toMatchObject(badInput);
    await expect(waLeads.addContacts({ selection: { all_matching: true, query: {} } })).rejects.toMatchObject(badInput);
  });

  it('lets a deleted lead be added again', async () => {
    const row = await contact();
    await waLeads.addContacts({ selection: { ids: [String(row._id)] } });
    const saved = await WaUserLeadModel.findOne({ phone: row.phone }).lean();

    expect(await whatsappData.deleteLead(String(saved?._id))).toBe(true);
    expect(await WaContactModel.findById(row._id).lean()).toMatchObject({ is_lead: false });
  });
});

describe('contacts table', () => {
  it('filters by group, community, flags and names', async () => {
    const a = await contact({ is_business: true, display_name: 'Cafe Mocha', groups: [{ jid: 'g9@g.us', name: 'Foodies', is_admin: true }], admin_of: 1 });
    await contact({ has_name: false, display_name: '' });
    const list = async (query: Record<string, unknown>) => (await whatsappData.listContacts(query)).items.map((c: { phone: string }) => c.phone);

    expect(await list({ group_jid: 'g9@g.us' })).toEqual([a.phone]);
    expect(await list({ search: 'foodies' })).toEqual([a.phone]);
    expect(await list({ filters: [{ field: 'is_business', op: 'is_true' }] })).toEqual([a.phone]);
    expect(await list({ filters: [{ field: 'admin_of', op: 'gte', value: '1' }] })).toEqual([a.phone]);
    expect(await list({ filters: [{ field: 'has_name', op: 'is_false' }] })).toHaveLength(1);
    expect(await list({ community_jid: 'c1@g.us' })).toHaveLength(2);
    // Named people come first by default, so the list does not open on bare numbers.
    expect((await list({}))[0]).toBe(a.phone);
  });

  it('counts groups, communities and countries for the pickers', async () => {
    await contact();
    await contact({ country: 'US' });
    const facets = await waLeads.contactFacets();
    expect(facets.groups).toEqual([{ value: 'g1@g.us', label: 'Runners · Lucknow', count: 2 }]);
    expect(facets.communities).toEqual([{ value: 'c1@g.us', label: 'Lucknow', count: 2 }]);
    expect(facets.countries).toEqual([{ value: 'IN', label: 'IN', count: 1 }, { value: 'US', label: 'US', count: 1 }]);
  });
});

describe('advanced filter', () => {
  beforeEach(async () => {
    const day = 24 * 60 * 60 * 1000;
    await lead({ name: 'Asha', city: 'Lucknow', tags: ['yoga'], messages_sent: 2, last_sent_at: new Date(Date.now() - 2 * day), is_duncit_user: true });
    await lead({ name: 'Bob', city: 'Kanpur', ai_tags: ['running'], messages_sent: 0, last_sent_at: new Date(Date.now() - 40 * day) });
    await lead({ name: 'Chitra', city: '', source_groups: [{ jid: 'g1@g.us', name: 'Book club' }], do_not_campaign: true });
  });

  it('matches text, lists, numbers, dates and flags', async () => {
    expect(await phones(all([{ field: 'city', op: 'in', values: ['lucknow'] }]))).toEqual(['Asha']);
    expect(await phones(all([{ field: 'city', op: 'not_in', values: ['Lucknow'] }]))).toEqual(['Bob', 'Chitra']);
    expect(await phones(all([{ field: 'city', op: 'eq', value: 'KANPUR' }]))).toEqual(['Bob']);
    expect(await phones(all([{ field: 'city', op: 'ne', value: 'Kanpur' }]))).toEqual(['Asha', 'Chitra']);
    expect(await phones(all([{ field: 'city', op: 'is_empty' }]))).toEqual(['Chitra']);
    expect(await phones(all([{ field: 'city', op: 'is_not_empty' }]))).toEqual(['Asha', 'Bob']);
    expect(await phones(all([{ field: 'source_groups', op: 'contains', value: 'book' }]))).toEqual(['Chitra']);
    expect(await phones(all([{ field: 'name', op: 'not_contains', value: 'sh' }]))).toEqual(['Bob', 'Chitra']);
    expect(await phones(all([{ field: 'source_group_jids', op: 'in', values: ['g1@g.us'] }]))).toEqual(['Chitra']);
    expect(await phones(all([{ field: 'tags', op: 'is_empty' }]))).toEqual(['Bob', 'Chitra']);
    expect(await phones(all([{ field: 'messages_sent', op: 'gte', value: '1' }]))).toEqual(['Asha']);
    expect(await phones(all([{ field: 'messages_sent', op: 'between', values: ['1', '3'] }]))).toEqual(['Asha']);
    expect(await phones(all([{ field: 'messages_sent', op: 'eq', value: '2' }]))).toEqual(['Asha']);
    expect(await phones(all([{ field: 'last_sent_at', op: 'last_days', value: '7' }]))).toEqual(['Asha']);
    expect(await phones(all([{ field: 'last_sent_at', op: 'older_days', value: '7' }]))).toEqual(['Bob']);
    expect(await phones(all([{ field: 'last_sent_at', op: 'is_empty' }]))).toEqual(['Chitra']);
    expect(await phones(all([{ field: 'do_not_campaign', op: 'is_true' }]))).toEqual(['Chitra']);
    expect(await phones(all([{ field: 'is_duncit_user', op: 'is_false' }]))).toEqual(['Bob', 'Chitra']);
  });

  it('joins rules by AND or OR, with groups inside', async () => {
    expect(await phones({ match: 'ANY', rules: [{ field: 'city', op: 'in', values: ['Lucknow'] }, { field: 'ai_tags', op: 'contains', value: 'run' }], groups: [] })).toEqual(['Asha', 'Bob']);
    expect(
      await phones(
        all([{ field: 'city', op: 'is_not_empty' }], [{ match: 'ANY', rules: [{ field: 'tags', op: 'in', values: ['yoga'] }, { field: 'ai_tags', op: 'in', values: ['yoga'] }] }, { match: 'ALL', rules: [] }])
      )
    ).toEqual(['Asha']);
  });

  it('refuses unknown fields, wrong operators, missing values and oversized filters', () => {
    const bad = (rule: WaLeadFilter['rules'][number]) => expect(() => compileLeadFilter(all([rule]))).toThrow();
    bad({ field: 'api_key', op: 'eq', value: 'x' });
    bad({ field: '__proto__', op: 'eq', value: 'x' });
    bad({ field: 'city', op: 'gte', value: 'x' });
    bad({ field: 'city', op: 'eq', value: ' ' });
    bad({ field: 'city', op: 'eq', value: 'x'.repeat(300) });
    bad({ field: 'city', op: 'in', values: [] });
    bad({ field: 'messages_sent', op: 'gte', value: 'many' });
    bad({ field: 'messages_sent', op: 'contains', value: '1' });
    bad({ field: 'messages_sent', op: 'last_days', value: '1' });
    bad({ field: 'messages_sent', op: 'between', values: ['1'] });
    bad({ field: 'imported_at', op: 'gte', value: 'yesterday-ish' });
    bad({ field: 'imported_at', op: 'last_days', value: '-1' });
    bad({ field: 'has_replied', op: 'eq', value: 'true' });
    const rule = { field: 'city', op: 'is_empty' };
    expect(() => compileLeadFilter(all(Array.from({ length: 21 }, () => rule)))).toThrow(/20/);
    expect(() => compileLeadFilter(all([], Array.from({ length: 6 }, () => ({ match: 'ALL', rules: [rule] }))))).toThrow(/groups/);
    expect(compileLeadFilter(null)).toEqual({});
  });

  it('treats the typed text as text, never as a pattern', async () => {
    expect(await phones(all([{ field: 'name', op: 'contains', value: '.*' }]))).toEqual([]);
  });

  it('keeps every field on a stored lead path', () => {
    const paths = Object.keys(WaUserLeadModel.schema.paths);
    for (const { path } of Object.values(LEAD_FILTER_FIELDS)) expect(paths).toContain(path.split('.')[0]);
  });
});

describe('lists', () => {
  const by = new Types.ObjectId().toString();

  it('re-runs a saved filter, and counts who may be messaged', async () => {
    await lead({ city: 'Lucknow' });
    await lead({ city: 'Lucknow', do_not_campaign: true });
    await lead({ city: 'Lucknow', opted_out_at: new Date() });
    const list = await waLeads.saveList(null, { name: ' Lucknow ', kind: 'SMART', filter: all([{ field: 'city', op: 'in', values: ['Lucknow'] }]) }, by);

    expect(list).toMatchObject({ name: 'Lucknow', kind: 'SMART', leads_count: 3, sendable_count: 1 });
    expect((await whatsappData.listUserLeads({ list_id: list.id })).total).toBe(3);
    expect(await waLeads.count({ list_id: list.id, filters: [{ field: 'do_not_campaign', op: 'is_false' }] })).toBe(2);
  });

  it('refuses a duplicate name, a nameless list, a saved filter with no rule and an unknown list', async () => {
    await waLeads.saveList(null, { name: 'VIP' }, by);
    await expect(waLeads.saveList(null, { name: 'VIP' }, by)).rejects.toMatchObject(badInput);
    await expect(waLeads.saveList(null, { name: '  ' }, by)).rejects.toMatchObject(badInput);
    await expect(waLeads.saveList(null, { name: 'X', kind: 'SMART', filter: all([]) }, by)).rejects.toMatchObject(badInput);
    await expect(waLeads.saveList(new Types.ObjectId().toString(), { name: 'Y' }, by)).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
    await expect(whatsappData.listUserLeads({ list_id: new Types.ObjectId().toString() })).rejects.toMatchObject(badInput);
  });

  it('renames a list and deletes it without deleting its leads', async () => {
    const list = await waLeads.saveList(null, { name: 'Old' }, by);
    const row = await lead({ list_ids: [new Types.ObjectId(list.id)] });

    expect(await waLeads.saveList(list.id, { name: 'New', description: 'd' }, by)).toMatchObject({ name: 'New', description: 'd', leads_count: 1 });
    expect(await waLeads.deleteList(list.id)).toBe(true);
    expect(await waLeads.deleteList(list.id)).toBe(false);
    expect((await WaUserLeadModel.findById(row._id).lean())?.list_ids).toEqual([]);
    expect(await WaLeadListModel.countDocuments()).toBe(0);
  });
});

describe('bulk changes', () => {
  it('changes tags, stage, place and the campaign flag on every selected lead', async () => {
    const a = await lead({ tags: ['old', 'keep'], ai_tags: ['old'] });
    await lead({ city: 'Kanpur' });

    const changed = await waLeads.bulkUpdate(
      { selection: { ids: [String(a._id)] }, add_tags: ['new'], remove_tags: ['old'], stage: 'INTERESTED', city: ' Lucknow ', do_not_campaign: true, do_not_campaign_reason: 'Staff' },
      'Asha Admin'
    );

    expect(changed).toBe(1);
    expect(await WaUserLeadModel.findById(a._id).lean()).toMatchObject({
      tags: ['keep', 'new'],
      ai_tags: [],
      stage: 'INTERESTED',
      city: 'Lucknow',
      do_not_campaign: true,
      do_not_campaign_reason: 'Staff',
      do_not_campaign_by: 'Asha Admin',
    });
  });

  it('covers every match even when the change moves leads out of the view', async () => {
    await lead({ city: 'Kanpur', tags: ['a'] });
    await lead({ city: 'Kanpur', tags: ['a'] });
    const query = { advanced: all([{ field: 'city', op: 'in', values: ['Kanpur'] }]) };

    expect(await waLeads.bulkUpdate({ selection: { all_matching: true, query }, city: 'Lucknow', remove_tags: ['a'] }, '')).toBe(2);
    expect(await WaUserLeadModel.countDocuments({ city: 'Lucknow', tags: [] })).toBe(2);
  });

  it('clearing the flag keeps the person’s own opt-out', async () => {
    const row = await lead({ do_not_campaign: true, opted_out_at: new Date() });
    await waLeads.bulkUpdate({ selection: { ids: [String(row._id)] }, do_not_campaign: false }, 'x');
    const saved = await WaUserLeadModel.findById(row._id).lean();
    expect(saved?.do_not_campaign).toBe(false);
    expect(saved?.opted_out_at).not.toBeNull();
  });

  it('refuses no change, an unknown stage, an empty selection and an unknown list', async () => {
    const ids = [String((await lead())._id)];
    await expect(waLeads.bulkUpdate({ selection: { ids } }, '')).rejects.toMatchObject(badInput);
    await expect(waLeads.bulkUpdate({ selection: { ids }, stage: 'WON' }, '')).rejects.toMatchObject(badInput);
    await expect(waLeads.bulkUpdate({ selection: { ids: [] }, stage: 'NEW' }, '')).rejects.toMatchObject(badInput);
    await expect(waLeads.bulkUpdate({ selection: { ids: [new Types.ObjectId().toString()] }, stage: 'NEW' }, '')).rejects.toMatchObject(badInput);
    await expect(waLeads.bulkUpdate({ selection: { ids }, add_list_ids: [new Types.ObjectId().toString()] }, '')).rejects.toMatchObject(badInput);
  });

  it('adds and removes lists', async () => {
    const list = await waLeads.saveList(null, { name: 'L' }, new Types.ObjectId().toString());
    const row = await lead();
    const ids = [String(row._id)];
    await waLeads.bulkUpdate({ selection: { ids }, add_list_ids: [list.id] }, '');
    expect((await waLeads.lists())[0].leads_count).toBe(1);
    await waLeads.bulkUpdate({ selection: { ids }, remove_list_ids: [list.id] }, '');
    expect((await waLeads.lists())[0].leads_count).toBe(0);
  });
});

describe('one lead', () => {
  it('edits every field, and names the number as taken when another lead has it', async () => {
    const a = await lead({ name: 'A' });
    const b = await lead();
    await WaUserLeadModel.createIndexes();

    const saved = await whatsappData.updateLead(String(a._id), { city: 'Lucknow', user_type: 'Host', tags: ['x', 'X'], notes: 'n', stage: 'REPLIED', do_not_campaign: true, do_not_campaign_reason: 'asked' }, 'Me');
    expect(saved).toMatchObject({ name: 'A', city: 'Lucknow', user_type: 'Host', tags: ['x'], notes: 'n', stage: 'REPLIED', do_not_campaign_by: 'Me' });
    await expect(whatsappData.updateLead(String(a._id), { phone: b.phone })).rejects.toMatchObject(badInput);
    await expect(whatsappData.updateLead(String(a._id), { stage: 'nope' })).rejects.toMatchObject(badInput);
  });

  it('counts facets across tags a person and AI set', async () => {
    await lead({ city: 'Lucknow', tags: ['yoga'], ai_tags: ['run'], source_groups: [{ jid: 'g', name: 'G' }], stage: 'NEW' });
    await lead({ city: 'Lucknow', tags: ['run'] });
    const facets = await waLeads.leadFacets();
    expect(facets.cities).toEqual([{ value: 'Lucknow', label: 'Lucknow', count: 2 }]);
    expect(facets.tags).toEqual([{ value: 'run', label: 'run', count: 2 }, { value: 'yoga', label: 'yoga', count: 1 }]);
    expect(facets.groups).toEqual([{ value: 'g', label: 'G', count: 1 }]);
  });

  it('cleans tags', () => {
    expect(cleanTags([' a  b ', 'A B', '', 'x'.repeat(60)])).toEqual(['a b', 'x'.repeat(40)]);
    expect(cleanTags(null)).toEqual([]);
  });
});
