jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn(async () => '') }));
jest.mock('@modules/platform/aisensy/aisensy.gateway', () => ({
  ...jest.requireActual('@modules/platform/aisensy/aisensy.gateway'),
  isAisensyConfigured: jest.fn(async () => true),
}));
jest.mock('@modules/platform/aisensy/aisensy.project', () => ({
  ...jest.requireActual('@modules/platform/aisensy/aisensy.project'),
  isProjectApiConfigured: jest.fn(),
  listCampaigns: jest.fn(),
  listTemplates: jest.fn(),
}));
jest.mock('@modules/platform/aisensy/aisensy.insights', () => ({
  ...jest.requireActual('@modules/platform/aisensy/aisensy.insights'),
  aisensyWallet: jest.fn(),
}));

import mongoose from 'mongoose';
import { isAisensyConfigured } from '@modules/platform/aisensy/aisensy.gateway';
import { aisensyWallet } from '@modules/platform/aisensy/aisensy.insights';
import { isProjectApiConfigured, listCampaigns, listTemplates } from '@modules/platform/aisensy/aisensy.project';
import { aisensyService } from '@modules/platform/aisensy/aisensy.service';
import { UserModel } from '@modules/access/user/user.model';
import { audienceListService } from '../../../audienceList.service';
import { define, waLead } from '../../../crmAudience/__tests__/fixtures';
import { WaCampaignModel, type WaCampaignDoc } from '../../../waCampaign.model';
import { WaCampaignRecipientModel } from '../../../waCampaignRecipient.model';
import { WaPricingModel } from '../../../waPricing.model';
import { INTERRUPTED } from '../../campaignEngine';
import { forgetCampaignSettings, updateCampaignSettings } from '../../campaignSettings.service';
import { runWhatsappTick } from '../../campaignTick';
import { forgetWalletChecks, reasonText } from '../../whatsapp/whatsapp.engine';
import { LinkCodeModel } from '../../whatsapp/whatsapp.links';
import { launchWhatsappCampaign, retryWhatsappCampaign, whatsappCampaignById, type WhatsappCampaignInput } from '../../whatsapp/whatsapp.service';
import { forgetWallet } from '../../whatsapp/whatsapp.wallet';
import { member, memberList, runWhatsapp, waRows } from '../helpers';
import { BASE, aisensyCampaign, aisensyTemplate, cta, draftWhatsapp, wallet } from '../whatsappHelpers';

/**
 * A WhatsApp campaign from launch to the last message: each person's own
 * message and links, paid for out of a wallet that is looked at first and while
 * it goes on, and a retry that only goes back to whoever it did not reach.
 */

const sends = () => jest.mocked(aisensyService.send).mock.calls.map(([input]) => input);

beforeAll(() => Promise.all(Object.values(mongoose.models).map((model) => model.init())), 60_000);
beforeEach(() => {
  forgetCampaignSettings();
  forgetWallet();
  forgetWalletChecks();
  jest.mocked(isAisensyConfigured).mockResolvedValue(true);
  jest.mocked(isProjectApiConfigured).mockResolvedValue(true);
  jest.mocked(listCampaigns).mockResolvedValue([aisensyCampaign()]);
  jest.mocked(listTemplates).mockResolvedValue([aisensyTemplate()]);
  jest.mocked(aisensyWallet).mockResolvedValue(wallet());
  let sent = 0;
  jest.spyOn(aisensyService, 'send').mockImplementation(async () => {
    sent += 1;
    return { ok: true, submitted_message_id: `msg-${sent}`, message: 'ok' };
  });
});
afterEach(() => jest.restoreAllMocks());

type Over = Partial<WhatsappCampaignInput>;
const launched = async (over: Over = {}, at: Date | null = null) => launchWhatsappCampaign((await draftWhatsapp(over)).campaign_id, at);
const sent = async (over: Over = {}) => runWhatsapp((await launched(over)).campaign_id);
const reread = (campaign_id: string) => WaCampaignModel.findOne({ campaign_id }).lean<WaCampaignDoc>();
const ana = (over = {}) => member({ first_name: 'Ana', last_name: 'Rao', email: 'ana@x.com', phone: '9876500001', ...over });
const bo = () => member({ first_name: 'Bo', email: 'bo@x.com', phone: '9876500002' });

describe('what a person gets', () => {
  it('their own variables, and a short address of their own for every link in the text', async () => {
    await ana();
    await bo();
    const doc = await sent();
    expect(doc).toMatchObject({ status: 'SENT', sent_count: 2, recipient_count: 2, aisensy_campaign_id: 'as1', wallet_before: 1_000, template_name: 'diwali_tpl', template_category: 'MARKETING', msg_rate: 1.09 });
    expect(doc.tracked_links).toEqual([{ url: 'https://duncit.com/diwali', kind: 'TEXT', click_count: 0 }]);
    const codes = await LinkCodeModel.find({ campaign_id: doc.campaign_id }).lean();
    expect(codes).toHaveLength(2);
    expect(new Set(codes.map((one) => one.code)).size).toBe(2);
    const rows = await waRows(doc.campaign_id);
    const codeOf = (name: string) => codes.find((one) => String(one.recipient_id) === String(rows.find((row) => row.name === name)?._id))?.code;
    expect(sends().map(({ destination, user_name, template_params }) => [destination, user_name, template_params])).toEqual([
      ['919876500001', 'Ana Rao', ['Ana', `${BASE}${codeOf('Ana Rao')}`]],
      ['919876500002', 'Bo', ['Bo', `${BASE}${codeOf('Bo')}`]],
    ]);
    expect(rows[0]).toMatchObject({ status: 'SENT', submitted_message_id: 'msg-1', cost: 1.09, attempts: 1, sent_at: expect.any(Date), template_params: ['Ana', `${BASE}${codeOf('Ana Rao')}`] });
  });

  it('a button of ours with their own code, any other as it was typed, and AiSensy’s own buttons known', async () => {
    jest.mocked(listTemplates).mockResolvedValue([
      aisensyTemplate({ cta_buttons: [cta(`${BASE}{{2}}`), cta('https://maps.test/{{3}}', 3), cta('https://duncit.com/help', 0), { type: 'PHONE_NUMBER', text: 'Call', url: '', url_param: 0 }] }),
    ]);
    await ana();
    const doc = await sent({ buttons: [{ index: 0, url: 'https://duncit.com/book' }, { index: 1, value: 'pune' }] });
    expect(doc.tracked_links.map(({ url, kind }) => [url, kind])).toEqual([
      ['https://duncit.com/diwali', 'TEXT'],
      ['https://duncit.com/book', 'BUTTON'],
      ['https://duncit.com/help', 'CTA'],
    ]);
    const button = await LinkCodeModel.findOne({ campaign_id: doc.campaign_id, link_index: 1 }).lean();
    expect(button?.url).toBe('https://duncit.com/book');
    expect(sends()[0].buttons).toEqual([
      { index: 0, value: button?.code },
      { index: 1, value: 'pune' },
    ]);
  });

  it('a link somebody’s own value brought in is left as it is', async () => {
    await ana({ city: 'https://elsewhere.test/pune' });
    const doc = await sent({ template_params: ['{{first_name}}', '{{city}} or https://duncit.com/a'] });
    const [code] = await LinkCodeModel.find({ campaign_id: doc.campaign_id }).lean();
    expect(sends()[0].template_params).toEqual(['Ana', `https://elsewhere.test/pune or ${BASE}${code.code}`]);
  });

  it('whoever has no name gets what the fallbacks say, filed under their number', async () => {
    const crm = await audienceListService.createCrm({ name: 'Leads', owner: 'Asha', definition: define(['WA_USER_LEAD']) });
    await waLead('919876500005', { name: 'Asha Rao', area: 'Baner' });
    await waLead('919876500006', { name: '', push_name: '', area: 'Indirapuram' });
    const audience = { kind: 'LIST' as const, list_id: crm.id };
    const template_params = ['{{first_name|there}}', '{{record_name|you}} in {{area}}'];
    const doc = await sent({ audience, template_params, include_unnamed: true });
    expect(doc).toMatchObject({ status: 'SENT', sent_count: 2, include_unnamed: true, check: { total: 2, reachable: 2, skips: [] } });
    expect(sends().map((input) => [input.destination, input.user_name, input.template_params])).toEqual([
      ['919876500005', 'Asha Rao', ['Asha', 'Asha Rao in Baner']],
      ['919876500006', '919876500006', ['there', 'you in Indirapuram']],
    ]);
    expect((await waRows(doc.campaign_id)).map(({ name, area, record_name }) => [name, area, record_name])).toEqual([
      ['', 'Indirapuram', ''],
      ['Asha Rao', 'Baner', 'Asha Rao'],
    ]);
  });

  it('a link a fallback brings in, as their own', async () => {
    await ana({ city: '' });
    const doc = await sent({ template_params: ['{{first_name}}', '{{state|https://duncit.com/states}}'] });
    expect(doc.tracked_links).toEqual([{ url: 'https://duncit.com/states', kind: 'TEXT', click_count: 0 }]);
    const [code] = await LinkCodeModel.find({ campaign_id: doc.campaign_id }).lean();
    expect(sends()[0].template_params).toEqual(['Ana', `${BASE}${code.code}`]);
  });

  it('the header file the campaign was built with', async () => {
    jest.mocked(listCampaigns).mockResolvedValue([aisensyCampaign({ media_url: 'https://cdn.test/a.jpg', media_filename: 'a.jpg' })]);
    await ana();
    await sent();
    expect(sends()[0].media).toMatchObject({ url: 'https://cdn.test/a.jpg', filename: 'a.jpg' });
  });

  it('nothing, when a variable of theirs emptied after they were counted', async () => {
    await ana({ city: 'Pune' });
    const doc = await launched({ template_params: ['{{first_name}}', 'in {{city}}'] });
    await updateCampaignSettings({ whatsapp_per_minute: 1 });
    await ana({ email: 'z@x.com', phone: '9876500009' });
    await WaCampaignModel.updateOne({ _id: doc._id }, { $set: { prepared_at: new Date() } });
    await WaCampaignRecipientModel.create({ campaign_id: doc.campaign_id, slot: '919876500001', destination: '919876500001', name: 'Ana', first_name: 'Ana', city: '', person_type: 'USER', status: 'PENDING', attempts: 0 });
    const done = await runWhatsapp(doc.campaign_id);
    expect(done).toMatchObject({ status: 'FAILED', error: 'No message could be delivered: No value for {{city}}' });
    expect(await waRows(doc.campaign_id)).toMatchObject([{ status: 'SKIPPED', reason_code: 'MISSING_VARIABLE', reason: 'No value for {{city}}' }]);
    expect(sends()).toEqual([]);
  });
});

describe('who it was not sent to', () => {
  it('is kept as they are, with the reason in words', async () => {
    const left = await member({ first_name: 'Left', email: 'left@x.com', phone: '9876500003' });
    await ana();
    await waLead('919876500004', { name: 'Absent', number_status: 'NOT_ON_WHATSAPP' });
    const crm = await audienceListService.createCrm({ name: 'Leads', owner: 'Asha', definition: define(['WA_USER_LEAD']) });
    await waLead('919876500005', { name: 'Fine' });
    const out = await memberList();
    const doc = await sent({ audience: { kind: 'LIST', list_id: crm.id, exclude_list_ids: [] }, template_params: ['{{first_name}}', 'x'] });
    expect(doc).toMatchObject({ check: { total: 2, reachable: 1, skips: [{ reason: 'NOT_ON_WHATSAPP', count: 1 }] }, recipient_count: 2 });
    expect((await waRows(doc.campaign_id)).map(({ name, status, reason, lead_type }) => [name, status, reason, lead_type])).toEqual([
      ['Absent', 'SKIPPED', 'This number is not on WhatsApp', 'WA_USER_LEAD'],
      ['Fine', 'SENT', '', 'WA_USER_LEAD'],
    ]);
    await expect(launched({ audience: { kind: 'ALL_USERS', exclude_list_ids: [out.id] } })).rejects.toMatchObject({ message: 'Nobody in this audience can be reached on WhatsApp' });
    expect(left.profile?.first_name).toBe('Left');
  });

  it('is kept by its place when it is a typed number nobody could dial', async () => {
    const numbers = [
      { name: 'Short', extension: '91', number: '1234567890' },
      { name: 'Short Too', extension: '91', number: '1234567890' },
      { name: 'Fine', extension: '91', number: '9876500001' },
    ];
    const doc = await sent({ audience: { kind: 'NUMBERS', numbers } });
    expect((await waRows(doc.campaign_id)).map(({ name, status, reason_code, person_type }) => [name, status, reason_code, person_type])).toEqual([
      ['Fine', 'SENT', '', 'CONTACT'],
      ['Short', 'SKIPPED', 'INVALID_NUMBER', 'CONTACT'],
      ['Short Too', 'SKIPPED', 'INVALID_NUMBER', 'CONTACT'],
    ]);
  });

  it('has words for every reason, and for the variable that was missing', () => {
    const person = { first_name: 'Ana', last_name: '', city: '', state: '' } as never;
    const doc = { template_params: ['{{city}}'] };
    expect(reasonText('MISSING_VARIABLE', doc, person)).toBe('No value for {{city}}');
    expect(reasonText('MISSING_VARIABLE', { template_params: [] }, person)).toBe('');
    expect(reasonText('EXCLUDED', doc, person)).toBe('In a list this campaign leaves out');
    expect(reasonText('NO_EMAIL', doc, person)).toBe('');
  });
});

describe('a message AiSensy refuses', () => {
  it('is that person’s, with its words, and the rest go on', async () => {
    await ana();
    await bo();
    jest.mocked(aisensyService.send).mockRejectedValueOnce(new Error('Template paused')).mockResolvedValueOnce({ ok: true, submitted_message_id: 'm', message: 'ok' });
    const doc = await sent();
    expect(doc).toMatchObject({ status: 'SENT', sent_count: 1, failed_count: 1 });
    expect((await waRows(doc.campaign_id))[0]).toMatchObject({ name: 'Ana Rao', status: 'FAILED', reason: 'Template paused', cost: 0, sent_at: null });
  });

  it('for no reason it gives is still one that failed', async () => {
    await ana();
    jest.mocked(aisensyService.send).mockRejectedValueOnce('nothing');
    expect(await sent()).toMatchObject({ status: 'FAILED', error: 'No message could be delivered: Send failed' });
  });
});

describe('an audience that cannot be read', () => {
  it('fails the campaign with the reason, or with the plain fact when there is none', async () => {
    await ana();
    const doc = await launched();
    const find = jest.spyOn(UserModel, 'find').mockImplementation(() => {
      throw 'nothing'; // eslint-disable-line no-throw-literal
    });
    expect(await runWhatsapp(doc.campaign_id)).toMatchObject({ status: 'FAILED', error: 'Something went wrong while sending' });
    find.mockRestore();
    expect(sends()).toEqual([]);
  });
});

describe('the wallet', () => {
  it('is checked before it starts: a campaign it cannot pay for is refused, and goes when it can', async () => {
    await ana();
    jest.mocked(aisensyWallet).mockResolvedValue(wallet({ balance: 0.5 }));
    const { campaign_id } = await draftWhatsapp();
    await expect(launchWhatsappCampaign(campaign_id, null)).rejects.toMatchObject({ message: 'The AiSensy wallet has ₹0.5 and this campaign costs about ₹1.09. Add credit first.' });
    expect(await reread(campaign_id)).toMatchObject({ status: 'DRAFT' });
    // Later is another day: the wallet is looked at again when it goes.
    expect(await launchWhatsappCampaign(campaign_id, new Date(Date.now() + 3_600_000))).toMatchObject({ status: 'SCHEDULED' });
    await updateCampaignSettings({ whatsapp_block_low_wallet: false });
    expect(await launched()).toMatchObject({ status: 'SENDING' });
  });

  it('that runs out pauses the campaign and says what is missing; it goes on once there is credit', async () => {
    await ana();
    await bo();
    const doc = await launched();
    jest.mocked(aisensyWallet).mockResolvedValue(wallet({ balance: 1.5 }));
    expect(await runWhatsapp(doc.campaign_id)).toMatchObject({ status: 'PAUSED', error: 'The AiSensy wallet has ₹1.5 and the 2 messages left cost about ₹2.18. Add credit, then resume.' });
    expect(sends()).toEqual([]);
    jest.mocked(aisensyWallet).mockResolvedValue(wallet());
    await WaCampaignModel.updateOne({ _id: doc._id }, { $set: { status: 'SENDING' } });
    expect(await runWhatsapp(doc.campaign_id)).toMatchObject({ status: 'SENT', sent_count: 2 });
  });

  it('is looked at again only every few minutes, never for a free message, and never when there is nobody left', async () => {
    await ana();
    await bo();
    await updateCampaignSettings({ whatsapp_per_minute: 6 });
    const doc = await launched();
    jest.mocked(aisensyWallet).mockClear();
    await runWhatsappTick();
    // Once as the send was prepared, once at the gate.
    expect(aisensyWallet).toHaveBeenCalledTimes(2);
    await runWhatsappTick();
    expect(aisensyWallet).toHaveBeenCalledTimes(2);
    expect(await reread(doc.campaign_id)).toMatchObject({ status: 'SENT' });

    await WaPricingModel.updateOne({ singleton_key: 'whatsapp' }, { $set: { marketing_per_msg: 0 } });
    const free = await launched({ name: 'Free one' });
    jest.mocked(aisensyWallet).mockClear();
    await runWhatsapp(free.campaign_id);
    expect(aisensyWallet).toHaveBeenCalledTimes(1);
  });

  it('that cannot be read stops nothing', async () => {
    await ana();
    jest.mocked(aisensyWallet).mockRejectedValue(new Error('AiSensy is down'));
    expect(await sent()).toMatchObject({ status: 'SENT', wallet_before: null });
  });

  it('is left alone while somebody else has the last messages in hand', async () => {
    await ana();
    const doc = await launched();
    await runWhatsappTick();
    await WaCampaignModel.updateOne({ _id: doc._id }, { $set: { status: 'SENDING', sent_at: null } });
    await WaCampaignRecipientModel.updateMany({ campaign_id: doc.campaign_id }, { $set: { status: 'SENDING', claimed_at: new Date() } });
    forgetWalletChecks();
    jest.mocked(aisensyWallet).mockClear();
    await runWhatsappTick();
    expect(aisensyWallet).not.toHaveBeenCalled();
    expect(await reread(doc.campaign_id)).toMatchObject({ status: 'SENDING' });
  });
});

describe('what it keeps about AiSensy', () => {
  it('goes out without the campaign’s id when AiSensy cannot be read, and says nothing is known of its wallet', async () => {
    await ana();
    const doc = await launched();
    jest.mocked(listCampaigns).mockRejectedValue(new Error('down'));
    jest.mocked(isProjectApiConfigured).mockResolvedValue(false);
    expect(await runWhatsapp(doc.campaign_id)).toMatchObject({ status: 'SENT', aisensy_campaign_id: '', wallet_before: null });
  });

  it('a campaign AiSensy gives no id for is sent all the same', async () => {
    await ana();
    jest.mocked(listCampaigns).mockResolvedValue([aisensyCampaign({ id: undefined })]);
    expect(await sent()).toMatchObject({ status: 'SENT', aisensy_campaign_id: '' });
  });
});

describe('one that repeats', () => {
  const list = async () => ({ audience: { kind: 'LIST' as const, list_id: (await memberList()).id }, repeat_every_days: 7 });

  it('books its next run when this one is done, at that day’s price, and never writes to anybody twice', async () => {
    await ana();
    const first = await sent(await list());
    expect(first).toMatchObject({ status: 'SENT', series_id: first.campaign_id });
    const next = await WaCampaignModel.findOne({ series_id: first.series_id, status: 'SCHEDULED' }).lean<WaCampaignDoc>();
    expect(next).toMatchObject({ name: 'Diwali blast', repeat_every_days: 7, template_params: first.template_params, include_unnamed: false, msg_rate: 1.09 });
    await WaPricingModel.updateOne({ singleton_key: 'whatsapp' }, { $set: { marketing_per_msg: 2 } });
    await bo();
    const again = await runWhatsapp(next?.campaign_id ?? '', new Date(Date.now() + 8 * 86_400_000));
    expect(again).toMatchObject({ status: 'SENT', sent_count: 1, msg_rate: 2 });
    expect((await waRows(again.campaign_id)).map(({ name, status, reason_code }) => [name, status, reason_code])).toEqual([
      ['Ana Rao', 'SKIPPED', 'EARLIER_RUN'],
      ['Bo', 'SENT', ''],
    ]);
  });

  it('keeps what a run is paid when AiSensy no longer knows its template', async () => {
    await ana();
    const first = await sent(await list());
    const next = await WaCampaignModel.findOne({ series_id: first.series_id, status: 'SCHEDULED' }).lean<WaCampaignDoc>();
    await bo();
    jest.mocked(listCampaigns).mockResolvedValue([]);
    expect(await runWhatsapp(next?.campaign_id ?? '', new Date(Date.now() + 8 * 86_400_000))).toMatchObject({ status: 'SENT', msg_rate: 1.09, template_category: 'MARKETING' });
  });

  it('a next run that cannot be booked is reported, and this one is still done', async () => {
    await ana();
    const { campaign_id } = await launched(await list());
    const create = jest.spyOn(WaCampaignModel, 'create').mockRejectedValue(new Error('no database') as never);
    expect(await runWhatsapp(campaign_id)).toMatchObject({ status: 'SENT' });
    create.mockRestore();
    expect(await WaCampaignModel.countDocuments({ status: 'SCHEDULED' })).toBe(0);
  });

  it('called off, it books no other', async () => {
    await ana();
    const { campaign_id } = await launched(await list(), new Date(Date.now() + 3_600_000));
    await WaCampaignModel.updateOne({ campaign_id }, { $set: { status: 'CANCELLED' } });
    await runWhatsappTick(new Date(Date.now() + 2 * 3_600_000));
    expect(await WaCampaignModel.countDocuments({})).toBe(1);
  });
});

describe('trying again', () => {
  const doc = async (campaign_id: string) => whatsappCampaignById(campaign_id);

  it('goes to whoever it did not reach, read again, on the same short addresses', async () => {
    const one = await ana();
    await bo();
    jest.mocked(aisensyService.send).mockRejectedValueOnce(new Error('Busy'));
    const first = await sent();
    expect(first).toMatchObject({ status: 'SENT', sent_count: 1, failed_count: 1 });
    const before = await LinkCodeModel.find({ campaign_id: first.campaign_id }).sort({ code: 1 }).lean();
    await UserModel.updateOne({ _id: one._id }, { $set: { 'profile.first_name': 'Anaya' } });
    jest.mocked(aisensyService.send).mockClear();
    const restarted = await retryWhatsappCampaign(await doc(first.campaign_id));
    expect(restarted).toMatchObject({ status: 'SENDING', failed_count: 0, error: null });
    expect(await runWhatsapp(first.campaign_id)).toMatchObject({ status: 'SENT', sent_count: 2, failed_count: 0 });
    expect(sends().map((input) => [input.destination, input.user_name])).toEqual([['919876500001', 'Anaya Rao']]);
    expect(await LinkCodeModel.find({ campaign_id: first.campaign_id }).sort({ code: 1 }).lean()).toEqual(before);
    expect((await waRows(first.campaign_id))[0]).toMatchObject({ name: 'Anaya Rao', attempts: 2 });
  });

  it('never goes to a number somebody else already got it on', async () => {
    await ana();
    const second = await bo();
    jest.mocked(aisensyService.send).mockResolvedValueOnce({ ok: true, submitted_message_id: 'm', message: 'ok' }).mockRejectedValueOnce(new Error('Busy'));
    const first = await sent();
    await UserModel.updateOne({ _id: second._id }, { $set: { 'communication.whatsapp': { extension: '+91', number: '9876500001' } } });
    await expect(retryWhatsappCampaign(await doc(first.campaign_id))).rejects.toThrow('Nothing to retry');
    expect((await waRows(first.campaign_id)).map(({ name, status, reason_code }) => [name, status, reason_code])).toEqual([
      ['Ana Rao', 'SENT', ''],
      ['Bo', 'SKIPPED', 'DUPLICATE'],
    ]);
  });

  it('forgets what the earlier try failed on', async () => {
    await ana();
    jest.mocked(aisensyService.send).mockRejectedValueOnce(new Error('Busy'));
    const first = await sent();
    await WaCampaignRecipientModel.updateOne({ campaign_id: first.campaign_id }, { $set: { failed_at: new Date(), failure_code: '131049', failure_reason: 'Not delivered' } });
    await retryWhatsappCampaign(await doc(first.campaign_id));
    expect(await waRows(first.campaign_id)).toMatchObject([{ status: 'PENDING', failed_at: null, failure_code: '', failure_reason: '', reason: '' }]);
  });

  it('never goes to whoever was being written to when a send was cut off, nor to their number', async () => {
    await ana();
    const second = await bo();
    jest.mocked(aisensyService.send).mockRejectedValue(new Error('Busy'));
    const first = await sent();
    jest.mocked(aisensyService.send).mockClear();
    await WaCampaignRecipientModel.updateOne({ campaign_id: first.campaign_id, destination: '919876500001' }, { $set: { reason: INTERRUPTED } });
    await UserModel.updateOne({ _id: second._id }, { $set: { 'communication.whatsapp': { extension: '+91', number: '9876500001' } } });
    await expect(retryWhatsappCampaign(await doc(first.campaign_id))).rejects.toThrow('Nothing to retry');
    expect((await waRows(first.campaign_id)).map(({ name, status, reason_code, reason }) => [name, status, reason_code || reason])).toEqual([
      ['Ana Rao', 'FAILED', INTERRUPTED],
      ['Bo', 'SKIPPED', 'DUPLICATE'],
    ]);
    expect(sends()).toEqual([]);
  });

  it('goes back to typed numbers and to leads as well, and to nobody it was cancelled for', async () => {
    jest.mocked(aisensyService.send).mockRejectedValueOnce(new Error('Busy'));
    const typed = await sent({ audience: { kind: 'NUMBERS', numbers: [{ name: 'Ravi', extension: '91', number: '9876500007' }] } });
    expect(typed.status).toBe('FAILED');
    await retryWhatsappCampaign(await doc(typed.campaign_id));
    expect(await runWhatsapp(typed.campaign_id)).toMatchObject({ status: 'SENT', sent_count: 1 });

    await waLead('919876500008', { name: 'Lead' });
    const crm = await audienceListService.createCrm({ name: 'Leads', owner: 'Asha', definition: define(['WA_USER_LEAD']) });
    jest.mocked(aisensyService.send).mockRejectedValueOnce(new Error('Busy'));
    const leads = await sent({ audience: { kind: 'LIST', list_id: crm.id }, template_params: ['{{first_name}}', 'x'] });
    await retryWhatsappCampaign(await doc(leads.campaign_id));
    expect(await runWhatsapp(leads.campaign_id)).toMatchObject({ status: 'SENT', sent_count: 1 });

    await WaCampaignRecipientModel.updateMany({ campaign_id: leads.campaign_id }, { $set: { status: 'SKIPPED', reason_code: 'CANCELLED' } });
    await expect(retryWhatsappCampaign(await doc(leads.campaign_id))).rejects.toThrow('Nothing to retry');
  });

  it('goes to a person whose row says nothing of the tries before', async () => {
    const one = await ana();
    await WaCampaignModel.create({ campaign_id: 'bare', name: 'Bare', wa_campaign_name: 'diwali_offer', audience: 'ALL_USERS', template_params: ['{{first_name}}', 'x'], status: 'FAILED' });
    await WaCampaignRecipientModel.collection.insertOne({ campaign_id: 'bare', user_id: one._id, name: 'Ana Rao', destination: '919876500001', status: 'FAILED', created_at: new Date() } as never);
    await retryWhatsappCampaign(await doc('bare'));
    expect(await runWhatsapp('bare')).toMatchObject({ status: 'SENT', sent_count: 1 });
    expect((await waRows('bare'))[0]).toMatchObject({ attempts: 2 });
  });

  it('goes to one person once, however many rows an older send wrote for them', async () => {
    const one = await ana();
    const base = { campaign_id: 'older', user_id: one._id, name: 'Ana Rao', destination: '919876500001', status: 'FAILED' };
    await WaCampaignModel.create({ campaign_id: 'older', name: 'Older', wa_campaign_name: 'diwali_offer', audience: 'ALL_USERS', template_params: ['{{first_name}}', 'x'], status: 'FAILED' });
    await WaCampaignRecipientModel.create([base, base]);
    expect(await retryWhatsappCampaign(await doc('older'))).toMatchObject({ status: 'SENDING', prepared_at: expect.any(Date) });
    expect(await runWhatsapp('older')).toMatchObject({ status: 'SENT', sent_count: 1 });
    expect(sends()).toHaveLength(1);
  });

  it('is refused with no key, and answers with what was known when it was deleted meanwhile', async () => {
    await ana();
    jest.mocked(aisensyService.send).mockRejectedValue(new Error('Busy'));
    const first = await sent();
    const kept = await doc(first.campaign_id);
    jest.mocked(isAisensyConfigured).mockResolvedValue(false);
    await expect(retryWhatsappCampaign(kept)).rejects.toThrow('Add the AiSensy API key');
    jest.mocked(isAisensyConfigured).mockResolvedValue(true);
    await WaCampaignModel.deleteOne({ campaign_id: first.campaign_id });
    expect(await retryWhatsappCampaign(kept)).toBe(kept);
  });
});
