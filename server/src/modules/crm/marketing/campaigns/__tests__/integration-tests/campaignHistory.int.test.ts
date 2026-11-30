jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn(async () => '') }));

import mongoose, { Types } from 'mongoose';
import { contact, venue, waLead } from '../../../crmAudience/__tests__/fixtures';
import { EmailCampaignRecipientModel, type EmailCampaignRecipientDoc } from '../../../emailCampaignRecipient.model';
import { MarketingCampaignModel } from '../../../marketing.model';
import { WaCampaignModel } from '../../../waCampaign.model';
import { WaCampaignRecipientModel, type WaCampaignRecipientDoc } from '../../../waCampaignRecipient.model';
import { CampaignEventModel } from '../../campaignEvent.model';
import { accountKeys, leadKeys, personCampaignEvents, personCampaignSummary, personCampaigns, personEvents } from '../../campaignHistory';
import { ago, member } from '../helpers';

/** Every campaign one person was part of: as the account or lead they are, and by the address or number they were reached on. */

beforeAll(() => Promise.all(Object.values(mongoose.models).map((model) => model.init())), 60_000);

const HOUR = 3_600_000;
let seq = 0;
const emailRow = (campaign_id: string, over: Partial<EmailCampaignRecipientDoc> = {}) => {
  seq += 1;
  return EmailCampaignRecipientModel.create({ campaign_id, key: `k${seq}`, slot: `s${seq}`, email: `other${seq}@x.com`, person_type: 'USER', person_id: new Types.ObjectId(), status: 'SENT', sent_at: ago(HOUR), ...over });
};
const waRow = (campaign_id: string, over: Partial<WaCampaignRecipientDoc> = {}) => {
  seq += 1;
  return WaCampaignRecipientModel.create({ campaign_id, slot: `s${seq}`, destination: `9190000${String(seq).padStart(5, '0')}`, person_type: 'USER', person_id: new Types.ObjectId(), status: 'SENT', sent_at: ago(HOUR), ...over });
};
const when = (model: typeof EmailCampaignRecipientModel | typeof WaCampaignRecipientModel, id: Types.ObjectId, at: Date) =>
  model.collection.updateOne({ _id: id }, { $set: { created_at: at } });
const email = (campaign_id: string) => MarketingCampaignModel.create({ campaign_id, name: campaign_id, audience: 'ALL_USERS', subject: 'Hi there', mjml: 'x', status: 'SENT' });

describe('who they are', () => {
  it('an account is its address and its number', async () => {
    const ana = await member({ email: 'ana@x.com', phone: '9876500001' });
    expect(await accountKeys(String(ana._id))).toEqual({ type: 'USER', id: String(ana._id), emails: ['ana@x.com'], numbers: ['919876500001'], user_id: String(ana._id) });
    for (const id of ['nope', String(new Types.ObjectId())]) await expect(accountKeys(id)).rejects.toMatchObject({ message: 'That person was not found', extensions: { code: 'NOT_FOUND' } });
  });

  it('a lead is its contacts, and the account it has when it has one', async () => {
    const ana = await member({ email: 'one@x.com' });
    const lead = await venue('One', { contacts: [contact({ email: 'one@x.com' }), contact({ email: 'two@x.com' })] });
    expect(await leadKeys('VENUE_LEAD', String(lead._id))).toEqual({ type: 'VENUE_LEAD', id: String(lead._id), emails: ['one@x.com', 'two@x.com'], numbers: [], user_id: String(ana._id) });
    const phone = await waLead('919876500009', { name: 'Wa' });
    expect(await leadKeys('WA_USER_LEAD', String(phone._id))).toEqual({ type: 'WA_USER_LEAD', id: String(phone._id), emails: [], numbers: ['919876500009'], user_id: null });
    for (const id of ['nope', String(new Types.ObjectId())]) await expect(leadKeys('VENUE_LEAD', id)).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
  });
});

describe('their campaigns', () => {
  it('on every channel, newest first, each once, by who they are and by what they were reached on', async () => {
    const ana = await member({ email: 'ana@x.com', phone: '9876500001' });
    const person = { person_type: 'USER' as const, person_id: ana._id };
    await email('mail');
    await WaCampaignModel.create({ campaign_id: 'wa', name: 'wa', wa_campaign_name: 'x', audience: 'ALL_USERS', status: 'SENT' });
    const sent = await emailRow('mail', person);
    const twice = await emailRow('mail', { ...person, status: 'SKIPPED', reason_code: 'DUPLICATE' });
    const byAddress = await emailRow('gone', { email: 'ana@x.com', person_type: 'SUBSCRIBER', person_id: null });
    const byNumber = await waRow('wa', { destination: '919876500001', person_type: null, person_id: null, name: 'Ana' });
    await when(EmailCampaignRecipientModel, sent._id, ago(3 * HOUR));
    await when(EmailCampaignRecipientModel, twice._id, ago(1 * HOUR));
    await when(EmailCampaignRecipientModel, byAddress._id, ago(4 * HOUR));
    await when(WaCampaignRecipientModel, byNumber._id, ago(2 * HOUR));
    await emailRow('mail');
    await waRow('wa');

    const keys = await accountKeys(String(ana._id));
    const { rows, total, page, page_size } = await personCampaigns(keys, null, null, false);
    expect([total, page, page_size]).toEqual([3, 1, 25]);
    expect(rows.map((row) => [row.channel, row.campaign_id, row.title, row.campaign?.id ?? null, row.recipient.id])).toEqual([
      ['WHATSAPP', 'wa', 'wa', 'wa', String(byNumber._id)],
      ['EMAIL', 'mail', 'mail', 'mail', String(sent._id)],
      // Since deleted: still part of their history.
      ['EMAIL', 'gone', '', null, String(byAddress._id)],
    ]);
    expect((await personCampaigns(keys, { page: 2, page_size: 2 }, null, false)).rows.map((row) => row.campaign_id)).toEqual(['gone']);
    expect((await personCampaigns(keys, null, ['WHATSAPP'], false)).total).toBe(1);
    expect((await personCampaigns(keys, null, [], false)).total).toBe(3);
  });

  it('the one that was sent is the story, whichever row is read first', async () => {
    const ana = await member({ email: 'ana@x.com' });
    const person = { person_type: 'USER' as const, person_id: ana._id };
    await email('mail');
    const skipped = await emailRow('mail', { ...person, status: 'SKIPPED', reason_code: 'DUPLICATE' });
    const sent = await emailRow('mail', person);
    await when(EmailCampaignRecipientModel, skipped._id, ago(HOUR));
    await when(EmailCampaignRecipientModel, sent._id, ago(2 * HOUR));
    const keys = await accountKeys(String(ana._id));
    expect((await personCampaigns(keys, null, null, false)).rows.map((row) => row.recipient.id)).toEqual([String(sent._id)]);
    await when(EmailCampaignRecipientModel, sent._id, ago(HOUR / 2));
    expect((await personCampaigns(keys, null, null, false)).rows.map((row) => row.recipient.id)).toEqual([String(sent._id)]);
  });

  it('a lead’s address is hidden when it is asked to be', async () => {
    const lead = await venue('One', { contacts: [contact({ email: 'one@x.com' })] });
    await emailRow('mail', { email: 'one@x.com', person_type: 'VENUE_LEAD', person_id: lead._id });
    const keys = await leadKeys('VENUE_LEAD', String(lead._id));
    expect((await personCampaigns(keys, null, null, true)).rows[0].recipient.address).not.toBe('one@x.com');
    expect((await personCampaigns(keys, null, null, false)).rows[0].recipient.address).toBe('one@x.com');
  });

  it('in a few figures', async () => {
    const ana = await member({ email: 'ana@x.com', phone: '9876500001' });
    const person = { person_type: 'USER' as const, person_id: ana._id };
    const keys = await accountKeys(String(ana._id));
    expect(await personCampaignSummary(keys)).toEqual({ campaigns: 0, sent: 0, opened: 0, clicked: 0, unsubscribed: 0, conversions: 0, revenue: 0, last_at: null, by_channel: [] });
    await emailRow('a', { ...person, opened_at: ago(50), clicked_at: ago(40), conversions: 2, revenue: 100 });
    await emailRow('b', { ...person, status: 'SKIPPED', reason_code: 'OPTED_OUT', sent_at: null });
    await waRow('c', { ...person, read_at: ago(50), unsubscribed_at: ago(40), conversions: 1, revenue: 50 });
    expect(await personCampaignSummary(keys)).toEqual({
      campaigns: 3,
      sent: 2,
      opened: 2,
      clicked: 1,
      unsubscribed: 1,
      conversions: 3,
      revenue: 150,
      last_at: expect.any(String),
      by_channel: [{ channel: 'EMAIL', count: 2 }, { channel: 'WHATSAPP', count: 1 }],
    });
  });

  it('what they did with one, only when it is theirs', async () => {
    const ana = await member({ email: 'ana@x.com' });
    const row = await emailRow('mail', { person_type: 'USER', person_id: ana._id });
    const other = await emailRow('mail');
    for (const recipient_id of [row._id, other._id]) await CampaignEventModel.create({ channel: 'EMAIL', campaign_id: 'mail', recipient_id, kind: 'CLICKED', source: 'LINK', link_index: 0, url: 'https://duncit.com', at: ago(50) });
    const keys = await accountKeys(String(ana._id));
    expect(await personCampaignEvents(keys, String(row._id))).toMatchObject([{ kind: 'CLICKED', url: 'https://duncit.com', recipient_id: String(row._id) }]);
    await expect(personCampaignEvents(keys, String(other._id))).rejects.toMatchObject({ message: 'That campaign is not one of theirs', extensions: { code: 'NOT_FOUND' } });
    expect(await personEvents('nope')).toEqual([]);
  });
});
