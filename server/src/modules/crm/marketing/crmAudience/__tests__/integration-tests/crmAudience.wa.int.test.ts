jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn(async () => '') }));

import { Types } from 'mongoose';
import { WaUserLeadModel } from '@modules/crm/whatsapp/whatsapp.model';
import { WaLeadListModel } from '@modules/crm/whatsapp/whatsapp.model.ops';
import { WaPreferenceModel } from '@modules/platform/whatsapp/waPreference.model';
import { logs } from '@observability/log';
import { audienceListService } from '../../../audienceList.service';
import { AudienceMemberModel } from '../../../audienceMember.model';
import { WaCampaignRecipientModel } from '../../../waCampaignRecipient.model';
import { crmAudienceService, type CrmList } from '../../crmAudience.service';
import type { CrmAudienceRule } from '../../crmAudience.types';
import { ALL_TYPES, EVERY_TYPE, account, contact, creator, daysAgo, define, holds, host, isIn, no, notIn, rule, storedWaLead, venue, waLead, yes } from '../fixtures';

/**
 * The WhatsApp leads of CRM › User Leads as leads of an audience: how they read
 * beside the CRM's own, what each filter means for one, and how lists hold them.
 */

const wa = (...rules: CrmAudienceRule[]) => holds(define(['WA_USER_LEAD'], rules));
const within = (field: string, value: string) => wa(rule(field, 'last_days', { value }));
const notWithin = (field: string, value: string) => wa(rule(field, 'not_last_days', { value }));
const ever = (field: string) => wa(rule(field, 'ever'));
const never = (field: string) => wa(rule(field, 'never'));
const list = (over: Partial<CrmList> = {}): CrmList => ({ _id: new Types.ObjectId(), mode: 'LIVE', lead_types: ['WA_USER_LEAD'], crm_match: 'ALL', crm_groups: [], ...over });

describe('beside the CRM’s own leads', () => {
  it('is counted with a number and no address, and only when it is of the account linked', async () => {
    await venue('V1', { contacts: [contact({ email: 'one@x.com' })] });
    await waLead('919876500001');
    await waLead('971501234567');
    await waLead('919876500009', { connection_key: 'other' });
    expect(await crmAudienceService.preview(define(EVERY_TYPE))).toEqual({
      total: 3,
      by_type: [
        { lead_type: 'VENUE_LEAD', count: 1 },
        ...ALL_TYPES.slice(1).map((lead_type) => ({ lead_type, count: 0 })),
        { lead_type: 'WA_USER_LEAD', count: 2 },
      ],
      with_email: 1,
      with_whatsapp: 2,
      unique_emails: 1,
    });
  });

  it('reads as they do, its number masked from whoever may not read the CRM', async () => {
    const last = new Date('2026-11-05T10:00:00.000Z');
    const added = new Date('2026-11-01T10:00:00.000Z');
    const lead = await waLead('919876543210', { name: 'Ravi', city: 'Pune', area: 'Baner', stage: 'INTERESTED', last_message_at: last, imported_at: added });
    const row = async (full: boolean) => (await crmAudienceService.previewTable(define(['WA_USER_LEAD']), full)).rows[0];
    const shown = {
      id: String(lead._id),
      lead_type: 'WA_USER_LEAD',
      name: 'Ravi',
      city: 'Pune',
      area: 'Baner',
      lead_status: 'INTERESTED',
      priority: '',
      lead_source: 'WhatsApp',
      assigned_to: '',
      quality_score: null,
      email: '',
      phone: '+919876543210',
      last_activity_at: last.toISOString(),
      created_at: added.toISOString(),
    };
    expect(await row(true)).toEqual(shown);
    expect(await row(false)).toEqual({ ...shown, phone: '******3210' });
  });

  it('is paged, sorted and filtered among them', async () => {
    await venue('Cafe', { city: 'Goa', lead_status: 'Won' });
    await host('Asha');
    await waLead('919876500001', { name: 'Bina', city: 'Goa', stage: 'REPLIED' });
    const page = (input: Parameters<typeof crmAudienceService.previewTable>[2]) => crmAudienceService.previewTable(define(EVERY_TYPE), true, input);
    expect((await page({ sort_by: 'name', sort_dir: 'asc' })).rows.map((row) => row.name)).toEqual(['Asha', 'Bina', 'Cafe']);
    expect((await page({ sort_by: 'name', sort_dir: 'asc', page: 2, page_size: 1 })).rows.map((row) => row.name)).toEqual(['Bina']);
    expect((await page({ filters: [{ field: 'lead_type', op: 'eq', value: 'WA_USER_LEAD' }] })).rows.map((row) => row.name)).toEqual(['Bina']);
    expect((await page({ filters: [{ field: 'lead_status', op: 'in', values: ['REPLIED', 'Won'] }], sort_by: 'name', sort_dir: 'asc' })).rows.map((row) => row.name)).toEqual(['Bina', 'Cafe']);
    expect((await page({ search: 'goa', sort_by: 'name', sort_dir: 'asc' })).rows.map((row) => row.name)).toEqual(['Bina', 'Cafe']);
  });

  it('goes by the name it was saved under, or else the one WhatsApp shows — never by its number', async () => {
    await waLead('919876500001', { name: 'Asha', push_name: 'ash' });
    await waLead('919876500002', { name: '', push_name: 'Bina' });
    await waLead('919876500003', { name: '+91 98765 00003', push_name: 'Chitra' });
    await waLead('919876500004', { name: '+91 98765-00004', push_name: '(987) 650.0004' });
    await storedWaLead('919876500005', { name: null });
    expect(await wa()).toEqual(['', '', 'Asha', 'Bina', 'Chitra']);
    // Nor found by it, however it is asked and whoever asks.
    for (const full of [true, false]) {
      expect((await crmAudienceService.previewTable(define(['WA_USER_LEAD']), full, { search: '98765' })).total).toBe(0);
      expect((await crmAudienceService.previewTable({ ...define(['WA_USER_LEAD']), search: '98765' }, full)).total).toBe(0);
    }
  });

  it('stored before most of its fields existed reads as the CRM shows it', async () => {
    await storedWaLead('919876500001');
    const [row] = (await crmAudienceService.previewTable(define(['WA_USER_LEAD']), true)).rows;
    expect(row).toMatchObject({ lead_status: 'NEW', city: '', last_activity_at: null });
    expect(await wa(isIn('wa_stage', 'NEW'), isIn('lead_status', 'NEW'), isIn('wa_number_status', 'UNKNOWN'))).toEqual(['Old 0001']);
    expect(await wa(rule('wa_messages_sent', 'lte', { value: '0' }), rule('wa_ai_confidence', 'between', { values: ['0', '0.5'] }))).toEqual(['Old 0001']);
    expect(await wa(notIn('wa_stage', 'NEW'))).toEqual([]);
    expect(await wa(no('wa_is_business'), no('wa_do_not_campaign'), no('wa_opted_out'), rule('wa_last_sent', 'never'))).toEqual(['Old 0001']);
  });
});

describe('what a send reads of one', () => {
  const inOrder = <L extends { name?: string }>(leads: L[]) => leads.sort((a, b) => String(b.name).localeCompare(String(a.name)));

  it('its number with its country, its name, and what it agreed to', async () => {
    const left = new Date('2026-11-01T00:00:00.000Z');
    const out = await waLead('971501234567', { name: 'Omar', city: 'Dubai', state: 'DXB', do_not_campaign: true, opted_out_at: left, number_status: 'ON_WHATSAPP' });
    const old = await storedWaLead('919876500001');
    expect(inOrder(await crmAudienceService.leads(list()))).toEqual([
      {
        _id: out._id,
        lead_type: 'WA_USER_LEAD',
        name: 'Omar',
        city: 'Dubai',
        area: '',
        state: 'DXB',
        contacts: [{ name: 'Omar', whatsapp_number: '+971501234567' }],
        consent: { do_not_campaign: true, opted_out_at: left, number_status: 'ON_WHATSAPP' },
      },
      {
        _id: old,
        lead_type: 'WA_USER_LEAD',
        name: 'Old 0001',
        contacts: [{ name: 'Old 0001', whatsapp_number: '+919876500001' }],
        consent: { do_not_campaign: false, opted_out_at: null, number_status: 'UNKNOWN' },
      },
    ]);
    // A CRM lead has none of it to say.
    await venue('V1');
    const [crm] = await crmAudienceService.leads(list({ lead_types: ['VENUE_LEAD'] }));
    expect(crm).not.toHaveProperty('consent');
  });

  it('is its number in full, and no address', async () => {
    const lead = await waLead('971501234567', { name: 'Omar', city: 'Dubai' });
    const nameless = await waLead('919876500001', { name: '' });
    await waLead('919876500009', { connection_key: 'other' });
    const leads = await crmAudienceService.leads(list());
    expect(leads.map(({ _id, name, city, contacts }) => ({ _id, name, city: city ?? '', contacts })).sort((a, b) => (b.name ?? '').localeCompare(a.name ?? ''))).toEqual([
      { _id: lead._id, name: 'Omar', city: 'Dubai', contacts: [{ name: 'Omar', whatsapp_number: '+971501234567' }] },
      { _id: nameless._id, name: '', city: '', contacts: [{ name: '', whatsapp_number: '+919876500001' }] },
    ]);
  });

  it('leads already known are read again by what they are, and one of another account is not', async () => {
    const lead = await waLead('919876500001', { name: 'Asha' });
    const other = await waLead('919876500002', { connection_key: 'other' });
    const cafe = await venue('Cafe', { contacts: [contact({ mobile_number: '9876500003' })] });
    const refs = [
      { lead_type: 'WA_USER_LEAD' as const, lead_id: lead._id },
      { lead_type: 'WA_USER_LEAD' as const, lead_id: other._id },
      { lead_type: 'VENUE_LEAD' as const, lead_id: cafe._id },
    ];
    expect((await crmAudienceService.leadsByRef(refs)).map((found) => [found.lead_type, found.name])).toEqual([
      ['WA_USER_LEAD', 'Asha'],
      ['VENUE_LEAD', 'Cafe'],
    ]);
  });
});

describe('the filters it shares with the CRM’s leads', () => {
  it('every one of them has a number to be written to', async () => {
    await waLead('919876500001');
    for (const field of ['has_mobile', 'has_whatsapp']) {
      expect(await wa(yes(field))).toEqual(['Wa 0001']);
      expect(await wa(no(field))).toEqual([]);
    }
  });

  it('place, stage, source and tags are read where it keeps them', async () => {
    await waLead('919876500001', { name: 'Asha', city: 'Pune', area: 'Baner Road', stage: 'CONTACTED', tags: ['runner'] });
    await waLead('919876500002', { name: 'Bina', city: 'Goa', ai_tags: ['runner', 'host'] });
    await waLead('919876500003', { name: 'Chitra' });
    await waLead('919876500004', { name: 'Stranger', connection_key: 'other', city: 'Pune', tags: ['runner'] });

    expect(await wa(isIn('city', 'Pune'))).toEqual(['Asha']);
    expect(await wa(notIn('city', 'Pune'))).toEqual(['Bina', 'Chitra']);
    expect(await wa(rule('area', 'contains', { value: 'baner' }))).toEqual(['Asha']);
    expect(await wa(rule('area', 'not_set'))).toEqual(['Bina', 'Chitra']);
    expect(await wa(isIn('lead_status', 'CONTACTED', 'New'))).toEqual(['Asha']);
    expect(await wa(notIn('lead_status', 'CONTACTED'))).toEqual(['Bina', 'Chitra']);
    // A tag is a tag whether somebody or the AI gave it.
    expect(await wa(isIn('tags', 'runner'))).toEqual(['Asha', 'Bina']);
    expect(await wa(notIn('tags', 'runner'))).toEqual(['Chitra']);
    expect(await wa(isIn('lead_source', 'WhatsApp', 'Referral'))).toEqual(['Asha', 'Bina', 'Chitra']);
    expect(await wa(isIn('lead_source', 'Referral'))).toEqual([]);
    expect(await wa(notIn('lead_source', 'WhatsApp'))).toEqual([]);
    expect(await wa(notIn('lead_source', 'Referral'))).toEqual(['Asha', 'Bina', 'Chitra']);
  });

  it('it was created when it was added to the CRM', async () => {
    await waLead('919876500001', { name: 'Long Ago', imported_at: daysAgo(90) });
    await waLead('919876500002', { name: 'New' });
    expect(await within('created_at', '30')).toEqual(['New']);
    expect(await notWithin('created_at', '30')).toEqual(['Long Ago']);
    expect(await within('updated_at', '1')).toEqual(['Long Ago', 'New']);
  });

  it('opted out is by its own message or on a Duncit screen, of marketing and of its exact number', async () => {
    await waLead('919876500001', { name: 'Told Us', opted_out_at: daysAgo(2) });
    await waLead('919876500002', { name: 'Switched Off' });
    await waLead('919876500003', { name: 'Still In' });
    await waLead('19876500002', { name: 'Same Ten Digits Elsewhere' });
    expect(await wa(yes('whatsapp_opted_out'))).toEqual(['Told Us']);
    await WaPreferenceModel.create({ destination: '919876500002', opted_out: ['marketing'] });
    await WaPreferenceModel.create({ destination: '919876500003', opted_out: [] });
    expect(await wa(yes('whatsapp_opted_out'))).toEqual(['Switched Off', 'Told Us']);
    expect(await wa(no('whatsapp_opted_out'))).toEqual(['Same Ten Digits Elsewhere', 'Still In']);
    // The message alone is the other question.
    expect(await wa(yes('wa_opted_out'))).toEqual(['Told Us']);
    expect(await wa(no('wa_opted_out'))).toEqual(['Same Ten Digits Elsewhere', 'Still In', 'Switched Off']);
  });

  describe('the Duncit account behind it', () => {
    beforeEach(async () => {
      // Stored as no user, and as one who is not there: what the number says now is what counts.
      await waLead('919876500001', { name: 'Member', is_duncit_user: false });
      await waLead('919876500002', { name: 'Quiet Member' });
      await waLead('919876500003', { name: 'Stranger', is_duncit_user: true, duncit_user_id: new Types.ObjectId() });
      await waLead('919876500004', { name: 'Closed' });
      await waLead('971876500001', { name: 'Same Number Elsewhere' });
      await account({ phone: '9876500001', platforms: ['IOS', 'WEB'], lastAt: daysAgo(2) });
      await account({ phone: '9876500002' });
      await account({ phone: '9876500004', platforms: ['IOS'], lastAt: daysAgo(1), deleted: true });
    });

    it('is found by its number, its country included', async () => {
      for (const field of ['is_member', 'wa_is_duncit_user']) {
        expect(await wa(yes(field))).toEqual(['Member', 'Quiet Member']);
        expect(await wa(no(field))).toEqual(['Closed', 'Same Number Elsewhere', 'Stranger']);
      }
    });

    it('uses its platforms, and was last active when it was', async () => {
      expect(await wa(isIn('member_platform', 'IOS', 'ANDROID'))).toEqual(['Member']);
      expect(await wa(notIn('member_platform', 'IOS'))).toEqual(['Closed', 'Quiet Member', 'Same Number Elsewhere', 'Stranger']);
      expect(await within('member_last_active', '7')).toEqual(['Member']);
      expect(await notWithin('member_last_active', '7')).toEqual(['Quiet Member']);
      expect(await ever('member_last_active')).toEqual(['Member']);
      expect(await never('member_last_active')).toEqual(['Quiet Member']);
      expect(await wa(isIn('member_platform', 'ANDROID'))).toEqual([]);
    });
  });

  it('a WhatsApp campaign was sent to it, as a WhatsApp lead', async () => {
    const sent = await waLead('919876500001', { name: 'Sent' });
    const old = await waLead('919876500002', { name: 'Long Ago' });
    const failed = await waLead('919876500003', { name: 'Failed' });
    const row = (lead: { _id: Types.ObjectId }, over: Record<string, unknown> = {}) =>
      WaCampaignRecipientModel.create({ campaign_id: 'w1', slot: new Types.ObjectId().toHexString(), lead_type: 'WA_USER_LEAD', lead_id: lead._id, status: 'SENT', destination: '919876500001', ...over });
    await row(sent);
    await row(old, { created_at: daysAgo(60) });
    await row(failed, { status: 'FAILED' });
    // The same id as another kind of lead says nothing about this one.
    await row(failed, { lead_type: 'HOST_LEAD' });
    expect(await ever('campaign_whatsapp')).toEqual(['Long Ago', 'Sent']);
    expect(await never('campaign_whatsapp')).toEqual(['Failed']);
    expect(await within('campaign_whatsapp', '30')).toEqual(['Sent']);
    expect(await notWithin('campaign_whatsapp', '30')).toEqual(['Failed', 'Long Ago']);
  });

  it('it is a duplicate when a CRM lead has its number, and no CRM lead is one because of it', async () => {
    await waLead('919876500001', { name: 'Also A Venue' });
    await waLead('919876500002', { name: 'Also A Host' });
    await waLead('919876500003', { name: 'Only Here' });
    await waLead('919876500004', { name: 'Too Short To Tell' });
    await venue('Cafe', { contacts: [contact({ mobile_number: '+91 98765-00001' })] });
    await host('Asha', { contacts: [contact({ whatsapp_number: '098765 00002' })] });
    await creator('Ravi', { contacts: [contact({ mobile_number: '00004' })] });
    expect(await wa(yes('is_duplicate'))).toEqual(['Also A Host', 'Also A Venue']);
    expect(await wa(no('is_duplicate'))).toEqual(['Only Here', 'Too Short To Tell']);
    expect(await holds(define(ALL_TYPES, [yes('is_duplicate')]))).toEqual([]);
  });

  it('a filter it has nothing for leaves it alone, and narrows the others', async () => {
    await venue('High', { priority: 'High', contacts: [contact({ email: 'a@x.com' })] });
    await venue('Low', { priority: 'Low' });
    await waLead('919876500001', { name: 'Wa' });
    const both = (...rules: CrmAudienceRule[]) => holds(define(['VENUE_LEAD', 'WA_USER_LEAD'], rules));
    expect(await both(isIn('priority', 'High'))).toEqual(['High', 'Wa']);
    expect(await both(yes('has_email'))).toEqual(['High', 'Wa']);
    expect(await both(no('has_email'))).toEqual(['Low', 'Wa']);
    expect(await both(rule('follow_up', 'not_set'), yes('wa_has_replied'))).toEqual(['High', 'Low']);
  });
});

describe('its own filters', () => {
  it('stage and number', async () => {
    await waLead('919876500001', { name: 'New' });
    await waLead('919876500002', { name: 'Won', stage: 'CONVERTED', number_status: 'ON_WHATSAPP' });
    await waLead('919876500003', { name: 'Off', stage: 'NOT_INTERESTED', number_status: 'NOT_ON_WHATSAPP' });
    expect(await wa(isIn('wa_stage', 'CONVERTED', 'NEW'))).toEqual(['New', 'Won']);
    expect(await wa(notIn('wa_stage', 'NEW'))).toEqual(['Off', 'Won']);
    expect(await wa(isIn('wa_number_status', 'ON_WHATSAPP', 'UNKNOWN'))).toEqual(['New', 'Won']);
    expect(await wa(notIn('wa_number_status', 'NOT_ON_WHATSAPP'))).toEqual(['New', 'Won']);
  });

  it('who and where somebody is, and the groups they came from', async () => {
    await waLead('919876500001', {
      name: 'Asha',
      user_type: 'Host',
      language: 'Hindi',
      country: 'IN',
      state: 'Goa',
      tags: ['vip'],
      ai_tags: ['runner'],
      source_groups: [{ jid: 'g1', name: 'Goa Runners' }, { jid: 'g2', name: 'Pune Runners' }],
      source_communities: [{ jid: 'c1', name: 'Goa Life' }],
    });
    await waLead('919876500002', { name: 'Bina', ai_tags: ['vip'], source_groups: [{ jid: 'g3', name: 'Parents' }] });
    const asked: [string, string][] = [
      ['wa_user_type', 'Host'],
      ['wa_language', 'Hindi'],
      ['wa_country', 'IN'],
      ['wa_state', 'Goa'],
      ['wa_tags', 'vip'],
      ['wa_ai_tags', 'runner'],
      ['wa_source_group', 'Pune Runners'],
      ['wa_source_community', 'Goa Life'],
    ];
    for (const [field, value] of asked) {
      expect([field, await wa(isIn(field, value))]).toEqual([field, ['Asha']]);
      expect([field, await wa(notIn(field, value))]).toEqual([field, ['Bina']]);
    }
    expect(await wa(isIn('wa_source_group', 'Parents', 'Goa Runners'))).toEqual(['Asha', 'Bina']);
  });

  it.each([
    ['wa_is_business', 'is_business'],
    ['wa_is_my_contact', 'is_my_contact'],
    ['wa_is_group_admin', 'is_group_admin'],
    ['wa_has_replied', 'has_replied'],
    ['wa_do_not_campaign', 'do_not_campaign'],
  ])('%s is yes only when it says so', async (field, path) => {
    await waLead('919876500001', { name: 'Yes', [path]: true });
    await waLead('919876500002', { name: 'No', [path]: false });
    await storedWaLead('919876500003', { name: 'Never Said' });
    expect(await wa(yes(field))).toEqual(['Yes']);
    expect(await wa(no(field))).toEqual(['Never Said', 'No']);
  });

  it.each([
    ['wa_messages_sent', 'messages_sent'],
    ['wa_messages_received', 'messages_received'],
    ['wa_group_messages', 'group_messages'],
    ['wa_ai_confidence', 'ai_confidence'],
  ])('%s is a number, and none stored is none', async (field, path) => {
    await waLead('919876500001', { name: 'Many', [path]: 12 });
    await waLead('919876500002', { name: 'One', [path]: 1 });
    await storedWaLead('919876500003', { name: 'None' });
    expect(await wa(rule(field, 'gte', { value: '2' }))).toEqual(['Many']);
    expect(await wa(rule(field, 'lte', { value: '1' }))).toEqual(['None', 'One']);
    expect(await wa(rule(field, 'between', { values: ['1', '12'] }))).toEqual(['Many', 'One']);
  });

  it.each([
    ['wa_last_message', 'last_message_at'],
    ['wa_last_sent', 'last_sent_at'],
    ['wa_last_received', 'last_received_at'],
  ])('%s is when that last happened, if ever', async (field, path) => {
    await waLead('919876500001', { name: 'Lately', [path]: daysAgo(2) });
    await waLead('919876500002', { name: 'Long Ago', [path]: daysAgo(60) });
    await waLead('919876500003', { name: 'Never' });
    expect(await within(field, '7')).toEqual(['Lately']);
    expect(await notWithin(field, '7')).toEqual(['Long Ago', 'Never']);
    expect(await ever(field)).toEqual(['Lately', 'Long Ago']);
    expect(await never(field)).toEqual(['Never']);
  });

  it('added to the CRM between two days', async () => {
    const day = (days: number) => daysAgo(days).toISOString().slice(0, 10);
    await waLead('919876500001', { name: 'Then', imported_at: daysAgo(90) });
    await waLead('919876500002', { name: 'Now' });
    expect(await wa(rule('wa_imported', 'between', { values: [day(92), day(88)] }))).toEqual(['Then']);
    expect(await within('wa_imported', '7')).toEqual(['Now']);
  });
});

describe('the CRM’s lists of them', () => {
  const inGoa = { match: 'ALL', rules: [{ field: 'city', op: 'eq', value: 'goa' }], groups: [] };
  const make = async (name: string, over: Record<string, unknown> = {}) => String((await WaLeadListModel.create({ name, ...over }))._id);

  it('hold whoever was put in one by hand, or whoever its saved filter matches now', async () => {
    const picked = await make('Picked');
    const smart = await make('Smart', { kind: 'SMART', filter: inGoa });
    const ai = await make('From AI', { kind: 'AI', filter: { match: 'ALL', rules: [{ field: 'tags', op: 'in', values: ['runner'] }], groups: [] } });
    await waLead('919876500001', { name: 'Asha', list_ids: [picked] });
    await waLead('919876500002', { name: 'Bina', city: 'Goa' });
    await waLead('919876500003', { name: 'Chitra', tags: ['Runner'] });
    await waLead('919876500004', { name: 'Stranger', connection_key: 'other', city: 'Goa', list_ids: [picked] });

    expect(await wa(isIn('wa_list', picked))).toEqual(['Asha']);
    expect(await wa(isIn('wa_list', smart))).toEqual(['Bina']);
    expect(await wa(isIn('wa_list', ai))).toEqual(['Chitra']);
    expect(await wa(isIn('wa_list', picked, smart))).toEqual(['Asha', 'Bina']);
    expect(await wa(notIn('wa_list', picked, smart))).toEqual(['Chitra']);
    await waLead('919876500005', { name: 'Disha', city: 'GOA' });
    expect(await wa(isIn('wa_list', smart))).toEqual(['Bina', 'Disha']);
  });

  it('one deleted since holds nobody, and can no longer leave anybody out', async () => {
    const reported = jest.spyOn(logs.server, 'warn').mockImplementation(() => undefined);
    try {
      const kept = await make('Kept');
      const gone = await make('Gone');
      await waLead('919876500001', { name: 'Asha', list_ids: [kept] });
      await waLead('919876500002', { name: 'Bina', list_ids: [gone] });
      await WaLeadListModel.deleteOne({ _id: gone });

      expect(await wa(isIn('wa_list', kept, gone))).toEqual(['Asha']);
      expect(await wa(isIn('wa_list', gone))).toEqual([]);
      // Leaving out a list nobody can read any more would let in the very people it kept out.
      expect(await wa(notIn('wa_list', gone))).toEqual([]);
      expect(await wa(notIn('wa_list', kept, gone))).toEqual([]);
      expect(await wa(notIn('wa_list', kept))).toEqual(['Bina']);
      expect(reported).toHaveBeenCalledWith('crmAudience', 'waList', { error: expect.any(Error), list_id: gone });
    } finally {
      reported.mockRestore();
    }
  });

  it('one whose saved filter cannot be read any more holds nobody either', async () => {
    const reported = jest.spyOn(logs.server, 'warn').mockImplementation(() => undefined);
    try {
      const broken = await make('Broken', { kind: 'SMART', filter: { match: 'ALL', rules: [{ field: 'no_such_field', op: 'eq', value: 'x' }], groups: [] } });
      await waLead('919876500001', { name: 'Asha' });
      expect(await wa(isIn('wa_list', broken))).toEqual([]);
      expect(await wa(notIn('wa_list', broken))).toEqual([]);
      expect(reported).toHaveBeenCalled();
    } finally {
      reported.mockRestore();
    }
  });

  it('what is not a list at all is refused before anything is asked', async () => {
    await expect(wa(isIn('wa_list', 'not-an-id'))).rejects.toMatchObject({ message: 'Group 1, filter 1: pick a value from the list' });
  });
});

describe('a saved list of them', () => {
  const interested = isIn('wa_stage', 'INTERESTED');
  const save = (mode?: string, lead_types: typeof EVERY_TYPE = ['WA_USER_LEAD']) =>
    audienceListService.createCrm({ name: 'Interested', owner: 'Asha', mode, definition: define(lead_types, [interested]) });
  const names = async (id: string) => {
    const page = await audienceListService.crmMembersTable(id, true, { page_size: 100, sort_by: 'name', sort_dir: 'asc' });
    expect((await audienceListService.get(id))?.member_count).toBe(page.total);
    expect((await audienceListService.crmCounts(id)).total).toBe(page.total);
    return page.rows.map((row) => row.name);
  };
  const cool = (id: unknown) => WaUserLeadModel.updateOne({ _id: id }, { $set: { stage: 'CONTACTED' } });

  it('that is LIVE follows them, and lets a deleted one go', async () => {
    const leaves = await waLead('919876500001', { name: 'Leaves', stage: 'INTERESTED' });
    const deleted = await waLead('919876500002', { name: 'Deleted', stage: 'INTERESTED' });
    await waLead('919876500003', { name: 'Stays', stage: 'INTERESTED' });
    const saved = await save();
    expect(saved).toMatchObject({ kind: 'CRM', lead_types: ['WA_USER_LEAD'], member_count: 3 });
    await cool(leaves._id);
    await deleted.deleteOne();
    await waLead('919876500004', { name: 'Joins', stage: 'INTERESTED' });
    expect(await names(saved.id)).toEqual(['Joins', 'Stays']);
  });

  it('that is FIXED holds who matched when it was saved, beside leads of other kinds', async () => {
    const changed = await waLead('919876500001', { name: 'Changed', stage: 'INTERESTED' });
    const deleted = await waLead('919876500002', { name: 'Deleted', stage: 'INTERESTED' });
    await venue('Cafe');
    const saved = await save('FIXED', ['VENUE_LEAD', 'WA_USER_LEAD']);
    expect(saved).toMatchObject({ mode: 'FIXED', lead_types: ['VENUE_LEAD', 'WA_USER_LEAD'], member_count: 3 });
    expect(await AudienceMemberModel.countDocuments({ list_id: saved.id, entity_type: 'WA_USER_LEAD' })).toBe(2);

    await cool(changed._id);
    await deleted.deleteOne();
    await waLead('919876500003', { name: 'Late', stage: 'INTERESTED' });
    expect(await names(saved.id)).toEqual(['Cafe', 'Changed']);
    expect((await audienceListService.leads(saved.id)).map((lead) => lead.lead_type).sort()).toEqual(['VENUE_LEAD', 'WA_USER_LEAD']);
    expect((await audienceListService.leads(saved.id)).flatMap((lead) => lead.contacts ?? []).map((one) => one.whatsapp_number).filter(Boolean)).toEqual(['+919876500001']);
  });

  it('that only grows gains new ones and keeps the old', async () => {
    const first = await waLead('919876500001', { name: 'First', stage: 'INTERESTED' });
    const saved = await save('GROWING');
    await cool(first._id);
    await waLead('919876500002', { name: 'Late', stage: 'INTERESTED' });
    await audienceListService.growAll();
    expect(await names(saved.id)).toEqual(['First', 'Late']);
  });

  it('is copied as it stands', async () => {
    const first = await waLead('919876500001', { name: 'First', stage: 'INTERESTED' });
    const copy = await audienceListService.duplicateAsFixed((await save()).id, 'Frozen');
    await cool(first._id);
    expect(copy).toMatchObject({ mode: 'FIXED', lead_types: ['WA_USER_LEAD'], member_count: 1 });
    expect(await names(copy.id)).toEqual(['First']);
  });
});
