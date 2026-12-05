jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn(() => Promise.resolve('')) }));
jest.mock('@observability/log', () => ({ logs: { server: { error: jest.fn(), warn: jest.fn(), info: jest.fn() } } }));

import mongoose, { type Types } from 'mongoose';
import type { GraphQLError } from 'graphql';
import { logs } from '@observability/log';
import { AisensyWebhookLogModel, type AisensyWebhookLogDoc } from '@modules/platform/aisensy/aisensy.logs.model';
import { WaMessageLogModel, type IWaMessageLog } from '../../../waMessageLog.model';
import * as apply from '../../delivery.apply';
import type { DeliveryReceipt } from '../../delivery.receipt';
import { markReceived, processReceipt, receiptOfRow, replayWebhook } from '../../delivery.webhook';

/**
 * A receipt AiSensy posted, written onto its message with the outcome stamped
 * on the filed post — and the same post processed again from the console.
 */

beforeAll(() => Promise.all(Object.values(mongoose.models).map((model) => model.init())), 60_000);
afterEach(() => jest.restoreAllMocks());

const AT = new Date('2026-12-05T11:55:00Z');
const receipt = (over: Partial<DeliveryReceipt> = {}): DeliveryReceipt => ({
  message_id: 'm1',
  wamid: 'wamid.A',
  state: 'DELIVERED',
  provider_status: 'delivered',
  at: AT,
  failure_code: '',
  failure_reason: '',
  event_id: 'ev1',
  ...over,
});

const message = (over: Partial<IWaMessageLog> = {}) =>
  WaMessageLogModel.create({ event_key: 'POD_REMINDER', entity_id: 'p1', destination: '919876543210', status: 'SENT', submitted_message_id: 'm1', ...over });
const filed = (over: Record<string, unknown> = {}) => AisensyWebhookLogModel.create({ event: 'receipt', result: 'ACCEPTED', ...over });
const logRow = async (id: Types.ObjectId | string) => (await AisensyWebhookLogModel.findById(id).lean<AisensyWebhookLogDoc>()) as AisensyWebhookLogDoc;

describe('processReceipt', () => {
  it('writes the receipt onto its message and stamps the post with the receipt and what happened', async () => {
    const row = await message();
    const post = await filed();
    expect(await processReceipt(receipt({ failure_reason: 'r'.repeat(1200) }), String(post._id))).toBe('PROCESSED');
    const saved = await logRow(post._id);
    expect(saved).toMatchObject({
      message_id: 'm1',
      receipt_status: 'delivered',
      receipt_at: AT,
      wamid: 'wamid.A',
      event_id: 'ev1',
      matched_kind: 'MESSAGE',
      matched_id: String(row._id),
      delivery_state: 'DELIVERED',
      error: '',
      processing_status: 'PROCESSED',
    });
    expect(saved.failure_reason).toHaveLength(1000);
    expect(saved.processed_at).toBeInstanceOf(Date);
    expect(saved.processing_ms).toBeGreaterThanOrEqual(0);
    const events = (await WaMessageLogModel.findById(row._id).lean<IWaMessageLog>())?.delivery_events;
    expect(events?.[0]).toMatchObject({ source: 'WEBHOOK', webhook_id: String(post._id) });
  });

  it('calls a repeat a duplicate and a receipt for nobody unmatched', async () => {
    await message();
    const post = await filed();
    await processReceipt(receipt(), String(post._id));
    expect(await processReceipt(receipt(), String(post._id))).toBe('DUPLICATE');
    expect(await processReceipt(receipt({ message_id: 'nobody', wamid: '' }), String(post._id))).toBe('UNMATCHED');
    expect(await logRow(post._id)).toMatchObject({ processing_status: 'UNMATCHED', matched_kind: '', matched_id: '', delivery_state: '' });
  });

  it('processes a receipt that was never filed without touching the log, under the source it is given', async () => {
    const row = await message();
    expect(await processReceipt(receipt(), null, 'RECONCILE')).toBe('PROCESSED');
    expect(await AisensyWebhookLogModel.countDocuments()).toBe(0);
    expect((await WaMessageLogModel.findById(row._id).lean<IWaMessageLog>())?.delivery_events[0]).toMatchObject({ source: 'RECONCILE', webhook_id: '' });
  });

  it('never throws: a failure is stamped on the post and logged', async () => {
    const post = await filed();
    const failure = new Error(`db down ${'z'.repeat(600)}`);
    jest.spyOn(apply, 'applyReceipt').mockRejectedValueOnce(failure);
    expect(await processReceipt(receipt(), String(post._id))).toBe('FAILED');
    const saved = await logRow(post._id);
    expect(saved.processing_status).toBe('FAILED');
    expect(saved.error).toHaveLength(500);
    expect(logs.server.error).toHaveBeenCalledWith('whatsapp', 'deliveryReceipt', { error: failure, message_id: 'm1' });
  });

  it('words a failure that is not an Error plainly', async () => {
    const post = await filed();
    jest.spyOn(apply, 'applyReceipt').mockRejectedValueOnce('nope');
    await processReceipt(receipt(), String(post._id));
    expect((await logRow(post._id)).error).toBe('Processing failed');
  });

  it('logs, and does not throw, when the post itself cannot be stamped', async () => {
    await message();
    expect(await processReceipt(receipt(), 'not-an-id')).toBe('PROCESSED');
    expect(logs.server.error).toHaveBeenCalledWith('whatsapp', 'deliveryReceiptLog', { error: expect.any(Error), webhookId: 'not-an-id' });
  });
});

describe('markReceived', () => {
  it('stamps a fresh post as a receipt waiting to be processed', async () => {
    const post = await filed();
    await markReceived(String(post._id), receipt({ state: 'READ', provider_status: 'read' }));
    expect(await logRow(post._id)).toMatchObject({ processing_status: 'RECEIVED', receipt_status: 'read', message_id: 'm1' });
  });

  it('logs, and does not throw, when the post cannot be stamped', async () => {
    await expect(markReceived('not-an-id', receipt())).resolves.toBeUndefined();
    expect(logs.server.error).toHaveBeenCalledWith('whatsapp', 'deliveryReceiptLog', { error: expect.any(Error), webhookId: 'not-an-id' });
  });
});

describe('receiptOfRow', () => {
  const empty = { receipt_status: '', message_id: '', wamid: '', receipt_at: null, failure_code: '', failure_reason: '', event_id: '', payload: '' };

  it('uses the fields the post was read into when it was read as a receipt', () => {
    expect(receiptOfRow({ ...empty, receipt_status: 'failed', message_id: 'm1', wamid: 'w', receipt_at: AT, failure_code: '131026', failure_reason: 'gone', event_id: 'e' })).toEqual({
      message_id: 'm1',
      wamid: 'w',
      state: 'FAILED',
      provider_status: 'failed',
      at: AT,
      failure_code: '131026',
      failure_reason: 'gone',
      event_id: 'e',
    });
  });

  it('fills fields an older row never had', () => {
    const old = { receipt_status: 'read', message_id: 'm1', payload: '' } as Parameters<typeof receiptOfRow>[0];
    expect(receiptOfRow(old)).toEqual({ message_id: 'm1', wamid: '', state: 'READ', provider_status: 'read', at: null, failure_code: '', failure_reason: '', event_id: '' });
  });

  it('reads the payload again when the post was not read as a receipt', () => {
    expect(receiptOfRow({ ...empty, payload: JSON.stringify({ messageId: 'm9', status: 'delivered' }) })).toMatchObject({ message_id: 'm9', state: 'DELIVERED' });
    expect(receiptOfRow({ ...empty, receipt_status: 'delivered', payload: JSON.stringify({ messageId: 'm9', status: 'read' }) })?.state).toBe('READ');
    const filedBeforeReceipts = { payload: JSON.stringify({ messageId: 'm8', status: 'sent' }) } as Parameters<typeof receiptOfRow>[0];
    expect(receiptOfRow(filedBeforeReceipts)).toMatchObject({ message_id: 'm8', state: 'SENT' });
  });

  it('is nothing for a payload that is not a receipt, cut short, or empty', () => {
    expect(receiptOfRow({ ...empty, payload: JSON.stringify({ hello: 'world' }) })).toBeNull();
    expect(receiptOfRow({ ...empty, payload: '{"messageId":"m9","sta' })).toBeNull();
    expect(receiptOfRow(empty)).toBeNull();
  });
});

describe('replayWebhook', () => {
  const refusal = async (id: string) => {
    const error = (await replayWebhook(id).then(
      () => null,
      (error_: unknown) => error_
    )) as GraphQLError;
    return { code: error.extensions.code, message: error.message };
  };

  it('processes the post again, counts the replay and names the event, safely repeatable', async () => {
    const row = await message();
    const post = await filed({ event: 'ignored', receipt_status: 'delivered', message_id: 'm1' });
    const first = await replayWebhook(String(post._id));
    expect(first).toMatchObject({ replay_count: 1, event: 'receipt.delivered', processing_status: 'PROCESSED', matched_id: String(row._id) });
    const second = await replayWebhook(String(post._id));
    expect(second).toMatchObject({ replay_count: 2, processing_status: 'DUPLICATE' });
    expect((await WaMessageLogModel.findById(row._id).lean<IWaMessageLog>())?.delivery_events[0].source).toBe('REPLAY');
  });

  it('returns the row it read when the post vanishes while it is processed', async () => {
    const post = await filed({ receipt_status: 'delivered', message_id: 'm1' });
    const findById = AisensyWebhookLogModel.findById.bind(AisensyWebhookLogModel);
    jest
      .spyOn(AisensyWebhookLogModel, 'findById')
      .mockImplementationOnce((id: unknown) => findById(id))
      .mockReturnValueOnce({ lean: () => Promise.resolve(null) } as never);
    expect((await replayWebhook(String(post._id)))._id).toEqual(post._id);
  });

  it('refuses a post that is gone, one that was refused, and one with no receipt in it', async () => {
    expect(await refusal(String(new mongoose.Types.ObjectId()))).toEqual({ code: 'NOT_FOUND', message: 'That webhook post is not in the log (rows are kept 180 days)' });
    const refused = await filed({ result: 'REJECTED', receipt_status: 'delivered', message_id: 'm1' });
    expect(await refusal(String(refused._id))).toEqual({ code: 'BAD_USER_INPUT', message: 'A refused post was never read, so there is nothing to replay' });
    const empty = await filed({ payload: '{"hello":1}' });
    expect(await refusal(String(empty._id))).toEqual({ code: 'BAD_USER_INPUT', message: 'This post holds no delivery receipt to process' });
  });
});
