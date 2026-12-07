import { logs } from '@observability/log';
import { OpenWaAuditModel, OpenWaEventModel } from '../../openwa.model';
import { runPruneTick, runWebhookTick, webhookRetry } from '../../openwa.schedulers';
import { updateOpenWaSettings, webhookSecret } from '../../openwa.settings';
import { WEBHOOK_EVENTS, ensureWebhooks, webhookStates, webhookTarget } from '../../openwa.webhooks';
import { linkOpenWaAccount, startFakeOpenWa, stopFakeOpenWa, type FakeOpenWa } from '../fakeOpenWa';

/** Duncit's own webhook on every linked account, kept in step, and the OpenWA background jobs. */
const URL = 'http://server:4000/openwa/webhook';
const HOOKS = '/sessions/s1/webhooks';
const saved = process.env.OPENWA_WEBHOOK_URL;
let fake: FakeOpenWa;

beforeEach(async () => {
  fake = startFakeOpenWa();
  process.env.OPENWA_WEBHOOK_URL = ` ${URL} `;
  await linkOpenWaAccount();
});
afterEach(() => {
  stopFakeOpenWa();
  jest.restoreAllMocks();
  if (saved === undefined) delete process.env.OPENWA_WEBHOOK_URL;
  else process.env.OPENWA_WEBHOOK_URL = saved;
});

describe('webhookTarget', () => {
  it('is the address the gateway reaches the server at, trimmed, or empty', () => {
    expect(webhookTarget()).toBe(URL);
    delete process.env.OPENWA_WEBHOOK_URL;
    expect(webhookTarget()).toBe('');
  });
});

describe('ensureWebhooks', () => {
  it('registers nothing without an address, on accounts that have a session only', async () => {
    delete process.env.OPENWA_WEBHOOK_URL;
    await linkOpenWaAccount({ key: 'unlinked', session_id: '' });
    expect(await ensureWebhooks()).toEqual([
      {
        account_id: 'default',
        status: 'NOT_CONFIGURED',
        webhook_id: null,
        active: null,
        last_triggered_at: null,
        message: 'OPENWA_WEBHOOK_URL is not set on this server, so the gateway has nowhere to send events.',
      },
    ]);
    expect(fake.calls).toEqual([]);
  });

  it('creates the webhook with every event, the server’s secret and retries', async () => {
    fake.on('GET', HOOKS, { json: [{ id: 'other', url: 'https://elsewhere.test/hook' }] });
    fake.on('POST', HOOKS, { status: 201, json: { id: 'wh1', active: true } });
    expect(await ensureWebhooks()).toEqual([{ account_id: 'default', status: 'CREATED', webhook_id: 'wh1', active: true, last_triggered_at: null, message: null }]);
    expect(fake.callsTo('POST', HOOKS)[0].body).toEqual({ url: URL, events: [...WEBHOOK_EVENTS], secret: await webhookSecret(), retryCount: 5 });
  });

  it('sets the events again when they differ, or switches a paused webhook back on', async () => {
    fake.on('GET', HOOKS, { json: [{ id: 'wh1', url: URL, events: ['*'], active: true }] });
    fake.on('PUT', `${HOOKS}/wh1`, { json: { id: 'wh1', active: true } });
    expect((await ensureWebhooks())[0]).toMatchObject({ status: 'UPDATED', webhook_id: 'wh1' });
    expect(fake.callsTo('PUT', `${HOOKS}/wh1`)[0].body).toMatchObject({ url: URL, events: [...WEBHOOK_EVENTS], active: true, retryCount: 5 });
    fake.on('GET', HOOKS, { json: [{ id: 'wh1', url: URL, events: ['message.receipt', '*'], active: false }] });
    expect((await ensureWebhooks())[0].status).toBe('UPDATED');
    fake.on('GET', HOOKS, { json: [{ id: 'wh1', url: URL, active: true }] });
    expect((await ensureWebhooks())[0].status).toBe('UPDATED');
  });

  it('says REGISTERED when it was already right, keeping when it last fired', async () => {
    fake.on('GET', HOOKS, { json: [{ id: 'wh1', url: URL, events: ['message.receipt', '*'], lastTriggeredAt: '2026-12-01T09:00:00.000Z' }] });
    fake.on('PUT', `${HOOKS}/wh1`, { status: 204 });
    expect((await ensureWebhooks())[0]).toEqual({
      account_id: 'default',
      status: 'REGISTERED',
      webhook_id: 'wh1',
      active: true,
      last_triggered_at: '2026-12-01T09:00:00.000Z',
      message: null,
    });
  });

  it('answers each account in turn, a failure on one not stopping the next', async () => {
    await linkOpenWaAccount({ key: 'second', session_id: 's2', phone: '919800000002' });
    fake.on('GET', HOOKS, { json: [] });
    fake.on('POST', HOOKS, { status: 400, json: { message: 'url must be reachable' } });
    fake.on('GET', '/sessions/s2/webhooks', { json: [] });
    fake.on('POST', '/sessions/s2/webhooks', { status: 201, json: { id: 'wh2' } });
    expect((await ensureWebhooks()).map((s) => [s.account_id, s.status, s.message, s.webhook_id])).toEqual([
      ['default', 'FAILED', 'url must be reachable', null],
      ['second', 'CREATED', null, 'wh2'],
    ]);
  });

  it('names the HTTP status of a refusal that gave no words', async () => {
    fake.on('GET', HOOKS, { status: 502, text: '' });
    expect((await ensureWebhooks())[0]).toMatchObject({ status: 'FAILED', message: 'HTTP 502' });
    fake.on('GET', HOOKS, { json: [] });
    fake.on('POST', HOOKS, { status: 500, text: '' });
    expect((await ensureWebhooks())[0]).toMatchObject({ status: 'FAILED', message: 'HTTP 500' });
  });

  it('fails an account whose gateway cannot be reached, with or without words', async () => {
    fake.on('GET', HOOKS, { networkError: true });
    expect((await ensureWebhooks())[0]).toMatchObject({ status: 'FAILED', message: 'The WhatsApp gateway could not be reached.' });
    fake.on('GET', HOOKS, { throws: new Error('') });
    expect((await ensureWebhooks())[0]).toMatchObject({ status: 'FAILED', message: 'The gateway could not be reached.' });
  });

  it('creates when the gateway lists no webhooks in a form it can read', async () => {
    fake.on('GET', HOOKS, { json: { webhooks: 'none' } });
    fake.on('POST', HOOKS, { status: 201 });
    expect((await ensureWebhooks())[0]).toMatchObject({ status: 'CREATED', webhook_id: null, active: true });
  });
});

describe('webhookStates', () => {
  it('says what the gateway holds for each account without changing anything', async () => {
    await linkOpenWaAccount({ key: 'second', session_id: 's2' });
    await linkOpenWaAccount({ key: 'third', session_id: 's3' });
    fake.on('GET', HOOKS, { json: [{ id: 'wh1', url: URL, active: false, lastTriggeredAt: '2026-12-01T09:00:00.000Z' }] });
    fake.on('GET', '/sessions/s2/webhooks', { json: [{ url: URL }] });
    fake.on('GET', '/sessions/s3/webhooks', { json: [{ id: 'x', url: 'https://elsewhere.test' }] });
    expect(await webhookStates()).toEqual([
      { account_id: 'default', status: 'REGISTERED', webhook_id: 'wh1', active: false, last_triggered_at: '2026-12-01T09:00:00.000Z', message: null },
      { account_id: 'second', status: 'REGISTERED', webhook_id: null, active: null, last_triggered_at: null, message: null },
      { account_id: 'third', status: 'FAILED', webhook_id: null, active: null, last_triggered_at: null, message: 'Duncit’s webhook is not registered on this account yet.' },
    ]);
    expect(fake.calls.filter((call) => call.method !== 'GET')).toEqual([]);
  });

  it('says NOT_CONFIGURED without an address, and FAILED when the gateway cannot answer', async () => {
    delete process.env.OPENWA_WEBHOOK_URL;
    expect((await webhookStates())[0]).toMatchObject({ status: 'NOT_CONFIGURED', message: 'OPENWA_WEBHOOK_URL is not set on this server.' });
    process.env.OPENWA_WEBHOOK_URL = URL;
    fake.on('GET', HOOKS, { status: 401, json: { message: 'Invalid API key' } });
    expect((await webhookStates())[0]).toMatchObject({ status: 'FAILED', message: 'Invalid API key' });
    fake.on('GET', HOOKS, { throws: new Error('') });
    expect((await webhookStates())[0]).toMatchObject({ status: 'FAILED', message: 'The gateway could not be reached.' });
  });
});

describe('runWebhookTick', () => {
  it('does nothing without an address', async () => {
    delete process.env.OPENWA_WEBHOOK_URL;
    await runWebhookTick();
    expect(fake.calls).toEqual([]);
  });

  const realDelays = webhookRetry.delaysMs;
  beforeEach(() => {
    webhookRetry.delaysMs = [0, 0];
  });
  afterEach(() => {
    webhookRetry.delaysMs = realDelays;
  });

  it('waits fifteen seconds, then a minute, before its two retries', () => {
    expect(realDelays).toEqual([15_000, 60_000]);
  });

  it('logs the accounts it could not register after every retry, and nothing when all went well', async () => {
    const warn = jest.spyOn(logs.server, 'warn').mockImplementation(() => undefined);
    fake.on('GET', HOOKS, { json: [] });
    fake.on('POST', HOOKS, { status: 201, json: { id: 'wh1' } });
    await runWebhookTick();
    expect(warn).not.toHaveBeenCalledWith('platform.openwa', 'webhooks', expect.anything());
    expect(fake.callsTo('POST', HOOKS)).toHaveLength(1);
    fake.on('POST', HOOKS, { status: 400, json: { message: 'bad url' } });
    await runWebhookTick();
    expect(fake.callsTo('POST', HOOKS)).toHaveLength(4);
    expect(warn).toHaveBeenCalledWith('platform.openwa', 'webhooks', { failed: [{ account: 'default', message: 'bad url' }] });
  });

  it('retries only the account that failed, and logs nothing once the retry registers it', async () => {
    const warn = jest.spyOn(logs.server, 'warn').mockImplementation(() => undefined);
    await linkOpenWaAccount({ key: 'second', session_id: 's2' });
    let s2Posts = 0;
    fake.on('GET', /\/sessions\/s[12]\/webhooks$/, { json: [] });
    fake.on('POST', HOOKS, { status: 201, json: { id: 'wh1' } });
    fake.on('POST', '/sessions/s2/webhooks', () => {
      s2Posts += 1;
      return s2Posts === 1 ? { status: 502, json: { message: 'gateway restarting' } } : { status: 201, json: { id: 'wh2' } };
    });
    await runWebhookTick();
    expect(fake.callsTo('POST', HOOKS)).toHaveLength(1);
    expect(s2Posts).toBe(2);
    expect(warn).not.toHaveBeenCalledWith('platform.openwa', 'webhooks', expect.anything());
  });
});

describe('runPruneTick', () => {
  it('drops events and audit rows past the retention the settings set', async () => {
    const now = new Date('2026-12-01T00:00:00Z');
    const daysAgo = (days: number) => new Date(now.getTime() - days * 86_400_000);
    await updateOpenWaSettings({ event_retention_days: 7, audit_retention_days: 30 }, { id: 't', superAdmin: false });
    await OpenWaEventModel.create([
      { idempotency_key: 'old', event: 'message.ack', session_id: 's1', occurred_at: now, received_at: daysAgo(8) },
      { idempotency_key: 'new', event: 'message.ack', session_id: 's1', occurred_at: now, received_at: daysAgo(6) },
    ]);
    await OpenWaAuditModel.create([
      { at: daysAgo(31), op: 'X', access: 'READ', outcome: 'OK' },
      { at: daysAgo(29), op: 'X', access: 'READ', outcome: 'OK' },
      { at: daysAgo(40), op: 'Y', access: 'READ', outcome: 'OK' },
    ]);
    expect(await runPruneTick(now)).toEqual({ events: 1, audit: 2 });
    expect(await OpenWaEventModel.countDocuments()).toBe(1);
    expect(await OpenWaAuditModel.countDocuments()).toBe(1);
  });

  it('runs with today as the moment by default', async () => {
    await OpenWaAuditModel.create({ at: new Date(Date.now() - 400 * 86_400_000), op: 'X', access: 'READ', outcome: 'OK' });
    expect(await runPruneTick()).toEqual({ events: 0, audit: 1 });
  });
});
