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

import { communicationLogService } from '@modules/crm/communicationLog/communicationLog.service';
import { callEventService } from '../../events/callEvent.service';
import { vobizCallSettings, vobizCreds } from '../../vobiz/vobiz.config';
import { applyVobizStatus, storeRecordingFor } from '../../vobiz/vobiz.lifecycle';
import { buildVobizWebhookRouter } from '../../vobiz/vobiz.webhook';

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
