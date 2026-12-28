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
  campaignUsage: jest.fn(),
}));

import mongoose, { Types } from 'mongoose';
import { isAisensyConfigured } from '@modules/platform/aisensy/aisensy.gateway';
import { aisensyWallet, campaignUsage } from '@modules/platform/aisensy/aisensy.insights';
import { isProjectApiConfigured, listCampaigns, listTemplates } from '@modules/platform/aisensy/aisensy.project';
import { aisensyService } from '@modules/platform/aisensy/aisensy.service';
import { WaCampaignModel, type WaCampaignDoc } from '../../../waCampaign.model';
import { WaCampaignRecipientModel } from '../../../waCampaignRecipient.model';
import { WaPricingModel } from '../../../waPricing.model';
import { forgetCampaignSettings, updateCampaignSettings } from '../../campaignSettings.service';
import { forgetWalletChecks } from '../../whatsapp/whatsapp.engine';
import { applyObserved, daysOf, toRates, updateRates, whatsappRates } from '../../whatsapp/whatsapp.rates';
import { estimateWhatsapp, launchWhatsappCampaign, saveWhatsappCampaign, whatsappCampaignById, type WhatsappCampaignInput } from '../../whatsapp/whatsapp.service';
import { whatsappStore } from '../../whatsapp/whatsapp.store';
import { storeLimitWebhook } from '../../whatsapp/whatsapp.limit';
import { estimateCost, forgetWallet, observedRates, walletView } from '../../whatsapp/whatsapp.wallet';
import { member, memberList, runWhatsapp } from '../helpers';
import { BASE, aisensyCampaign, aisensyTemplate, cta, draftWhatsapp, wallet, whatsappInput } from '../whatsappHelpers';

/** Writing a WhatsApp campaign, what it costs, and what AiSensy's wallet and bills say. */

beforeAll(() => Promise.all(Object.values(mongoose.models).map((model) => model.init())), 60_000);
beforeEach(() => {
  forgetCampaignSettings();
  forgetWallet();
  forgetWalletChecks();
  jest.mocked(isAisensyConfigured).mockResolvedValue(true);
  jest.mocked(isProjectApiConfigured).mockResolvedValue(true);
  jest.mocked(listCampaigns).mockResolvedValue([aisensyCampaign()]);
  jest.mocked(listTemplates).mockResolvedValue([aisensyTemplate()]);
  jest.mocked(aisensyWallet).mockReset().mockResolvedValue(wallet());
  jest.mocked(campaignUsage).mockReset().mockResolvedValue([]);
  jest.spyOn(aisensyService, 'send').mockResolvedValue({ ok: true, submitted_message_id: 'm', message: 'ok' });
});
afterEach(() => jest.restoreAllMocks());

const bad = (message: unknown, field?: string) => ({ message, extensions: { code: 'BAD_USER_INPUT', ...(field ? { field } : {}) } });
const ana = () => member({ first_name: 'Ana', email: 'ana@x.com', phone: '9876500001' });
const reread = (campaign_id: string) => WaCampaignModel.findOne({ campaign_id }).lean<WaCampaignDoc>();

describe('saving', () => {
  it('keeps everything that was written, as a draft', async () => {
    const list = await memberList('Pune', 'Pune people');
    const me = String(new Types.ObjectId());
    const saved = await saveWhatsappCampaign(
      whatsappInput({
        description: ' For Diwali ',
        audience: { kind: 'LIST', list_id: list.id },
        media: { url: ' https://cdn.test/a.jpg ', filename: 'a.jpg' },
        buttons: [{ index: 0, url: 'https://duncit.com/book' }, { index: 1, value: ' pune ' }],
        repeat_every_days: 7,
        ignore_quiet: true,
      }),
      me
    );
    expect(saved.toObject()).toMatchObject({
      name: 'Diwali blast',
      description: 'For Diwali',
      audience: 'AUDIENCE_LIST',
      audience_list_id: new Types.ObjectId(list.id),
      wa_campaign_name: 'diwali_offer',
      template_params: ['{{first_name}}', 'https://duncit.com/diwali'],
      media: { url: 'https://cdn.test/a.jpg', filename: 'a.jpg' },
      buttons: [
        { index: 0, value: '', url: 'https://duncit.com/book' },
        { index: 1, value: 'pune', url: '' },
      ],
      repeat_every_days: 7,
      ignore_quiet: true,
      status: 'DRAFT',
      created_by: new Types.ObjectId(me),
    });
  });

  it('a draft needs only a name and who it is for; people and numbers are kept for the audiences that have them', async () => {
    expect(await saveWhatsappCampaign({ name: 'Idea', audience: { kind: 'ALL_USERS', people: ['x'], numbers: [] } }, null)).toMatchObject({
      audience: 'ALL_USERS',
      wa_campaign_name: '',
      template_params: [],
      buttons: [],
      media: null,
      repeat_every_days: 0,
      include_unnamed: false,
      ignore_quiet: false,
      user_ids: [],
      contacts: [],
    });
    const person = String(new Types.ObjectId());
    const people = await saveWhatsappCampaign({ name: 'Some', audience: { kind: 'PEOPLE', people: [person] } }, null);
    expect(people.user_ids.map(String)).toEqual([person]);
    const numbers = await saveWhatsappCampaign({ name: 'Typed', audience: { kind: 'NUMBERS', numbers: [{ name: 'Ravi', extension: '91', number: '9876500001' }] } }, null);
    expect(numbers.toObject().contacts).toEqual([{ name: 'Ravi', extension: '91', number: '9876500001' }]);
    expect((await saveWhatsappCampaign({ name: 'Nobody', audience: { kind: 'PEOPLE' } }, null)).user_ids).toHaveLength(0);
    expect((await saveWhatsappCampaign({ name: 'No one', audience: { kind: 'NUMBERS' } }, null)).contacts).toHaveLength(0);
  });

  it.each<[string, Partial<WhatsappCampaignInput>, string, string | undefined]>([
    ['a short name', { name: 'a' }, 'name: ', 'name'],
    ['too many variables', { template_params: Array.from({ length: 31 }, () => 'x') }, 'template_params: ', 'template_params'],
    ['a variable that is not one', { template_params: ['{{frist_name}}'] }, 'Unknown variable {{frist_name}}', undefined],
    ['a variable with a space in it', { template_params: ['Hi {{ first_name }}'] }, 'Write a variable as {{first_name}}', 'template_params'],
    ['a variable that is never closed', { template_params: ['{{first_name}}', 'Hi {{first_name'] }, 'Write a variable as {{first_name}}', 'template_params'],
    ['a fallback with braces of its own', { template_params: ['Hi {{first_name|{{city}}}}'] }, 'as {{first_name|there}}', 'template_params'],
    ['a fallback for a variable that is not one', { template_params: ['{{frist_name|there}}'] }, 'Unknown variable {{frist_name}}', undefined],
    ['a repeat past ninety days', { repeat_every_days: 91 }, 'repeat_every_days: ', 'repeat_every_days'],
    ['a repeat to anybody but a list', { repeat_every_days: 3 }, 'Only a campaign sent to an audience list can repeat', 'repeat_every_days'],
    ['a button that is not a page', { buttons: [{ index: 0, url: 'javascript:alert(1)' }] }, 'buttons.url: ', 'buttons'],
    ['a button with no place', { buttons: [null] }, 'buttons: ', 'buttons'],
    ['no audience', { audience: null }, 'Pick who', 'audience'],
    ['the newsletter, which has no numbers', { audience: { kind: 'SUBSCRIBERS' } }, 'Pick who', 'audience'],
  ])('refuses %s', async (_what, over, message, field) => {
    await expect(draftWhatsapp(over)).rejects.toMatchObject(bad(expect.stringContaining(message), field));
    expect(await WaCampaignModel.countDocuments()).toBe(0);
  });

  it('keeps its fallbacks, and whether people with no name get it, for its own page too', async () => {
    const saved = await draftWhatsapp({ template_params: ['Hi {{first_name|there}}', 'x'], include_unnamed: true });
    expect(saved).toMatchObject({ template_params: ['Hi {{first_name|there}}', 'x'], include_unnamed: true });
    const { content } = await whatsappStore.detail(saved.campaign_id);
    expect(content).toMatchObject({ whatsapp: { template_params: ['Hi {{first_name|there}}', 'x'], include_unnamed: true } });
    expect(await draftWhatsapp({ id: saved.campaign_id, include_unnamed: null })).toMatchObject({ include_unnamed: false });
  });

  it('changes a draft or one waiting for its time, and never one that started or is not there', async () => {
    await ana();
    const { campaign_id } = await draftWhatsapp();
    await launchWhatsappCampaign(campaign_id, new Date(Date.now() + 3_600_000));
    expect(await draftWhatsapp({ id: campaign_id, name: 'Renamed' })).toMatchObject({ campaign_id, name: 'Renamed', status: 'DRAFT', scheduled_at: null });
    await launchWhatsappCampaign(campaign_id, null);
    await expect(draftWhatsapp({ id: campaign_id })).rejects.toMatchObject(bad('That campaign has started and cannot be changed'));
    await expect(draftWhatsapp({ id: 'nothing' })).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
  });
});

describe('launching', () => {
  it('freezes the template, the price, the audience and the tags', async () => {
    await ana();
    const list = await memberList(undefined, 'Everyone');
    const { campaign_id } = await draftWhatsapp({ audience: { kind: 'LIST', list_id: list.id } });
    expect(await launchWhatsappCampaign(campaign_id, null)).toMatchObject({
      status: 'SENDING',
      engine: 2,
      template_name: 'diwali_tpl',
      template_category: 'MARKETING',
      msg_rate: 1.09,
      series_id: '',
      audience_snapshot: { list_id: list.id, name: 'Everyone' },
      utm: { source: 'whatsapp', medium: 'campaign', campaign: expect.stringMatching(/^diwali-blast-/) },
    });
    await expect(launchWhatsappCampaign(campaign_id, null)).rejects.toMatchObject(bad('That campaign has already started'));
  });

  it('for a time keeps the time, a time that has passed is now, and tags can be off', async () => {
    await ana();
    await updateCampaignSettings({ utm_enabled: false });
    const at = new Date(Date.now() + 3_600_000);
    expect(await launchWhatsappCampaign((await draftWhatsapp()).campaign_id, at)).toMatchObject({ status: 'SCHEDULED', scheduled_at: at, started_at: null, utm: null });
    expect(await launchWhatsappCampaign((await draftWhatsapp()).campaign_id, new Date(0))).toMatchObject({ status: 'SENDING', scheduled_at: null });
  });

  it('keeps the series of one that is launched again', async () => {
    await ana();
    const list = await memberList();
    const { campaign_id } = await draftWhatsapp({ audience: { kind: 'LIST', list_id: list.id }, repeat_every_days: 7 });
    const at = new Date(Date.now() + 3_600_000);
    expect(await launchWhatsappCampaign(campaign_id, at)).toMatchObject({ series_id: campaign_id });
    await WaCampaignModel.updateOne({ campaign_id }, { $set: { series_id: 'older-series' } });
    expect(await launchWhatsappCampaign(campaign_id, at)).toMatchObject({ series_id: 'older-series' });
  });

  it.each<[string, Partial<WhatsappCampaignInput>, string, string | undefined]>([
    ['no AiSensy campaign', { wa_campaign_name: '' }, 'Pick the AiSensy campaign to send', 'wa_campaign_name'],
    ['one AiSensy does not have', { wa_campaign_name: 'nobody_made_this' }, 'AiSensy has no campaign by that name', 'wa_campaign_name'],
    ['an empty variable', { template_params: ['{{first_name}}', ''] }, 'Fill every template parameter before sending', 'template_params'],
    ['a variable too few', { template_params: ['{{first_name}}'] }, 'takes 2 variable(s) and this send fills 1', undefined],
    ['a button of ours the template does not have', { buttons: [{ index: 0, url: 'https://duncit.com/a' }] }, `Button 1 does not open a ${BASE} link in its template`, 'buttons'],
    ['a button with nothing in it', { buttons: [{ index: 1, value: ' ' }] }, 'Fill button 2', 'buttons'],
  ])('is refused with %s', async (_what, over, message, field) => {
    await ana();
    const { campaign_id } = await draftWhatsapp(over);
    await expect(launchWhatsappCampaign(campaign_id, null)).rejects.toMatchObject(bad(expect.stringContaining(message), field));
    expect(await reread(campaign_id)).toMatchObject({ status: 'DRAFT' });
  });

  it.each([
    ['AiSensy could not be asked', () => jest.mocked(listCampaigns).mockRejectedValue(new Error('401')), 'AiSensy could not be asked about that campaign'],
    ['the campaign is paused there', () => jest.mocked(listCampaigns).mockResolvedValue([aisensyCampaign({ status: 'Paused' })]), 'AiSensy says that campaign is Paused. Only a live one can be sent.'],
    ['it says nothing of the campaign', () => jest.mocked(listCampaigns).mockResolvedValue([aisensyCampaign({ status: '' })]), 'AiSensy says that campaign is not live'],
    ['its template is in review', () => jest.mocked(listTemplates).mockResolvedValue([aisensyTemplate({ status: 'PENDING' })]), 'Meta has not approved its template. It is PENDING.'],
  ])('is refused while %s', async (_what, given, message) => {
    await ana();
    const { campaign_id } = await draftWhatsapp();
    given();
    await expect(launchWhatsappCampaign(campaign_id, null)).rejects.toMatchObject(bad(expect.stringContaining(message), 'wa_campaign_name'));
    expect(await reread(campaign_id)).toMatchObject({ status: 'DRAFT' });
  });

  it('goes out on a live campaign whose template AiSensy does not list', async () => {
    await ana();
    const { campaign_id } = await draftWhatsapp();
    jest.mocked(listCampaigns).mockResolvedValue([aisensyCampaign({ status: 'live' })]);
    jest.mocked(listTemplates).mockResolvedValue([]);
    expect(await launchWhatsappCampaign(campaign_id, null)).toMatchObject({ status: 'SENDING', template_name: 'diwali_tpl', template_category: '' });
  });

  it('is refused with no key, and when a button of the template was left empty', async () => {
    await ana();
    const { campaign_id } = await draftWhatsapp();
    jest.mocked(isAisensyConfigured).mockResolvedValue(false);
    await expect(launchWhatsappCampaign(campaign_id, null)).rejects.toMatchObject(bad('Add the AiSensy API key in the Tech portal before sending'));
    jest.mocked(isAisensyConfigured).mockResolvedValue(true);
    jest.mocked(listTemplates).mockResolvedValue([aisensyTemplate({ cta_buttons: [cta('https://duncit.com/{{2}}')] })]);
    await expect(launchWhatsappCampaign(campaign_id, null)).rejects.toMatchObject(bad(expect.stringContaining('button')));
  });
});

describe('the wallet', () => {
  it('is what AiSensy says, read at most once a minute unless it must be fresh', async () => {
    const view = await walletView();
    const { template_limit: _askedFor, ...said } = wallet();
    expect(view).toEqual({ ...said, tier_source: 'AISENSY', daily_limit: 1_000, daily_limit_state: 'LIMITED', configured: true, low: false, low_at: 500, checked_at: expect.any(String), error: '' });
    await walletView();
    expect(aisensyWallet).toHaveBeenCalledTimes(1);
    await walletView(true);
    expect(aisensyWallet).toHaveBeenCalledTimes(2);
    jest.spyOn(Date, 'now').mockReturnValue(Date.now() + 61_000);
    await walletView();
    expect(aisensyWallet).toHaveBeenCalledTimes(3);
  });

  it('warns at the amount the settings say, and never when that is nothing', async () => {
    jest.mocked(aisensyWallet).mockResolvedValue(wallet({ balance: 500 }));
    expect((await walletView(true)).low).toBe(true);
    await updateCampaignSettings({ whatsapp_low_wallet: 0 });
    expect((await walletView(true)).low).toBe(false);
  });

  it('has no number of people when AiSensy names a tier that is not one of Meta’s, and Meta’s own once it reports it', async () => {
    jest.mocked(aisensyWallet).mockResolvedValue(wallet({ tier: 'tier_2' }));
    expect(await walletView(true)).toMatchObject({ tier: 'tier_2', tier_source: 'AISENSY', daily_limit: null, daily_limit_state: 'UNKNOWN' });
    expect(await estimateCost(3, 'MARKETING', true)).toMatchObject({ over_daily_limit: false });
    const value = { max_daily_conversations_per_business: 'TIER_2K' };
    await storeLimitWebhook({ object: 'whatsapp_business_account', entry: [{ id: 'waba-1', time: 1_739_321_024, changes: [{ field: 'business_capability_update', value }] }] });
    expect(await walletView(true)).toMatchObject({ tier: 'TIER_2K', tier_source: 'META_WEBHOOK', daily_limit: 2_000, daily_limit_state: 'LIMITED', balance: 1_000 });
    expect(await estimateCost(2_000, 'MARKETING')).toMatchObject({ over_daily_limit: false });
    expect(await estimateCost(2_001, 'MARKETING')).toMatchObject({ over_daily_limit: true, messages: 2_001 });
  });

  it('that cannot be read, or has no key, says which', async () => {
    jest.mocked(aisensyWallet).mockRejectedValueOnce(new Error('HTTP 401'));
    expect(await walletView(true)).toMatchObject({ configured: true, balance: 0, error: 'HTTP 401', low: false, tier: '', tier_source: '', daily_limit: null, daily_limit_state: 'UNKNOWN' });
    jest.mocked(aisensyWallet).mockRejectedValueOnce('no');
    expect(await walletView(true)).toMatchObject({ error: 'Could not read the wallet' });
    jest.mocked(isProjectApiConfigured).mockResolvedValue(false);
    expect(await walletView(true)).toMatchObject({ configured: false, error: 'NOT_CONFIGURED' });
  });
});

describe('what a campaign costs', () => {
  it('is the rate and the fee for each message, the tax on it, and what would be left', async () => {
    await WaPricingModel.create({ singleton_key: 'whatsapp', marketing_per_msg: 1, platform_fee_per_msg: 0.1, tax_percent: 18 });
    expect(await estimateWhatsapp(' diwali_offer ', 2_000)).toMatchObject({
      template_name: 'diwali_tpl',
      category: 'MARKETING',
      messages: 2_000,
      rate: 1.1,
      subtotal: 2_200,
      tax_percent: 18,
      tax: 396,
      total: 2_596,
      currency: '₹',
      enough: false,
      balance_after: -1_596,
      over_daily_limit: true,
    });
    expect(await estimateWhatsapp('diwali_offer', -5)).toMatchObject({ messages: 0, total: 0, enough: true, over_daily_limit: false });
  });

  it('cannot be set against a wallet nobody could read, nor a limit there is not', async () => {
    jest.mocked(aisensyWallet).mockRejectedValue(new Error('down'));
    expect(await estimateCost(10, 'MARKETING', true)).toMatchObject({ total: 10.9, enough: null, balance_after: null, over_daily_limit: false });
    jest.mocked(aisensyWallet).mockResolvedValue(wallet({ tier: 'TIER_UNLIMITED' }));
    expect(await estimateCost(1_000_000, 'MARKETING', true)).toMatchObject({ over_daily_limit: false });
  });

  it('is nothing for a kind that is free, and for a template nobody can name', async () => {
    expect(await estimateCost(10, 'SERVICE')).toMatchObject({ rate: 0, total: 0 });
    expect(await estimateWhatsapp('nobody_made_this', 10)).toMatchObject({ category: '', rate: 0, template_name: '' });
  });

  it('is in rupees when an older price list has no currency or tax', async () => {
    await WaPricingModel.collection.insertOne({ singleton_key: 'whatsapp', marketing_per_msg: 1, currency_symbol: null, tax_percent: null } as never);
    expect(await estimateCost(1, 'MARKETING')).toMatchObject({ currency: '₹', tax_percent: 0, total: 1 });
    expect(await whatsappRates()).toMatchObject({ currency_symbol: '₹', tax_percent: 0, utility_per_msg: 0.145 });
  });
});

describe('the rates', () => {
  const usage = (category: 'MARKETING' | 'UTILITY', messages: number, credit: number) => ({ category, messages, credit });

  it('are typed by hand, and say when and that they were', async () => {
    expect(await whatsappRates()).toMatchObject({ marketing_per_msg: 1.09, utility_per_msg: 0.145, source: 'MANUAL', updated_at: null });
    expect(await updateRates({ marketing_per_msg: 1.2, service_per_msg: 0.2, tax_percent: 18, platform_fee_per_msg: 0.05, currency_symbol: ' ₹ ', marketing_weekly_cap: 3 })).toEqual({
      marketing_per_msg: 1.2,
      utility_per_msg: 0.145,
      authentication_per_msg: 0,
      service_per_msg: 0.2,
      platform_fee_per_msg: 0.05,
      tax_percent: 18,
      currency_symbol: '₹',
      marketing_weekly_cap: 3,
      source: 'MANUAL',
      updated_at: expect.any(String),
    });
  });

  it('are as old as they were when nothing that is paid for a message changed', async () => {
    const { updated_at } = await updateRates({ marketing_per_msg: 1.2 });
    expect(await updateRates({ marketing_per_msg: 1.2, tax_percent: 18, marketing_weekly_cap: 2 })).toMatchObject({ updated_at, tax_percent: 18, marketing_weekly_cap: 2 });
    expect(await updateRates({})).toMatchObject({ updated_at, marketing_per_msg: 1.2 });
    jest.mocked(campaignUsage).mockResolvedValue([usage('MARKETING', 10, 9)]);
    await applyObserved(30);
    expect(await updateRates({ currency_symbol: '₹' })).toMatchObject({ source: 'AISENSY', marketing_per_msg: 0.9 });
    expect(await updateRates({ platform_fee_per_msg: 0.1 })).toMatchObject({ source: 'MANUAL', platform_fee_per_msg: 0.1 });
  });

  it.each([
    [{ marketing_per_msg: -1 }, 'marketing_per_msg: '],
    [{ tax_percent: 101 }, 'tax_percent: '],
    [{ marketing_weekly_cap: 1.5 }, 'marketing_weekly_cap: '],
    [{ currency_symbol: '' }, 'currency_symbol: '],
    [{ made_up: 1 }, 'Rates: '],
    ['nothing', 'Rates: '],
  ])('%p is refused, saying why', async (input, message) => {
    await expect(updateRates(input)).rejects.toMatchObject(bad(expect.stringContaining(message)));
  });

  it('a list with nothing in it reads as free', () => {
    expect(toRates({} as never)).toEqual({
      marketing_per_msg: 0,
      utility_per_msg: 0,
      authentication_per_msg: 0,
      service_per_msg: 0,
      platform_fee_per_msg: 0,
      tax_percent: 0,
      currency_symbol: '₹',
      marketing_weekly_cap: 0,
      source: 'MANUAL',
      updated_at: null,
    });
  });

  it('how far back the bills are read is a month, or what was asked within reason', () => {
    expect([daysOf(null), daysOf(undefined), daysOf(0), daysOf(7.9), daysOf(400)]).toEqual([30, 30, 1, 7, 90]);
  });

  it('are read off AiSensy’s own bills: what it took, over what it sent', async () => {
    const used = (campaign_id: string, wa_campaign_name: string, sent_at = new Date()) =>
      WaCampaignModel.create({ campaign_id, name: 'Used', wa_campaign_name, audience: 'ALL_USERS', status: 'SENT', sent_at });
    await used('c1', 'diwali_offer');
    await used('c2', 'other');
    await used('c3', 'third');
    await used('c4', 'unknown');
    await used('c5', 'diwali_offer', new Date(Date.now() - 60 * 86_400_000));
    jest.mocked(campaignUsage).mockImplementation(async (id) => (id === 'as1' ? [usage('MARKETING', 100, 78.46), usage('UTILITY', 10, 0)] : [usage('MARKETING', 100, 78.46)]));
    jest.mocked(listCampaigns).mockResolvedValue([aisensyCampaign({ template: aisensyTemplate() }), aisensyCampaign({ id: 'as2', name: 'other', template: null }), aisensyCampaign({ id: undefined, name: 'third' })]);
    expect(await observedRates(30)).toEqual([{ category: 'MARKETING', messages: 200, spent: 156.92, per_message: 0.7846 }]);
    // Each bill is read as the kind its campaign's template is; one nobody knows is of none.
    expect(jest.mocked(campaignUsage).mock.calls.map(([id, , , category]) => [id, category])).toEqual([['as1', 'MARKETING'], ['as2', '']]);
  });

  it('are read off any of the project’s campaigns when none was sent from here, and one that cannot be read is passed over', async () => {
    jest.mocked(listCampaigns).mockResolvedValue([aisensyCampaign(), aisensyCampaign({ id: 'as2', name: 'other' }), aisensyCampaign({ id: undefined, name: 'third' })]);
    jest.mocked(campaignUsage).mockRejectedValueOnce(new Error('HTTP 500')).mockResolvedValueOnce([usage('UTILITY', 4, 0.6)]);
    expect(await observedRates(7)).toEqual([{ category: 'UTILITY', messages: 4, spent: 0.6, per_message: 0.15 }]);
  });

  it('never come from messages whose kind nobody can say', async () => {
    jest.mocked(campaignUsage).mockResolvedValue([{ category: '', messages: 5, credit: 5.45 }]);
    expect(await observedRates(7)).toEqual([]);
  });

  it('are set to what was billed, which already holds any fee', async () => {
    await updateRates({ platform_fee_per_msg: 0.5 });
    jest.mocked(campaignUsage).mockResolvedValue([usage('MARKETING', 10, 8.5), usage('UTILITY', 10, 1.2)]);
    expect(await applyObserved(30)).toMatchObject({ marketing_per_msg: 0.85, utility_per_msg: 0.12, authentication_per_msg: 0, platform_fee_per_msg: 0, source: 'AISENSY', updated_at: expect.any(String) });
    jest.mocked(campaignUsage).mockResolvedValue([]);
    await expect(applyObserved(null)).rejects.toMatchObject(bad('AiSensy has no bills for that time to read the rates from'));
  });
});

describe('how many people a day', () => {
  it('is AiSensy’s own count when it gives one, whatever it calls the tier', async () => {
    jest.mocked(aisensyWallet).mockResolvedValue(wallet({ tier: 'tier_2', template_limit: '2000' }));
    const view = await walletView(true);
    expect(view).toMatchObject({ daily_limit: 2_000, daily_limit_state: 'LIMITED', tier: '2000', tier_source: 'AISENSY' });
    expect(view).not.toHaveProperty('template_limit');
    jest.mocked(aisensyWallet).mockResolvedValue(wallet({ tier: 'tier_2' }));
    expect(await walletView(true)).toMatchObject({ daily_limit: null, daily_limit_state: 'UNKNOWN', tier: 'tier_2' });
  });
});

describe('a campaign as its own page reads it', () => {
  it('has its content, its audience, what it cost and what each link did', async () => {
    await ana();
    await member({ first_name: 'No', email: 'no@x.com' });
    const list = await memberList(undefined, 'Everyone');
    const { campaign_id } = await draftWhatsapp({ audience: { kind: 'LIST', list_id: list.id }, media: { url: 'https://cdn.test/a.jpg', filename: '' } });
    expect(await whatsappStore.detail(campaign_id)).toMatchObject({ audience: null, skips: [], links: [], content: { whatsapp: { tracked: false, synced_at: null, wallet_before: null } } });
    await whatsappStore.launch(campaign_id, null);
    await runWhatsapp(campaign_id);
    await WaCampaignModel.updateOne({ campaign_id }, { $set: { synced_at: new Date('2026-11-30T10:00:00Z'), sync_error: 'HTTP 500', billed_cost: 1.09, billed_messages: 1, billed_at: new Date('2026-11-30T10:00:00Z') } });
    expect(await whatsappStore.detail(campaign_id)).toMatchObject({
      audience: { name: 'Everyone' },
      skips: [{ reason: 'NO_NUMBER', count: 1 }],
      links: [{ index: 0, url: 'https://duncit.com/diwali', kind: 'TEXT', clicks: 0, people: 0, last_at: null }],
      content: {
        whatsapp: {
          wa_campaign_name: 'diwali_offer',
          template_name: 'diwali_tpl',
          template_category: 'MARKETING',
          template_params: ['{{first_name}}', 'https://duncit.com/diwali'],
          media: { url: 'https://cdn.test/a.jpg', filename: '' },
          buttons: [],
          msg_rate: 1.09,
          wallet_before: 1_000,
          billed_cost: 1.09,
          billed_messages: 1,
          billed_at: '2026-11-30T10:00:00.000Z',
          failures: [],
          repeat_every_days: 0,
          series_id: '',
          ignore_quiet: false,
          tracked: true,
          synced_at: '2026-11-30T10:00:00.000Z',
          sync_error: 'HTTP 500',
          audience: { kind: 'LIST', list_id: list.id, exclude_list_ids: [] },
          people: [],
          numbers: [],
        },
      },
    });
    expect(await whatsappStore.listIds(campaign_id)).toEqual([list.id]);
  });

  it('says why messages failed, each reason once and the most common first', async () => {
    const { campaign_id } = await draftWhatsapp();
    const failed = (n: number, reason: string, failure_code?: string) =>
      WaCampaignRecipientModel.collection.insertMany(Array.from({ length: n }, () => ({ campaign_id, status: 'FAILED', reason, failure_code })) as never);
    await failed(2, 'Not on WhatsApp', '');
    await failed(2, 'Not delivered to maintain healthy ecosystem engagement', '131049');
    await failed(1, 'This message was not delivered to maintain healthy ecosystem engagement.');
    await WaCampaignRecipientModel.collection.insertMany([{ campaign_id, status: 'FAILED' }, { campaign_id, status: 'SENT', reason: 'x' }] as never);
    expect((await whatsappStore.detail(campaign_id)).content.whatsapp).toMatchObject({
      billed_cost: null,
      billed_messages: 0,
      billed_at: null,
      failures: [
        { code: '131049', reason: 'Not delivered to maintain healthy ecosystem engagement', count: 3 },
        { code: '', reason: 'Not on WhatsApp', count: 2 },
        { code: '', reason: '', count: 1 },
      ],
    });
  });

  it('one from before this page reads as it is', async () => {
    const out = await memberList('Goa');
    await WaCampaignModel.collection.insertOne({
      campaign_id: 'before',
      name: 'Before',
      wa_campaign_name: 'x',
      audience: 'MANUAL_NUMBERS',
      contacts: [{ name: 'Ravi', extension: '91', number: '9876500001' }],
      buttons: [{ index: 0, value: 'a' }],
      media: { url: 'https://cdn.test/a.jpg' },
      exclude_list_ids: [new Types.ObjectId(out.id)],
      status: 'SENT',
      created_at: new Date(),
      updated_at: new Date(),
    } as never);
    await WaCampaignModel.collection.updateOne({ campaign_id: 'before' }, { $set: { 'buttons.0.url': null, 'buttons.0.value': null, sync_error: null, ignore_quiet: null, 'media.filename': null, tracked_links: null, wallet_before: null }, $unset: { billed_cost: 1, billed_messages: 1, billed_at: 1 } });
    expect((await whatsappStore.detail('before')).content).toMatchObject({
      whatsapp: { media: { url: 'https://cdn.test/a.jpg', filename: '' }, buttons: [{ index: 0, value: '', url: '' }], numbers: [{ name: 'Ravi', extension: '91', number: '9876500001' }], sync_error: '', ignore_quiet: false, audience: { kind: 'NUMBERS' } },
    });
    expect(await whatsappStore.listIds('before')).toEqual([out.id]);
    await expect(whatsappCampaignById('nothing')).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
  });

  it('is launched, paused, resumed, cancelled, retried and deleted through its store', async () => {
    await ana();
    jest.mocked(aisensyService.send).mockRejectedValue(new Error('Busy'));
    const { campaign_id } = await draftWhatsapp();
    await whatsappStore.launch(campaign_id, null);
    await whatsappStore.pause?.(campaign_id);
    expect(await reread(campaign_id)).toMatchObject({ status: 'PAUSED' });
    await whatsappStore.resume?.(campaign_id);
    expect(await runWhatsapp(campaign_id)).toMatchObject({ status: 'FAILED' });
    await whatsappStore.retry?.(campaign_id);
    await whatsappStore.cancel(campaign_id);
    expect(await reread(campaign_id)).toMatchObject({ status: 'CANCELLED', skipped_count: 1 });
    await whatsappStore.remove(campaign_id);
    expect(await WaCampaignRecipientModel.countDocuments({})).toBe(0);
  });
});
