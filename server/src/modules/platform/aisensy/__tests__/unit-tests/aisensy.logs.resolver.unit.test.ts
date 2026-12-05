/**
 * Who may read the AiSensy logs. The reading itself is the service's
 * (aisensy.logs.int.test.ts); here, that the door is shut to everyone else and
 * that an allowed reader's filter and page reach the service untouched.
 */
import { makeContext } from '@test/harness';
import { aisensyWebhookLogById, listAisensyApiLogs, listAisensyWebhookLogs } from '../../aisensy.logs.service';
import { AISENSY_LOG_READERS, aisensyLogResolvers } from '../../aisensy.logs.resolver';

jest.mock('../../aisensy.logs.service', () => ({ listAisensyApiLogs: jest.fn(), listAisensyWebhookLogs: jest.fn(), aisensyWebhookLogById: jest.fn() }));

const apiLogs = listAisensyApiLogs as jest.Mock;
const webhookLogs = listAisensyWebhookLogs as jest.Mock;
const webhookLog = aisensyWebhookLogById as jest.Mock;
const { aisensyApiLogs, aisensyWebhookLogs, aisensyWebhookLog } = aisensyLogResolvers.Query;
const POST = { id: 'w1', event: 'receipt.read' };
const PAGE = { rows: [], total: 0, page: 1, page_size: 25 };

/** What a resolver threw, or null when it did not. */
function errorOf(run: () => unknown): unknown {
  try {
    run();
  } catch (error) {
    return error;
  }
  return null;
}

beforeEach(() => {
  apiLogs.mockResolvedValue(PAGE);
  webhookLogs.mockResolvedValue(PAGE);
  webhookLog.mockResolvedValue(POST);
});

describe('who may read', () => {
  it('is the AiSensy managers and the WhatsApp log readers, without city admins', () => {
    expect(AISENSY_LOG_READERS).toEqual(['SUPER_ADMIN', 'TECH_MANAGER', 'COMMUNICATIONS_MANAGER', 'LOGS_MANAGER']);
  });

  it.each(AISENSY_LOG_READERS)('lets %s read both logs', async (role) => {
    const ctx = makeContext({ id: 'u1', roles: [role] });
    await expect(aisensyApiLogs({}, {}, ctx)).resolves.toBe(PAGE);
    await expect(aisensyWebhookLogs({}, {}, ctx)).resolves.toBe(PAGE);
    await expect(aisensyWebhookLog({}, { id: 'w1' }, ctx)).resolves.toBe(POST);
    expect(webhookLog).toHaveBeenCalledWith('w1');
  });

  it.each(['CITY_ADMIN', 'MARKETING_MANAGER', 'USER'])('refuses %s with FORBIDDEN and reads nothing', (role) => {
    const ctx = makeContext({ id: 'u1', roles: [role] });
    expect(errorOf(() => aisensyApiLogs({}, {}, ctx))).toMatchObject({ extensions: { code: 'FORBIDDEN' } });
    expect(errorOf(() => aisensyWebhookLogs({}, {}, ctx))).toMatchObject({ extensions: { code: 'FORBIDDEN' } });
    expect(errorOf(() => aisensyWebhookLog({}, { id: 'w1' }, ctx))).toMatchObject({ extensions: { code: 'FORBIDDEN' } });
    expect(webhookLog).not.toHaveBeenCalled();
    expect(apiLogs).not.toHaveBeenCalled();
    expect(webhookLogs).not.toHaveBeenCalled();
  });

  it('refuses a signed-out caller and reads nothing', () => {
    expect(errorOf(() => aisensyApiLogs({}, {}, makeContext(null)))).toMatchObject({ extensions: { code: 'UNAUTHENTICATED' } });
    expect(errorOf(() => aisensyWebhookLogs({}, {}, makeContext(null)))).toMatchObject({ extensions: { code: 'UNAUTHENTICATED' } });
    expect(apiLogs).not.toHaveBeenCalled();
    expect(webhookLogs).not.toHaveBeenCalled();
  });
});

it('hands the filter and the page to the service as given', async () => {
  const ctx = makeContext({ id: 'u1', roles: ['TECH_MANAGER'] });
  const apiArgs = { filter: { operation: 'campaign.send', ok: false }, page: 2, page_size: 50 };
  const webhookArgs = { filter: { result: 'REJECTED' as const }, page: 3, page_size: 10 };

  await aisensyApiLogs({}, apiArgs, ctx);
  await aisensyWebhookLogs({}, webhookArgs, ctx);

  expect(apiLogs).toHaveBeenCalledWith(apiArgs.filter, apiArgs);
  expect(webhookLogs).toHaveBeenCalledWith(webhookArgs.filter, webhookArgs);
});

describe('a webhook post’s processing fields', () => {
  const fields = aisensyLogResolvers.AisensyWebhookLog as Record<string, (row: Record<string, unknown>) => unknown>;
  const TEXT = ['processing_status', 'error', 'matched_kind', 'matched_id', 'delivery_state', 'receipt_status', 'wamid', 'failure_code', 'failure_reason', 'event_id'];

  it('reads a processed post as it was stored, its times as text', () => {
    const at = new Date('2026-12-05T10:00:00Z');
    const row = { processed_at: at, receipt_at: at, processing_ms: 12, replay_count: 2, ...Object.fromEntries(TEXT.map((field) => [field, `${field}-value`])) };
    expect(fields.processed_at(row)).toBe('2026-12-05T10:00:00.000Z');
    expect(fields.receipt_at(row)).toBe('2026-12-05T10:00:00.000Z');
    expect(fields.processing_ms(row)).toBe(12);
    expect(fields.replay_count(row)).toBe(2);
    for (const field of TEXT) expect(fields[field](row)).toBe(`${field}-value`);
  });

  it('reads a post written before processing existed as empty, never null', () => {
    const old = { processing_ms: null, receipt_at: 'not a date', error: 42 };
    expect(fields.processed_at(old)).toBeNull();
    expect(fields.receipt_at(old)).toBeNull();
    expect(fields.processing_ms(old)).toBe(0);
    expect(fields.replay_count(old)).toBe(0);
    for (const field of TEXT) expect(fields[field](old)).toBe('');
  });
});
