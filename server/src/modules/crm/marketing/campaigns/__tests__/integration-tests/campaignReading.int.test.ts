jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn(async () => '') }));

import mongoose, { Types } from 'mongoose';
import { audienceListService } from '../../../audienceList.service';
import { define, venue } from '../../../crmAudience/__tests__/fixtures';
import { EmailCampaignRecipientModel, type EmailCampaignRecipientDoc } from '../../../emailCampaignRecipient.model';
import { MarketingCampaignModel } from '../../../marketing.model';
import { WaCampaignModel } from '../../../waCampaign.model';
import { WaCampaignRecipientModel, type WaCampaignRecipientDoc } from '../../../waCampaignRecipient.model';
import { WaPricingModel } from '../../../waPricing.model';
import { CampaignEventModel } from '../../campaignEvent.model';
import { audienceFromCampaign, campaign, campaignDetail, campaignRows, campaignsTable, recipient, recipientsCsv, recipientsTable } from '../../campaignService';
import { RECIPIENT_FILTERS, type RecipientFilter } from '../../campaignStore';
import { storeOf } from '../../campaignStores';
import { emailRecipients } from '../../email/email.store';
import { whatsappRecipients } from '../../whatsapp/whatsapp.store';
import { forgetCampaignSettings } from '../../campaignSettings.service';
import { ago, member, memberList } from '../helpers';

/**
 * Campaigns of every channel read as one: the table, a campaign's own page, who
 * it was for, the file of them, and an audience made out of what they did.
 */

beforeAll(() => Promise.all(Object.values(mongoose.models).map((model) => model.init())), 60_000);
beforeEach(() => forgetCampaignSettings());

const HOUR = 3_600_000;
const owner = { id: String(new Types.ObjectId()), name: 'Asha' };

const emailDoc = (campaign_id: string, over: Record<string, unknown> = {}) =>
  MarketingCampaignModel.create({ campaign_id, name: campaign_id, audience: 'ALL_USERS', subject: 'Hi there', mjml: '<mjml></mjml>', status: 'SENT', engine: 2, ...over });
const waDoc = (campaign_id: string, over: Record<string, unknown> = {}) =>
  WaCampaignModel.create({ campaign_id, name: campaign_id, wa_campaign_name: 'x', audience: 'ALL_USERS', status: 'SENT', engine: 2, ...over });

let seq = 0;
const emailRow = (campaign_id: string, over: Partial<EmailCampaignRecipientDoc> = {}) => {
  seq += 1;
  return EmailCampaignRecipientModel.create({ campaign_id, key: `k${seq}`, slot: `s${seq}`, email: `p${seq}@x.com`, name: `P${seq}`, person_type: 'USER', person_id: new Types.ObjectId(), status: 'SENT', sent_at: ago(HOUR), ...over });
};
const waRow = (campaign_id: string, over: Partial<WaCampaignRecipientDoc> = {}) => {
  seq += 1;
  return WaCampaignRecipientModel.create({ campaign_id, slot: `s${seq}`, destination: `9198765${String(seq).padStart(5, '0')}`, name: `P${seq}`, person_type: 'USER', person_id: new Types.ObjectId(), status: 'SENT', sent_at: ago(HOUR), ...over });
};

describe('the table', () => {
  it('holds every channel’s campaigns, newest first, in one shape', async () => {
    const asha = await member({ first_name: 'Asha', last_name: 'Rao' });
    const list = await memberList('Pune', 'Pune people');
    await emailDoc('mail', {
      description: 'About mail',
      audience: 'AUDIENCE_LIST',
      audience_list_id: list.id,
      audience_snapshot: { name: 'Pune people', kind: 'IN_APP', mode: 'LIVE' },
      created_by: String(asha._id),
      check: { total: 10, reachable: 8, skips: [], at: new Date() },
      sent_count: 6,
      failed_count: 1,
      skipped_count: 2,
      unique_open_count: 4,
      open_count: 9,
      unique_click_count: 3,
      click_count: 5,
      machine_open_count: 2,
      unsubscribe_count: 1,
      conversions: 2,
      revenue: 300.5,
      started_at: ago(HOUR),
      sent_at: ago(HOUR / 2),
    });
    await waDoc('wa', { audience: 'MANUAL_NUMBERS', created_by: asha._id, msg_rate: 1.09, sent_count: 3, delivered_count: 3, read_count: 2, replied_count: 1, unique_click_count: 1, click_count: 2, recipient_count: 4, skipped_count: 1, status: 'PAUSED', error: 'Wallet is empty' });
    await waDoc('draft', { status: 'DRAFT', audience: 'SPECIFIC_USERS' });
    const { rows, total, page, page_size } = await campaignsTable(['EMAIL', 'WHATSAPP', 'INSTAGRAM']);
    expect([total, page, page_size]).toEqual([3, 1, 25]);
    expect(rows.map((row) => row.id)).toEqual(['draft', 'wa', 'mail']);
    expect(rows[2]).toEqual({
      id: 'mail',
      channel: 'EMAIL',
      name: 'mail',
      description: 'About mail',
      state: 'SENT',
      audience: { kind: 'LIST', list_id: list.id, name: 'Pune people', list_kind: 'IN_APP', list_mode: 'LIVE' },
      scheduled_at: null,
      started_at: expect.any(String),
      sent_at: expect.any(String),
      ends_at: null,
      created_at: expect.any(String),
      updated_at: expect.any(String),
      created_by: 'Asha Rao',
      error: null,
      hold_until: null,
      hold_reason: '',
      deleted_posts: 0,
      stats: {
        total: 10,
        reachable: 8,
        pending: 1,
        sent: 6,
        delivered: 6,
        opened: 4,
        clicked: 3,
        replied: 0,
        dismissed: 0,
        unsubscribed: 1,
        skipped: 2,
        failed: 1,
        opens: 9,
        clicks: 5,
        machine_opens: 2,
        conversions: 2,
        revenue: 300.5,
        cost: 0,
        currency: '₹',
      },
      actions: ['RETRY', 'DUPLICATE'],
    });
    expect(rows[1]).toMatchObject({
      channel: 'WHATSAPP',
      state: 'PAUSED',
      audience: { kind: 'NUMBERS', list_id: null, name: '' },
      created_by: 'Asha Rao',
      error: 'Wallet is empty',
      stats: { total: 4, reachable: 4, sent: 3, delivered: 3, opened: 2, replied: 1, clicked: 1, cost: 3.27 },
      actions: ['RESUME', 'CANCEL', 'DUPLICATE'],
    });
    expect(rows[0]).toMatchObject({ audience: { kind: 'PEOPLE' }, created_by: '', actions: ['EDIT', 'LAUNCH', 'DUPLICATE', 'DELETE'] });
  });

  it('is searched, filtered, sorted and paged, and narrowed to one list', async () => {
    const list = await memberList();
    await emailDoc('alpha', { sent_count: 5, audience: 'AUDIENCE_LIST', audience_list_id: list.id });
    await emailDoc('beta', { sent_count: 1, audience: 'NEWSLETTER_SUBSCRIBERS' });
    await waDoc('gamma', { sent_count: 9 });
    const names = async (...args: Parameters<typeof campaignsTable>) => (await campaignsTable(...args)).rows.map((row) => row.name);
    expect(await names(['EMAIL', 'WHATSAPP'], { search: 'et' })).toEqual(['beta']);
    expect(await names(['EMAIL', 'WHATSAPP'], { sort_by: 'sent', sort_dir: 'desc' })).toEqual(['gamma', 'alpha', 'beta']);
    expect(await names(['EMAIL', 'WHATSAPP'], { filters: [{ field: 'channel', op: 'eq', value: 'WHATSAPP' }] })).toEqual(['gamma']);
    expect(await names(['EMAIL', 'WHATSAPP'], { page: 2, page_size: 2, sort_by: 'name', sort_dir: 'asc' })).toEqual(['gamma']);
    expect(await names(['WHATSAPP', 'EMAIL'], null, list.id)).toEqual(['alpha']);
    expect(await names(['EMAIL'], null, 'not-an-id')).toEqual([]);
    expect((await campaignsTable(['EMAIL'], { filters: [{ field: 'name', op: 'eq', value: 'beta' }] })).rows[0].audience.kind).toBe('SUBSCRIBERS');
    // A channel with no store yet is nothing, not an error.
    const none = ['NOPE'] as never;
    expect(await campaignsTable(none)).toEqual({ rows: [], total: 0, page: 1, page_size: 25 });
    expect(await campaignRows(none, {})).toEqual([]);
    expect(() => storeOf('NOPE' as never)).toThrow('That kind of campaign is not available');
  });

  it('reads an older campaign by the figures it had, in the currency that was set', async () => {
    await WaPricingModel.collection.insertOne({ singleton_key: 'whatsapp', currency_symbol: null } as never);
    await MarketingCampaignModel.collection.insertOne({
      campaign_id: 'older',
      name: 'Older',
      channel: 'EMAIL',
      audience: 'AUDIENCE_LIST',
      subject: 'Hi',
      mjml: 'x',
      status: 'SENT',
      recipient_count: 12,
      open_count: 7,
      click_count: 3,
      delivery: { accepted: 11, rejected: 1 },
      sent_at: new Date('2026-01-01T10:00:00Z'),
      created_at: new Date('2026-01-01T09:00:00Z'),
      updated_at: new Date('2026-01-01T10:00:00Z'),
    } as never);
    expect(await campaign('EMAIL', 'older')).toMatchObject({
      started_at: '2026-01-01T10:00:00.000Z',
      created_by: '',
      stats: { total: 12, reachable: 12, sent: 11, delivered: 11, opened: 7, clicked: 3, failed: 1, currency: '₹' },
    });
    await expect(campaign('EMAIL', 'nothing')).rejects.toMatchObject({ message: 'Campaign not found', extensions: { code: 'NOT_FOUND' } });
  });
});

describe('a campaign’s own page', () => {
  it('has the campaign, its audience, why people were left out, its links and what happened when and where', async () => {
    await emailDoc('mail', {
      started_at: ago(HOUR),
      tracked_links: [{ url: 'https://duncit.com/a', kind: 'CTA', click_count: 2 }],
      check: { total: 3, reachable: 2, skips: [{ reason: 'NO_EMAIL', count: 1 }], at: new Date() },
    });
    const row = await emailRow('mail');
    await CampaignEventModel.create({ channel: 'EMAIL', campaign_id: 'mail', recipient_id: row._id, kind: 'CLICKED', source: 'LINK', link_index: 0, at: ago(HOUR / 2), device_type: 'MOBILE' });
    const detail = await campaignDetail('EMAIL', 'mail');
    expect(detail).toMatchObject({
      campaign: { id: 'mail' },
      audience: null,
      skips: [{ reason: 'NO_EMAIL', count: 1 }],
      links: [{ index: 0, url: 'https://duncit.com/a', kind: 'CTA', clicks: 2, people: 1, last_at: expect.any(String) }],
      timeline_unit: 'HOUR',
      timeline: [{ clicked: 1, opened: 0, delivered: 0 }],
      where: { devices: [{ label: 'MOBILE', count: 1 }] },
      heatmap: [{ count: 1 }],
      email: { subject: 'Hi there' },
    });
    await waDoc('wa', { started_at: ago(5 * 24 * HOUR) });
    expect(await campaignDetail('WHATSAPP', 'wa')).toMatchObject({ timeline_unit: 'DAY', timeline: [], whatsapp: { wa_campaign_name: 'x' } });
    await waDoc('draft', { status: 'DRAFT' });
    expect(await campaignDetail('WHATSAPP', 'draft')).toMatchObject({ timeline_unit: 'HOUR' });
  });
});

describe('who it was for', () => {
  const seeEmail = async () => {
    await emailDoc('mail');
    await emailRow('mail', { name: 'Waiting', status: 'PENDING', sent_at: null });
    await emailRow('mail', { name: 'Opened', opened_at: ago(50), open_count: 2 });
    await emailRow('mail', { name: 'Clicked', opened_at: ago(50), clicked_at: ago(40), click_count: 1 });
    await emailRow('mail', { name: 'Left', opened_at: ago(50), unsubscribed_at: ago(30) });
    await emailRow('mail', { name: 'Bought', opened_at: ago(50), clicked_at: ago(40), conversions: 1, revenue: 500 });
    await emailRow('mail', { name: 'Quiet' });
    await emailRow('mail', { name: 'Skipped', status: 'SKIPPED', reason_code: 'NO_EMAIL', sent_at: null });
    await emailRow('mail', { name: 'Failed', status: 'FAILED', reason: 'Refused', sent_at: null });
  };
  const seeWhatsapp = async () => {
    await waDoc('wa');
    await waRow('wa', { name: 'Waiting', status: 'SENDING', sent_at: null });
    await waRow('wa', { name: 'Opened', delivered_at: ago(60), read_at: ago(50) });
    await waRow('wa', { name: 'Clicked', delivered_at: ago(60), read_at: ago(50), clicked_at: ago(40) });
    await waRow('wa', { name: 'Left', delivered_at: ago(60), read_at: ago(50), unsubscribed_at: ago(30) });
    await waRow('wa', { name: 'Bought', delivered_at: ago(60), read_at: ago(50), clicked_at: ago(40), conversions: 1, revenue: 500 });
    await waRow('wa', { name: 'Replied', delivered_at: ago(60), read_at: ago(50), replied_at: ago(40) });
    await waRow('wa', { name: 'Quiet' });
    await waRow('wa', { name: 'Skipped', status: 'SKIPPED', reason_code: 'NO_NUMBER', reason: 'No WhatsApp number', sent_at: null });
    await waRow('wa', { name: 'Failed', status: 'FAILED', reason: 'Refused', sent_at: null });
  };
  const names = async (channel: 'EMAIL' | 'WHATSAPP', id: string, which: RecipientFilter) =>
    (await recipientsTable(channel, id, which, { page_size: 100 }, false)).rows.map((row) => row.name).sort();

  it('by what became of them, in an email', async () => {
    await seeEmail();
    const reached = ['Bought', 'Clicked', 'Left', 'Opened', 'Quiet'];
    const expected: Record<RecipientFilter, string[]> = {
      ALL: ['Bought', 'Clicked', 'Failed', 'Left', 'Opened', 'Quiet', 'Skipped', 'Waiting'],
      PENDING: ['Waiting'],
      SENT: reached,
      DELIVERED: reached,
      OPENED: ['Bought', 'Clicked', 'Left', 'Opened'],
      NOT_OPENED: ['Quiet'],
      CLICKED: ['Bought', 'Clicked'],
      NOT_CLICKED: ['Left', 'Opened', 'Quiet'],
      REPLIED: [],
      UNSUBSCRIBED: ['Left'],
      DISMISSED: [],
      CONVERTED: ['Bought'],
      SKIPPED: ['Skipped'],
      FAILED: ['Failed'],
    };
    for (const which of RECIPIENT_FILTERS) expect([which, await names('EMAIL', 'mail', which)]).toEqual([which, expected[which]]);
  });

  it('by what became of them, on WhatsApp', async () => {
    await seeWhatsapp();
    const delivered = ['Bought', 'Clicked', 'Left', 'Opened', 'Replied'];
    const expected: Record<RecipientFilter, string[]> = {
      ALL: ['Bought', 'Clicked', 'Failed', 'Left', 'Opened', 'Quiet', 'Replied', 'Skipped', 'Waiting'],
      PENDING: ['Waiting'],
      SENT: [...delivered, 'Quiet'].sort(),
      DELIVERED: delivered,
      OPENED: delivered,
      NOT_OPENED: ['Quiet'],
      CLICKED: ['Bought', 'Clicked'],
      NOT_CLICKED: ['Left', 'Opened', 'Quiet', 'Replied'],
      REPLIED: ['Replied'],
      UNSUBSCRIBED: ['Left'],
      DISMISSED: [],
      CONVERTED: ['Bought'],
      SKIPPED: ['Skipped'],
      FAILED: ['Failed'],
    };
    for (const which of RECIPIENT_FILTERS) expect([which, await names('WHATSAPP', 'wa', which)]).toEqual([which, expected[which]]);
  });

  it('a lead’s address is hidden from a seat that cannot read the CRM, which cannot search or sort by it either', async () => {
    await emailDoc('mail');
    await emailRow('mail', { name: 'Lead', email: 'asha@venue.com', person_type: 'VENUE_LEAD', lead_type: 'VENUE_LEAD', lead_id: new Types.ObjectId() });
    await emailRow('mail', { name: 'Account', email: 'bo@x.com' });
    await waDoc('wa');
    await waRow('wa', { name: 'Lead', destination: '919876500099', person_type: 'VENUE_LEAD', lead_type: 'VENUE_LEAD', lead_id: new Types.ObjectId() });
    const addresses = async (channel: 'EMAIL' | 'WHATSAPP', id: string, hide: boolean, search?: string) =>
      (await recipientsTable(channel, id, 'ALL', { search, sort_by: 'name', sort_dir: 'desc' }, hide)).rows.map((row) => row.address);
    expect(await addresses('EMAIL', 'mail', false)).toEqual(['asha@venue.com', 'bo@x.com']);
    const [hidden, account] = await addresses('EMAIL', 'mail', true);
    expect(hidden).not.toContain('asha@venue.com');
    expect(hidden).toContain('@');
    expect(account).toBe('bo@x.com');
    expect(await addresses('EMAIL', 'mail', false, 'asha@')).toEqual(['asha@venue.com']);
    expect(await addresses('EMAIL', 'mail', true, 'asha@')).toEqual([]);
    expect(await addresses('WHATSAPP', 'wa', false, '500099')).toEqual(['919876500099']);
    expect(await addresses('WHATSAPP', 'wa', true, '500099')).toEqual([]);
    expect((await addresses('WHATSAPP', 'wa', true))[0]).not.toContain('98765');
    // Sorting by the address is not offered to them: the default order is used.
    const sorted = await recipientsTable('EMAIL', 'mail', 'ALL', { sort_by: 'address' }, true);
    expect(sorted.rows).toHaveLength(2);
  });

  it('is a page of them when nothing more is asked', async () => {
    await waDoc('wa');
    const row = await waRow('wa', { name: 'Only', opened: true } as never);
    expect(await recipientsTable('WHATSAPP', 'wa', 'ALL', null, false)).toMatchObject({ total: 1, page: 1, rows: [{ name: 'Only' }] });
    expect(await recipient('WHATSAPP', 'wa', String(row._id), false)).toMatchObject({ recipient: { name: 'Only' }, events: [] });
  });

  it('is nobody, for a post: it went to whoever follows the account', async () => {
    const refused = { message: 'A social post has no list of recipients', extensions: { code: 'BAD_USER_INPUT' } };
    await expect(recipientsTable('INSTAGRAM', 'x', 'ALL', null, false)).rejects.toMatchObject(refused);
    await expect(recipientsCsv('X', 'x', 'ALL', false)).rejects.toMatchObject(refused);
  });

  it('one person, with everything they did', async () => {
    await emailDoc('mail');
    const row = await emailRow('mail', { opened_at: ago(50), reason_code: '' });
    await CampaignEventModel.create({ channel: 'EMAIL', campaign_id: 'mail', recipient_id: row._id, kind: 'OPENED', source: 'PIXEL', at: ago(50) });
    await CampaignEventModel.create({ channel: 'EMAIL', campaign_id: 'mail', recipient_id: row._id, kind: 'OPENED', source: 'PIXEL', at: ago(60), machine: true });
    expect(await recipient('EMAIL', 'mail', String(row._id), false)).toMatchObject({
      recipient: { id: String(row._id), status: 'SENT', reason_code: null, opened_at: expect.any(String), clicked_at: null, person_type: 'USER' },
      events: [{ kind: 'OPENED', source: 'PIXEL' }],
    });
    const missing = { message: 'That person is not in this campaign', extensions: { code: 'NOT_FOUND' } };
    await expect(recipient('EMAIL', 'another', String(row._id), false)).rejects.toMatchObject(missing);
    await expect(recipient('EMAIL', 'mail', 'nope', false)).rejects.toMatchObject(missing);
    await expect(recipient('WHATSAPP', 'wa', 'nope', false)).rejects.toMatchObject(missing);
    await expect(recipient('WHATSAPP', 'wa', String(new Types.ObjectId()), false)).rejects.toMatchObject(missing);
  });

  it('a file of them, quoted, with nothing a spreadsheet would run', async () => {
    await emailDoc('mail');
    const opened = new Date('2026-11-30T10:00:00Z');
    await emailRow('mail', { name: '=HYPERLINK("x")', email: 'a@x.com', sent_at: opened, opened_at: opened, open_count: 2, revenue: 12.5, conversions: 1 });
    await emailRow('mail', { name: 'Lead', email: 'asha@venue.com', person_type: 'VENUE_LEAD', status: 'SKIPPED', reason_code: 'OPTED_OUT', sent_at: null });
    const lines = (await recipientsCsv('EMAIL', 'mail', 'ALL', true)).split('\n');
    expect(lines[0]).toBe('"Name","Type","Address","Status","Left out because","Reason","Sent","Delivered","Opened","Opens","Clicked","Clicks","Replied","Unsubscribed","Conversions","Revenue"');
    expect(lines[1]).toBe('"\'=HYPERLINK(""x"")","USER","a@x.com","SENT","","","2026-11-30T10:00:00.000Z","2026-11-30T10:00:00.000Z","2026-11-30T10:00:00.000Z","2","","0","","","1","12.5"');
    expect(lines[2]).toMatch(/^"Lead","VENUE_LEAD","[^"]*","SKIPPED","OPTED_OUT",/);
    expect(lines[2]).not.toContain('asha@venue.com');
    await waDoc('wa');
    await waRow('wa', { name: 'Bo', destination: '919876500001' });
    expect(await recipientsCsv('WHATSAPP', 'wa', 'SENT', false)).toContain('"Bo","USER","919876500001","SENT"');
  });

  it('whether any of them is a lead, and what is theirs by id, address or number', async () => {
    const id = new Types.ObjectId();
    await emailRow('mail', { person_type: 'VENUE_LEAD', person_id: id, lead_type: 'VENUE_LEAD', lead_id: id, email: 'lead@x.com' });
    await emailRow('other', { email: 'lead@x.com', person_id: null });
    expect([await emailRecipients.hasLeads('mail'), await emailRecipients.hasLeads('other')]).toEqual([true, false]);
    const keys = { type: 'VENUE_LEAD' as const, id: String(id), emails: ['lead@x.com'], numbers: ['919876500001'], user_id: null };
    expect((await emailRecipients.ofPerson(keys)).map((row) => row.campaign_id).sort()).toEqual(['mail', 'other']);
    expect((await emailRecipients.ofPerson({ ...keys, emails: [] })).map((row) => row.campaign_id)).toEqual(['mail']);
    expect((await emailRecipients.ofPerson({ ...keys, id: '' })).map((row) => [row.campaign_id, row.person_id]).sort()).toEqual([['mail', String(id)], ['other', null]]);
    expect(await emailRecipients.ofPerson({ ...keys, id: '', emails: [] })).toEqual([]);

    await waRow('wa', { person_type: null, person_id: null, lead_type: 'VENUE_LEAD', lead_id: id, destination: '919000000000', read_at: ago(5) });
    await waRow('wa2', { destination: '919876500001', person_type: null, person_id: null, sent_at: null });
    await WaCampaignRecipientModel.collection.insertOne({ campaign_id: 'bare', destination: '919876500001', name: 'Bare', status: 'SENT', user_id: id, reason: '', created_at: new Date('2026-01-01T00:00:00Z') } as never);
    expect([await whatsappRecipients.hasLeads('wa'), await whatsappRecipients.hasLeads('wa2')]).toEqual([true, false]);
    const rows = await whatsappRecipients.ofPerson(keys);
    expect(rows.map(({ campaign_id, person_type, person_id, open_count }) => ({ campaign_id, person_type, person_id, open_count })).sort((a, b) => a.campaign_id.localeCompare(b.campaign_id))).toEqual([
      { campaign_id: 'bare', person_type: 'USER', person_id: String(id), open_count: 0 },
      { campaign_id: 'wa', person_type: 'VENUE_LEAD', person_id: String(id), open_count: 1 },
      { campaign_id: 'wa2', person_type: 'CONTACT', person_id: null, open_count: 0 },
    ]);
    // A message from before rows kept when they were sent was sent when its row was written.
    expect(rows.find((row) => row.campaign_id === 'bare')).toMatchObject({ sent_at: new Date('2026-01-01T00:00:00Z'), reason_code: '', click_count: 0, conversions: 0, revenue: 0, cost: 0 });
    expect((await whatsappRecipients.ofPerson({ ...keys, type: 'USER', numbers: [] })).map((row) => row.campaign_id)).toEqual(['bare']);
    expect(await whatsappRecipients.ofPerson({ ...keys, id: '', numbers: [] })).toEqual([]);
  });
});

describe('an audience out of what they did', () => {
  it('holds the accounts that did it, fixed, with whose it is', async () => {
    await emailDoc('mail', { name: 'Diwali' });
    const [ana, bo] = [await member({ first_name: 'Ana' }), await member({ first_name: 'Bo' })];
    await emailRow('mail', { person_id: ana._id, clicked_at: ago(5) });
    await emailRow('mail', { person_id: bo._id });
    await emailRow('mail', { person_type: 'SUBSCRIBER', person_id: null, clicked_at: ago(5) });
    const list = await audienceFromCampaign('EMAIL', 'mail', 'CLICKED', '  Clicked Diwali ', owner);
    expect(list).toMatchObject({ name: 'Clicked Diwali', description: 'Diwali', kind: 'IN_APP', mode: 'FIXED', owner: 'Asha' });
    const members = await audienceListService.membersTable(list.id);
    expect(members.rows.map((row) => row.id)).toEqual([String(ana._id)]);
  });

  it('holds the leads when it was mostly for leads', async () => {
    await emailDoc('mail');
    const [one, two] = [await venue('One'), await venue('Two')];
    for (const lead of [one, two]) await emailRow('mail', { person_type: 'VENUE_LEAD', person_id: lead._id, lead_type: 'VENUE_LEAD', lead_id: lead._id });
    await emailRow('mail', { person_id: (await member())._id });
    const list = await audienceFromCampaign('EMAIL', 'mail', 'SENT', 'Venues we wrote to', owner);
    expect(list).toMatchObject({ kind: 'CRM', mode: 'FIXED', lead_types: ['VENUE_LEAD'] });
  });

  it('needs a name, and somebody', async () => {
    await emailDoc('mail');
    await emailRow('mail', { person_type: 'SUBSCRIBER', person_id: null });
    await expect(audienceFromCampaign('EMAIL', 'mail', 'SENT', ' a ', owner)).rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT', field: 'name' } });
    await expect(audienceFromCampaign('EMAIL', 'mail', 'SENT', 'Nobody', owner)).rejects.toMatchObject({ message: 'Nobody in this campaign fits that' });
  });

  it('a list of leads made by hand is still one', async () => {
    const crm = await audienceListService.createCrm({ name: 'Venues', owner: 'Asha', definition: define(['VENUE_LEAD']) });
    expect(crm.kind).toBe('CRM');
  });
});
