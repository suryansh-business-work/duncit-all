/**
 * The Vobiz webhook routes (signature checking itself is covered in
 * vobiz.signature.unit.test.ts and stubbed open here): what XML each answer
 * route returns, that status/recording callbacks reach the lifecycle, and that
 * a broken setup is spoken to the lead rather than answered with a 500.
 */
import express from 'express';
import request from 'supertest';

jest.mock('../../vobiz/vobiz.signature', () => ({
  requireVobizSignature: () => (_req: unknown, _res: unknown, next: () => void) => next(),
}));
jest.mock('@observability/log', () => ({ logs: { server: { warn: jest.fn(), error: jest.fn() } } }));
jest.mock('@modules/crm/communicationLog/communicationLog.service', () => ({
  communicationLogService: { getMetadata: jest.fn(), update: jest.fn() },
}));
jest.mock('../../webhookBase', () => ({ getWebhookBaseUrl: jest.fn(async () => 'https://server.test') }));
jest.mock('../../events/callEvent.service', () => ({ callEventService: { record: jest.fn() } }));
jest.mock('../../vobiz/vobiz.config', () => ({
  ...jest.requireActual('../../vobiz/vobiz.config'),
  vobizCreds: jest.fn(),
  vobizCallSettings: jest.fn(),
}));
jest.mock('../../vobiz/vobiz.lifecycle', () => ({ applyVobizStatus: jest.fn(), storeRecordingFor: jest.fn() }));
jest.mock('../../call.status', () => ({ markCallConnected: jest.fn(), setCallPhase: jest.fn() }));
jest.mock('../../vobiz/vobiz.inbound', () => ({
  ...jest.requireActual('../../vobiz/vobiz.inbound'),
  answerInbound: jest.fn(),
  hangupInbound: jest.fn(),
  nextInboundStep: jest.fn(),
}));

import { communicationLogService } from '@modules/crm/communicationLog/communicationLog.service';
import { callEventService } from '../../events/callEvent.service';
import { vobizCallSettings, vobizCreds } from '../../vobiz/vobiz.config';
import { applyVobizStatus, storeRecordingFor } from '../../vobiz/vobiz.lifecycle';
import { buildVobizWebhookRouter } from '../../vobiz/vobiz.webhook';
import { markCallConnected, setCallPhase } from '../../call.status';
import { answerInbound, hangupInbound, nextInboundStep } from '../../vobiz/vobiz.inbound';

const LOG = '65f0000000000000000000aa';
const app = express().use('/vobiz', buildVobizWebhookRouter());
const creds = { authId: 'MA_1', authToken: 't', apiBase: 'x', fromNumber: '+918071000000', baseUrl: 'https://server.test' };
const settings = { preferred: true, record: true, liveTranscription: true, language: 'auto', notice: 'This call is recorded.', currency: 'INR', agentNumber: '' };
const mocks = {
  creds: vobizCreds as jest.Mock,
  settings: vobizCallSettings as jest.Mock,
  meta: communicationLogService.getMetadata as jest.Mock,
  update: communicationLogService.update as jest.Mock,
  apply: applyVobizStatus as jest.Mock,
  store: storeRecordingFor as jest.Mock,
  event: callEventService.record as jest.Mock,
};

beforeEach(() => {
  jest.clearAllMocks();
  mocks.creds.mockResolvedValue(creds);
  mocks.settings.mockResolvedValue(settings);
  mocks.meta.mockResolvedValue({ agent_number: '+919800000001' });
  mocks.apply.mockResolvedValue({ status: 'IN_PROGRESS', terminal: false });
  mocks.update.mockResolvedValue({});
  mocks.store.mockResolvedValue(undefined);
});

describe('answer routes', () => {
  it('bridges a portal call to the agent with recording and live transcription', async () => {
    const res = await request(app).post(`/vobiz/answer/portal/${LOG}`).type('form').send({ CallUUID: 'u1', CallStatus: 'in-progress' });
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('application/xml');
    expect(res.text).toContain('<Speak>This call is recorded.</Speak>');
    expect(res.text).toContain(`callbackUrl="https://server.test/vobiz/recording/${LOG}"`);
    expect(res.text).toContain('wss://server.test/vobiz/stream?token=');
    expect(res.text).toContain('<Number>+919800000001</Number>');
    expect(mocks.apply).toHaveBeenCalledWith(LOG, expect.objectContaining({ CallUUID: 'u1' }), 'in-progress');
  });

  it('hands an AI call to a bidirectional stream', async () => {
    const res = await request(app).post(`/vobiz/answer/ai/${LOG}`).type('form').send({});
    expect(res.text).toContain('bidirectional="true"');
    expect(res.text).toContain('keepCallAlive="true"');
    expect(res.text).not.toContain('<Dial');
  });

  it('speaks a goodbye when the setup is broken, an id is bad, or something throws', async () => {
    mocks.meta.mockResolvedValueOnce({});
    expect((await request(app).post(`/vobiz/answer/portal/${LOG}`).type('form').send({})).text).toContain('could not be connected');
    expect((await request(app).post('/vobiz/answer/portal/not-an-id').type('form').send({})).text).toContain('could not be connected');
    mocks.creds.mockRejectedValueOnce(new Error('db down'));
    const res = await request(app).post(`/vobiz/answer/ai/${LOG}`).type('form').send({});
    expect(res.status).toBe(200);
    expect(res.text).toContain('<Hangup/>');
  });
});

describe('status and recording callbacks', () => {
  it('passes ring and hangup to the lifecycle with their fallback status', async () => {
    await request(app).post(`/vobiz/ring/${LOG}`).type('form').send({ CallStatus: 'ringing' }).expect(200);
    await request(app).post(`/vobiz/hangup/${LOG}`).type('form').send({ CallStatus: 'no-answer' }).expect(200);
    expect(mocks.apply).toHaveBeenNthCalledWith(1, LOG, { CallStatus: 'ringing' }, 'ringing');
    expect(mocks.apply).toHaveBeenNthCalledWith(2, LOG, { CallStatus: 'no-answer' }, 'completed');
  });

  it('answers a recording callback at once and stores the recording in the background', async () => {
    await request(app).post(`/vobiz/recording/${LOG}`).type('form').send({ RecordUrl: 'https://media.vobiz.ai/r.mp3' }).expect(200);
    expect(mocks.store).toHaveBeenCalledWith(LOG, { RecordUrl: 'https://media.vobiz.ai/r.mp3' });
  });

  it('ends quietly after a bridged call and tells the lead when the agent never joined', async () => {
    expect((await request(app).post(`/vobiz/dial/${LOG}`).type('form').send({ DialStatus: 'completed' })).text).not.toContain('<Speak>');
    const missed = await request(app).post(`/vobiz/dial/${LOG}`).type('form').send({ DialStatus: 'no-answer' });
    expect(missed.text).toContain('could not join the call');
    expect(mocks.update).toHaveBeenCalledWith(LOG, { error_message: 'The agent phone did not join the call (no-answer).' });
  });

  it('logs stream events, flagging dropped streams', async () => {
    await request(app).post(`/vobiz/stream-status/${LOG}`).type('form').send({ Event: 'DroppedStream', Error: 'socket closed' }).expect(200);
    expect(mocks.event).toHaveBeenCalledWith(expect.objectContaining({ kind: 'STREAM', level: 'WARN', message: 'DroppedStream: socket closed' }));
  });

  it('serves the Tech portal test call a fixed line and nothing else', async () => {
    const res = await request(app).post('/vobiz/test-answer').type('form').send({});
    expect(res.text).toContain('test call from the Duncit Tech portal');
    await request(app).post('/vobiz/test-answer/status').expect(200);
    expect(mocks.apply).not.toHaveBeenCalled();
  });

  it('answers an empty document to the record action', async () => {
    expect((await request(app).post(`/vobiz/record-action/${LOG}`).type('form').send({})).text).toContain('<Response></Response>');
  });
});

describe('agent-first portal calls', () => {
  const agentFirst = { bridge: 'AGENT_FIRST', a_leg: 'AGENT', lead_number: '+919876543210', agent_number: '+919800000001' };

  it('dials the lead once the agent picks up, with the notice for the lead and the clock on its answer', async () => {
    mocks.meta.mockResolvedValue(agentFirst);
    const res = await request(app).post(`/vobiz/answer/portal/${LOG}`).type('form').send({ CallUUID: 'u1', CallStatus: 'in-progress' });
    expect(mocks.apply).toHaveBeenCalledWith(LOG, { CallUUID: 'u1', CallStatus: 'ringing' }, 'ringing');
    expect(setCallPhase).toHaveBeenCalledWith(LOG, 'LEAD_RINGING', 'PORTAL');
    expect(res.text).toContain('<Number>+919876543210</Number>');
    expect(res.text).toContain(`callbackUrl="https://server.test/vobiz/dial-event/${LOG}"`);
    expect(res.text).toContain(`confirmSound="https://server.test/vobiz/notice/${LOG}"`);
    expect(res.text).toContain('<Record startOnDialAnswer="true"');
  });

  it('plays no notice and opens no stream when nothing is recorded or transcribed', async () => {
    mocks.meta.mockResolvedValue(agentFirst);
    mocks.settings.mockResolvedValue({ ...settings, record: false, liveTranscription: false });
    const res = await request(app).post(`/vobiz/answer/portal/${LOG}`).type('form').send({});
    expect(res.text).not.toMatch(/confirmSound|<Record|<Stream/);
  });

  it('says goodbye when the lead’s number or Vobiz is missing', async () => {
    mocks.meta.mockResolvedValue({ ...agentFirst, lead_number: 7 });
    expect((await request(app).post(`/vobiz/answer/portal/${LOG}`).type('form').send({})).text).toContain('could not be connected');
    mocks.meta.mockResolvedValue(agentFirst);
    mocks.creds.mockResolvedValue(null);
    expect((await request(app).post(`/vobiz/answer/portal/${LOG}`).type('form').send({})).text).toContain('could not be connected');
  });

  it('tells the agent when the number they called did not answer or was busy, and keeps why', async () => {
    mocks.meta.mockResolvedValue(agentFirst);
    const missed = await request(app).post(`/vobiz/dial/${LOG}`).type('form').send({ DialStatus: 'no-answer' });
    expect(missed.text).toContain('did not answer');
    expect(mocks.update).toHaveBeenCalledWith(LOG, { metadata: { dial_status: 'no-answer' } });
    expect((await request(app).post(`/vobiz/dial/${LOG}`).type('form').send({ DialStatus: 'busy' })).text).toContain('is busy');
    await request(app).post(`/vobiz/dial/${LOG}`).type('form').send({});
    expect(mocks.update).toHaveBeenLastCalledWith(LOG, { metadata: { dial_status: 'no-answer' } });
  });

  it('still answers when the dial result cannot be saved', async () => {
    mocks.meta.mockResolvedValue(agentFirst);
    mocks.update.mockRejectedValue(new Error('db down'));
    expect((await request(app).post(`/vobiz/dial/${LOG}`).type('form').send({ DialStatus: 'no-answer' })).text).toContain('did not answer');
    mocks.meta.mockResolvedValue({ bridge: 'INBOUND' });
    (nextInboundStep as jest.Mock).mockResolvedValueOnce(null);
    expect((await request(app).post(`/vobiz/dial/${LOG}`).type('form').send({ DialStatus: 'no-answer' })).text).toContain('nobody could take your call');
  });

  it('reads no metadata for a bridge result with a bad id', async () => {
    const res = await request(app).post('/vobiz/dial/not-an-id').type('form').send({ DialStatus: 'no-answer' });
    expect(mocks.meta).not.toHaveBeenCalled();
    expect(res.text).toContain('could not join');
  });

  it('just ends the call after a bridge that connected', async () => {
    mocks.meta.mockResolvedValue(agentFirst);
    const res = await request(app).post(`/vobiz/dial/${LOG}`).type('form').send({ DialStatus: 'completed' });
    expect(res.text).toContain('<Hangup/>');
    expect(res.text).not.toContain('<Speak>');
    expect(mocks.update).not.toHaveBeenCalled();
  });
});

describe('dial events and the notice', () => {
  it('starts the clock on DialAnswer and keeps the dialled leg’s id', async () => {
    await request(app).post(`/vobiz/dial-event/${LOG}`).type('form').send({ Event: 'DialAnswer', DialBLegUUID: 'b1' }).expect(200);
    expect(mocks.update).toHaveBeenCalledWith(LOG, { metadata: { b_leg_uuid: 'b1' } });
    expect(markCallConnected).toHaveBeenCalledWith(LOG, 'PORTAL');
    expect(mocks.event).toHaveBeenCalledWith(expect.objectContaining({ message: 'Both phones connected' }));
  });

  it('reads the DialAction word too, with no leg id', async () => {
    await request(app).post(`/vobiz/dial-event/${LOG}`).type('form').send({ DialAction: 'answer' }).expect(200);
    expect(mocks.update).not.toHaveBeenCalled();
    expect(markCallConnected).toHaveBeenCalled();
  });

  it('keeps the talk time and cause on DialHangup', async () => {
    await request(app).post(`/vobiz/dial-event/${LOG}`).type('form').send({ Event: 'DialHangup', DialBLegBillDuration: '42', DialBLegHangupCauseName: 'NORMAL_CLEARING' });
    expect(mocks.update).toHaveBeenCalledWith(LOG, { metadata: { talk_seconds: 42, b_leg_hangup_cause: 'NORMAL_CLEARING' } });
    await request(app).post(`/vobiz/dial-event/${LOG}`).type('form').send({ DialAction: 'hangup', DialBLegDuration: '7' });
    expect(mocks.update).toHaveBeenLastCalledWith(LOG, { metadata: { talk_seconds: 7 } });
    await request(app).post(`/vobiz/dial-event/${LOG}`).type('form').send({ Event: 'DialHangup' });
    expect(mocks.update).toHaveBeenLastCalledWith(LOG, { metadata: { talk_seconds: 0 } });
  });

  it('ignores other events and bad ids, and never fails the callback', async () => {
    await request(app).post(`/vobiz/dial-event/${LOG}`).type('form').send({ Event: 'DialDigitsMatch' }).expect(200);
    await request(app).post('/vobiz/dial-event/not-an-id').type('form').send({ Event: 'DialAnswer' }).expect(200);
    (markCallConnected as jest.Mock).mockRejectedValueOnce(new Error('db down'));
    await request(app).post(`/vobiz/dial-event/${LOG}`).type('form').send({ Event: 'DialAnswer' }).expect(200);
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it('reads out the configured notice', async () => {
    const res = await request(app).post(`/vobiz/notice/${LOG}`).type('form').send({});
    expect(res.text).toContain('<Speak>This call is recorded.</Speak>');
  });
});

describe('incoming calls', () => {
  it('answers each routed purpose through the inbound router', async () => {
    (answerInbound as jest.Mock).mockResolvedValue('<Response>ok</Response>');
    const res = await request(app).post('/vobiz/inbound/crm_calls/answer').type('form').send({ CallUUID: 'u1' });
    expect(res.text).toBe('<Response>ok</Response>');
    expect(answerInbound).toHaveBeenCalledWith('crm_calls', { CallUUID: 'u1' });
  });

  it('says goodbye for an unknown or custom purpose, and when answering throws', async () => {
    expect((await request(app).post('/vobiz/inbound/campaigns/answer').type('form').send({})).text).toContain('call you back');
    expect((await request(app).post('/vobiz/inbound/custom/answer').type('form').send({})).text).toContain('call you back');
    (answerInbound as jest.Mock).mockRejectedValue(new Error('boom'));
    expect((await request(app).post('/vobiz/inbound/crm_calls/answer').type('form').send({})).text).toContain('call you back');
  });

  it('closes the call on hangup, even when that fails, and the fallback always says goodbye', async () => {
    (hangupInbound as jest.Mock).mockResolvedValue(undefined).mockRejectedValueOnce(new Error('db down'));
    await request(app).post('/vobiz/inbound/crm_calls/hangup').type('form').send({ CallUUID: 'u1' }).expect(200);
    await request(app).post('/vobiz/inbound/crm_calls/hangup').type('form').send({ CallUUID: 'u1' }).expect(200);
    expect(hangupInbound).toHaveBeenCalledTimes(2);
    expect((await request(app).post('/vobiz/inbound/ai_calls/fallback').type('form').send({})).text).toContain('call you back');
  });

  it('rings the next agent when one misses, then tells the caller we will call back', async () => {
    mocks.meta.mockResolvedValue({ bridge: 'INBOUND' });
    (nextInboundStep as jest.Mock).mockResolvedValueOnce('<Response>next</Response>');
    expect((await request(app).post(`/vobiz/dial/${LOG}`).type('form').send({ DialStatus: 'no-answer' })).text).toBe('<Response>next</Response>');
    (nextInboundStep as jest.Mock).mockRejectedValueOnce(new Error('x'));
    const last = await request(app).post(`/vobiz/dial/${LOG}`).type('form').send({});
    expect(last.text).toContain('nobody could take your call');
    expect(mocks.update).toHaveBeenCalledWith(LOG, { metadata: { dial_status: 'no-answer' } });
    (nextInboundStep as jest.Mock).mockResolvedValueOnce(null);
    await request(app).post(`/vobiz/dial/${LOG}`).type('form').send({ DialStatus: 'busy' });
    expect(mocks.update).toHaveBeenLastCalledWith(LOG, { metadata: { dial_status: 'busy' } });
  });

  it('ends an incoming call whose agent took it', async () => {
    mocks.meta.mockResolvedValue({ bridge: 'INBOUND' });
    expect((await request(app).post(`/vobiz/dial/${LOG}`).type('form').send({ DialStatus: 'completed' })).text).toContain('<Hangup/>');
    expect(nextInboundStep).not.toHaveBeenCalled();
  });

  it('treats a log whose metadata cannot be read like a lead-first call', async () => {
    mocks.meta.mockRejectedValue(new Error('db down'));
    expect((await request(app).post(`/vobiz/dial/${LOG}`).type('form').send({ DialStatus: 'no-answer' })).text).toContain('could not join');
  });
});
