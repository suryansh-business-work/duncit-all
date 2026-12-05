/**
 * The AiSensy API and webhook logs against a real MongoDB: what a row holds
 * once written (redacted, cut, with its ids), that a failed write never fails
 * the call it records, how long rows are kept, and how the logs are paged and
 * filtered. The network is faked at `fetch`; the Tech-portal values are mocked.
 */
const mockEnv: Record<string, string> = {};
jest.mock('@config/runtimeEnv', () => ({
  getRuntimeEnvValue: jest.fn(async (key: string) => mockEnv[key] ?? ''),
}));
jest.mock('@observability/log', () => ({
  logs: { server: { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() } },
}));

import { logs } from '@observability/log';
import {
  AISENSY_LOG_RETENTION_DAYS,
  AisensyApiLogModel,
  AisensyWebhookLogModel,
  type AisensyApiLogDoc,
  type AisensyWebhookLogDoc,
} from '../../aisensy.logs.model';
import { aisensyWebhookLogById, listAisensyApiLogs, listAisensyWebhookLogs, recordApiCall, recordWebhook } from '../../aisensy.logs.service';
import { projectRequest } from '../../aisensy.project';
import { sendCampaign } from '../../aisensy.gateway';

const PROJECT_ID = 'a1b2c3d4e5f6a1b2c3d4e5f6';
const fetchMock = jest.fn();
const realFetch = global.fetch;
const mockError = logs.server.error as jest.Mock;

const apiRows = () => AisensyApiLogModel.find().lean<AisensyApiLogDoc[]>();
const webhookRows = () => AisensyWebhookLogModel.find().lean<AisensyWebhookLogDoc[]>();

/** Wait until `done` holds; the log writes are deferred past the call on purpose. */
async function eventually(done: () => Promise<boolean> | boolean): Promise<void> {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    if (await done()) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error('condition never held');
}

beforeEach(() => {
  for (const key of Object.keys(mockEnv)) delete mockEnv[key];
  fetchMock.mockReset();
  global.fetch = fetchMock as unknown as typeof fetch;
});

// The failing-write spies must not outlive their test (Jest 30 restores spies only).
afterEach(() => {
  jest.restoreAllMocks();
});

afterAll(() => {
  global.fetch = realFetch;
});

describe('recordApiCall', () => {
  it('stores one redacted row: no key, the number masked, only the path, the ids', async () => {
    const id = await recordApiCall({
      operation: 'campaign.send',
      method: 'POST',
      url: 'https://backend.aisensy.com/campaign/t1/api/v2?debug=secret',
      status_code: 200,
      duration_ms: 41.6,
      ok: true,
      request: { apiKey: 'live-key-123', destination: '919876543210', campaignName: 'welcome' },
      response: { success: 'true', submitted_message_id: 'mid-1' },
      actor_id: 'u1',
      campaign_name: 'welcome',
      message_id: 'mid-1',
    });

    const [row] = await apiRows();
    expect(id).toBe(String(row._id));
    expect(row).toMatchObject({
      operation: 'campaign.send',
      method: 'POST',
      path: '/campaign/t1/api/v2',
      status_code: 200,
      duration_ms: 42,
      ok: true,
      error: '',
      request_body: '{"apiKey":"[redacted]","destination":"******3210","campaignName":"welcome"}',
      response_body: '{"success":"true","submitted_message_id":"mid-1"}',
      actor_id: 'u1',
      account: '',
      campaign_name: 'welcome',
      message_id: 'mid-1',
      template_name: '',
    });
    expect(row.at).toBeInstanceOf(Date);
    expect(JSON.stringify(row)).not.toContain('live-key-123');
    expect(JSON.stringify(row)).not.toContain('9876543210');
  });

  it('stores a call that never got an answer with no status and empty bodies', async () => {
    await recordApiCall({ operation: 'template.list', method: 'GET', url: 'not a url', duration_ms: -5, ok: false, status_code: null, error: 'ECONNREFUSED' });

    const [row] = await apiRows();
    expect(row).toMatchObject({ path: 'not a url', status_code: null, duration_ms: 0, ok: false, error: 'ECONNREFUSED', request_body: '', response_body: '' });
  });

  it('reports a failed write through the server log and still resolves', async () => {
    const failure = new Error('disk full');
    jest.spyOn(AisensyApiLogModel, 'create').mockRejectedValueOnce(failure as never);

    await expect(recordApiCall({ operation: 'campaign.send', method: 'POST', url: 'https://x/y', duration_ms: 1, ok: true })).resolves.toBeNull();

    expect(mockError).toHaveBeenCalledWith('aisensy', 'apiLog', { error: failure, msg: 'AiSensy log could not be stored' });
    expect(await AisensyApiLogModel.countDocuments()).toBe(0);
  });
});

describe('the calls themselves, with the log write failing', () => {
  it('a Project API read still answers', async () => {
    mockEnv.AISENSY_PROJECT_ID = PROJECT_ID;
    mockEnv.AISENSY_PROJECT_API_KEY = 'project-key';
    jest.spyOn(AisensyApiLogModel, 'create').mockRejectedValue(new Error('write refused') as never);
    fetchMock.mockResolvedValue({ ok: true, status: 200, text: async () => '{"credit":100}' });

    await expect(projectRequest('')).resolves.toEqual({ credit: 100 });

    await eventually(() => mockError.mock.calls.some(([, action]) => action === 'apiLog'));
  });

  it('a campaign send still returns its message id', async () => {
    mockEnv.AISENSY_API_KEY = 'live-key';
    jest.spyOn(AisensyApiLogModel, 'create').mockRejectedValue(new Error('write refused') as never);
    fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({ success: 'true', submitted_message_id: 'mid-9' }) });

    await expect(sendCampaign({ campaign_name: 'welcome', destination: '919876543210', user_name: 'Asha', template_params: ['Asha'] })).resolves.toBe('mid-9');

    await eventually(() => mockError.mock.calls.some(([, action]) => action === 'apiLog'));
  });

  it('with the write working, a send lands as one row', async () => {
    mockEnv.AISENSY_API_KEY = 'live-key';
    fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({ success: 'true', submitted_message_id: 'mid-10' }) });

    await sendCampaign({ campaign_name: 'welcome', destination: '919876543210', user_name: 'Asha', template_params: ['Asha'], actor_id: 'u7' });

    await eventually(async () => (await AisensyApiLogModel.countDocuments()) === 1);
    const [row] = await apiRows();
    expect(row).toMatchObject({ operation: 'campaign.send', ok: true, status_code: 200, message_id: 'mid-10', actor_id: 'u7', campaign_name: 'welcome' });
    expect(row.request_body).not.toContain('live-key');
  });
});

describe('recordWebhook', () => {
  it('stores an accepted post with its payload redacted and its ids read off it', async () => {
    const id = await recordWebhook({
      event: 'receipt.read',
      result: 'ACCEPTED',
      account: 'sales-k1',
      payload: { data: { messageId: 'm1', campaign_id: 'c1', status: 'READ', phone: '919876543210' } },
    });

    const [row] = await webhookRows();
    expect(id).toBe(String(row._id));
    expect(row).toMatchObject({
      event: 'receipt.read',
      result: 'ACCEPTED',
      reason: '',
      account: 'sales-k1',
      payload: '{"data":{"messageId":"m1","campaign_id":"c1","status":"READ","phone":"******3210"}}',
      message_id: 'm1',
      campaign_id: 'c1',
    });
  });

  it('prefers a message id the caller already knows', async () => {
    await recordWebhook({ event: 'receipt.delivered', result: 'ACCEPTED', payload: { messageId: 'from-body' }, message_id: 'parsed' });

    const [row] = await webhookRows();
    expect(row.message_id).toBe('parsed');
  });

  it('stores a refusal with its reason and nothing else', async () => {
    await recordWebhook({ event: 'unknown', result: 'REJECTED', reason: 'SECRET_WRONG', account: 'default' });

    const [row] = await webhookRows();
    expect(row).toMatchObject({ result: 'REJECTED', reason: 'SECRET_WRONG', payload: '', message_id: '', campaign_id: '' });
  });

  it('refuses a result that is neither accepted nor rejected, reporting it instead of throwing', async () => {
    await expect(recordWebhook({ event: 'message', result: 'MAYBE' as never })).resolves.toBeNull();

    expect(await AisensyWebhookLogModel.countDocuments()).toBe(0);
    expect(mockError).toHaveBeenCalledWith('aisensy', 'webhookLog', expect.objectContaining({ msg: 'AiSensy log could not be stored' }));
  });
});

describe('retention', () => {
  it('expires both logs 180 days after `at`', async () => {
    const ttl = AISENSY_LOG_RETENTION_DAYS * 24 * 60 * 60;
    for (const model of [AisensyApiLogModel, AisensyWebhookLogModel]) {
      const indexes = await model.collection.indexes();
      expect(indexes).toEqual(expect.arrayContaining([expect.objectContaining({ key: { at: 1 }, expireAfterSeconds: ttl })]));
    }
  });
});

describe('listAisensyApiLogs', () => {
  const day = (n: number) => new Date(Date.UTC(2026, 11, n, 12));
  const seed = () =>
    AisensyApiLogModel.insertMany([
      { at: day(1), operation: 'campaign.send', ok: true, message_id: 'mid-1', campaign_name: 'welcome' },
      { at: day(2), operation: 'campaign.send', ok: false, error: 'HTTP 400', campaign_name: 'welcome' },
      { at: day(3), operation: 'template.create', ok: true, template_name: 'welcome_v2' },
      { at: day(4), operation: 'template.delete', ok: true, template_id: 'tpl-1' },
    ]);

  it('reads newest first with the total, each row with its id and time as text', async () => {
    await seed();

    const page = await listAisensyApiLogs(null, {});

    expect(page).toMatchObject({ total: 4, page: 1, page_size: 25 });
    expect(page.rows.map((row) => row.operation)).toEqual(['template.delete', 'template.create', 'campaign.send', 'campaign.send']);
    expect(page.rows[0]).toMatchObject({ id: expect.any(String), at: '2026-12-04T12:00:00.000Z', template_id: 'tpl-1' });
  });

  it('pages through the rows', async () => {
    await seed();

    const second = await listAisensyApiLogs(undefined, { page: 2, page_size: 3 });

    expect(second).toMatchObject({ total: 4, page: 2, page_size: 3 });
    expect(second.rows.map((row) => row.at)).toEqual(['2026-12-01T12:00:00.000Z']);
  });

  it('filters by window, operation, outcome and id', async () => {
    await seed();

    const window = await listAisensyApiLogs({ from: day(2).toISOString(), to: day(3).toISOString() }, {});
    const failedSends = await listAisensyApiLogs({ operation: 'campaign.send', ok: false }, {});
    const byName = await listAisensyApiLogs({ search: 'welcome' }, {});
    const byMessage = await listAisensyApiLogs({ search: 'mid-1' }, {});
    const byTemplate = await listAisensyApiLogs({ search: 'welcome_v2' }, {});

    expect(window.rows.map((row) => row.at)).toEqual(['2026-12-03T12:00:00.000Z', '2026-12-02T12:00:00.000Z']);
    expect(failedSends.rows).toEqual([expect.objectContaining({ error: 'HTTP 400' })]);
    expect(byName.total).toBe(2);
    expect(byMessage.rows).toEqual([expect.objectContaining({ message_id: 'mid-1' })]);
    expect(byTemplate.rows).toEqual([expect.objectContaining({ operation: 'template.create' })]);
  });

  it('never hands back more than a hundred rows at once', async () => {
    await AisensyApiLogModel.insertMany(Array.from({ length: 101 }, () => ({ operation: 'template.list', ok: true })));

    const page = await listAisensyApiLogs({}, { page_size: 1000 });

    expect(page).toMatchObject({ total: 101, page_size: 100 });
    expect(page.rows).toHaveLength(100);
  });
});

describe('listAisensyWebhookLogs', () => {
  it('reads newest first and filters by window, event, result and id', async () => {
    await AisensyWebhookLogModel.insertMany([
      { at: new Date('2026-12-01T00:00:00Z'), event: 'message', result: 'ACCEPTED', message_id: 'wamid.1' },
      { at: new Date('2026-12-02T00:00:00Z'), event: 'unknown', result: 'REJECTED', reason: 'SECRET_WRONG' },
      { at: new Date('2026-12-03T00:00:00Z'), event: 'receipt.read', result: 'ACCEPTED', message_id: 'm1', campaign_id: 'c1' },
    ]);

    const all = await listAisensyWebhookLogs(null, {});
    const rejected = await listAisensyWebhookLogs({ result: 'REJECTED' }, {});
    const receipts = await listAisensyWebhookLogs({ event: 'receipt.read' }, {});
    const byCampaign = await listAisensyWebhookLogs({ search: 'c1' }, {});
    const before = await listAisensyWebhookLogs({ to: '2026-12-01T23:59:59Z' }, {});

    expect(all.rows.map((row) => row.event)).toEqual(['receipt.read', 'unknown', 'message']);
    expect(rejected.rows).toEqual([expect.objectContaining({ reason: 'SECRET_WRONG' })]);
    expect(receipts.total).toBe(1);
    expect(byCampaign.rows).toEqual([expect.objectContaining({ message_id: 'm1' })]);
    expect(before.rows).toEqual([expect.objectContaining({ message_id: 'wamid.1' })]);
  });

  it('finds a post by Meta’s id and filters by what became of it', async () => {
    await AisensyWebhookLogModel.insertMany([
      { at: new Date('2026-12-01T00:00:00Z'), event: 'receipt.delivered', result: 'ACCEPTED', message_id: 'm1', wamid: 'wamid.X', processing_status: 'PROCESSED' },
      { at: new Date('2026-12-02T00:00:00Z'), event: 'receipt.read', result: 'ACCEPTED', message_id: 'm2', processing_status: 'UNMATCHED' },
    ]);

    expect((await listAisensyWebhookLogs({ search: 'wamid.X' }, {})).rows).toEqual([expect.objectContaining({ message_id: 'm1' })]);
    expect((await listAisensyWebhookLogs({ processing_status: 'UNMATCHED' }, {})).rows).toEqual([expect.objectContaining({ message_id: 'm2' })]);
  });
});

describe('aisensyWebhookLogById', () => {
  it('reads one post with its id and time as text', async () => {
    const row = await AisensyWebhookLogModel.create({ at: new Date('2026-12-03T00:00:00Z'), event: 'receipt.read', result: 'ACCEPTED', message_id: 'm1' });
    expect(await aisensyWebhookLogById(String(row._id))).toMatchObject({ id: String(row._id), at: '2026-12-03T00:00:00.000Z', event: 'receipt.read', message_id: 'm1' });
  });

  it('is null for an id that is not one, or a post no longer kept', async () => {
    expect(await aisensyWebhookLogById('nope')).toBeNull();
    expect(await aisensyWebhookLogById('64b000000000000000000000')).toBeNull();
  });
});
