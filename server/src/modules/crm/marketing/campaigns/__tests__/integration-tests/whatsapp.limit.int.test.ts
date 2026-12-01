jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn() }));

import { getRuntimeEnvValue } from '@config/runtimeEnv';
import { logs } from '@observability/log';
import { processMetaWebhookOutcome } from '../../../social/social.webhook.process';
import { parseLimitWebhook, reportedLimit, storeLimitWebhook } from '../../whatsapp/whatsapp.limit';
import { WaMessagingLimitModel } from '../../whatsapp/waMessagingLimit.model';

/** Where the messaging limit comes from: Meta live, what its webhook last reported, then AiSensy. */

const TOKEN = 'meta-read-token';
const ENV = { WHATSAPP_PHONE_NUMBER_ID: ' 106540352242922 ', WHATSAPP_ACCESS_TOKEN: TOKEN };
const env = (values: Record<string, string>) => jest.mocked(getRuntimeEnvValue).mockImplementation(async (key) => values[key] ?? '');

const fetchMock = jest.fn();
const realFetch = globalThis.fetch;
const answer = (body: unknown, ok = true) => fetchMock.mockResolvedValueOnce({ ok, status: ok ? 200 : 400, json: async () => body, headers: new Headers() });

const webhook = (value: Record<string, unknown>, { field = 'business_capability_update', id = 'waba-1', time = 1_739_321_024 }: { field?: string; id?: string; time?: number } = {}) => ({
  object: 'whatsapp_business_account',
  entry: [{ id, time, changes: [{ field, value }] }],
});

beforeAll(() => WaMessagingLimitModel.init());
beforeEach(() => {
  env({});
  fetchMock.mockReset();
  globalThis.fetch = fetchMock;
});
afterEach(() => {
  globalThis.fetch = realFetch;
  jest.restoreAllMocks();
});

describe('the limit', () => {
  it('is what Meta answers for the number now, asked with the token out of the address', async () => {
    env(ENV);
    answer({ whatsapp_business_manager_messaging_limit: 'TIER_2K', id: '106540352242922' });
    await storeLimitWebhook(webhook({ max_daily_conversations_per_business: 250 }));
    expect(await reportedLimit('tier_2')).toEqual({ raw: 'TIER_2K', source: 'META' });
    const [[url, init]] = fetchMock.mock.calls;
    expect(String(url)).toBe('https://graph.facebook.com/v25.0/106540352242922?fields=whatsapp_business_manager_messaging_limit');
    expect(init.headers).toEqual({ Authorization: `Bearer ${TOKEN}` });
  });

  it('is asked for at the version the Tech portal names, and in the old field when the new one is empty', async () => {
    env({ ...ENV, WHATSAPP_GRAPH_VERSION: 'v27.0' });
    answer({ id: '106540352242922' });
    answer({ messaging_limit_tier: 'TIER_10K' });
    expect(await reportedLimit('')).toEqual({ raw: 'TIER_10K', source: 'META' });
    expect(fetchMock.mock.calls.map(([url]) => String(url))).toEqual([
      'https://graph.facebook.com/v27.0/106540352242922?fields=whatsapp_business_manager_messaging_limit',
      'https://graph.facebook.com/v27.0/106540352242922?fields=messaging_limit_tier',
    ]);
  });

  it('is what the webhook last reported when Meta refuses, and the token is not logged', async () => {
    const warn = jest.spyOn(logs.server, 'warn').mockImplementation(() => undefined);
    env(ENV);
    answer({ error: { message: 'Invalid OAuth access token', code: 190 } }, false);
    await storeLimitWebhook(webhook({ max_daily_conversations_per_business: 2000 }));
    expect(await reportedLimit('tier_2')).toEqual({ raw: '2000', source: 'META_WEBHOOK' });
    expect(warn).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(warn.mock.calls)).not.toContain(TOKEN);
  });

  it.each<Record<string, string>>([{}, { WHATSAPP_PHONE_NUMBER_ID: '1' }, { WHATSAPP_ACCESS_TOKEN: TOKEN }])('is AiSensy’s own word when nothing else is known (%p)', async (values) => {
    env(values);
    expect(await reportedLimit('tier_2')).toEqual({ raw: 'tier_2', source: 'AISENSY' });
    expect(await reportedLimit('')).toEqual({ raw: '', source: '' });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('a webhook delivery', () => {
  const limits = (payload: unknown) => parseLimitWebhook(payload).map(({ limit, field }) => [limit, field]);

  it('reports the business limit before any field it replaced', () => {
    expect(limits(webhook({ max_daily_conversations_per_business: 'TIER_2K', max_daily_conversation_per_phone: 250 }))).toEqual([['TIER_2K', 'max_daily_conversations_per_business']]);
    expect(limits(webhook({ max_daily_conversation_per_phone: -1 }))).toEqual([['-1', 'max_daily_conversation_per_phone']]);
    expect(limits(webhook({ max_daily_conversations_per_phone: 10_000 }))).toEqual([['10000', 'max_daily_conversations_per_phone']]);
    expect(limits(webhook({ current_limit: 'TIER_10K', event: 'UPGRADE' }, { field: 'phone_number_quality_update' }))).toEqual([['TIER_10K', 'current_limit']]);
  });

  it('of a faster number, of something else, or of nobody reports nothing', () => {
    expect(limits(webhook({ current_limit: 'TIER_UNLIMITED', event: 'THROUGHPUT_UPGRADE' }, { field: 'phone_number_quality_update' }))).toEqual([]);
    expect(limits(webhook({ max_phone_numbers_per_waba: 25 }))).toEqual([]);
    expect(limits(webhook({ current_limit: 'TIER_2K' }, { field: 'messages' }))).toEqual([]);
    expect(limits(webhook({ current_limit: 'TIER_2K' }, { id: '' }))).toEqual([]);
    expect(limits(webhook({ current_limit: 'TIER_2K' }, { time: 0 }))).toEqual([]);
    expect(limits({ ...webhook({ current_limit: 'TIER_2K' }), object: 'page' })).toEqual([]);
    expect(limits({ object: 'whatsapp_business_account', entry: 'none' })).toEqual([]);
    expect(limits(null)).toEqual([]);
  });

  it('is kept as Meta wrote it, once for each account, and a late one does not undo a newer one', async () => {
    const kept = () => WaMessagingLimitModel.find().sort({ waba_id: 1 }).select('-_id waba_id limit field reported_at').lean();
    const report = (limit: unknown, time: number, id = 'waba-1') => storeLimitWebhook(webhook({ max_daily_conversations_per_business: limit }, { time, id }));
    await report('TIER_250', 1_000);
    await report('TIER_250', 1_000);
    await report('TIER_2K', 3_000);
    await report('TIER_10K', 2_000);
    await report(250, 500, 'waba-2');
    const field = 'max_daily_conversations_per_business';
    expect(await kept()).toEqual([
      { waba_id: 'waba-1', limit: 'TIER_2K', field, reported_at: new Date(3_000_000) },
      { waba_id: 'waba-2', limit: '250', field, reported_at: new Date(500_000) },
    ]);
    expect(await reportedLimit('tier_2')).toEqual({ raw: 'TIER_2K', source: 'META_WEBHOOK' });
  });

  it('comes through the webhook Meta already calls', async () => {
    expect(await processMetaWebhookOutcome(webhook({ max_daily_conversations_per_business: 2000 }))).toMatchObject({ events: 0, failed: 0 });
    expect(await WaMessagingLimitModel.findOne().lean()).toMatchObject({ waba_id: 'waba-1', limit: '2000' });
    await processMetaWebhookOutcome({ object: 'page', entry: [] });
    expect(await WaMessagingLimitModel.countDocuments()).toBe(1);
  });
});
