/**
 * Who may read the unified WhatsApp log and act on its messages. The work is
 * the services' (their own tests); here, that each door lets in exactly its
 * roles, refuses everyone else before anything is read or sent, and hands
 * the arguments through untouched.
 */
jest.mock('@observability/log', () => ({ logs: { server: { info: jest.fn() } } }));
jest.mock('../../delivery.actor', () => ({ actorOf: jest.fn() }));
jest.mock('../../delivery.campaigns', () => ({ AISENSY_CAPABILITIES: [{ operation: 'TEMPLATE_LIST', supported: true, reason: '' }], campaignAnalytics: jest.fn(), campaignDetail: jest.fn() }));
jest.mock('../../delivery.catalogue', () => ({ catalogue: jest.fn(), templatesNamed: jest.fn() }));
jest.mock('../../delivery.detail', () => ({ deliveryByMessageId: jest.fn(), deliveryDetail: jest.fn() }));
jest.mock('../../delivery.health', () => ({ webhookHealth: jest.fn() }));
jest.mock('../../delivery.preflight', () => ({ testPreflight: jest.fn() }));
jest.mock('../../delivery.reconcile', () => ({ reconcileDue: jest.fn(), reconcileMessage: jest.fn() }));
jest.mock('../../delivery.retry', () => ({ retryMessage: jest.fn() }));
jest.mock('../../delivery.stats', () => ({ deliveryStats: jest.fn() }));
jest.mock('../../delivery.table', () => ({ DELIVERY_ROW_KINDS: ['MESSAGE', 'RECIPIENT', 'COMMUNICATION'], deliveryTable: jest.fn() }));
jest.mock('../../delivery.webhook', () => ({ replayWebhook: jest.fn() }));

import { makeContext } from '@test/harness';
import { logs } from '@observability/log';
import { actorOf } from '../../delivery.actor';
import { campaignAnalytics, campaignDetail } from '../../delivery.campaigns';
import { catalogue, templatesNamed } from '../../delivery.catalogue';
import { deliveryByMessageId, deliveryDetail } from '../../delivery.detail';
import { webhookHealth } from '../../delivery.health';
import { testPreflight } from '../../delivery.preflight';
import { reconcileDue, reconcileMessage } from '../../delivery.reconcile';
import { whatsappDeliveryResolvers } from '../../delivery.resolver';
import { retryMessage } from '../../delivery.retry';
import { deliveryStats } from '../../delivery.stats';
import { deliveryTable } from '../../delivery.table';
import { replayWebhook } from '../../delivery.webhook';

const { Query, Mutation } = whatsappDeliveryResolvers;
const ALL_ROLES = ['SUPER_ADMIN', 'TECH_MANAGER', 'COMMUNICATIONS_MANAGER', 'LOGS_MANAGER', 'CITY_ADMIN', 'MARKETING_MANAGER', 'MARKETING_EDITOR', 'ZONAL_ADMIN', 'USER'];
const READERS = ['SUPER_ADMIN', 'TECH_MANAGER', 'COMMUNICATIONS_MANAGER', 'LOGS_MANAGER'];
const CATALOGUE_READ = ['SUPER_ADMIN', 'CITY_ADMIN', 'MARKETING_MANAGER', 'COMMUNICATIONS_MANAGER', 'LOGS_MANAGER'];
const TEST_SENDERS = ['SUPER_ADMIN', 'CITY_ADMIN', 'COMMUNICATIONS_MANAGER'];
const TRACKERS = ['SUPER_ADMIN', 'TECH_MANAGER', 'COMMUNICATIONS_MANAGER'];
const RESENDERS = ['SUPER_ADMIN', 'COMMUNICATIONS_MANAGER'];

const ctxAs = (role: string) => makeContext({ id: 'u1', roles: [role] });
const CAT = { templates: [{ id: 't1', name: 'welcome' }], truncated: true, fetched_at: new Date('2026-12-05T10:00:00Z'), error: '', campaigns: [] };
const AT = new Date('2026-12-05T11:00:00Z');

/** Every door, with the arguments it is called with and the service it hands them to. */
const DOORS: { name: string; allowed: string[]; run: (ctx: ReturnType<typeof ctxAs>) => unknown; service: jest.Mock }[] = [
  { name: 'whatsappDeliveryLog', allowed: READERS, run: (ctx) => Query.whatsappDeliveryLog({}, { input: { page: 2 } }, ctx), service: jest.mocked(deliveryTable) },
  { name: 'whatsappDeliveryMessage', allowed: READERS, run: (ctx) => Query.whatsappDeliveryMessage({}, { kind: 'RECIPIENT', id: 'r1' }, ctx), service: jest.mocked(deliveryDetail) },
  { name: 'whatsappDeliveryByMessageId', allowed: READERS, run: (ctx) => Query.whatsappDeliveryByMessageId({}, { message_id: 'm1' }, ctx), service: jest.mocked(deliveryByMessageId) },
  { name: 'whatsappDeliveryStats', allowed: READERS, run: (ctx) => Query.whatsappDeliveryStats({}, { provider: 'OPENWA' }, ctx), service: jest.mocked(deliveryStats) },
  { name: 'whatsappWebhookHealth', allowed: READERS, run: (ctx) => Query.whatsappWebhookHealth({}, {}, ctx), service: jest.mocked(webhookHealth) },
  {
    name: 'whatsappTestPreflight',
    allowed: TEST_SENDERS,
    run: (ctx) => Query.whatsappTestPreflight({}, { input: { wa_campaign_name: 'w', destination: '91' } }, ctx),
    service: jest.mocked(testPreflight),
  },
  { name: 'aisensyTemplateList', allowed: CATALOGUE_READ, run: (ctx) => Query.aisensyTemplateList({}, { fresh: true }, ctx), service: jest.mocked(catalogue) },
  { name: 'aisensyTemplatesByName', allowed: CATALOGUE_READ, run: (ctx) => Query.aisensyTemplatesByName({}, { name: 'welcome', language: 'en' }, ctx), service: jest.mocked(templatesNamed) },
  { name: 'aisensyTemplateById', allowed: CATALOGUE_READ, run: (ctx) => Query.aisensyTemplateById({}, { id: ' t1 ' }, ctx), service: jest.mocked(catalogue) },
  { name: 'aisensyCampaignDetail', allowed: CATALOGUE_READ, run: (ctx) => Query.aisensyCampaignDetail({}, { name: 'welcome' }, ctx), service: jest.mocked(campaignDetail) },
  { name: 'aisensyCampaignAnalytics', allowed: READERS, run: (ctx) => Query.aisensyCampaignAnalytics({}, { name: 'welcome', from: 'a', to: 'b' }, ctx), service: jest.mocked(campaignAnalytics) },
  { name: 'refreshWhatsappDeliveryStatus', allowed: TRACKERS, run: (ctx) => Mutation.refreshWhatsappDeliveryStatus({}, { id: 'm1' }, ctx), service: jest.mocked(reconcileMessage) },
  { name: 'reconcileWhatsappDelivery', allowed: TRACKERS, run: (ctx) => Mutation.reconcileWhatsappDelivery({}, {}, ctx), service: jest.mocked(reconcileDue) },
  { name: 'replayAisensyWebhook', allowed: TRACKERS, run: (ctx) => Mutation.replayAisensyWebhook({}, { id: 'w1' }, ctx), service: jest.mocked(replayWebhook) },
  { name: 'retryWhatsappMessage', allowed: RESENDERS, run: (ctx) => Mutation.retryWhatsappMessage({}, { id: 'm1' }, ctx), service: jest.mocked(retryMessage) },
];

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(deliveryTable).mockResolvedValue({ rows: [], total: 0, page: 2, page_size: 25 });
  jest.mocked(catalogue).mockResolvedValue(CAT as never);
  jest.mocked(templatesNamed).mockReturnValue([]);
  jest.mocked(reconcileMessage).mockResolvedValue({ id: 'm1', found: [], error: '' });
  jest.mocked(deliveryDetail).mockResolvedValue({ id: 'm1' } as never);
  jest.mocked(replayWebhook).mockResolvedValue({ _id: 'w1', at: AT, processing_status: 'DUPLICATE' } as never);
  jest.mocked(actorOf).mockResolvedValue({ id: 'u1', name: 'Asha' });
  jest.mocked(retryMessage).mockResolvedValue({ log_id: 'n1', delivery_status: 'SUBMITTED', message_id: 'x', reason: '' });
});

async function outcome(run: () => unknown) {
  try {
    return { value: await run(), code: null };
  } catch (error) {
    return { value: null, code: (error as { extensions?: { code?: string } }).extensions?.code };
  }
}

describe.each(DOORS)('$name', ({ allowed, run, service }) => {
  it.each(allowed)('lets %s in', async (role) => {
    expect((await outcome(() => run(ctxAs(role)))).code).toBeNull();
    expect(service).toHaveBeenCalled();
  });

  it.each(ALL_ROLES.filter((role) => !allowed.includes(role)))('refuses %s before doing anything', async (role) => {
    expect((await outcome(() => run(ctxAs(role)))).code).toBe('FORBIDDEN');
    expect(service).not.toHaveBeenCalled();
  });

  it('refuses a signed-out caller', async () => {
    expect((await outcome(() => run(makeContext(null)))).code).toBe('UNAUTHENTICATED');
    expect(service).not.toHaveBeenCalled();
  });
});

describe('what reaches the services', () => {
  const admin = ctxAs('SUPER_ADMIN');

  it('passes the log’s page, the message’s kind and id, the message id and the stats window through', async () => {
    await Query.whatsappDeliveryLog({}, { input: { page: 2 } }, admin);
    expect(deliveryTable).toHaveBeenCalledWith({ page: 2 });
    await Query.whatsappDeliveryMessage({}, { kind: 'COMMUNICATION', id: 'c1' }, admin);
    expect(deliveryDetail).toHaveBeenCalledWith('COMMUNICATION', 'c1');
    await Query.whatsappDeliveryByMessageId({}, { message_id: 'wamid.A' }, admin);
    expect(deliveryByMessageId).toHaveBeenCalledWith('wamid.A');
    const window = { from: '2026-12-01', to: '2026-12-05', provider: 'AISENSY' };
    await Query.whatsappDeliveryStats({}, window, admin);
    expect(deliveryStats).toHaveBeenCalledWith(window);
    const input = { wa_campaign_name: 'w', destination: '91', template_params: ['a'] };
    await Query.whatsappTestPreflight({}, { input }, admin);
    expect(testPreflight).toHaveBeenCalledWith(input);
    await Query.aisensyCampaignAnalytics({}, { name: 'welcome', from: 'a', to: 'b' }, admin);
    expect(campaignAnalytics).toHaveBeenCalledWith('welcome', 'a', 'b');
    await Query.aisensyCampaignDetail({}, { name: 'welcome' }, admin);
    expect(campaignDetail).toHaveBeenCalledWith('welcome');
  });

  it('refuses a kind of row the log does not have, before reading anything', async () => {
    expect(await outcome(() => Query.whatsappDeliveryMessage({}, { kind: 'EMAIL', id: 'x' }, admin))).toEqual({ value: null, code: 'BAD_USER_INPUT' });
    expect(deliveryDetail).not.toHaveBeenCalled();
    expect(() => Query.whatsappDeliveryMessage({}, { kind: 'EMAIL', id: 'x' }, admin)).toThrow('kind must be one of MESSAGE, RECIPIENT, COMMUNICATION');
  });

  it('lists the templates as the catalogue holds them, freshly when asked, with the time as text', async () => {
    expect(await Query.aisensyTemplateList({}, { fresh: true }, admin)).toEqual({ templates: CAT.templates, truncated: true, fetched_at: '2026-12-05T10:00:00.000Z', error: '' });
    expect(catalogue).toHaveBeenCalledWith(true);
    jest.mocked(catalogue).mockResolvedValue({ ...CAT, fetched_at: null, error: 'down' } as never);
    expect(await Query.aisensyTemplateList({}, {}, admin)).toMatchObject({ fetched_at: '', error: 'down' });
    expect(catalogue).toHaveBeenLastCalledWith(false);
  });

  it('finds templates by name and language, and one by its id, or none', async () => {
    await Query.aisensyTemplatesByName({}, { name: 'welcome', language: 'en' }, admin);
    expect(templatesNamed).toHaveBeenCalledWith(CAT, 'welcome', 'en');
    expect(await Query.aisensyTemplateById({}, { id: ' t1 ' }, admin)).toEqual(CAT.templates[0]);
    expect(await Query.aisensyTemplateById({}, { id: 'gone' }, admin)).toBeNull();
  });

  it('says what can and cannot be done with AiSensy', () => {
    expect(Query.aisensyCapabilities({}, {}, admin)).toEqual([{ operation: 'TEMPLATE_LIST', supported: true, reason: '' }]);
    expect(() => Query.aisensyCapabilities({}, {}, ctxAs('USER'))).toThrow('Access Denied');
  });

  it('refreshes one message and returns it as it now reads', async () => {
    expect(await Mutation.refreshWhatsappDeliveryStatus({}, { id: 'm1' }, admin)).toEqual({ id: 'm1', found: [], error: '', message: { id: 'm1' } });
    expect(deliveryDetail).toHaveBeenCalledWith('MESSAGE', 'm1');
  });

  it('replays a post, logs who did it, and returns it with its id and time as text', async () => {
    expect(await Mutation.replayAisensyWebhook({}, { id: 'w1' }, admin)).toMatchObject({ id: 'w1', at: AT.toISOString(), processing_status: 'DUPLICATE' });
    expect(logs.server.info).toHaveBeenCalledWith('whatsapp', 'webhookReplay', { webhook_id: 'w1', actor_id: 'u1', status: 'DUPLICATE' });
  });

  it('sends a failed message again as the person who pressed it, and logs it', async () => {
    expect(await Mutation.retryWhatsappMessage({}, { id: 'm1' }, admin)).toMatchObject({ log_id: 'n1', delivery_status: 'SUBMITTED' });
    expect(actorOf).toHaveBeenCalledWith(expect.objectContaining({ id: 'u1' }));
    expect(retryMessage).toHaveBeenCalledWith('m1', { id: 'u1', name: 'Asha' });
    expect(logs.server.info).toHaveBeenCalledWith('whatsapp', 'manualRetry', { log_id: 'm1', new_log_id: 'n1', actor_id: 'u1', status: 'SUBMITTED' });
  });
});
