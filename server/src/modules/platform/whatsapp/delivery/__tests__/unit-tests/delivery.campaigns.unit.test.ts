/**
 * One AiSensy campaign as both sides see it: what AiSensy holds and counts,
 * beside what our own log counts — never merged, and refused plainly when
 * AiSensy cannot answer.
 */
jest.mock('@modules/platform/aisensy/aisensy.insights', () => ({
  AISENSY_OUTCOMES: ['DELIVERED', 'READ', 'REPLIED', 'CLICKED', 'FAILED'],
  campaignOutcome: jest.fn(),
  campaignUsage: jest.fn(),
}));
jest.mock('../../delivery.catalogue', () => ({ ...jest.requireActual('../../delivery.catalogue'), catalogue: jest.fn() }));
jest.mock('../../delivery.stats', () => ({ ...jest.requireActual('../../delivery.stats'), deliveryStats: jest.fn() }));

import type { GraphQLError } from 'graphql';
import { campaignOutcome, campaignUsage } from '@modules/platform/aisensy/aisensy.insights';
import type { AisensyTemplate } from '@modules/platform/aisensy/aisensy.project';
import { AISENSY_CAPABILITIES, campaignAnalytics, campaignDetail } from '../../delivery.campaigns';
import { catalogue, type Catalogue } from '../../delivery.catalogue';
import { deliveryStats } from '../../delivery.stats';

const template = (language: string): AisensyTemplate => ({
  id: `welcome_tpl-${language}`,
  name: 'welcome_tpl',
  status: 'APPROVED',
  category: 'UTILITY',
  language,
  body: '',
  param_count: 0,
  header: '',
  header_format: '',
  needs_media: false,
  footer: '',
  buttons: [],
  cta_buttons: [],
  rejected_reason: '',
  quality: '',
});
const FETCHED = new Date('2026-12-05T10:00:00Z');
const CAT: Catalogue = {
  campaigns: [
    { id: 'c1', name: 'welcome_v2', status: 'LIVE', template_name: 'welcome_tpl', type: 'API', media_url: 'https://cdn/w.jpg', media_filename: 'w.jpg' },
    { id: '', name: 'no_id', status: 'PAUSED', template_name: 'gone_tpl', type: 'API', media_url: '', media_filename: '' },
  ],
  templates: [template('en'), template('hi')],
  truncated: false,
  fetched_at: FETCHED,
  error: '',
};

const errorOf = async (promise: Promise<unknown>) => {
  const error = (await promise.then(
    () => null,
    (error_: unknown) => error_
  )) as GraphQLError;
  return { code: error.extensions.code, message: error.message };
};

beforeEach(() => {
  jest.mocked(catalogue).mockReset().mockResolvedValue(CAT);
  jest.mocked(campaignOutcome).mockReset().mockImplementation((_id, outcome) => Promise.resolve(Array.from({ length: outcome === 'DELIVERED' ? 3 : 1 }, () => ({ number: '', sent_at: null, delivered_at: null, read_at: null, failed_at: null, failure_code: '', failure_reason: '' }))));
  jest.mocked(campaignUsage).mockReset().mockResolvedValue([{ category: 'UTILITY', messages: 3, credit: 0.3456 }] as never);
  jest.mocked(deliveryStats).mockReset().mockResolvedValue({ campaigns: [{ campaign: 'other' }, { campaign: 'welcome_v2', attempts: 4 }] } as never);
});

describe('campaignDetail', () => {
  it('is what AiSensy holds for the campaign, with its template’s state', async () => {
    expect(await campaignDetail(' welcome_v2 ')).toEqual({
      id: 'c1',
      name: 'welcome_v2',
      status: 'LIVE',
      type: 'API',
      template_name: 'welcome_tpl',
      template_status: 'APPROVED',
      template_category: 'UTILITY',
      template_language: 'en',
      media_url: 'https://cdn/w.jpg',
      fetched_at: FETCHED.toISOString(),
    });
  });

  it('leaves the template’s state empty when AiSensy no longer has it, and a missing id empty', async () => {
    jest.mocked(catalogue).mockResolvedValue({ ...CAT, campaigns: [{ ...CAT.campaigns[1], id: undefined as unknown as string }], fetched_at: null });
    expect(await campaignDetail('no_id')).toMatchObject({ id: '', template_status: '', template_category: '', template_language: '', fetched_at: '' });
  });

  it('refuses a campaign AiSensy does not have, and passes on that AiSensy could not be read', async () => {
    expect(await errorOf(campaignDetail('nobody'))).toEqual({ code: 'NOT_FOUND', message: 'AiSensy has no campaign named "nobody"' });
    jest.mocked(catalogue).mockResolvedValue({ ...CAT, error: 'AiSensy Project API is not configured in the Tech portal' });
    expect(await errorOf(campaignDetail('welcome_v2'))).toEqual({ code: 'BAD_GATEWAY', message: 'AiSensy Project API is not configured in the Tech portal' });
  });
});

describe('campaignAnalytics', () => {
  it('puts AiSensy’s counts and bill for the window beside our own log’s row for the campaign', async () => {
    const result = await campaignAnalytics('welcome_v2', '2026-12-01T00:00:00Z', '2026-12-05T00:00:00Z');
    const from = new Date('2026-12-01T00:00:00Z');
    const to = new Date('2026-12-05T00:00:00Z');
    expect(campaignOutcome).toHaveBeenCalledWith('c1', 'DELIVERED', from, to);
    expect(campaignUsage).toHaveBeenCalledWith('c1', from, to, 'UTILITY');
    expect(deliveryStats).toHaveBeenCalledWith({ from: from.toISOString(), to: to.toISOString(), provider: 'AISENSY' });
    expect(result).toEqual({
      campaign: expect.objectContaining({ id: 'c1', name: 'welcome_v2' }),
      from: from.toISOString(),
      to: to.toISOString(),
      provider_outcomes: [
        { outcome: 'DELIVERED', count: 3 },
        { outcome: 'READ', count: 1 },
        { outcome: 'REPLIED', count: 1 },
        { outcome: 'CLICKED', count: 1 },
        { outcome: 'FAILED', count: 1 },
      ],
      billed: [{ category: 'UTILITY', messages: 3, credit: 0.35 }],
      local: { campaign: 'welcome_v2', attempts: 4 },
    });
  });

  it('bills messages of no known kind to none when AiSensy no longer has the template', async () => {
    jest.mocked(catalogue).mockResolvedValue({ ...CAT, templates: [] });
    await campaignAnalytics('welcome_v2');
    expect(campaignUsage).toHaveBeenCalledWith('c1', expect.any(Date), expect.any(Date), '');
  });

  it('has no local row when our log never sent on that campaign in the window', async () => {
    jest.mocked(deliveryStats).mockResolvedValue({ campaigns: [] } as never);
    expect((await campaignAnalytics('welcome_v2')).local).toBeNull();
  });

  it('refuses a campaign AiSensy gave no id, before asking it anything', async () => {
    expect(await errorOf(campaignAnalytics('no_id'))).toEqual({ code: 'BAD_GATEWAY', message: 'AiSensy did not give this campaign an id, so its analytics cannot be read' });
    expect(campaignOutcome).not.toHaveBeenCalled();
  });
});

describe('AISENSY_CAPABILITIES', () => {
  it('names each operation once and gives a reason for everything unsupported', () => {
    const operations = AISENSY_CAPABILITIES.map((entry) => entry.operation);
    expect(new Set(operations).size).toBe(operations.length);
    for (const entry of AISENSY_CAPABILITIES.filter((capability) => !capability.supported)) expect(entry.reason).not.toBe('');
    expect(AISENSY_CAPABILITIES.find((entry) => entry.operation === 'AUTO_RESEND_UNKNOWN')?.supported).toBe(false);
  });
});
