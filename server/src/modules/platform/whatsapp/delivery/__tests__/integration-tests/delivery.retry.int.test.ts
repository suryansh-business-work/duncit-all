jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn(() => Promise.resolve('')) }));
jest.mock('@modules/platform/aisensy/aisensy.gateway', () => ({ sendCampaign: jest.fn() }));
jest.mock('@modules/platform/e2eRun/e2eRun.mute', () => ({ communicationsMuted: jest.fn() }));
jest.mock('@modules/platform/whatsapp/whatsapp.service', () => ({ waPreferenceAllows: jest.fn() }));
jest.mock('@observability/log', () => ({ logs: { server: { warn: jest.fn() } } }));

import mongoose, { Types } from 'mongoose';
import type { GraphQLError } from 'graphql';
import { sendCampaign } from '@modules/platform/aisensy/aisensy.gateway';
import { communicationsMuted } from '@modules/platform/e2eRun/e2eRun.mute';
import { waPreferenceAllows } from '@modules/platform/whatsapp/whatsapp.service';
import { logs } from '@observability/log';
import { WaEventSettingModel } from '../../../waEventSetting.model';
import { WaMessageLogModel, type IWaMessageLog } from '../../../waMessageLog.model';
import { RETRY_LEASE_MS, retryMessage } from '../../delivery.retry';

/**
 * Sending a failed message again by hand: only a failed one, through every
 * gate an automatic send passes, once however often the button is pressed,
 * and as a new row that points back at the original.
 */

beforeAll(() => Promise.all(Object.values(mongoose.models).map((model) => model.init())), 60_000);

const send = jest.mocked(sendCampaign);
const muted = jest.mocked(communicationsMuted);
const allows = jest.mocked(waPreferenceAllows);
const ACTOR = { id: 'u1', name: 'Asha Rao' };

beforeEach(() => {
  send.mockReset().mockResolvedValue('new-msg');
  muted.mockReset().mockResolvedValue(false);
  allows.mockReset().mockResolvedValue(true);
});

let seq = 0;
const failed = (over: Partial<IWaMessageLog> = {}) => {
  seq += 1;
  return WaMessageLogModel.create({
    event_key: 'USER_WELCOME',
    campaign: 'welcome_v2',
    category: 'account',
    audience: 'USER',
    entity_id: `e-${seq}`,
    destination: '919876543210',
    user_name: 'Ana',
    status: 'FAILED',
    reason: 'Invalid template',
    params: ['Ana', 'Pottery'],
    template_category: 'UTILITY',
    msg_rate: 0.12,
    holds_slot: false,
    ...over,
  });
};

async function refusal(promise: Promise<unknown>) {
  const error = (await promise.then(
    () => null,
    (error_: unknown) => error_
  )) as GraphQLError | null;
  expect(error).not.toBeNull();
  return { code: error?.extensions.code, reason: error?.extensions.reason, message: error?.message };
}

describe('retryMessage refuses', () => {
  it('an id that is not one, or a message that is not in the log', async () => {
    expect(await refusal(retryMessage('nope', ACTOR))).toEqual({ code: 'NOT_FOUND', reason: 'NOT_FOUND', message: 'That message is not in the log' });
    expect(await refusal(retryMessage(String(new Types.ObjectId()), ACTOR))).toMatchObject({ code: 'NOT_FOUND', reason: 'NOT_FOUND' });
  });

  it('a message that did not fail', async () => {
    const row = await failed({ status: 'SENT' });
    expect(await refusal(retryMessage(String(row._id), ACTOR))).toEqual({ code: 'BAD_USER_INPUT', reason: 'NOT_FAILED', message: 'Only a failed or rejected message can be sent again' });
  });

  it('a one-time code, which is never stored', async () => {
    const row = await failed({ event_key: 'AUTH_ONE_TIME_CODE' });
    expect((await refusal(retryMessage(String(row._id), ACTOR))).reason).toBe('ONE_TIME_CODE');
  });

  it('while sends are paused for a test run', async () => {
    muted.mockResolvedValue(true);
    const row = await failed();
    expect((await refusal(retryMessage(String(row._id), ACTOR))).reason).toBe('MUTED');
  });

  it('a scenario switched off in settings, but not one switched on or never set', async () => {
    const row = await failed();
    await WaEventSettingModel.create({ event_key: 'USER_WELCOME', enabled: false });
    expect((await refusal(retryMessage(String(row._id), ACTOR))).reason).toBe('SWITCHED_OFF');
    await WaEventSettingModel.updateOne({ event_key: 'USER_WELCOME' }, { $set: { enabled: true } });
    await expect(retryMessage(String(row._id), ACTOR)).resolves.toMatchObject({ delivery_status: 'SUBMITTED' });
  });

  it('a number WhatsApp cannot reach', async () => {
    const row = await failed({ destination: '91123' });
    expect((await refusal(retryMessage(String(row._id), ACTOR))).reason).toBe('INVALID_NUMBER');
  });

  it('a person who switched this kind of message off', async () => {
    allows.mockResolvedValue(false);
    const row = await failed();
    expect((await refusal(retryMessage(String(row._id), ACTOR))).reason).toBe('OPTED_OUT');
    expect(allows).toHaveBeenCalledWith('919876543210', 'account');
    expect(send).not.toHaveBeenCalled();
  });

  it('the second of two presses at once, and sends once', async () => {
    const row = await failed();
    const [first, second] = await Promise.allSettled([retryMessage(String(row._id), ACTOR), retryMessage(String(row._id), ACTOR)]);
    const outcomes = [first, second].map((settled) => (settled.status === 'fulfilled' ? settled.value.delivery_status : (settled.reason as GraphQLError).extensions.reason));
    expect(outcomes.sort()).toEqual(['ALREADY_RETRYING', 'SUBMITTED']);
    expect(send).toHaveBeenCalledTimes(1);
    expect(await WaMessageLogModel.countDocuments({ retry_of: row._id })).toBe(1);
  });

  it('a press that read the row before another press finished, and sends once', async () => {
    const row = await failed();
    // Held at the last gate until the other press has sent and let the row go.
    allows.mockImplementationOnce(async () => {
      await retryMessage(String(row._id), ACTOR);
      return true;
    });
    expect(await refusal(retryMessage(String(row._id), ACTOR))).toMatchObject({ reason: 'ALREADY_RETRYING' });
    expect(send).toHaveBeenCalledTimes(1);
    expect(await WaMessageLogModel.countDocuments({ retry_of: row._id })).toBe(1);
  });

  it('a second press while the first send is still with AiSensy, then frees the row once it is done', async () => {
    const row = await failed();
    let finish = (_id: string): void => undefined;
    let started: () => void = () => undefined;
    const sending = new Promise<void>((resolve) => (started = resolve));
    send.mockImplementationOnce(() => {
      started();
      return new Promise<string>((resolve) => (finish = resolve));
    });
    const first = retryMessage(String(row._id), ACTOR);
    await sending;
    expect(await refusal(retryMessage(String(row._id), ACTOR))).toMatchObject({ reason: 'ALREADY_RETRYING' });
    finish('first-msg');
    expect(await first).toMatchObject({ delivery_status: 'SUBMITTED', message_id: 'first-msg' });
    expect(send).toHaveBeenCalledTimes(1);
    expect((await WaMessageLogModel.findById(row._id).lean<IWaMessageLog>())?.retrying_at).toBeNull();
    await expect(retryMessage(String(row._id), ACTOR)).resolves.toMatchObject({ delivery_status: 'SUBMITTED' });
  });
});

describe('retryMessage sends', () => {
  it('a row written before retries were counted, which has no count, lock, values or buttons, for no scenario', async () => {
    const row = await failed({ event_key: 'MANUAL_TEST_SEND' });
    await WaMessageLogModel.collection.updateOne({ _id: row._id }, { $unset: { retry_count: '', retrying_at: '', params: '', button_values: '' } });
    const result = await retryMessage(String(row._id), ACTOR);
    expect(result).toMatchObject({ delivery_status: 'SUBMITTED' });
    expect(send).toHaveBeenCalledWith(expect.objectContaining({ template_params: [], buttons: undefined }));
    expect(await WaMessageLogModel.findById(result.log_id).lean<IWaMessageLog>()).toMatchObject({ params: [], button_values: [], retry_count: 1 });
    expect((await WaMessageLogModel.findById(row._id).lean<IWaMessageLog>())?.retry_count).toBe(1);
  });

  it('a row whose earlier retry crashed mid-send, once the lock is older than its lease', async () => {
    const stale = await failed({ retrying_at: new Date(Date.now() - RETRY_LEASE_MS - 1000) });
    await expect(retryMessage(String(stale._id), ACTOR)).resolves.toMatchObject({ delivery_status: 'SUBMITTED' });
    const fresh = await failed({ retrying_at: new Date() });
    expect(await refusal(retryMessage(String(fresh._id), ACTOR))).toMatchObject({ reason: 'ALREADY_RETRYING' });
  });

  it('a new row pointing back at the original, as the person who pressed it, leaving the original as it was', async () => {
    const row = await failed({
      media_url: 'https://cdn/x.jpg',
      media_filename: 'x.jpg',
      button_values: [{ index: 0, value: 'p-42' }],
      recipient_user_id: new Types.ObjectId(),
    });
    const result = await retryMessage(String(row._id), ACTOR);
    expect(result).toEqual({ log_id: expect.any(String), delivery_status: 'SUBMITTED', message_id: 'new-msg', reason: '' });
    expect(send).toHaveBeenCalledWith({
      campaign_name: 'welcome_v2',
      destination: '919876543210',
      user_name: 'Ana',
      template_params: ['Ana', 'Pottery'],
      media: { url: 'https://cdn/x.jpg', filename: 'x.jpg' },
      buttons: [{ index: 0, value: 'p-42' }],
      actor_id: 'u1',
    });
    const created = (await WaMessageLogModel.findById(result.log_id).lean<IWaMessageLog>()) as IWaMessageLog;
    expect(created).toMatchObject({
      status: 'SENT',
      submitted_message_id: 'new-msg',
      retry_of: row._id,
      retry_count: 1,
      holds_slot: false,
      initiated_by_id: 'u1',
      initiated_by_name: 'Asha Rao',
      recipient_user_id: row.recipient_user_id,
      msg_rate: 0.12,
    });
    const original = (await WaMessageLogModel.findById(row._id).lean<IWaMessageLog>()) as IWaMessageLog;
    expect(original).toMatchObject({ status: 'FAILED', reason: 'Invalid template', retry_count: 1 });
  });

  it('a message WhatsApp failed after the handover, with a stand-in name and no media or buttons', async () => {
    const row = await failed({ status: 'SENT', failed_at: new Date(), user_name: '' });
    await retryMessage(String(row._id), ACTOR);
    expect(send).toHaveBeenCalledWith(expect.objectContaining({ user_name: 'there', media: undefined, buttons: undefined }));
  });

  it('a third time after two, counting on from the original', async () => {
    const row = await failed({ retry_count: 2 });
    const result = await retryMessage(String(row._id), ACTOR);
    expect((await WaMessageLogModel.findById(result.log_id).lean<IWaMessageLog>())?.retry_count).toBe(3);
  });

  it('and records AiSensy refusing it as a rejected row with its words, logged', async () => {
    const row = await failed();
    const failure = new Error(`Bad request ${'y'.repeat(600)}`);
    send.mockRejectedValueOnce(failure);
    const result = await retryMessage(String(row._id), ACTOR);
    expect(result.delivery_status).toBe('REJECTED');
    expect(result.message_id).toBe('');
    expect(result.reason).toHaveLength(500);
    const created = (await WaMessageLogModel.findById(result.log_id).lean<IWaMessageLog>()) as IWaMessageLog;
    expect(created).toMatchObject({ status: 'FAILED', submitted_message_id: '', reason: result.reason });
    expect(logs.server.warn).toHaveBeenCalledWith('whatsapp', 'manualRetry', { error: failure, event: 'USER_WELCOME' });
  });

  it('and words a refusal that is not an Error plainly', async () => {
    const row = await failed();
    send.mockRejectedValueOnce('boom');
    expect((await retryMessage(String(row._id), ACTOR)).reason).toBe('AiSensy rejected the message');
  });
});
