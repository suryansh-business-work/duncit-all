jest.mock('@modules/platform/aisensy/aisensy.gateway', () => ({
  ...jest.requireActual('@modules/platform/aisensy/aisensy.gateway'),
  isAisensyConfigured: jest.fn(),
}));
jest.mock('@modules/platform/aisensy/aisensy.project', () => ({
  ...jest.requireActual('@modules/platform/aisensy/aisensy.project'),
  isProjectApiConfigured: jest.fn(),
  listCampaigns: jest.fn(),
  listTemplates: jest.fn(),
}));

import mongoose, { Types } from 'mongoose';
import { makeContext } from '@test/harness';
import { UserModel } from '@modules/access/user/user.model';
import { leadMoveResolvers } from '@modules/crm/leadMove/leadMove.resolver';
import { isAisensyConfigured } from '@modules/platform/aisensy/aisensy.gateway';
import { listCampaigns, listTemplates } from '@modules/platform/aisensy/aisensy.project';
import { aisensyService } from '@modules/platform/aisensy/aisensy.service';
import { WaPreferenceModel } from '@modules/platform/whatsapp/waPreference.model';
import { audienceListService } from '../../audienceList.service';
import { WaCampaignModel } from '../../waCampaign.model';
import { WaCampaignRecipientModel } from '../../waCampaignRecipient.model';
import { waCampaignService } from '../../waCampaign.service';
import { contact, creator, define, host, rewrite, venue } from '../../crmAudience/__tests__/fixtures';

/**
 * A WhatsApp campaign to a list of CRM leads: whatever way an operator typed a
 * number, it is written to once and in full; what happened is kept against the
 * lead; and a retry goes back to the same leads as they are now.
 */

const realSetTimeout = globalThis.setTimeout;
const pause = (ms: number) => new Promise((resolve) => realSetTimeout(resolve, ms));

beforeAll(() => Promise.all(Object.values(mongoose.models).map((model) => model.init())), 60_000);
beforeEach(() => {
  jest.mocked(isAisensyConfigured).mockResolvedValue(true);
  jest.mocked(listCampaigns).mockResolvedValue([{ name: 'venue_offer', status: 'LIVE', template_name: 'venue_tpl', type: 'API', media_url: '', media_filename: '' }]);
  jest.mocked(listTemplates).mockResolvedValue([
    {
      id: 'tpl_1',
      name: 'venue_tpl',
      status: 'APPROVED',
      category: 'MARKETING',
      language: 'en',
      body: 'Hi {{1}}, an offer in {{2}}',
      param_count: 2,
      header: '',
      header_format: '',
      needs_media: false,
      footer: '',
      buttons: [],
      cta_buttons: [],
    },
  ]);
  jest.spyOn(aisensyService, 'send').mockResolvedValue({ ok: true, submitted_message_id: 'msg', message: 'ok' });
});
afterEach(() => jest.restoreAllMocks());

const sends = () => jest.mocked(aisensyService.send).mock.calls.map(([input]) => input);
const listOf = () => audienceListService.createCrm({ name: 'Leads', owner: 'Asha', definition: define(['VENUE_LEAD', 'HOST_LEAD', 'CREATOR_LEAD']) });
const blast = async (audience_list_id: string) =>
  waCampaignService.send({ name: 'Venue blast', wa_campaign_name: 'venue_offer', audience: 'AUDIENCE_LIST', audience_list_id, template_params: ['{{first_name}}', '{{city}}'] });

async function finished(campaignId: string) {
  for (let i = 0; i < 250; i += 1) {
    const doc = await WaCampaignModel.findOne({ campaign_id: campaignId }).lean();
    if (doc && doc.status !== 'SENDING') return doc;
    await pause(20);
  }
  throw new Error(`campaign ${campaignId} never finished`);
}
const rows = (campaign_id: string) => WaCampaignRecipientModel.find({ campaign_id }).sort({ name: 1 }).lean();
const byPhone = (name: string, mobile_number: string, over: Record<string, unknown> = {}) => venue(name, { contacts: [contact({ name, mobile_number })], ...over });

describe('the numbers', () => {
  it.each([
    ['9876500001', '919876500001'],
    ['98765 00001', '919876500001'],
    ['+91 98765-00001', '919876500001'],
    ['098765 00001', '919876500001'],
    ['0091 9876500001', '919876500001'],
    ['919876500001', '919876500001'],
    ['+1 (415) 555-2671', '14155552671'],
    // Country code and all, some numbers are ten digits long: still complete, not an Indian mobile.
    ['+65 9123 4567', '6591234567'],
    ['+47 412 34 567', '4741234567'],
  ])('%p goes to %p', async (typed, destination) => {
    await byPhone('Asha Rao', typed);
    const { id } = await listOf();
    expect(await waCampaignService.reach('AUDIENCE_LIST', { audience_list_id: id })).toBe(1);
    const out = await blast(id);
    expect(await finished(out.campaign_id)).toMatchObject({ status: 'SENT', sent_count: 1 });
    expect(sends().map((input) => input.destination)).toEqual([destination]);
  });

  it('the contact’s WhatsApp number is used before any mobile', async () => {
    await host('Asha', { contacts: [contact({ mobile_number: '9876500001' }), contact({ name: 'Bina Shah', whatsapp_number: '9876500002' })] });
    const { id } = await listOf();
    await finished((await blast(id)).campaign_id);
    expect(sends().map((input) => [input.destination, input.user_name, input.template_params])).toEqual([['919876500002', 'Bina Shah', ['Bina', 'Pune']]]);
  });

  it('one that cannot be dialled is skipped with the reason, and is not counted as reach', async () => {
    await byPhone('Short', '12345');
    await byPhone('Words', 'call the office');
    await byPhone('Fine', '9876500001');
    const { id } = await listOf();
    expect(await waCampaignService.reach('AUDIENCE_LIST', { audience_list_id: id })).toBe(1);
    const out = await blast(id);
    const done = await finished(out.campaign_id);
    expect(done).toMatchObject({ status: 'SENT', sent_count: 1 });
    expect(sends().map((input) => input.destination)).toEqual(['919876500001']);
    const short = (await rows(out.campaign_id)).find((row) => row.name === 'Short');
    expect(short).toMatchObject({ status: 'SKIPPED', reason: 'No WhatsApp number with a country code' });
  });
});

describe('a send', () => {
  it('writes to each number once, however many leads share it, and keeps the lead it was for', async () => {
    const first = await byPhone('First', '+91 98765 00001');
    await host('Same Number', { contacts: [contact({ whatsapp_number: '098765-00001' })] });
    const other = await creator('Other', { contacts: [contact({ name: 'Other', mobile_number: '9876500002' })] });
    await venue('No Number', { contacts: [contact({ email: 'a@x.com' })] });
    const { id } = await listOf();
    expect(await waCampaignService.reach('AUDIENCE_LIST', { audience_list_id: id })).toBe(2);

    const out = await blast(id);
    expect(await finished(out.campaign_id)).toMatchObject({ status: 'SENT', recipient_count: 2, sent_count: 2 });
    expect((await rows(out.campaign_id)).map(({ name, destination, status, user_id, lead_type, lead_id }) => ({ name, destination, status, user_id, lead_type, lead_id }))).toEqual([
      { name: 'First', destination: '919876500001', status: 'SENT', user_id: null, lead_type: 'VENUE_LEAD', lead_id: first._id },
      { name: 'Other', destination: '919876500002', status: 'SENT', user_id: null, lead_type: 'CREATOR_LEAD', lead_id: other._id },
    ]);
  });

  it('fills the message from the lead, under the lead’s name when its contact has none', async () => {
    await venue('Clay Studio Pune', { city: 'Goa', contacts: [contact({ name: '', mobile_number: '9876500001' })] });
    const { id } = await listOf();
    await finished((await blast(id)).campaign_id);
    expect(sends()[0]).toMatchObject({ user_name: 'Clay Studio Pune', template_params: ['Clay', 'Goa'] });
  });

  it('skips a lead with nothing to fill a variable with, and one whose number opted out', async () => {
    await host('No City', { city: '', contacts: [contact({ name: 'No City', mobile_number: '9876500001' })] });
    await byPhone('Left', '98765 00002');
    await byPhone('In', '9876500003');
    await WaPreferenceModel.create({ destination: '919876500002', opted_out: ['marketing'] });
    const { id } = await listOf();
    const out = await blast(id);
    expect(await finished(out.campaign_id)).toMatchObject({ status: 'SENT', sent_count: 1, skipped_count: 2 });
    expect((await rows(out.campaign_id)).map(({ name, status, reason }) => [name, status, reason])).toEqual([
      ['In', 'SENT', ''],
      ['Left', 'SKIPPED', 'Recipient opted out of marketing WhatsApp'],
      ['No City', 'SKIPPED', 'No value for {{city}}'],
    ]);
  });

  it('to a list of members is what it always was: accounts, with no lead on the row', async () => {
    const user = await UserModel.create({
      auth: { email: 'wa@x.com', phone: { extension: '+91', number: '9876500009' } },
      profile: { first_name: 'Asha', city: 'Pune' },
      metadata: { status: 'ACTIVE' },
    });
    const list = await audienceListService.create({ name: 'Members', owner: 'Asha' });
    const out = await blast(list.id);
    await finished(out.campaign_id);
    const [row] = await rows(out.campaign_id);
    expect(row).toMatchObject({ status: 'SENT', destination: '919876500009', lead_type: null, lead_id: null });
    expect(String(row.user_id)).toBe(String(user._id));
  });

  it('to a list deleted since fails, saying so', async () => {
    const { id } = await listOf();
    await audienceListService.remove(id);
    const out = await blast(id);
    expect(await finished(out.campaign_id)).toMatchObject({ status: 'FAILED', error: 'Audience list not found' });
    expect(sends()).toEqual([]);
  });
});

describe('a retry', () => {
  const retried = async (campaignId: string) => {
    await waCampaignService.retry(campaignId);
    return finished(campaignId);
  };

  it('goes back to the leads it did not reach, as they are now, and only to those', async () => {
    const wrong = await byPhone('Wrong', '12345');
    await byPhone('Right', '9876500001');
    const deleted = await byPhone('Deleted', '123');
    const { id } = await listOf();
    const out = await blast(id);
    expect(await finished(out.campaign_id)).toMatchObject({ status: 'SENT', sent_count: 1, skipped_count: 2 });

    await rewrite('VENUE_LEAD', wrong._id, { 'contacts.0.mobile_number': '9876500007' });
    await deleted.deleteOne();
    await byPhone('New Since', '9876500008');
    jest.mocked(aisensyService.send).mockClear();

    expect(await retried(out.campaign_id)).toMatchObject({ status: 'SENT', sent_count: 2, skipped_count: 1 });
    expect(sends().map((input) => input.destination)).toEqual(['919876500007']);
    const after = await rows(out.campaign_id);
    // Still one row per lead it walked: nobody who joined since is pulled in.
    expect(after.map(({ name, status, attempts }) => [name, status, attempts])).toEqual([
      ['Deleted', 'SKIPPED', 1],
      ['Right', 'SENT', 1],
      ['Wrong', 'SENT', 2],
    ]);
    expect(after[2].destination).toBe('919876500007');
  });

  it('tells two leads apart by the lead, not by the number they had', async () => {
    const one = await byPhone('One', '111');
    const two = await byPhone('Two', '222');
    const { id } = await listOf();
    const out = await blast(id);
    await finished(out.campaign_id);
    await rewrite('VENUE_LEAD', one._id, { 'contacts.0.mobile_number': '9876500001' });
    await rewrite('VENUE_LEAD', two._id, { 'contacts.0.mobile_number': '9876500002' });
    await retried(out.campaign_id);
    const after = await rows(out.campaign_id);
    expect(after.map((row) => [String(row.lead_id), row.destination])).toEqual([
      [String(one._id), '919876500001'],
      [String(two._id), '919876500002'],
    ]);
  });

  it('finds a lead that moved to another type since', async () => {
    const lead = await byPhone('Moved', '12345');
    const { id } = await listOf();
    const out = await blast(id);
    expect(await finished(out.campaign_id)).toMatchObject({ status: 'FAILED' });
    await leadMoveResolvers.Mutation.moveCrmLeads(null, { input: { from: 'VENUE_LEAD', to: 'HOST_LEAD', lead_ids: [String(lead._id)] } }, makeContext({ roles: ['CRM_MANAGER'] }));
    await rewrite('HOST_LEAD', lead._id, { 'contacts.0.mobile_number': '9876500001' });

    expect(await retried(out.campaign_id)).toMatchObject({ status: 'SENT', sent_count: 1, error: null });
    expect((await rows(out.campaign_id)).map((row) => [row.lead_type, row.destination])).toEqual([['HOST_LEAD', '919876500001']]);
  });

  it('of a campaign that reached everybody has nobody to go back to', async () => {
    await byPhone('Asha', '9876500001');
    const { id } = await listOf();
    const out = await blast(id);
    await finished(out.campaign_id);
    await expect(waCampaignService.retry(out.campaign_id)).rejects.toThrow('Nothing to retry');
  });

  it('never mistakes one campaign’s lead for another’s row', async () => {
    const lead = await byPhone('Asha', '12345');
    await WaCampaignRecipientModel.create({ campaign_id: 'another', status: 'SKIPPED', name: 'Asha', lead_type: 'VENUE_LEAD', lead_id: lead._id });
    const { id } = await listOf();
    const out = await blast(id);
    await finished(out.campaign_id);
    await rewrite('VENUE_LEAD', lead._id, { 'contacts.0.mobile_number': '9876500001' });
    await retried(out.campaign_id);
    expect((await rows('another')).map((row) => row.status)).toEqual(['SKIPPED']);
    expect(String((await rows(out.campaign_id))[0].lead_id)).toBe(String(new Types.ObjectId(lead._id)));
  });
});
