jest.mock('@config/runtimeEnv', () => ({
  getRuntimeEnvValue: jest.fn(async (key: string) => ({ AISENSY_PROJECT_ID: '65e000000000000000000001', AISENSY_PROJECT_API_KEY: 'key' })[key] ?? ''),
}));

import { logs } from '@observability/log';
import { AisensyAccountModel } from '../../aisensy.accounts.model';
import { aisensyWallet, campaignBill, campaignOutcome, campaignUsage } from '../../aisensy.insights';

/**
 * What AiSensy knows after a message was handed over, read exactly as its
 * Project API documents it: credit in hundred-thousandths, outcomes a page at a
 * time, and the bill of each kind of message.
 */

const ROOT = 'https://apis.aisensy.com/project-apis/v1/project/65e000000000000000000001';
const FROM = new Date('2026-11-01T00:00:00.000Z');
const TO = new Date('2026-11-30T00:00:00.000Z');

const fetchMock = jest.fn();
const answer = (body: unknown) => fetchMock.mockResolvedValueOnce({ ok: true, status: 200, text: async () => JSON.stringify(body) });
const calls = () => fetchMock.mock.calls.map(([url, init]) => ({ url: String(url), init }));

beforeEach(() => {
  fetchMock.mockReset();
  globalThis.fetch = fetchMock as never;
});

describe('the wallet', () => {
  it('is the project’s own page: the credit, the number and its tier, as AiSensy writes it', async () => {
    answer({
      credit: 12_345_678,
      billing_currency: 'INR',
      wa_messaging_tier: 'TIER_10K',
      wa_quality_rating: 'GREEN',
      status: 'CONNECTED',
      active_plan: 'PRO',
      plan_renewal_on: '2026-12-01',
      mau_usage: 12,
      mau_quota: 100,
      wa_number: 919999999999,
      wa_display_name: ' Duncit ',
    });
    expect(await aisensyWallet()).toEqual({
      balance: 123.46,
      currency: 'INR',
      tier: 'TIER_10K',
      template_limit: '',
      quality: 'GREEN',
      status: 'CONNECTED',
      plan: 'PRO',
      plan_renews_on: '2026-12-01',
      active_users: 12,
      active_users_quota: 100,
      number: '919999999999',
      name: 'Duncit',
    });
    const [{ url, init }] = calls();
    expect(url).toBe(ROOT);
    expect(init.headers['X-AiSensy-Project-API-Pwd']).toBe('key');
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it('inside an envelope, or with nothing in it, is still an answer', async () => {
    answer({ data: { credit: '500000', billing_currency: 'USD' } });
    expect(await aisensyWallet()).toMatchObject({ balance: 5, currency: 'USD', tier: '' });
    answer(['odd']);
    expect(await aisensyWallet()).toMatchObject({ balance: 0, currency: 'INR', tier: '', name: '' });
    answer({ credit: 'lots', wa_number: { a: 1 } });
    expect(await aisensyWallet()).toMatchObject({ balance: 0, number: '' });
  });

  it('says in the log, by name only, what came with a tier that is not one of Meta’s', async () => {
    const warn = jest.spyOn(logs.server, 'warn').mockImplementation(() => undefined);
    answer({ wa_messaging_tier: 'TIER_2K' });
    answer({});
    await aisensyWallet();
    await aisensyWallet();
    expect(warn).not.toHaveBeenCalled();
    answer({ wa_messaging_tier: 'tier_2', wa_number: '15550001111' });
    expect(await aisensyWallet()).toMatchObject({ tier: 'tier_2' });
    expect(warn).toHaveBeenCalledWith('aisensy', 'messagingTier', expect.objectContaining({ tier: 'tier_2', fields: ['wa_messaging_tier', 'wa_number'] }));
    expect(JSON.stringify(warn.mock.calls)).not.toContain('15550001111');
    warn.mockRestore();
  });

  it('says how many people a day it may write to, when AiSensy counts them, whatever it calls the tier', async () => {
    const warn = jest.spyOn(logs.server, 'warn').mockImplementation(() => undefined);
    answer({ wa_messaging_tier: 'tier_2', daily_template_limit: 2000 });
    expect(await aisensyWallet()).toMatchObject({ tier: 'tier_2', template_limit: '2000' });
    expect(warn).not.toHaveBeenCalled();
    answer({ wa_messaging_tier: 'tier_2', daily_template_limit: 'plenty' });
    expect(await aisensyWallet()).toMatchObject({ template_limit: '' });
    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });

  it('is read as the AiSensy number asked for: its own project and key', async () => {
    const findOne = jest
      .spyOn(AisensyAccountModel, 'findOne')
      .mockReturnValue({ lean: jest.fn().mockResolvedValue({ key: 'second', project_id: '65e000000000000000000002', project_api_key: 'key-2' }) } as never);
    answer({ credit: 200_000, billing_currency: 'INR', wa_display_name: 'Sales' });
    expect(await aisensyWallet('second')).toMatchObject({ balance: 2, name: 'Sales' });
    expect(findOne).toHaveBeenCalledWith({ key: 'second' });
    const [{ url, init }] = calls();
    expect(url).toBe('https://apis.aisensy.com/project-apis/v1/project/65e000000000000000000002');
    expect(init.headers['X-AiSensy-Project-API-Pwd']).toBe('key-2');
    findOne.mockRestore();
  });
});

describe('what happened to a campaign’s messages', () => {
  const page = (count: number, after?: string) => ({
    data: Array.from({ length: count }, (_v, index) => ({ userNumber: `+91 98765 ${String(index).padStart(5, '0')}`, sentAt: '2026-11-10T10:00:00Z' })),
    paging: { cursors: after ? { after } : {} },
  });

  it('is asked for by outcome and window, one page after another until there is no more', async () => {
    answer(page(1_000, 'c1'));
    answer(page(3));
    const rows = await campaignOutcome('as 1', 'READ', FROM, TO);
    expect(rows).toHaveLength(1_003);
    expect(rows[0]).toEqual({ number: '919876500000', sent_at: new Date('2026-11-10T10:00:00Z'), delivered_at: null, read_at: null, failed_at: null, failure_code: '', failure_reason: '' });
    const window = 'category=READ&startDate=2026-11-01T00%3A00%3A00.000Z&endDate=2026-11-30T00%3A00%3A00.000Z&limit=1000';
    expect(calls().map(({ url }) => url)).toEqual([`${ROOT}/campaign/audience/as%201?${window}`, `${ROOT}/campaign/audience/as%201?${window}&after=c1`]);
  });

  it('stops at a full page that says nothing comes after it, or the same again', async () => {
    answer(page(1_000));
    await campaignOutcome('a', 'SENT' as never, FROM, TO);
    answer(page(1_000, 'same'));
    answer(page(1_000, 'same'));
    await campaignOutcome('a', 'READ', FROM, TO);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('never asks for more than fifty pages', async () => {
    for (let index = 0; index < 60; index += 1) answer(page(1_000, `c${index}`));
    await campaignOutcome('a', 'READ', FROM, TO);
    expect(fetchMock).toHaveBeenCalledTimes(50);
  });

  it('leaves out a row with no number, and a time that is not one', async () => {
    answer({ data: [{ userNumber: '' }, { userNumber: 919876500001, deliveredAt: 'soon', readAt: '2026-11-10T10:05:00Z' }, 'odd'] });
    expect(await campaignOutcome('a', 'DELIVERED', FROM, TO)).toEqual([
      { number: '919876500001', sent_at: null, delivered_at: null, read_at: new Date('2026-11-10T10:05:00Z'), failed_at: null, failure_code: '', failure_reason: '' },
    ]);
    answer({ data: 'nothing' });
    expect(await campaignOutcome('a', 'DELIVERED', FROM, TO)).toEqual([]);
  });

  it('keeps AiSensy’s own words for a failure, from whichever field its report uses', async () => {
    answer({
      data: [
        { userNumber: '919876500001', failureReason: ' Not on WhatsApp ', failedReason: 'second' },
        { userNumber: '919876500002', failedReason: 'Template paused' },
        { userNumber: '919876500003', failure_reason: 'Spam rate limit hit' },
        { userNumber: '919876500004', reason: 'Undeliverable' },
        { userNumber: '919876500005' },
      ],
    });
    const rows = await campaignOutcome('a', 'FAILED', FROM, TO);
    expect(rows.map((row) => row.failure_reason)).toEqual(['Not on WhatsApp', 'Template paused', 'Spam rate limit hit', 'Undeliverable', '']);
  });

  it('reads Meta’s own error for a failure: its code, its words and when it failed', async () => {
    answer({
      data: [
        { userNumber: '919876500001', failedAt: '2026-12-27T09:00:00Z', failurePayload: { code: '131049', reason: 'Not delivered to maintain healthy ecosystem engagement', message: 'second' }, failureReason: 'older' },
        { userNumber: '919876500002', failurePayload: { code: 130472, message: "User's number is part of an experiment" } },
        { userNumber: '919876500003', failurePayload: { error_data: { details: 'Unable to deliver message' } } },
        { userNumber: '919876500004', failurePayload: { code: '1' }, failureReason: 'older' },
      ],
    });
    const rows = await campaignOutcome('a', 'FAILED', FROM, TO);
    expect(rows.map(({ failed_at, failure_code, failure_reason }) => [failed_at, failure_code, failure_reason])).toEqual([
      [new Date('2026-12-27T09:00:00Z'), '131049', 'Not delivered to maintain healthy ecosystem engagement'],
      [null, '130472', "User's number is part of an experiment"],
      [null, '', 'Unable to deliver message'],
      [null, '1', 'older'],
    ]);
  });

  it('that AiSensy refuses is an error that says what was asked', async () => {
    fetchMock.mockResolvedValueOnce({ ok: false, status: 401, text: async () => 'Unauthorized' });
    await expect(campaignOutcome('a', 'READ', FROM, TO)).rejects.toThrow(/campaign\/audience\/a.* → HTTP 401 Unauthorized/);
  });
});

describe('what its messages were billed', () => {
  it('is added up over the days, a kind with none left out', async () => {
    answer({
      chats: [
        { mcCount: 10, mcCreditUsage: 1_090_000, ucCount: 2, ucCreditUsage: 29_000, acCount: 0, scCount: 0 },
        { mcCount: 5, mcCreditUsage: 545_000, ucCount: 'x' },
      ],
    });
    expect(await campaignUsage('as1', FROM, TO, 'UTILITY')).toEqual([
      { category: 'MARKETING', messages: 15, credit: 16.35 },
      { category: 'UTILITY', messages: 2, credit: 0.29 },
    ]);
    const [{ url, init }] = calls();
    expect(url).toBe(`${ROOT}/campaign/analytics/as1`);
    expect([init.method, JSON.parse(init.body)]).toEqual(['POST', { startDate: FROM.toISOString(), endDate: TO.toISOString() }]);
    answer({});
    expect(await campaignUsage('as1', FROM, TO, 'UTILITY')).toEqual([]);
  });

  const days = {
    chats: [
      { templateMessagesCount: 61, templateCreditUsedCount: 7_126_245, templateCreditUsedCountryWise: { 91: { count: 60, amount: 6_540_000 }, 44: { count: 1, amount: 587_245 } }, mcCount: 0, mcCreditUsage: 0 },
      { templateMessagesCount: 31, templateCreditUsedCount: 3_379_000, templateCreditUsedCountryWise: { 91: { count: 31, amount: 3_379_000 }, 1: { count: 0, amount: 0 }, other: { count: 2, amount: 5 } } },
      { templateCreditUsedCountryWise: null },
    ],
  };

  it('is by the message and the country it went to, as WhatsApp bills a template now', async () => {
    answer(days);
    const bill = await campaignBill('as1', FROM, TO);
    expect(bill).toMatchObject({ messages: 92, conversations: [] });
    expect(bill.credit).toBeCloseTo(105.05245, 5);
    // A country nothing was sent to, and a key that is no dialling code, price nothing.
    expect(bill.countries).toHaveLength(2);
    expect(bill.countries).toEqual(
      expect.arrayContaining([
        { code: '91', messages: 91, credit: expect.closeTo(99.19, 5) },
        { code: '44', messages: 1, credit: expect.closeTo(5.87245, 5) },
      ])
    );
  });

  it('belongs to the kind its template is, or to none when nobody can say', async () => {
    answer(days);
    expect(await campaignUsage('as1', FROM, TO, 'MARKETING')).toEqual([{ category: 'MARKETING', messages: 92, credit: expect.closeTo(105.05245, 5) }]);
    answer(days);
    expect(await campaignUsage('as1', FROM, TO, '')).toMatchObject([{ category: '', messages: 92 }]);
  });
});
