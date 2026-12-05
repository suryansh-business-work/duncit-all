jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn() }));
jest.mock('@observability/log', () => ({ logs: { server: { error: jest.fn(), warn: jest.fn(), info: jest.fn() } } }));
jest.mock('@modules/platform/aisensy/aisensy.project', () => ({ isProjectApiConfigured: jest.fn() }));

import mongoose from 'mongoose';
import { getRuntimeEnvValue } from '@config/runtimeEnv';
import { logs } from '@observability/log';
import { AisensyWebhookLogModel } from '@modules/platform/aisensy/aisensy.logs.model';
import { isProjectApiConfigured } from '@modules/platform/aisensy/aisensy.project';
import { WaMessageLogModel } from '../../../waMessageLog.model';
import { resetHealthWatch, watchHealth, webhookHealth } from '../../delivery.health';

/**
 * Whether delivery tracking works, as checks a person can act on, and one log
 * line when a check turns FAIL and another when it recovers.
 */

beforeAll(() => Promise.all(Object.values(mongoose.models).map((model) => model.init())), 60_000);

const HOUR = 3_600_000;
const NOW = new Date('2026-12-05T12:00:00Z');
const ago = (hours: number) => new Date(NOW.getTime() - hours * HOUR);
const secret = jest.mocked(getRuntimeEnvValue);
const projectApi = jest.mocked(isProjectApiConfigured);

beforeEach(() => {
  resetHealthWatch();
  secret.mockReset().mockResolvedValue('s3cret');
  projectApi.mockReset().mockResolvedValue(true);
});

const post = (hoursAgo: number, over: Record<string, unknown> = {}) => AisensyWebhookLogModel.create({ at: ago(hoursAgo), event: 'receipt', result: 'ACCEPTED', ...over });
let seq = 0;
const message = (over: Record<string, unknown> = {}) => {
  seq += 1;
  return WaMessageLogModel.create({ event_key: 'E', entity_id: `e${seq}`, destination: `9198${seq}`, status: 'SENT', submitted_message_id: `m${seq}`, created_at: ago(1), ...over });
};
const levels = (health: Awaited<ReturnType<typeof webhookHealth>>) => Object.fromEntries(health.checks.map((check) => [check.key, check.level]));

describe('webhookHealth', () => {
  it('is all OK when the secret is set, receipts arrive and land, and the reconciler is quiet', async () => {
    await post(1, { receipt_status: 'delivered', processing_status: 'PROCESSED' });
    await post(2, { receipt_status: 'read', processing_status: 'DUPLICATE' });
    await post(3, { processing_status: 'UNMATCHED', receipt_status: 'sent' });
    await post(4);
    await post(30, { receipt_status: 'sent', processing_status: 'FAILED' });
    await message({ last_checked_at: ago(0.1) });
    const health = await webhookHealth(NOW);
    expect(health).toEqual({
      status: 'OK',
      checked_at: NOW.toISOString(),
      last_event_at: ago(1).toISOString(),
      last_receipt_at: ago(1).toISOString(),
      received_24h: 4,
      processed_24h: 1,
      duplicate_24h: 1,
      unmatched_24h: 1,
      failed_24h: 0,
      rejected_24h: 0,
      pending_reconcile: 0,
      last_reconcile_at: ago(0.1).toISOString(),
      project_api_configured: true,
      secret_configured: true,
      checks: [
        { key: 'SECRET_CONFIGURED', level: 'OK', value: 'yes' },
        { key: 'PROJECT_API_CONFIGURED', level: 'OK', value: 'yes' },
        { key: 'RECEIPTS_ARRIVING', level: 'OK', value: ago(1).toISOString() },
        { key: 'PROCESSING_FAILURES', level: 'OK', value: '0' },
        { key: 'REJECTED_POSTS', level: 'OK', value: '0' },
        { key: 'RECONCILER', level: 'OK', value: '' },
      ],
    });
    expect(secret).toHaveBeenCalledWith('AISENSY_WEBHOOK_SECRET');
  });

  it('warns about a missing Project API, a silent webhook, refused posts, a few failures and a reconciler error', async () => {
    projectApi.mockResolvedValue(false);
    // The newest receipt is older than the six-hour silent line while a message went out since.
    await post(8, { receipt_status: 'delivered' });
    await post(7, { receipt_status: 'sent', processing_status: 'FAILED' });
    await post(1, { result: 'REJECTED' });
    await message({ created_at: ago(2), last_checked_at: ago(1), check_error: 'AiSensy did not answer' });
    const health = await webhookHealth(NOW);
    expect(levels(health)).toEqual({
      SECRET_CONFIGURED: 'OK',
      PROJECT_API_CONFIGURED: 'WARN',
      RECEIPTS_ARRIVING: 'WARN',
      PROCESSING_FAILURES: 'WARN',
      REJECTED_POSTS: 'WARN',
      RECONCILER: 'WARN',
    });
    expect(health).toMatchObject({ status: 'WARN', rejected_24h: 1, failed_24h: 1, pending_reconcile: 1, project_api_configured: false, last_event_at: ago(1).toISOString() });
    expect(health.checks.find((check) => check.key === 'RECONCILER')?.value).toBe('AiSensy did not answer');
  });

  it('warns that receipts never arrived at all while messages went out', async () => {
    await message();
    const health = await webhookHealth(NOW);
    expect(levels(health).RECEIPTS_ARRIVING).toBe('WARN');
    expect(health).toMatchObject({ last_receipt_at: '', last_event_at: '', received_24h: 0, last_reconcile_at: '' });
  });

  it('fails without the secret or with ten failed receipts, and counts an untracked post', async () => {
    secret.mockResolvedValue('');
    await Promise.all(Array.from({ length: 10 }, () => post(1, { processing_status: 'FAILED', receipt_status: 'sent' })));
    await AisensyWebhookLogModel.collection.insertOne({ at: ago(1), event: 'old', result: 'ACCEPTED' });
    const health = await webhookHealth(NOW);
    expect(levels(health)).toMatchObject({ SECRET_CONFIGURED: 'FAIL', PROCESSING_FAILURES: 'FAIL' });
    expect(health).toMatchObject({ status: 'FAIL', secret_configured: false, failed_24h: 10, received_24h: 11 });
  });

  it('uses the real clock when not told the time', async () => {
    expect((await webhookHealth()).status).toBe('OK');
  });
});

describe('watchHealth', () => {
  it('logs a check once when it turns FAIL, not again while it stays failed, and once when it recovers', async () => {
    secret.mockResolvedValue('');
    expect(await watchHealth(NOW)).toBe(1);
    expect(logs.server.error).toHaveBeenCalledWith('whatsapp', 'deliveryHealthFail', { check: 'SECRET_CONFIGURED', value: 'no' });
    expect(await watchHealth(NOW)).toBe(1);
    expect(logs.server.error).toHaveBeenCalledTimes(1);
    secret.mockResolvedValue('s3cret');
    expect(await watchHealth(NOW)).toBe(0);
    expect(logs.server.info).toHaveBeenCalledWith('whatsapp', 'deliveryHealthRecovered', { check: 'SECRET_CONFIGURED' });
    expect(await watchHealth()).toBe(0);
    expect(logs.server.info).toHaveBeenCalledTimes(1);
  });

  it('forgets what was failing when reset, so the next failure is logged again', async () => {
    secret.mockResolvedValue('');
    await watchHealth(NOW);
    resetHealthWatch();
    await watchHealth(NOW);
    expect(logs.server.error).toHaveBeenCalledTimes(2);
  });

  it('never throws: a check that cannot run is logged and reads -1', async () => {
    const failure = new Error('vault down');
    secret.mockRejectedValue(failure);
    expect(await watchHealth(NOW)).toBe(-1);
    expect(logs.server.warn).toHaveBeenCalledWith('whatsapp', 'deliveryHealth', { error: failure });
  });
});
