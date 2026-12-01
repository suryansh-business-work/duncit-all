jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn(async () => '') }));
jest.mock('@modules/platform/aisensy/aisensy.gateway', () => ({
  ...jest.requireActual('@modules/platform/aisensy/aisensy.gateway'),
  isAisensyConfigured: jest.fn(async () => true),
}));
jest.mock('@modules/platform/aisensy/aisensy.project', () => ({
  ...jest.requireActual('@modules/platform/aisensy/aisensy.project'),
  listCampaigns: jest.fn(),
  listTemplates: jest.fn(),
}));

import mongoose from 'mongoose';
import { GraphQLError } from 'graphql';
import { isAisensyConfigured } from '@modules/platform/aisensy/aisensy.gateway';
import { listCampaigns, listTemplates } from '@modules/platform/aisensy/aisensy.project';
import { aisensyService } from '@modules/platform/aisensy/aisensy.service';
import { WaMessageLogModel } from '@modules/platform/whatsapp/waMessageLog.model';
import { makeContext } from '@test/harness';
import { WaCampaignModel } from '../../../waCampaign.model';
import { CampaignEventModel } from '../../campaignEvent.model';
import { campaignWhatsappResolvers } from '../../whatsapp/whatsapp.campaign.resolver';
import { LinkCodeModel } from '../../whatsapp/whatsapp.links';
import { followCode } from '../../whatsapp/whatsapp.tracking';
import { sendWhatsappTest, type WhatsappTestInput } from '../../whatsapp/whatsapp.tryout';
import { visitorFacts } from '../../campaignVisitor';
import { ago } from '../helpers';
import { BASE, aisensyCampaign, aisensyTemplate, cta } from '../whatsappHelpers';

/** One message to one number: what a campaign would send, held to the same rules, and nothing that counts as one. */

beforeAll(() => Promise.all(Object.values(mongoose.models).map((model) => model.init())), 60_000);
beforeEach(() => {
  jest.mocked(isAisensyConfigured).mockResolvedValue(true);
  jest.mocked(listCampaigns).mockResolvedValue([aisensyCampaign()]);
  jest.mocked(listTemplates).mockResolvedValue([aisensyTemplate()]);
  jest.spyOn(aisensyService, 'send').mockResolvedValue({ ok: true, submitted_message_id: 'm1', message: 'ok' });
});
afterEach(() => jest.restoreAllMocks());

const DAY = 24 * 60 * 60_000;
const to = { name: 'Ravi', extension: '+91', number: '98765 00001' };
const input = (over: Partial<WhatsappTestInput> = {}): WhatsappTestInput => ({ wa_campaign_name: 'diwali_offer', template_params: ['Hi {{first_name}}', 'See https://duncit.com/diwali'], to, ...over });
const sent = () => jest.mocked(aisensyService.send).mock.calls[0][0];
const bad = (message: string, field?: string) => ({ message: expect.stringContaining(message), extensions: expect.objectContaining({ code: 'BAD_USER_INPUT', ...(field ? { field } : {}) }) });

describe('a tried-out message', () => {
  it('goes to one number with sample names, and its link opens its page without counting', async () => {
    expect(await sendWhatsappTest(input())).toBe(true);
    expect(sent()).toMatchObject({ campaign_name: 'diwali_offer', destination: '919876500001', user_name: 'Ravi', buttons: [] });
    const [hello, link] = sent().template_params ?? [];
    expect(hello).toBe('Hi Asha');
    expect(link).toMatch(new RegExp(`^See ${BASE}[A-Za-z0-9]{10}$`));
    const code = link.slice(link.lastIndexOf('/') + 1);
    expect(await followCode(code, visitorFacts({ userAgent: 'Mozilla/5.0 (Linux; Android 14) Chrome/130' }))).toBe('https://duncit.com/diwali');
    expect([await CampaignEventModel.countDocuments(), await WaCampaignModel.countDocuments()]).toEqual([0, 0]);
    expect(await WaMessageLogModel.findOne().lean()).toMatchObject({ destination: '919876500001', submitted_message_id: 'm1' });
  });

  it('fills a button of ours with a page of its own, and any other with what was typed', async () => {
    jest.mocked(listTemplates).mockResolvedValue([aisensyTemplate({ cta_buttons: [cta(`${BASE}{{2}}`), cta('https://shop.example.com/{{3}}', 3)] })]);
    await sendWhatsappTest(input({ buttons: [{ index: 0, url: 'https://duncit.com/pods' }, { index: 1, value: 'sale' }] }));
    const [own, other] = sent().buttons ?? [];
    expect(other).toEqual({ index: 1, value: 'sale' });
    expect(await followCode(own.value, visitorFacts({ userAgent: 'Mozilla/5.0 Chrome/130' }))).toBe('https://duncit.com/pods');
  });

  it('shows what its fallbacks say, filed under the number as a campaign files somebody with no name', async () => {
    expect(await sendWhatsappTest(input({ template_params: ['Hi {{first_name|there}}', '{{record_name|friend}} in {{area}}'], as_unnamed: true }))).toBe(true);
    expect(sent()).toMatchObject({ user_name: '919876500001', template_params: ['Hi there', 'friend in Baner'] });
  });

  it('cannot show a fallback that is not there', async () => {
    await expect(sendWhatsappTest(input({ as_unnamed: true }))).rejects.toMatchObject(bad('No value for {{first_name}}. Give it a fallback first.', 'template_params'));
    expect(aisensyService.send).not.toHaveBeenCalled();
  });

  it('keeps its links for a month', async () => {
    await sendWhatsappTest(input());
    await LinkCodeModel.collection.updateMany({}, { $set: { created_at: ago(31 * DAY) } });
    await sendWhatsappTest(input());
    expect(await LinkCodeModel.countDocuments()).toBe(1);
  });

  it.each<[string, Partial<WhatsappTestInput>, string, string | undefined]>([
    ['no AiSensy campaign', { wa_campaign_name: ' ' }, 'Pick the AiSensy campaign to send', 'wa_campaign_name'],
    ['an empty value', { template_params: ['', 'x'] }, 'Fill every template parameter', 'template_params'],
    ['a variable that is not one', { template_params: ['{{frist_name}}', 'x'] }, 'Unknown variable {{frist_name}}', undefined],
    ['a number with no country code', { to: { ...to, extension: '' } }, 'Type a WhatsApp number with its country code', 'to'],
    ['a number that is not one', { to: { ...to, number: '12' } }, 'Type a WhatsApp number with its country code', 'to'],
    ['nobody’s name', { to: { ...to, name: ' ' } }, 'Say who the test goes to', 'to'],
  ])('is refused with %s', async (_what, over, message, field) => {
    await expect(sendWhatsappTest(input(over))).rejects.toMatchObject(bad(message, field));
    expect(aisensyService.send).not.toHaveBeenCalled();
  });

  it('is refused on a campaign AiSensy has paused, like a launch', async () => {
    jest.mocked(listCampaigns).mockResolvedValue([aisensyCampaign({ status: 'PAUSED' })]);
    await expect(sendWhatsappTest(input())).rejects.toMatchObject(bad('Only a live one can be sent', 'wa_campaign_name'));
  });

  it('says what AiSensy said when it does not take it', async () => {
    jest.mocked(aisensyService.send).mockRejectedValue(new GraphQLError('Template paused'));
    await expect(sendWhatsappTest(input())).rejects.toThrow('Template paused');
  });
});

describe('who may send one', () => {
  const send = (role: string) => campaignWhatsappResolvers.Mutation.sendWhatsappCampaignTest(null, { input: input() }, makeContext({ roles: [role] }));

  it.each(['SUPER_ADMIN', 'CITY_ADMIN', 'MARKETING_MANAGER', 'COMMUNICATIONS_MANAGER'])('%s may', async (role) => {
    expect(await send(role)).toBe(true);
  });

  it.each(['MARKETING_EDITOR', 'USER'])('%s may not', (role) => {
    expect(() => send(role)).toThrow('Access Denied');
  });
});
