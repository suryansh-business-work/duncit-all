jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn(() => Promise.resolve('')) }));
jest.mock('@modules/crm/marketing/waCampaign.template', () => {
  const actual = jest.requireActual('@modules/crm/marketing/waCampaign.template');
  return { ...actual, resolveCampaign: jest.fn(), sendExtras: jest.fn(actual.sendExtras) };
});

import mongoose from 'mongoose';
import { resolveCampaign, sendExtras, type ResolvedCampaign } from '@modules/crm/marketing/waCampaign.template';
import type { AisensyTemplate } from '@modules/platform/aisensy/aisensy.project';
import { WaPreferenceModel } from '../../../waPreference.model';
import { testPreflight } from '../../delivery.preflight';

/**
 * Everything a test send would be refused for, asked before anything is sent:
 * the same checks the send makes, worded for a person, with the message as it
 * would look and what it would cost.
 */

beforeAll(() => Promise.all(Object.values(mongoose.models).map((model) => model.init())), 60_000);

const template = (over: Partial<AisensyTemplate> = {}): AisensyTemplate => ({
  id: 't1',
  name: 'welcome_tpl',
  status: 'APPROVED',
  category: 'UTILITY',
  language: 'en',
  body: 'Hi {{1}}',
  param_count: 1,
  header: '',
  header_format: 'IMAGE',
  needs_media: false,
  footer: '',
  buttons: [],
  cta_buttons: [],
  rejected_reason: '',
  quality: '',
  ...over,
});
const resolved = (over: Partial<ResolvedCampaign> = {}): ResolvedCampaign => ({
  readable: true,
  known: true,
  status: 'LIVE',
  template_name: 'welcome_tpl',
  template_category: 'UTILITY',
  msg_rate: 0.12,
  template: template(),
  media: null,
  ...over,
});
const resolve = jest.mocked(resolveCampaign);
const levels = (result: Awaited<ReturnType<typeof testPreflight>>) => Object.fromEntries(result.checks.map((check) => [check.key, [check.level, check.detail]]));

beforeEach(() => resolve.mockReset().mockResolvedValue(resolved()));

describe('testPreflight', () => {
  it('passes a message the send would take, and shows it with its cost', async () => {
    const result = await testPreflight({ wa_campaign_name: ' welcome_v2 ', destination: '+91 98765-43210', template_params: [' Asha '] });
    expect(resolve).toHaveBeenCalledWith('welcome_v2');
    expect(result).toEqual({
      ok: true,
      checks: [
        { key: 'CAMPAIGN', level: 'OK', detail: '' },
        { key: 'TEMPLATE_APPROVED', level: 'OK', detail: '' },
        { key: 'NUMBER', level: 'OK', detail: '' },
        { key: 'CONSENT', level: 'OK', detail: '' },
        { key: 'PARAMS', level: 'OK', detail: '' },
      ],
      template_name: 'welcome_tpl',
      template_status: 'APPROVED',
      template_category: 'UTILITY',
      campaign_status: 'LIVE',
      estimated_cost: 0.12,
      preview: expect.objectContaining({ body: 'Hi Asha', media_url: '' }),
    });
  });

  it('only warns when AiSensy cannot be read, and then has no template or preview to check', async () => {
    resolve.mockResolvedValue(resolved({ readable: false, known: false, status: '', template: null, template_name: '', msg_rate: 0 }));
    const result = await testPreflight({ wa_campaign_name: 'welcome_v2', destination: '919876543210' });
    expect(levels(result)).toEqual({
      CAMPAIGN: ['WARN', 'AiSensy Project API could not be read, so the campaign and template cannot be checked'],
      NUMBER: ['OK', ''],
      CONSENT: ['OK', ''],
      PARAMS: ['OK', ''],
    });
    expect(result).toMatchObject({ ok: true, preview: null, template_status: '' });
  });

  it('fails a campaign AiSensy does not have, or has but not live', async () => {
    resolve.mockResolvedValue(resolved({ known: false, status: '', template: null }));
    expect(levels(await testPreflight({ wa_campaign_name: 'x', destination: '919876543210' })).CAMPAIGN).toEqual(['FAIL', 'AiSensy has no campaign with that name']);
    resolve.mockResolvedValue(resolved({ status: 'PAUSED' }));
    const paused = await testPreflight({ wa_campaign_name: 'x', destination: '919876543210', template_params: ['a'] });
    expect(levels(paused).CAMPAIGN).toEqual(['FAIL', 'The campaign is PAUSED, not LIVE']);
    expect(paused.ok).toBe(false);
  });

  it('fails a template that is not approved, with Meta’s reason when it gave one', async () => {
    resolve.mockResolvedValue(resolved({ template: template({ status: 'REJECTED', rejected_reason: 'Promotional content' }) }));
    expect(levels(await testPreflight({ wa_campaign_name: 'x', destination: '919876543210', template_params: ['a'] })).TEMPLATE_APPROVED).toEqual([
      'FAIL',
      'The template is REJECTED: Promotional content',
    ]);
    resolve.mockResolvedValue(resolved({ template: template({ status: '' }) }));
    expect(levels(await testPreflight({ wa_campaign_name: 'x', destination: '919876543210', template_params: ['a'] })).TEMPLATE_APPROVED).toEqual([
      'FAIL',
      'The template is not approved',
    ]);
  });

  it('fails a number WhatsApp cannot reach, or none at all', async () => {
    expect(levels(await testPreflight({ wa_campaign_name: 'x', destination: '12', template_params: ['a'] })).NUMBER).toEqual(['FAIL', 'Enter the country code and number, digits only']);
    const blank = await testPreflight({ wa_campaign_name: 'x', destination: undefined as unknown as string, template_params: ['a'] });
    expect(levels(blank)).toMatchObject({ NUMBER: ['FAIL', 'Enter the country code and number, digits only'], CONSENT: ['OK', ''] });
  });

  it('warns about what the number has switched off', async () => {
    await WaPreferenceModel.create({ destination: '919876543210', opted_out: ['marketing', 'reminder'] });
    expect(levels(await testPreflight({ wa_campaign_name: 'x', destination: '919876543210', template_params: ['a'] })).CONSENT).toEqual([
      'WARN',
      'This number has switched off: marketing, reminder',
    ]);
  });

  it('fails a blank value, and anything the send itself would refuse, in the send’s own words', async () => {
    expect(levels(await testPreflight({ wa_campaign_name: 'x', destination: '919876543210', template_params: ['  '] })).PARAMS).toEqual(['FAIL', 'Fill every template parameter']);
    expect(levels(await testPreflight({ wa_campaign_name: 'x', destination: '919876543210', template_params: [null as unknown as string] })).PARAMS[1]).toBe('Fill every template parameter');
    const wrongCount = await testPreflight({ wa_campaign_name: 'x', destination: '919876543210', template_params: null });
    expect(wrongCount.checks.find((check) => check.key === 'PARAMS')).toMatchObject({ level: 'FAIL', detail: expect.stringContaining('welcome_tpl') });
    resolve.mockResolvedValue(resolved({ template: template({ needs_media: true }) }));
    expect(levels(await testPreflight({ wa_campaign_name: 'x', destination: '919876543210', template_params: ['a'] })).PARAMS[1]).toBe(
      '"welcome_tpl" needs a header image. Add its public URL, or attach one to the campaign in AiSensy.'
    );
  });

  it('words a refusal that is not an Error plainly', async () => {
    jest.mocked(sendExtras).mockImplementationOnce(() => {
      throw 'odd';
    });
    expect(levels(await testPreflight({ wa_campaign_name: 'x', destination: '919876543210', template_params: ['a'] })).PARAMS).toEqual(['FAIL', 'The values do not match the template']);
  });

  it('previews the header asset given, else the campaign’s own, and the link values given', async () => {
    resolve.mockResolvedValue(
      resolved({
        media: { url: 'https://cdn/campaign.jpg', filename: 'c.jpg' },
        template: template({ needs_media: true, cta_buttons: [{ type: 'URL', text: 'Open', url: 'https://duncit.com/{{1}}', url_param: 1 }] }),
      })
    );
    const own = await testPreflight({ wa_campaign_name: 'x', destination: '919876543210', template_params: ['a'], buttons: [{ index: 0, value: 'p-1' }] });
    expect(own.ok).toBe(true);
    expect(own.preview).toMatchObject({ media_url: 'https://cdn/campaign.jpg', buttons: [{ final_url: 'https://duncit.com/p-1' }] });
    const given = await testPreflight({
      wa_campaign_name: 'x',
      destination: '919876543210',
      template_params: ['a'],
      media: { url: 'https://cdn/mine.jpg', filename: 'm.jpg' },
      buttons: [{ index: 0, value: 'p-2' }],
    });
    expect(given.preview?.media_url).toBe('https://cdn/mine.jpg');
    const noLink = await testPreflight({ wa_campaign_name: 'x', destination: '919876543210', template_params: ['a'] });
    expect(levels(noLink).PARAMS[0]).toBe('FAIL');
    expect(noLink.preview?.buttons[0]).toMatchObject({ value_known: false });
  });

  it('reads a missing campaign name as blank', async () => {
    await testPreflight({ wa_campaign_name: undefined as unknown as string, destination: '919876543210' });
    expect(resolve).toHaveBeenCalledWith('');
  });
});
