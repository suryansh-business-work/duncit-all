/**
 * Onboarding events fanning out to partner callbacks and OpenWA, against a
 * real database: signed bodies a receiver can verify, one delivery per event
 * and target however often it is emitted, retries with backoff, the dead
 * letter, the retry sweep and a person's manual retry. Only the network (fetch,
 * DNS check) and the OpenWA send are faked.
 */
jest.mock('@observability/log', () => ({ logs: { server: { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() } } }));
jest.mock('@utils/open-graph', () => ({ isFetchable: jest.fn() }));
jest.mock('@utils/clusterJob', () => ({ startClusterJob: jest.fn(() => () => undefined) }));
jest.mock('@modules/ai/automation/bot/bot.send', () => ({ sendOpenWaMessage: jest.fn() }));

process.env.SOCIAL_TOKEN_KEY = 'a'.repeat(64);

import { Types } from 'mongoose';
import { logs } from '@observability/log';
import { isFetchable } from '@utils/open-graph';
import { startClusterJob } from '@utils/clusterJob';
import { sendOpenWaMessage } from '@modules/ai/automation/bot/bot.send';
import { sealToken } from '@modules/crm/marketing/social/social.tokens';
import { MeetingModel } from '../../meeting.model';
import { saveChannelSettings } from '../../integration/onboardingChannels';
import { assertCallbackUrl, backoffMs, retryDelivery, runDelivery, signBody, startOnboardingDeliveryScheduler, sweepDeliveries } from '../../integration/onboardingDelivery';
import { emitEmailVerification, emitMeetingEvent } from '../../integration/onboardingEvents';
import { MAX_DELIVERY_ATTEMPTS, type OnboardingEvent } from '../../integration/onboardingIntegration.constants';
import {
  OnboardingCallbackHookModel,
  OnboardingDeliveryModel,
  OnboardingIntegrationLogModel,
  OnboardingIntegrationModel,
} from '../../integration/onboardingIntegration.model';

const SECRET = 'whsec_test_secret';
const fetchMock = jest.fn();
const sendWa = sendOpenWaMessage as jest.Mock;
const answer = (status: number) => ({ status, body: { cancel: jest.fn().mockResolvedValue(undefined) } });

jest.setTimeout(60_000);

function present<T>(value: T | null | undefined, what: string): T {
  if (value === null || value === undefined) throw new Error(`expected ${what} to exist`);
  return value;
}

async function hook(events: OnboardingEvent[] = ['onboarding.meeting.booked'], over: Record<string, unknown> = {}) {
  return OnboardingCallbackHookModel.create({ name: 'Partner', url: 'https://partner.example/hooks', events, secret_sealed: sealToken(SECRET), secret_hint: 'cret', ...over });
}

async function meeting(over: Record<string, unknown> = {}) {
  return MeetingModel.create({
    kind: 'HOST',
    user_id: null,
    request_no: 'DUN-HOST-000042',
    status: 'REQUESTED',
    source: 'WHATSAPP',
    requested_at: new Date('2030-03-01T05:30:00.000Z'),
    contact_name: 'Asha Rao',
    contact_phone: '+91 9876543210',
    guest: { name: 'Asha Rao', email: 'asha@example.com', phone_extension: '+91', phone_number: '9876543210' },
    ...over,
  });
}

async function delivery(over: Record<string, unknown> = {}) {
  const row = await OnboardingDeliveryModel.create({
    channel: 'WEBHOOK',
    event: 'onboarding.meeting.booked',
    idempotency_key: `k-${new Types.ObjectId().toString()}`,
    correlation_id: 'corr-1',
    payload: { id: 'x', event: 'onboarding.meeting.booked' },
    ...over,
  });
  return row.toObject();
}

beforeAll(async () => {
  await OnboardingDeliveryModel.createIndexes();
});

beforeEach(() => {
  jest.clearAllMocks();
  global.fetch = fetchMock as unknown as typeof fetch;
  fetchMock.mockResolvedValue(answer(200));
  (isFetchable as jest.Mock).mockResolvedValue(true);
  sendWa.mockResolvedValue(undefined);
});

describe('callbacks to a partner', () => {
  it('posts a signed body the partner can verify, and records the success everywhere', async () => {
    const target = await hook();
    const doc = await meeting();
    await emitMeetingEvent('onboarding.meeting.booked', doc, { source: 'WHATSAPP' });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toBe('https://partner.example/hooks');
    expect(init).toMatchObject({ method: 'POST', redirect: 'manual' });
    const headers = init.headers as Record<string, string>;
    expect(headers['x-duncit-event']).toBe('onboarding.meeting.booked');
    expect(headers['x-duncit-signature']).toBe(signBody(SECRET, Number(headers['x-duncit-timestamp']), init.body));
    const body = JSON.parse(init.body);
    expect(body).toMatchObject({ event: 'onboarding.meeting.booked', data: { request_no: 'DUN-HOST-000042', kind: 'HOST', source: 'WHATSAPP' } });
    expect(init.body).not.toMatch(/asha@example.com|9876543210/);
    expect(headers['x-duncit-idempotency-key']).toBe(body.id);

    const row = present(await OnboardingDeliveryModel.findOne().lean(), 'the delivery');
    expect(row).toMatchObject({ status: 'SUCCESS', attempts: 1, channel: 'WEBHOOK', next_attempt_at: null });
    expect(row.history).toEqual([expect.objectContaining({ ok: true, status_code: 200 })]);
    expect((await OnboardingCallbackHookModel.findById(target._id).lean())?.last_success_at).toBeInstanceOf(Date);
    const kinds = (await OnboardingIntegrationLogModel.find().lean()).map((log) => `${log.kind}:${log.status}`);
    expect(kinds.sort()).toEqual(['CALLBACK:SUCCESS', 'MEETING:SUCCESS']);
  });

  it('queues one delivery per event and target, however often the event is emitted', async () => {
    await hook();
    const doc = await meeting();
    await emitMeetingEvent('onboarding.meeting.booked', doc);
    await emitMeetingEvent('onboarding.meeting.booked', doc);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(await OnboardingDeliveryModel.countDocuments()).toBe(1);
    // A different slot is a different booking and is told again.
    await emitMeetingEvent('onboarding.meeting.booked', { ...doc.toObject(), requested_at: new Date('2030-03-02T05:30:00.000Z') });
    expect(await OnboardingDeliveryModel.countDocuments()).toBe(2);
  });

  it('skips hooks that are switched off or follow other events, and does nothing for no meeting', async () => {
    await hook(['onboarding.meeting.cancelled']);
    await hook(['onboarding.meeting.booked'], { enabled: false });
    await emitMeetingEvent('onboarding.meeting.booked', await meeting());
    await emitMeetingEvent('onboarding.meeting.booked', null);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(await OnboardingDeliveryModel.countDocuments()).toBe(0);
  });

  it('tells a hook a code was emailed, never the code or the full address', async () => {
    await hook(['onboarding.email.verification']);
    await emitEmailVerification('asha@example.com', 'API');
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body.data).toEqual({ email: 'a***@example.com', source: 'API' });
  });

  it('never throws out of an emit, logging what went wrong instead', async () => {
    jest.spyOn(OnboardingCallbackHookModel, 'find').mockImplementationOnce(() => {
      throw new Error('db down');
    });
    await expect(emitMeetingEvent('onboarding.meeting.booked', await meeting())).resolves.toBeUndefined();
    expect(logs.server.error).toHaveBeenCalledWith('onboarding-integration', 'emit', expect.objectContaining({ event: 'onboarding.meeting.booked' }));

    jest.spyOn(OnboardingCallbackHookModel, 'find').mockImplementationOnce(() => {
      throw new Error('db down');
    });
    await expect(emitEmailVerification('asha@example.com', 'API')).resolves.toBeUndefined();
    expect(logs.server.error).toHaveBeenCalledWith('onboarding-integration', 'emitEmailVerification', expect.any(Object));
  });

  it('logs a queue failure that is not a duplicate, without failing the action', async () => {
    await hook();
    jest.spyOn(OnboardingDeliveryModel, 'create').mockRejectedValueOnce(new Error('write refused') as never);
    await emitMeetingEvent('onboarding.meeting.booked', await meeting());
    expect(logs.server.error).toHaveBeenCalledWith('onboarding-integration', 'queue', expect.objectContaining({ channel: 'WEBHOOK' }));
  });
});

describe('the OpenWA leg', () => {
  it('sends the staff-written message from the picked number once OpenWA carries the event', async () => {
    await saveChannelSettings({ openwa_account: 'acc1', events: [{ event: 'onboarding.meeting.booked', openwa: true, openwa_text: 'Hi {{name}}, ref {{request_no}} on {{date}}' }] }, null);
    await emitMeetingEvent('onboarding.meeting.booked', await meeting());
    expect(sendWa).toHaveBeenCalledWith('acc1', '919876543210', { kind: 'TEXT', text: expect.stringMatching(/^Hi Asha Rao, ref DUN-HOST-000042 on \S/) }, 'Onboarding');
    expect(await OnboardingIntegrationLogModel.countDocuments({ kind: 'WHATSAPP_OUT', status: 'SUCCESS' })).toBe(1);
  });

  it('skips an applicant with no valid WhatsApp number and says so in the logs', async () => {
    await saveChannelSettings({ openwa_account: 'acc1', events: [{ event: 'onboarding.meeting.booked', openwa: true }] }, null);
    await emitMeetingEvent('onboarding.meeting.booked', await meeting({ contact_phone: '12', guest: null }));
    expect(sendWa).not.toHaveBeenCalled();
    expect(await OnboardingIntegrationLogModel.findOne({ kind: 'WHATSAPP_OUT' }).lean()).toMatchObject({ status: 'SKIPPED', summary: 'The applicant gave no valid WhatsApp number' });
  });

  it('sends nothing on OpenWA for an event it does not carry', async () => {
    await emitMeetingEvent('onboarding.meeting.booked', await meeting());
    expect(sendWa).not.toHaveBeenCalled();
  });

  it('holds the message while the OpenWA integration is switched off, and notes why', async () => {
    await OnboardingIntegrationModel.create({ key: 'OPENWA', kind: 'OPENWA', name: 'OpenWA', enabled: false });
    const row = await runDelivery(await delivery({ channel: 'OPENWA', payload: { account: 'acc1', phone: '919876543210', text: 'Hi' } }));
    expect(sendWa).not.toHaveBeenCalled();
    expect(row).toMatchObject({ status: 'PENDING', last_error: 'The OpenWA integration is switched off' });
    expect((await OnboardingIntegrationModel.findOne({ key: 'OPENWA' }).lean())?.last_error).toBe('The OpenWA integration is switched off');
  });

  it('refuses a message with no number or text', async () => {
    const row = await runDelivery(await delivery({ channel: 'OPENWA', payload: { account: 'acc1' } }));
    expect(row?.last_error).toBe('No WhatsApp number or message to send');
  });

  it('sends from the default number when none is stored', async () => {
    await runDelivery(await delivery({ channel: 'OPENWA', payload: { phone: '919876543210', text: 'Hi' } }));
    expect(sendWa).toHaveBeenCalledWith('', '919876543210', { kind: 'TEXT', text: 'Hi' }, 'Onboarding');
  });
});

describe('retries and the dead letter', () => {
  it('waits and retries after a refusal, marking the hook’s failure', async () => {
    const target = await hook();
    fetchMock.mockResolvedValueOnce(answer(503));
    const before = Date.now();
    const row = present(await runDelivery(await delivery({ hook_id: target._id })), 'the delivery');
    expect(row).toMatchObject({ status: 'PENDING', attempts: 1, last_error: 'The endpoint answered HTTP 503' });
    expect(present(row.next_attempt_at, 'next attempt').getTime()).toBeGreaterThanOrEqual(before + backoffMs(1));
    expect((await OnboardingCallbackHookModel.findById(target._id).lean())?.last_failure_at).toBeInstanceOf(Date);
    expect(await OnboardingIntegrationLogModel.findOne({ kind: 'CALLBACK' }).lean()).toMatchObject({ status: 'RETRYING', retry_count: 0 });
  });

  it('dead-letters after the last attempt', async () => {
    const target = await hook();
    fetchMock.mockResolvedValueOnce(answer(500));
    const row = await runDelivery(await delivery({ hook_id: target._id, attempts: MAX_DELIVERY_ATTEMPTS - 1 }));
    expect(row).toMatchObject({ status: 'DEAD', attempts: MAX_DELIVERY_ATTEMPTS, next_attempt_at: null });
    expect(await OnboardingIntegrationLogModel.findOne({ kind: 'CALLBACK' }).lean()).toMatchObject({ status: 'FAILED', summary: 'Dead-lettered after the last retry' });
  });

  it('marks a failed test delivery FAILED at once instead of retrying', async () => {
    const target = await hook([], { enabled: false });
    fetchMock.mockRejectedValueOnce(new Error('connect ECONNREFUSED'));
    const row = await runDelivery(await delivery({ hook_id: target._id, test: true }));
    expect(row).toMatchObject({ status: 'FAILED', last_error: 'connect ECONNREFUSED' });
    // A switched-off hook still takes a test.
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('fails a delivery whose hook was deleted or switched off', async () => {
    expect((await runDelivery(await delivery({ hook_id: new Types.ObjectId() })))?.last_error).toBe('The callback hook was deleted');
    const off = await hook(['onboarding.meeting.booked'], { enabled: false });
    expect((await runDelivery(await delivery({ hook_id: off._id })))?.last_error).toBe('The callback hook is switched off');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('refuses to post to an address that is not public https', async () => {
    await expect(assertCallbackUrl('not a url')).rejects.toThrow('Enter a full https:// address');
    await expect(assertCallbackUrl('http://partner.example/h')).rejects.toThrow('Callback addresses must use https://');
    (isFetchable as jest.Mock).mockResolvedValueOnce(false);
    await expect(assertCallbackUrl('https://10.0.0.5/h')).rejects.toThrow('That address is not a public host this server may call');
    await expect(assertCallbackUrl('https://partner.example/h')).resolves.toBeInstanceOf(URL);
  });

  it('sends every due delivery in a sweep, leaving future ones alone', async () => {
    const target = await hook();
    const past = new Date(Date.now() - 60_000);
    await delivery({ hook_id: target._id, status: 'PENDING', next_attempt_at: past });
    await delivery({ hook_id: target._id, status: 'PENDING', next_attempt_at: past });
    await delivery({ hook_id: target._id, status: 'PENDING', next_attempt_at: new Date(Date.now() + 3_600_000) });
    expect(await sweepDeliveries()).toBe(2);
    expect(await OnboardingDeliveryModel.countDocuments({ status: 'SUCCESS' })).toBe(2);
    expect(await sweepDeliveries()).toBe(0);
  });

  it('lets a person retry only a failed or dead delivery', async () => {
    const target = await hook();
    await expect(retryDelivery('nope')).rejects.toThrow('Unknown delivery');
    const done = await delivery({ hook_id: target._id, status: 'SUCCESS' });
    await expect(retryDelivery(String(done._id))).rejects.toThrow('Only a failed or dead-lettered delivery can be retried');
    const dead = await delivery({ hook_id: target._id, status: 'DEAD', attempts: MAX_DELIVERY_ATTEMPTS });
    expect(await retryDelivery(String(dead._id))).toMatchObject({ status: 'SUCCESS', attempts: MAX_DELIVERY_ATTEMPTS + 1 });
  });

  it('runs the sweep on the scheduler leader, and logs a sweep that fails instead of crashing', async () => {
    const stop = startOnboardingDeliveryScheduler();
    expect(typeof stop).toBe('function');
    const job = (startClusterJob as jest.Mock).mock.calls.at(-1)?.[0] as { component: string; run: () => Promise<unknown> };
    expect(job.component).toBe('onboarding-deliveries');
    await expect(job.run()).resolves.toBeUndefined();
    const spy = jest.spyOn(OnboardingDeliveryModel, 'findOneAndUpdate').mockImplementationOnce(() => {
      throw new Error('mongo down');
    });
    await job.run();
    expect(logs.server.error).toHaveBeenCalledWith('onboarding-deliveries', 'sweep', expect.objectContaining({ error: expect.any(Error) }));
    spy.mockRestore();
  });
});
