/**
 * Onboarding › Settings › APIs & Integrations against a real database: who may
 * do what, partner API clients and their keys (shown once, stored hashed),
 * signed callback hooks (secret shown once, sealed at rest, never over MCP),
 * test callbacks, deliveries and their retry, the masked Integration Logs, the
 * event → channel map, health, validation and the read-only API tests.
 * Only the transports, DNS checks and the WhatsApp gateway are faked.
 */
jest.mock('@observability/log', () => ({ logs: { server: { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() } } }));
jest.mock('@utils/open-graph', () => ({ isFetchable: jest.fn().mockResolvedValue(true) }));
jest.mock('@modules/crm/whatsapp/whatsapp.accounts', () => ({ connectedAccounts: jest.fn().mockResolvedValue([{ key: 'wa-onboarding' }]) }));
jest.mock('@modules/ai/automation/bot/bot.send', () => ({ sendOpenWaMessage: jest.fn().mockResolvedValue(undefined) }));
jest.mock('@services/notify/notify.service', () => {
  const mocked = {
    notifyEvent: jest.fn().mockResolvedValue({ wa: { ok: true }, mail: { ok: true } }),
    notifyEach: jest.fn().mockResolvedValue([]),
  };
  // The fire-and-forget door sends the same event, so one mock records both.
  return { ...mocked, notifyLater: mocked.notifyEvent };
});
jest.mock('@services/email/email.service', () => {
  const actual = jest.requireActual('@services/email/email.service');
  return Object.fromEntries(Object.entries(actual).map(([k, v]) => [k, typeof v === 'function' ? jest.fn().mockResolvedValue({}) : v]));
});

import { createHmac } from 'node:crypto';
import { Types } from 'mongoose';
import type { GraphQLContext } from '@context';
import { AutomationFlowModel } from '@modules/ai/automation/automation.model';
import { ApiKeyModel } from '@modules/platform/apiKey/apiKey.model';
import { isFetchable } from '@utils/open-graph';
import { connectedAccounts } from '@modules/crm/whatsapp/whatsapp.accounts';
import { onboardingIntegrationResolvers } from '../../integration/onboardingIntegration.resolver';
import { ONBOARDING_API_CATALOGUE } from '../../integration/onboardingApi.catalog';
import { OnboardingCallbackHookModel, OnboardingDeliveryModel, OnboardingIntegrationModel } from '../../integration/onboardingIntegration.model';
import { logIntegration } from '../../integration/onboardingLog';
import { SIGNATURE_HEADER, TIMESTAMP_HEADER } from '../../integration/onboardingIntegration.constants';

const { Query, Mutation } = onboardingIntegrationResolvers;
const as = (roles: string[], extra: Partial<GraphQLContext> = {}) => ({ user: { id: new Types.ObjectId().toString(), roles }, ...extra }) as unknown as GraphQLContext;
const manager = as(['ONBOARDING_MANAGER']);
const developer = as(['DEVELOPERS_MANAGER']);
const outsider = as(['SUPPORT_MANAGER']);
const mcp = as(['ONBOARDING_MANAGER'], { client: { surface: 'API', app: 'mcp-tools' } });
const fetchSpy = jest.spyOn(globalThis, 'fetch');

jest.setTimeout(60_000);

// A thunk, so a resolver that throws before returning a promise is caught too.
const refusal = async (run: () => unknown) => {
  try {
    await run();
  } catch (err) {
    const error = err as { message: string; extensions?: { code?: string } };
    return { code: error.extensions?.code, message: error.message };
  }
  throw new Error('expected the call to be refused');
};

const hookInput = (over: Record<string, unknown> = {}) => ({ name: 'Partner CRM', url: 'https://hooks.partner.example/duncit', events: ['onboarding.meeting.booked'], ...over });

beforeAll(() => {
  process.env.JWT_SECRET ??= 'integration-test-secret';
});

beforeEach(() => {
  fetchSpy.mockReset();
  (isFetchable as jest.Mock).mockResolvedValue(true);
  (connectedAccounts as jest.Mock).mockResolvedValue([{ key: 'wa-onboarding' }]);
});

afterAll(() => fetchSpy.mockRestore());

describe('who may use it', () => {
  it('refuses anyone outside onboarding, tech and developers', async () => {
    expect(await refusal(() => Query.onboardingIntegrations({}, {}, outsider))).toMatchObject({ code: 'FORBIDDEN' });
    expect(await refusal(() => Query.onboardingIntegrationLogsTable({}, {}, outsider))).toMatchObject({ code: 'FORBIDDEN' });
  });

  it('lets a developers manager run the API side but not the applicant messages or bookings', async () => {
    expect((await Query.onboardingApiCatalogue({}, {}, developer)).endpoints.length).toBe(ONBOARDING_API_CATALOGUE.length);
    expect(await refusal(() => Query.onboardingChannelSettings({}, {}, developer))).toMatchObject({ code: 'FORBIDDEN' });
    expect(await refusal(() => Mutation.saveOnboardingChannelSettings({}, { input: {} }, developer))).toMatchObject({ code: 'FORBIDDEN' });
    expect(await refusal(() => Query.onboardingApplicantStatus({}, { request_no: 'DUN-HOST-1' }, developer))).toMatchObject({ code: 'FORBIDDEN' });
  });
});

describe('the API catalogue', () => {
  it('documents the public surface with its auth, scopes and callback events', async () => {
    const catalogue = await Query.onboardingApiCatalogue({}, {}, manager);
    expect(catalogue).toMatchObject({ base_url: '/onboarding-api/v1', auth_header: 'x-api-key' });
    expect(catalogue.scopes).toContain('onboarding:meeting:write');
    expect(catalogue.events).toContain('onboarding.meeting.rescheduled');
    expect(catalogue.endpoints.find((row) => row.id === 'book')).toMatchObject({ method: 'POST', testable: false, applicant_proof: 'EMAIL_CODE' });
  });
});

describe('integrations and partner keys', () => {
  it('lists the four built-in channels once, however often it is read', async () => {
    await Query.onboardingIntegrations({}, {}, manager);
    const rows = await Query.onboardingIntegrations({}, {}, manager);
    expect(rows.map((row) => row.key).sort((a, b) => a.localeCompare(b))).toEqual(['EMAIL', 'MCP', 'OPENWA', 'WEBSITE']);
    expect(rows.every((row) => row.enabled && row.key_prefix === null)).toBe(true);
  });

  it('creates an API client whose key is shown once and stored only as a hash', async () => {
    const created = await Mutation.createOnboardingApiClient({}, { input: { name: ' Website partner ', scopes: ['onboarding:config:read', 'onboarding:config:read'], rate_limit_per_minute: 30 } }, developer);

    expect(created.raw_key).toMatch(/^dk_live_[0-9a-f]{48}$/);
    expect(created.integration).toMatchObject({ kind: 'API_CLIENT', name: 'Website partner', scopes: ['onboarding:config:read'], rate_limit_per_minute: 30, enabled: true });
    expect(created.integration.key_prefix).toBe(created.raw_key.slice(0, 10));
    const stored = await ApiKeyModel.findOne({ key_prefix: created.integration.key_prefix }).lean();
    expect(stored?.scopes).toEqual(['onboarding:config:read']);
    expect(JSON.stringify(stored)).not.toContain(created.raw_key);
    expect(JSON.stringify(await Query.onboardingIntegrations({}, {}, manager))).not.toContain(created.raw_key);
  });

  it.each([
    [{ name: 'X', scopes: ['bookings:write'] }, /Unknown scope: bookings:write/],
    [{ name: 'X', scopes: [] }, /at least one scope/],
    [{ name: '  ', scopes: ['onboarding:config:read'] }, /Name the integration/],
    [{ name: 'x'.repeat(81), scopes: ['onboarding:config:read'] }, /under 80 characters/],
    [{ name: 'X', scopes: ['onboarding:config:read'], rate_limit_per_minute: 601 }, /from 1 to 600/],
    [{ name: 'X', scopes: ['onboarding:config:read'], rate_limit_per_minute: 1.5 }, /from 1 to 600/],
  ])('refuses %j and creates no key', async (input, message) => {
    expect(await refusal(() => Mutation.createOnboardingApiClient({}, { input }, manager))).toMatchObject({ code: 'BAD_USER_INPUT', message: expect.stringMatching(message) });
    expect(await ApiKeyModel.countDocuments()).toBe(0);
    expect(await OnboardingIntegrationModel.countDocuments({ kind: 'API_CLIENT' })).toBe(0);
  });

  it('edits a client and keeps its key’s scopes in step', async () => {
    const { integration } = await Mutation.createOnboardingApiClient({}, { input: { name: 'P', scopes: ['onboarding:config:read'] } }, manager);
    const updated = await Mutation.updateOnboardingIntegration(
      {},
      { key: integration.key, input: { name: 'Partner two', enabled: false, scopes: ['onboarding:availability:read'], rate_limit_per_minute: 5 } },
      manager
    );
    expect(updated).toMatchObject({ name: 'Partner two', enabled: false, scopes: ['onboarding:availability:read'], rate_limit_per_minute: 5 });
    expect((await ApiKeyModel.findOne({ key_prefix: integration.key_prefix }).lean())?.scopes).toEqual(['onboarding:availability:read']);
  });

  it('switches a built-in channel off but never gives it scopes', async () => {
    await Query.onboardingIntegrations({}, {}, manager);
    expect((await Mutation.updateOnboardingIntegration({}, { key: 'OPENWA', input: { enabled: false } }, manager)).enabled).toBe(false);
    expect(await refusal(() => Mutation.updateOnboardingIntegration({}, { key: 'OPENWA', input: { scopes: ['onboarding:config:read'] } }, manager))).toMatchObject({
      code: 'BAD_USER_INPUT',
    });
    expect(await refusal(() => Mutation.updateOnboardingIntegration({}, { key: 'NOPE', input: { enabled: true } }, manager))).toMatchObject({ code: 'NOT_FOUND' });
  });

  it('rotates a key: the old one is revoked and a new one is shown once', async () => {
    const created = await Mutation.createOnboardingApiClient({}, { input: { name: 'P', scopes: ['onboarding:config:read'] } }, manager);
    const rotated = await Mutation.rotateOnboardingApiKey({}, { key: created.integration.key }, manager);

    expect(rotated.raw_key).not.toBe(created.raw_key);
    expect(await ApiKeyModel.countDocuments({ revoked_at: null })).toBe(1);
    expect((await ApiKeyModel.findOne({ key_prefix: rotated.integration.key_prefix, revoked_at: null }).lean())?.scopes).toEqual(['onboarding:config:read']);
    expect(await refusal(() => Mutation.rotateOnboardingApiKey({}, { key: 'OPENWA' }, manager))).toMatchObject({ code: 'NOT_FOUND' });
  });

  it('revokes a client: its key stops and it is switched off, its row kept for the logs', async () => {
    const created = await Mutation.createOnboardingApiClient({}, { input: { name: 'P', scopes: ['onboarding:config:read'] } }, manager);
    const revoked = await Mutation.revokeOnboardingApiClient({}, { key: created.integration.key }, manager);
    expect(revoked).toMatchObject({ enabled: false, key_prefix: null });
    expect(await ApiKeyModel.countDocuments({ revoked_at: null })).toBe(0);
    expect(await refusal(() => Mutation.revokeOnboardingApiClient({}, { key: 'MCP' }, manager))).toMatchObject({ code: 'NOT_FOUND' });
  });
});

describe('callback hooks', () => {
  it('shows a new hook’s secret once, keeps it sealed and lists only its last four characters', async () => {
    const saved = await Mutation.saveOnboardingCallbackHook({}, { input: hookInput() }, developer);
    const secret = saved.secret ?? '';

    expect(secret).toMatch(/^whsec_[0-9a-f]{48}$/);
    expect(saved.hook).toMatchObject({ name: 'Partner CRM', enabled: true, secret_hint: secret.slice(-4) });
    const stored = await OnboardingCallbackHookModel.findById(saved.hook.id).lean();
    expect(stored?.secret_sealed).toMatch(/^enc:v1:/);
    expect(stored?.secret_sealed).not.toContain(secret);
    expect(JSON.stringify(await Query.onboardingCallbackHooks({}, {}, manager))).not.toContain(secret);
  });

  it('edits a hook without ever showing the secret again', async () => {
    const { hook } = await Mutation.saveOnboardingCallbackHook({}, { input: hookInput() }, manager);
    const edited = await Mutation.saveOnboardingCallbackHook({}, { input: hookInput({ id: hook.id, events: ['onboarding.meeting.cancelled'], enabled: false }) }, manager);
    expect(edited).toMatchObject({ secret: null, hook: { id: hook.id, events: ['onboarding.meeting.cancelled'], enabled: false } });
    expect(await refusal(() => Mutation.saveOnboardingCallbackHook({}, { input: hookInput({ id: new Types.ObjectId().toString() }) }, manager))).toMatchObject({ code: 'NOT_FOUND' });
  });

  it.each([
    [hookInput({ url: 'http://hooks.partner.example/x' }), /must use https/],
    [hookInput({ url: 'not a url' }), /full https/],
    [hookInput({ events: [] }), /at least one event/],
    [hookInput({ events: ['onboarding.pod.joined'] }), /Unknown event/],
    [hookInput({ name: '' }), /Name the integration/],
  ])('refuses %j and saves nothing', async (input, message) => {
    expect(await refusal(() => Mutation.saveOnboardingCallbackHook({}, { input }, manager))).toMatchObject({ code: 'BAD_USER_INPUT', message: expect.stringMatching(message) });
    expect(await OnboardingCallbackHookModel.countDocuments()).toBe(0);
  });

  it('refuses an address that resolves to a private host', async () => {
    (isFetchable as jest.Mock).mockResolvedValue(false);
    expect(await refusal(() => Mutation.saveOnboardingCallbackHook({}, { input: hookInput() }, manager))).toMatchObject({ message: expect.stringMatching(/not a public host/) });
  });

  it('never creates a hook over MCP — its secret would land in the AI — but lets MCP edit one', async () => {
    expect(await refusal(() => Mutation.saveOnboardingCallbackHook({}, { input: hookInput() }, mcp))).toMatchObject({ code: 'FORBIDDEN' });
    const { hook } = await Mutation.saveOnboardingCallbackHook({}, { input: hookInput() }, manager);
    expect((await Mutation.saveOnboardingCallbackHook({}, { input: hookInput({ id: hook.id, name: 'Renamed' }) }, mcp)).hook.name).toBe('Renamed');
  });

  it('deletes a hook once', async () => {
    const { hook } = await Mutation.saveOnboardingCallbackHook({}, { input: hookInput() }, manager);
    expect(await Mutation.deleteOnboardingCallbackHook({}, { id: hook.id }, manager)).toBe(true);
    expect(await refusal(() => Mutation.deleteOnboardingCallbackHook({}, { id: hook.id }, manager))).toMatchObject({ code: 'NOT_FOUND' });
  });

  it('sends a signed test event the receiver can verify, and records the answer', async () => {
    const saved = await Mutation.saveOnboardingCallbackHook({}, { input: hookInput({ events: ['onboarding.meeting.scheduled', 'onboarding.meeting.booked'] }) }, manager);
    fetchSpy.mockResolvedValue(new Response(null, { status: 204 }));

    const delivery = await Mutation.testOnboardingCallbackHook({}, { id: saved.hook.id, event: 'made.up.event' }, manager);

    expect(delivery).toMatchObject({ channel: 'WEBHOOK', event: 'onboarding.meeting.scheduled', status: 'SUCCESS', attempts: 1, test: true });
    const [, init] = fetchSpy.mock.calls[0];
    const headers = init?.headers as Record<string, string>;
    const expected = createHmac('sha256', saved.secret ?? '').update(`${headers[TIMESTAMP_HEADER]}.${String(init?.body)}`).digest('hex');
    expect(headers[SIGNATURE_HEADER]).toBe(`t=${headers[TIMESTAMP_HEADER]},v1=${expected}`);
    expect((await OnboardingCallbackHookModel.findById(saved.hook.id).lean())?.last_success_at).toBeInstanceOf(Date);
  });

  it('marks a refused test FAILED at once, without queuing retries', async () => {
    const { hook } = await Mutation.saveOnboardingCallbackHook({}, { input: hookInput() }, manager);
    fetchSpy.mockResolvedValue(new Response('nope', { status: 500 }));
    const delivery = await Mutation.testOnboardingCallbackHook({}, { id: hook.id }, manager);
    expect(delivery).toMatchObject({ status: 'FAILED', next_attempt_at: null, last_error: 'The endpoint answered HTTP 500' });
    expect(delivery.history).toEqual([expect.objectContaining({ ok: false, status_code: 500 })]);
    expect(await refusal(() => Mutation.testOnboardingCallbackHook({}, { id: new Types.ObjectId().toString() }, manager))).toMatchObject({ code: 'NOT_FOUND' });
  });
});

describe('deliveries', () => {
  const dead = (over: Record<string, unknown> = {}) =>
    OnboardingDeliveryModel.create({
      channel: 'OPENWA',
      event: 'onboarding.meeting.booked',
      idempotency_key: `k-${new Types.ObjectId().toString()}`,
      correlation_id: 'c-1',
      status: 'DEAD',
      attempts: 8,
      payload: { account: 'wa-onboarding', phone: '919876543210', text: 'Hi Asha', request_no: 'DUN-HOST-1' },
      ...over,
    });

  it('lists deliveries with the WhatsApp number masked and filters by status', async () => {
    await dead();
    await dead({ status: 'SUCCESS' });
    const page = await Query.onboardingDeliveriesTable({}, { query: { filters: [{ field: 'status', op: 'eq', value: 'DEAD' }] } }, developer);
    expect(page.total).toBe(1);
    expect(page.rows[0].payload).toContain('******3210');
    expect(page.rows[0].payload).not.toContain('919876543210');
  });

  it('retries a dead-lettered delivery now, and refuses one that already went', async () => {
    const row = await dead();
    const retried = await Mutation.retryOnboardingDelivery({}, { id: String(row._id) }, manager);
    expect(retried).toMatchObject({ status: 'SUCCESS', attempts: 9 });
    expect(await refusal(() => Mutation.retryOnboardingDelivery({}, { id: String(row._id) }, manager))).toMatchObject({ code: 'BAD_USER_INPUT' });
    expect(await refusal(() => Mutation.retryOnboardingDelivery({}, { id: 'garbage' }, manager))).toMatchObject({ code: 'BAD_USER_INPUT' });
  });
});

describe('integration logs', () => {
  it('serves rows already masked, filtered by kind, and one row by id', async () => {
    await logIntegration({ kind: 'API_REQUEST', status: 'SUCCESS', source: 'API', event_type: 'book', request: { email: 'asha@example.com', email_token: 'g-123', phone: '919876543210' } });
    await logIntegration({ kind: 'CALLBACK', status: 'FAILED', error: 'HTTP 500' });

    const page = await Query.onboardingIntegrationLogsTable({}, { query: { filters: [{ field: 'kind', op: 'eq', value: 'API_REQUEST' }] } }, developer);
    expect(page.total).toBe(1);
    const [row] = page.rows;
    expect(JSON.parse(row.request)).toEqual({ email: 'a***@example.com', email_token: '[redacted]', phone: '******3210' });
    expect(await Query.onboardingIntegrationLog({}, { id: row.id }, manager)).toMatchObject({ id: row.id, kind: 'API_REQUEST', source: 'API' });
    expect(await Query.onboardingIntegrationLog({}, { id: new Types.ObjectId().toString() }, manager)).toBeNull();
  });
});

describe('event → channel map', () => {
  it('starts with OpenWA off everywhere and never offers it for the email code', async () => {
    const settings = await Query.onboardingChannelSettings({}, {}, manager);
    expect(settings.events.every((row) => !row.openwa)).toBe(true);
    expect(settings.events.find((row) => row.event === 'onboarding.email.verification')).toMatchObject({ email: true, openwa_available: false });
  });

  it('switches OpenWA on for an event once a number is picked', async () => {
    expect(
      await refusal(() => Mutation.saveOnboardingChannelSettings({}, { input: { events: [{ event: 'onboarding.meeting.booked', openwa: true }] } }, manager))
    ).toMatchObject({ code: 'BAD_USER_INPUT', message: expect.stringMatching(/Pick the OpenWA number/) });

    const saved = await Mutation.saveOnboardingChannelSettings(
      {},
      { input: { openwa_account: 'wa-onboarding', events: [{ event: 'onboarding.meeting.booked', openwa: true }, { event: 'onboarding.email.verification', openwa: true }] } },
      manager
    );
    expect(saved.events.find((row) => row.event === 'onboarding.meeting.booked')).toMatchObject({ openwa: true, replaces_aisensy: true });
    expect(saved.events.find((row) => row.event === 'onboarding.email.verification')?.openwa).toBe(false);
  });

  it.each([
    [{ events: [{ event: 'nope', openwa: false }] }, /Unknown event/],
    [{ openwa_account: 'wa-onboarding', events: [{ event: 'onboarding.meeting.booked', openwa: true, openwa_text: 'x'.repeat(2001) }] }, /longer than 2000/],
    [{ openwa_account: 'wa-onboarding', events: [{ event: 'onboarding.meeting.booked', openwa: true, openwa_text: '   ' }] }, /Write the WhatsApp message/],
  ])('refuses %j', async (input, message) => {
    expect(await refusal(() => Mutation.saveOnboardingChannelSettings({}, { input }, manager))).toMatchObject({ code: 'BAD_USER_INPUT', message: expect.stringMatching(message) });
  });
});

describe('health and validation', () => {
  it('reports each channel’s state, the delivery backlog and the connected numbers', async () => {
    await Query.onboardingIntegrations({}, {}, manager);
    await OnboardingIntegrationModel.updateOne({ key: 'OPENWA' }, { $set: { last_failure_at: new Date(), last_success_at: new Date(Date.now() - 60_000) } });
    await OnboardingDeliveryModel.create({ channel: 'WEBHOOK', event: 'onboarding.meeting.booked', idempotency_key: 'd1', correlation_id: 'c', status: 'DEAD' });

    const health = await Query.onboardingIntegrationHealth({}, {}, manager);
    expect(health.integrations.find((row) => row.key === 'OPENWA')).toMatchObject({ enabled: true, healthy: false });
    expect(health.integrations.find((row) => row.key === 'WEBSITE')).toMatchObject({ healthy: true });
    expect(health).toMatchObject({ deliveries_dead: 1, deliveries_pending: 0, openwa_connected_accounts: ['wa-onboarding'] });
  });

  it('puts what blocks applicants first: a disconnected OpenWA number and a broken bot', async () => {
    await Mutation.saveOnboardingChannelSettings({}, { input: { openwa_account: 'wa-gone', events: [{ event: 'onboarding.meeting.booked', openwa: true }] } }, manager);
    await AutomationFlowModel.collection.insertOne({
      name: 'Onboarding Assistant',
      channel: 'WHATSAPP',
      provider: 'OPENWA',
      status: 'DRAFT',
      nodes: [{ id: 'o1', kind: 'onboarding_action', x: 0, y: 0, data: {} }],
      edges: [],
    });

    const checks = await Query.validateOnboardingIntegration({}, {}, manager);
    const statuses = checks.map((check) => check.status);
    expect(statuses).toEqual([...statuses].sort((a, b) => ['FAIL', 'WARN', 'PASS'].indexOf(a) - ['FAIL', 'WARN', 'PASS'].indexOf(b)));
    expect(checks.find((check) => check.key === 'openwa_account')).toMatchObject({ status: 'FAIL' });
    expect(checks.find((check) => check.key === 'bot')).toMatchObject({ status: 'FAIL', detail: expect.stringContaining('Pick an onboarding action') });
    expect(checks.find((check) => check.key === 'hooks')).toMatchObject({ status: 'WARN' });
  });

  it('passes the OpenWA check when the picked number is connected, and warns when no bot uses onboarding steps', async () => {
    await Mutation.saveOnboardingChannelSettings({}, { input: { openwa_account: 'wa-onboarding' } }, manager);
    const checks = await Query.validateOnboardingIntegration({}, {}, manager);
    expect(checks.find((check) => check.key === 'openwa_account')).toMatchObject({ status: 'PASS' });
    expect(checks.find((check) => check.key === 'bot')).toMatchObject({ status: 'WARN' });
  });

  it('turns a check that cannot run into its own FAIL row instead of failing the whole report', async () => {
    const spy = jest.spyOn(AutomationFlowModel, 'find').mockImplementationOnce(() => {
      throw new Error('database unavailable');
    });
    const checks = await Query.validateOnboardingIntegration({}, {}, manager);
    expect(checks.find((check) => check.key === 'bot')).toMatchObject({ status: 'FAIL', detail: 'database unavailable' });
    spy.mockRestore();
  });
});

describe('Test API', () => {
  it('runs a read-only endpoint exactly as a partner would, and logs it', async () => {
    const result = await Mutation.testOnboardingApi({}, { endpoint_id: 'types', params: '' }, developer);
    expect(result).toMatchObject({ endpoint_id: 'types', ok: true, error: '' });
    expect(JSON.parse(result.response).types).toEqual(expect.arrayContaining([expect.objectContaining({ kind: 'HOST' })]));
    const page = await Query.onboardingIntegrationLogsTable({}, { query: { filters: [{ field: 'event_type', op: 'eq', value: 'test:types' }] } }, manager);
    expect(page.rows[0]).toMatchObject({ kind: 'API_REQUEST', status: 'SUCCESS', source: 'API', correlation_id: result.correlation_id });
  });

  it('reports a failing request as a result, and tags an MCP run as MCP', async () => {
    const result = await Mutation.testOnboardingApi({}, { endpoint_id: 'dates', params: '{"kind":"ASTRONAUT"}' }, mcp);
    expect(result).toMatchObject({ ok: false, response: '', error: expect.stringMatching(/Pick one of/) });
    const page = await Query.onboardingIntegrationLogsTable({}, { query: { filters: [{ field: 'source', op: 'eq', value: 'MCP' }] } }, manager);
    expect(page.rows[0]).toMatchObject({ status: 'FAILED', event_type: 'test:dates' });
  });

  it.each([
    [{ endpoint_id: 'book' }, 'BAD_USER_INPUT', /changes data/],
    [{ endpoint_id: 'nope' }, 'NOT_FOUND', /Unknown endpoint/],
    [{ endpoint_id: 'types', params: '[1,2]' }, 'BAD_USER_INPUT', /JSON object/],
    [{ endpoint_id: 'types', params: '{oops' }, 'BAD_USER_INPUT', /JSON object/],
  ])('refuses %j', async (args, code, message) => {
    expect(await refusal(() => Mutation.testOnboardingApi({}, args, manager))).toMatchObject({ code, message: expect.stringMatching(message) });
  });

  it('runs every read-only endpoint once and nothing else', async () => {
    const results = await Mutation.runOnboardingSafeTests({}, {}, manager);
    expect(results.map((row) => row.endpoint_id)).toEqual(ONBOARDING_API_CATALOGUE.filter((row) => row.testable).map((row) => row.id));
    expect(results.find((row) => row.endpoint_id === 'types')?.ok).toBe(true);
  });
});

describe('applicant status for staff', () => {
  it('answers null for a reference nobody booked', async () => {
    expect(await Query.onboardingApplicantStatus({}, { request_no: 'DUN-HOST-999999' }, manager)).toBeNull();
  });
});
