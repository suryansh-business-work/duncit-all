jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn(async () => '') }));

import { Types } from 'mongoose';
import { UserModel } from '@modules/access/user/user.model';
import { CategoryModel } from '@modules/pods/category/category.model';
import { LocationModel } from '@modules/platform/location/location.model';
import { CrmDynamicFieldModel, VenueLeadModel } from '@modules/crm/crm/crm.model';
import { WaLeadListModel } from '@modules/crm/whatsapp/whatsapp.model.ops';
import { crmAudienceService, type CrmList } from '../../crmAudience.service';
import { CRM_AUDIENCE_FIELDS } from '../../crmAudience.fields';
import { NONE_OPTION } from '../../crmAudience.types';
import { ALL_TYPES, EVERY_TYPE, community, contact, creator, daysAgo, define, host, isIn, rewrite, rule, seller, venue, waLead, yes } from '../fixtures';

/** A CRM audience read as one list: how many, who, what of them is shown, and who a send goes to. */

const list = (lead_types: string[], over: Partial<CrmList> = {}): CrmList => ({
  _id: new Types.ObjectId(),
  mode: 'LIVE',
  lead_types,
  crm_match: 'ALL',
  crm_groups: [],
  ...over,
});

describe('counts', () => {
  it('cover every picked lead type, in the CRM’s order, the empty ones included', async () => {
    await venue('V1', { contacts: [contact({ email: 'one@x.com' }), contact({ email: 'ONE@x.com' }), contact({ email: 'two@x.com' })] });
    await venue('V2', { contacts: [contact({ mobile_number: '9876500001' })] });
    await host('H1', { contacts: [contact({ email: 'two@x.com', whatsapp_number: '9876500002' })] });
    await community('C1');

    expect(await crmAudienceService.preview(define(['COMMUNITY_LEAD', 'CREATOR_LEAD', 'HOST_LEAD', 'VENUE_LEAD']))).toEqual({
      total: 4,
      by_type: [
        { lead_type: 'VENUE_LEAD', count: 2 },
        { lead_type: 'HOST_LEAD', count: 1 },
        { lead_type: 'CREATOR_LEAD', count: 0 },
        { lead_type: 'COMMUNITY_LEAD', count: 1 },
      ],
      with_email: 2,
      // A mobile is a number to write to as much as a WhatsApp one is.
      with_whatsapp: 2,
      unique_emails: 2,
    });
  });

  it('are zero, not missing, when nobody matches', async () => {
    await venue('V1');
    expect(await crmAudienceService.preview(define(['VENUE_LEAD', 'HOST_LEAD'], [isIn('city', 'Goa')]))).toEqual({
      total: 0,
      by_type: [
        { lead_type: 'VENUE_LEAD', count: 0 },
        { lead_type: 'HOST_LEAD', count: 0 },
      ],
      with_email: 0,
      with_whatsapp: 0,
      unique_emails: 0,
    });
  });

  it('refuse a definition that cannot be answered before reading anything', async () => {
    await expect(crmAudienceService.preview({ lead_types: [] })).rejects.toThrow('Pick at least one lead type');
    await expect(crmAudienceService.previewTable(define(['VENUE_LEAD'], [rule('nope', 'set')]), true)).rejects.toThrow('that filter no longer exists');
  });

  it('a type’s own filter narrows that type alone', async () => {
    await venue('Small', { capacity_min: 10 });
    await venue('Big', { capacity_min: 100 });
    await host('Host');
    const counts = await crmAudienceService.preview(define(['VENUE_LEAD', 'HOST_LEAD'], [rule('capacity_min', 'gte', { value: '50' })]));
    expect(counts.by_type).toEqual([
      { lead_type: 'VENUE_LEAD', count: 1 },
      { lead_type: 'HOST_LEAD', count: 1 },
    ]);
  });
});

describe('a page of leads', () => {
  const page = (input: Parameters<typeof crmAudienceService.previewTable>[2], full = true) => crmAudienceService.previewTable(define(ALL_TYPES), full, input);

  beforeEach(async () => {
    const aaa = await venue('Aaa Venue', { city: 'Pune', area: 'Baner', priority: 'High', lead_status: 'Won', lead_source: 'Referral', assigned_to: 'Ravi', quality: { score: 80 } });
    const bbb = await host('Bbb Host', { city: 'Goa', contacts: [contact({ name: 'Asha', email: 'asha@example.com', mobile_number: '9876543210' })] });
    const ccc = await seller('Ccc Seller', { city: 'Delhi', quality: { score: 20 } });
    const ddd = await creator('Ddd Creator', { city: 'Pune' });
    await community('Eee Community', { city: '', activity_log: [{ type: 'NOTE', created_at: new Date('2026-11-01T00:00:00Z') }, { type: 'CALL', created_at: new Date('2026-11-05T00:00:00Z') }] });
    await rewrite('VENUE_LEAD', aaa._id, { created_at: daysAgo(5) });
    await rewrite('HOST_LEAD', bbb._id, { created_at: daysAgo(4) });
    await rewrite('ECOMM_LEAD', ccc._id, { created_at: daysAgo(3) });
    await rewrite('CREATOR_LEAD', ddd._id, { created_at: daysAgo(2) });
  });

  it('names every kind by its own field, newest first, and pages across the kinds', async () => {
    const all = await page(null);
    expect(all.rows.map((row) => [row.lead_type, row.name])).toEqual([
      ['COMMUNITY_LEAD', 'Eee Community'],
      ['CREATOR_LEAD', 'Ddd Creator'],
      ['ECOMM_LEAD', 'Ccc Seller'],
      ['HOST_LEAD', 'Bbb Host'],
      ['VENUE_LEAD', 'Aaa Venue'],
    ]);
    const second = await page({ page: 2, page_size: 2, sort_by: 'name', sort_dir: 'asc' });
    expect(second).toMatchObject({ total: 5, page: 2, page_size: 2 });
    expect(second.rows.map((row) => row.name)).toEqual(['Ccc Seller', 'Ddd Creator']);
    expect((await page({ page: 9, page_size: 2 })).rows).toEqual([]);
  });

  it('carries what the console lists, with nothing missing left undefined', async () => {
    const { rows } = await page({ search: 'aaa' });
    expect(rows).toEqual([
      {
        id: expect.stringMatching(/^[0-9a-f]{24}$/),
        lead_type: 'VENUE_LEAD',
        name: 'Aaa Venue',
        city: 'Pune',
        area: 'Baner',
        lead_status: 'Won',
        priority: 'High',
        lead_source: 'Referral',
        assigned_to: 'Ravi',
        quality_score: 80,
        email: '',
        phone: '',
        last_activity_at: null,
        created_at: expect.any(String),
      },
    ]);
    const [note] = (await page({ search: 'Eee' })).rows;
    // The latest of everything logged on it.
    expect(note.last_activity_at).toBe('2026-11-05T00:00:00.000Z');
    expect(note.quality_score).toBeNull();
  });

  it('is sorted, filtered and searched by what the table shows', async () => {
    expect((await page({ sort_by: 'quality_score', sort_dir: 'desc' })).rows[0].name).toBe('Aaa Venue');
    expect((await page({ sort_by: 'city', sort_dir: 'desc' })).rows[0].city).toBe('Pune');
    expect((await page({ filters: [{ field: 'lead_type', op: 'in', values: ['HOST_LEAD', 'ECOMM_LEAD'] }], sort_by: 'name', sort_dir: 'asc' })).rows.map((row) => row.name)).toEqual([
      'Bbb Host',
      'Ccc Seller',
    ]);
    expect((await page({ filters: [{ field: 'quality_score', op: 'gte', value: '50' }] })).rows.map((row) => row.name)).toEqual(['Aaa Venue']);
    expect((await page({ search: 'goa' })).rows.map((row) => row.name)).toEqual(['Bbb Host']);
    expect((await page({ search: 'baner' })).rows.map((row) => row.name)).toEqual(['Aaa Venue']);
  });

  // A search that matched an address would let somebody who only sees a masked one confirm it.
  it('never finds a lead by its address or its number, whoever is asking', async () => {
    for (const full of [true, false]) {
      expect((await page({ search: 'asha@example.com' }, full)).total).toBe(0);
      expect((await page({ search: '9876543210' }, full)).total).toBe(0);
      expect((await page({ filters: [{ field: 'email', op: 'eq', value: 'nobody@example.com' }] }, full)).total).toBe(5);
    }
  });

  it('shows the contacts in full to whoever may read the CRM, and masked to everybody else', async () => {
    const [full] = (await page({ search: 'Bbb' }, true)).rows;
    expect([full.email, full.phone]).toEqual(['asha@example.com', '9876543210']);
    const [masked] = (await page({ search: 'Bbb' }, false)).rows;
    expect([masked.email, masked.phone]).toEqual(['a***@example.com', '******3210']);
    const [none] = (await page({ search: 'Aaa' }, false)).rows;
    expect([none.email, none.phone]).toEqual(['', '']);
  });
});

describe('a lead stored with next to nothing', () => {
  it('reads as blanks, and is still written to', async () => {
    const { insertedId } = await VenueLeadModel.collection.insertOne({ contacts: [{ email: 'a@x.com', mobile_number: '9876500001' }] } as never);
    expect((await crmAudienceService.previewTable(define(['VENUE_LEAD']), true)).rows).toEqual([
      {
        id: String(insertedId),
        lead_type: 'VENUE_LEAD',
        name: '',
        city: '',
        area: '',
        lead_status: '',
        priority: '',
        lead_source: '',
        assigned_to: '',
        quality_score: null,
        email: 'a@x.com',
        phone: '9876500001',
        last_activity_at: null,
        created_at: null,
      },
    ]);
    expect(await crmAudienceService.leads(list(['VENUE_LEAD']))).toMatchObject([{ lead_type: 'VENUE_LEAD', _id: insertedId, contacts: [{ email: 'a@x.com', mobile_number: '9876500001' }] }]);
  });
});

describe('what the filter builder offers', () => {
  it('every built-in field, with its ops and the lead types that have it', async () => {
    const fields = await crmAudienceService.fields();
    expect(fields.map((field) => field.key)).toEqual(CRM_AUDIENCE_FIELDS.map((def) => def.key));
    const byKey = new Map(fields.map((field) => [field.key, field]));
    expect(byKey.get('has_email')).toEqual({ key: 'has_email', group: 'CONTACT', kind: 'BOOLEAN', ops: ['is_true', 'is_false'], lead_types: ALL_TYPES, label: '', options: [] });
    expect(byKey.get('capacity_min')).toMatchObject({ kind: 'NUMBER', lead_types: ['VENUE_LEAD'], ops: ['between', 'gte', 'lte', 'set', 'not_set'] });
    expect(byKey.get('member_platform')?.options.map((option) => option.value)).toEqual(['ANDROID', 'IOS', 'WEB']);
  });

  it('each status once, with the lead types it is one of', async () => {
    const status = (await crmAudienceService.fields()).find((field) => field.key === 'lead_status');
    expect(status?.lead_types).toEqual(EVERY_TYPE);
    const crm = ['New', 'Contacted', 'Follow-up', 'Negotiation', 'Won', 'Lost'];
    const stages = ['NEW', 'CONTACTED', 'REPLIED', 'INTERESTED', 'CONVERTED', 'NOT_INTERESTED'];
    expect(status?.options).toEqual([
      ...crm.map((value) => ({ value, label: value, lead_types: ALL_TYPES })),
      { value: 'Qualified', label: 'Qualified', lead_types: ['HOST_LEAD', 'ECOMM_LEAD', 'CREATOR_LEAD', 'COMMUNITY_LEAD'] },
      ...stages.map((value) => ({ value, label: value, lead_types: ['WA_USER_LEAD'] })),
    ]);
  });

  it('what a WhatsApp lead holds beside the CRM’s own, and its lists by name', async () => {
    await venue('V', { city: 'Pune', tags: ['vip'] });
    await waLead('919876500001', { city: 'Goa', tags: ['runner'], ai_tags: ['vip', 'cyclist'], user_type: 'Host', language: 'Hindi', country: 'IN', state: 'Goa', source_groups: [{ jid: 'g1', name: 'Runners' }, { jid: 'g2', name: 'Runners' }], source_communities: [{ jid: 'c1', name: 'Goa Life' }] });
    // Another linked account's leads are nobody here.
    await waLead('919876500002', { connection_key: 'other', city: 'Delhi', tags: ['stranger'] });
    const list = await WaLeadListModel.create({ name: 'Runners of Goa' });
    await WaLeadListModel.create({ name: 'All of Goa', kind: 'SMART', filter: { match: 'ALL', rules: [{ field: 'city', op: 'eq', value: 'Goa' }] } });
    await WaLeadListModel.create({ name: 'Not ours', connection_key: 'other' });

    const fields = new Map((await crmAudienceService.fields()).map((field) => [field.key, field]));
    const offered = (key: string) => fields.get(key)?.options.map((option) => option.value);
    expect(offered('city')).toEqual(['Goa', 'Pune']);
    expect(offered('tags')).toEqual(['cyclist', 'runner', 'vip']);
    expect(offered('wa_tags')).toEqual(['runner']);
    expect(offered('wa_ai_tags')).toEqual(['cyclist', 'vip']);
    expect(offered('wa_user_type')).toEqual(['Host']);
    expect(offered('wa_language')).toEqual(['Hindi']);
    expect(offered('wa_country')).toEqual(['IN']);
    expect(offered('wa_state')).toEqual(['Goa']);
    expect(offered('wa_source_group')).toEqual(['Runners']);
    expect(offered('wa_source_community')).toEqual(['Goa Life']);
    expect(offered('wa_stage')).toEqual(['NEW', 'CONTACTED', 'REPLIED', 'INTERESTED', 'CONVERTED', 'NOT_INTERESTED']);
    expect(offered('wa_number_status')).toEqual(['UNKNOWN', 'ON_WHATSAPP', 'NOT_ON_WHATSAPP']);
    expect(fields.get('wa_list')?.options.map((option) => option.label)).toEqual(['All of Goa', 'Runners of Goa']);
    expect(fields.get('wa_list')?.options[1]).toEqual({ value: String(list._id), label: 'Runners of Goa' });
    expect([...fields.values()].filter((field) => field.group === 'WHATSAPP').every((field) => field.lead_types.join() === 'WA_USER_LEAD')).toBe(true);
  });

  it('the values really stored, once each and in order, from the lead types that have the field', async () => {
    await venue('V', { city: 'Pune', tags: ['vip', 'new'], amenities: ['Parking'] });
    await host('H', { city: 'Goa', tags: ['vip', ''] });
    await creator('C', { city: 'Pune', niches: ['Food'] });
    const fields = new Map((await crmAudienceService.fields()).map((field) => [field.key, field.options.map((option) => option.value)]));
    expect(fields.get('city')).toEqual(['Goa', 'Pune']);
    expect(fields.get('tags')).toEqual(['new', 'vip']);
    expect(fields.get('amenities')).toEqual(['Parking']);
    expect(fields.get('niches')).toEqual(['Food']);
    expect(fields.get('business_type')).toEqual([]);
  });

  it('names people, categories and scores by what they are called, and offers “nothing set” where a lead can have none', async () => {
    const staff = await UserModel.create({
      auth: { email: 'ravi@duncit.com' },
      profile: { first_name: 'Ravi', last_name: 'Kumar' },
      metadata: { status: 'ACTIVE', role_keys: ['CRM_MANAGER'] },
    });
    const base = { slug: 'x', parent_id: new Types.ObjectId() };
    const pets = await CategoryModel.create({ ...base, slug: 'pets', name: 'Pets', level: 'SUPER' });
    const dogs = await CategoryModel.create({ ...base, slug: 'dogs', name: 'Dogs', level: 'CATEGORY' });
    const pugs = await CategoryModel.create({ ...base, slug: 'pugs', name: 'Pugs', level: 'SUB' });
    await LocationModel.create({
      location_id: 'pune-fields',
      location_name: 'Pune',
      country: 'India',
      country_code: 'IN',
      state: 'Maharashtra',
      state_code: 'MH',
      city: 'Pune',
      location_image: 'https://cdn.example.com/pune.png',
      location_pincode: '411001',
    });
    await venue('V', { assigned_user_id: String(staff._id), quality: { score: 90, classification: 'HOT', classification_label: 'Hot lead' } });
    await host('H', { quality: { score: 10, classification: 'COLD' } });

    const fields = new Map((await crmAudienceService.fields()).map((field) => [field.key, field.options]));
    const none = { value: NONE_OPTION, label: NONE_OPTION };
    expect(fields.get('assigned_to')).toEqual([none, { value: String(staff._id), label: 'Ravi Kumar' }]);
    expect(fields.get('super_category')).toEqual([none, { value: String(pets._id), label: 'Pets' }]);
    expect(fields.get('category')).toEqual([{ value: String(dogs._id), label: 'Dogs' }]);
    expect(fields.get('sub_category')).toEqual([{ value: String(pugs._id), label: 'Pugs' }]);
    expect(fields.get('near')).toEqual([{ value: 'Pune', label: 'Pune' }]);
    expect(fields.get('quality_classification')).toEqual([
      { value: 'COLD', label: 'COLD' },
      { value: 'HOT', label: 'Hot lead' },
    ]);
  });

  it('the CRM’s own fields under their own names, with their own choices', async () => {
    await CrmDynamicFieldModel.create({ name: 'tier', label: 'Tier', kind: 'select', options: ['silver', { value: 'gold', label: 'Gold' }, { label: 'broken' }, ''], applies_to_host: false });
    await CrmDynamicFieldModel.create({ name: 'gone', label: 'Gone', kind: 'text', is_active: false });
    const custom = (await crmAudienceService.fields()).filter((field) => field.group === 'CUSTOM');
    expect(custom).toEqual([
      {
        key: 'custom:tier',
        group: 'CUSTOM',
        kind: 'ENUM',
        ops: ['in', 'not_in'],
        lead_types: ['VENUE_LEAD'],
        label: 'Tier',
        options: [
          { value: 'silver', label: 'silver' },
          { value: 'gold', label: 'Gold' },
        ],
      },
    ]);
  });
});

describe('who a campaign goes to', () => {
  it('every lead, with every contact it has, following the list’s filters', async () => {
    const both = await venue('Both', { city: 'Goa', priority: 'High', contacts: [contact({ name: 'Mobile', mobile_number: '9876500001' }), contact({ name: 'Wa', whatsapp_number: '9876500002', email: 'wa@x.com' })] });
    await venue('Out', { contacts: [contact({ email: 'out@x.com' })] });
    const high = list(['VENUE_LEAD'], { crm_groups: [{ match: 'ALL', rules: [isIn('priority', 'High')] }] });
    expect(await crmAudienceService.leads(high)).toMatchObject([
      { lead_type: 'VENUE_LEAD', _id: both._id, name: 'Both', city: 'Goa', contacts: [{ name: 'Mobile', mobile_number: '9876500001' }, { name: 'Wa', whatsapp_number: '9876500002', email: 'wa@x.com' }] },
    ]);
  });

  it('a retry re-reads the same leads, whatever their list holds now', async () => {
    const asha = await venue('Asha', { contacts: [contact({ mobile_number: '9876500001' })] });
    const gone = await host('Gone', { contacts: [contact({ mobile_number: '9876500002' })] });
    await host('Never Asked', { contacts: [contact({ mobile_number: '9876500003' })] });
    await rewrite('VENUE_LEAD', asha._id, { 'contacts.0.mobile_number': '9876599999' });
    await gone.deleteOne();

    const found = await crmAudienceService.leadsByRef([
      { lead_type: 'VENUE_LEAD', lead_id: asha._id },
      { lead_type: 'HOST_LEAD', lead_id: gone._id },
    ]);
    expect(found.map((lead) => lead.contacts?.[0]?.mobile_number)).toEqual(['9876599999']);
    expect(await crmAudienceService.leadsByRef([])).toEqual([]);
  });
});

describe('members as references', () => {
  it('are the leads themselves, by kind', async () => {
    const one = await venue('One', { contacts: [contact({ email: 'one@x.com' })] });
    const two = await creator('Two', { contacts: [contact({ email: 'two@x.com' })] });
    await host('No Mail');
    const refs = await crmAudienceService.matches(list(['VENUE_LEAD', 'HOST_LEAD', 'CREATOR_LEAD'], { crm_groups: [{ match: 'ALL', rules: [yes('has_email')] }] }));
    expect(refs).toEqual([
      { entity_type: 'VENUE_LEAD', entity_id: one._id },
      { entity_type: 'CREATOR_LEAD', entity_id: two._id },
    ]);
  });
});
