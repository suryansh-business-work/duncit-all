/**
 * The supporting pieces of Vobiz calling: reading the VOBIZ entry, the Tech
 * portal's connection test and test call (against the entry's OWN values),
 * copying a recording into the private store, and the call-event timeline.
 */
jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn() }));
jest.mock('../../webhookBase', () => ({ getWebhookBaseUrl: jest.fn(async () => 'https://server.test') }));
jest.mock('../../vobiz/vobiz.api', () => ({ placeVobizCall: jest.fn(), vobizBalance: jest.fn(), vobizPricing: jest.fn() }));
jest.mock('@modules/ai/speech/media/speech.media', () => ({ fetchLimited: jest.fn() }));
jest.mock('@modules/platform/upload/vpsMediaStore', () => ({
  saveToVps: jest.fn(),
  vpsPrivatePath: jest.fn((name: string) => `/private/${name}`),
  vpsPrivateUrl: jest.fn(async (name: string) => `https://server.test/upload/private/${name}`),
  VPS_PRIVATE_FILE_ID_PREFIX: 'vps-private:',
}));
jest.mock('node:fs/promises', () => ({
  __esModule: true,
  default: { open: jest.fn(), rename: jest.fn(async () => undefined) },
}));
jest.mock('../../events/callEvent.model', () => ({
  CallEventModel: { create: jest.fn(), find: jest.fn() },
}));
jest.mock('@utils/table-query', () => ({ runTableQuery: jest.fn() }));
jest.mock('@observability/log', () => ({ logs: { server: { warn: jest.fn(), error: jest.fn() } } }));

import fsp from 'node:fs/promises';
import { getRuntimeEnvValue } from '@config/runtimeEnv';
import { fetchLimited } from '@modules/ai/speech/media/speech.media';
import { saveToVps } from '@modules/platform/upload/vpsMediaStore';
import { runTableQuery } from '@utils/table-query';
import { logs } from '@observability/log';
import { placeVobizCall, vobizBalance, vobizPricing } from '../../vobiz/vobiz.api';
import { missingVobizFields, streamUrl, vobizAuth, vobizCallSettings, vobizCreds } from '../../vobiz/vobiz.config';
import { vobizConnection, vobizTestCall } from '../../vobiz/vobiz.probe';
import { storeVobizRecording } from '../../vobiz/vobiz.recording';
import { CallEventModel } from '../../events/callEvent.model';
import { callEventService } from '../../events/callEvent.service';

const mockEnv = getRuntimeEnvValue as jest.Mock;
let env: Record<string, string> = {};
const reader = (values: Record<string, string>) => (key: string) => values[key] ?? '';
const flushAsync = () => new Promise((resolve) => setImmediate(resolve));

beforeEach(() => {
  jest.clearAllMocks();
  env = {};
  mockEnv.mockImplementation(async (key: string) => env[key] ?? '');
});

describe('vobiz.config', () => {
  it('needs both API credentials, trims them and defaults the API base', async () => {
    expect(await vobizAuth()).toBeNull();
    env = { VOBIZ_AUTH_ID: ' MA_1 ', VOBIZ_AUTH_TOKEN: ' tok ' };
    expect(await vobizAuth()).toEqual({ authId: 'MA_1', authToken: 'tok', apiBase: 'https://api.vobiz.ai' });
    expect(await vobizCreds()).toBeNull();
    env.VOBIZ_PHONE_NUMBER = '+918071000000';
    expect(await vobizCreds()).toMatchObject({ fromNumber: '+918071000000', baseUrl: 'https://server.test' });
  });

  it('names the missing required fields', async () => {
    env = { VOBIZ_AUTH_TOKEN: 'x' };
    expect(await missingVobizFields()).toEqual(['auth_id', 'phone_number']);
  });

  it('reads switches as on unless explicitly "false", with working defaults', async () => {
    expect(await vobizCallSettings()).toMatchObject({ preferred: true, record: true, liveTranscription: true, language: 'auto', currency: 'INR', agentNumber: '' });
    env = { VOBIZ_PREFERRED: 'FALSE', VOBIZ_RECORD_CALLS: 'false', VOBIZ_CURRENCY: 'usd', VOBIZ_RECORDING_NOTICE: 'Recorded.' };
    expect(await vobizCallSettings()).toMatchObject({ preferred: false, record: false, currency: 'USD', notice: 'Recorded.' });
  });

  it('builds the stream address on the WebSocket scheme', () => {
    expect(streamUrl('https://server.test')).toBe('wss://server.test/vobiz/stream');
  });
});

describe('vobiz.probe', () => {
  const entry = { auth_id: 'MA_9', auth_token: 't9', phone_number: '+918000000000', currency: 'inr' };

  it('reads the balance and price tier of the entry under test, spending nothing', async () => {
    (vobizBalance as jest.Mock).mockResolvedValue({ ok: true, balance: { available: 480.5, currency: 'INR' } });
    (vobizPricing as jest.Mock).mockResolvedValue({ ratePerMinute: 0.45, currency: 'INR' });
    const res = await vobizConnection(reader(entry));
    expect(vobizBalance).toHaveBeenCalledWith({ authId: 'MA_9', authToken: 't9', apiBase: 'https://api.vobiz.ai' }, 'INR');
    expect(res).toEqual({ ok: true, message: 'Vobiz accepted the credentials', details: ['Available balance: 480.5 INR.', 'Rate: 0.45 INR per minute.'] });
    expect(placeVobizCall).not.toHaveBeenCalled();
  });

  it('says when credentials are missing or rejected, and when there is no caller ID', async () => {
    expect(await vobizConnection(reader({}))).toMatchObject({ ok: false, message: 'Auth ID and Auth Token are required' });
    (vobizBalance as jest.Mock).mockResolvedValueOnce({ ok: false, status: 401, message: 'x' });
    expect(await vobizConnection(reader(entry))).toMatchObject({ ok: false, message: 'Vobiz rejected the credentials (HTTP 401)' });
    (vobizBalance as jest.Mock).mockResolvedValueOnce({ ok: false, status: 500, message: 'Vobiz balance could not be read (HTTP 500)' });
    expect((await vobizConnection(reader(entry))).message).toBe('Vobiz balance could not be read (HTTP 500)');
    (vobizBalance as jest.Mock).mockResolvedValueOnce({ ok: true, balance: { available: 1, currency: 'INR' } });
    (vobizPricing as jest.Mock).mockRejectedValueOnce(new Error('down'));
    const res = await vobizConnection(reader({ auth_id: 'a', auth_token: 'b' }));
    expect(res.details).toEqual(['Available balance: 1 INR.', 'No phone number yet: calls need a caller ID this account owns.']);
  });

  it('places a real test call to the fixed test line', async () => {
    (placeVobizCall as jest.Mock).mockResolvedValue({ ok: true, callUuid: 'u1' });
    expect(await vobizTestCall(reader(entry), ' +919800000000 ')).toEqual({ ok: true, message: 'Call placed to +919800000000', data: 'u1' });
    expect((placeVobizCall as jest.Mock).mock.calls[0][1]).toMatchObject({ answerUrl: 'https://server.test/vobiz/test-answer', timeLimit: 60 });
    (placeVobizCall as jest.Mock).mockResolvedValue({ ok: false, message: 'Vobiz refused the call: From number not owned', status: 400 });
    expect(await vobizTestCall(reader(entry), '+919800000000')).toEqual({ ok: false, message: 'Vobiz refused the call: From number not owned' });
    expect(await vobizTestCall(reader(entry), ' ')).toEqual({ ok: false, message: 'Recipient number is required' });
    expect(await vobizTestCall(reader({}), '+91')).toEqual({ ok: false, message: 'Auth ID, Auth Token and phone number are required' });
  });
});

describe('storeVobizRecording', () => {
  const auth = { authId: 'MA_1', authToken: 't', apiBase: 'https://api.vobiz.ai' };
  const head = (bytes: number[]) => {
    (fsp.open as jest.Mock).mockResolvedValue({
      read: jest.fn(async (buffer: Buffer) => {
        Buffer.from(bytes).copy(buffer);
        return { bytesRead: 4 };
      }),
      close: jest.fn(async () => undefined),
    });
  };
  beforeEach(() => {
    (saveToVps as jest.Mock).mockImplementation(async ({ write }: { write: (dest: string) => Promise<void> }) => {
      await write('/private/abc-crm-call-L1.audio');
      return { name: 'abc-crm-call-L1.audio', fileId: 'vps-private:abc-crm-call-L1.audio', url: 'u' };
    });
    (fetchLimited as jest.Mock).mockResolvedValue({ bytes: 4096, contentType: 'audio/mpeg' });
  });

  it('downloads with the account headers into the private store and keeps the real container', async () => {
    head([0x52, 0x49, 0x46, 0x46]);
    const stored = await storeVobizRecording(auth, 'https://media.vobiz.ai/rec.mp3', 'L1');
    expect(fetchLimited).toHaveBeenCalledWith('https://media.vobiz.ai/rec.mp3', '/private/abc-crm-call-L1.audio', expect.any(Number), { 'X-Auth-ID': 'MA_1', 'X-Auth-Token': 't' });
    expect((saveToVps as jest.Mock).mock.calls[0][0]).toMatchObject({ visibility: 'PRIVATE' });
    expect(fsp.rename).toHaveBeenCalledWith('/private/abc-crm-call-L1.audio', '/private/abc-crm-call-L1.wav');
    expect(stored).toEqual({ fileId: 'vps-private:abc-crm-call-L1.wav', url: 'https://server.test/upload/private/abc-crm-call-L1.wav', bytes: 4096 });
  });

  it('names an MP3 as .mp3', async () => {
    head([0xff, 0xe3, 0, 0]);
    expect((await storeVobizRecording(auth, 'https://media.vobiz.ai/rec.mp3', 'L1')).fileId).toBe('vps-private:abc-crm-call-L1.mp3');
  });

  it('never sends the account credentials to another host', async () => {
    await expect(storeVobizRecording(auth, 'https://evil.test/rec.mp3', 'L1')).rejects.toThrow('not on a Vobiz host');
    expect(fetchLimited).not.toHaveBeenCalled();
  });
});

describe('callEventService', () => {
  const LOG = '65f0000000000000000000aa';

  it('stores an event with a capped message and never throws on a failed write', async () => {
    (CallEventModel.create as jest.Mock).mockRejectedValueOnce(new Error('db down'));
    callEventService.record({ log_id: LOG, provider: 'VOBIZ', kind: 'ERROR', level: 'ERROR', message: 'x'.repeat(900) });
    await flushAsync();
    const saved = (CallEventModel.create as jest.Mock).mock.calls[0][0];
    expect(saved.message).toHaveLength(500);
    expect(saved).toMatchObject({ mode: '', level: 'ERROR', latency: {}, data: {} });
    expect(logs.server.warn).toHaveBeenCalledWith('crm', 'call-event', expect.objectContaining({ log_id: LOG, kind: 'ERROR' }));
  });

  it('ignores an event for an invalid call id', () => {
    callEventService.record({ log_id: 'nope', provider: 'TWILIO', kind: 'STATUS', message: 'x' });
    expect(CallEventModel.create).not.toHaveBeenCalled();
  });

  it('returns a call’s timeline oldest first, with data as JSON', async () => {
    const at = new Date('2026-12-02T10:00:00Z');
    const lean = jest.fn(async () => [
      { _id: 'e1', log_id: LOG, provider: 'VOBIZ', kind: 'AI_TURN', message: 'Turn 1', latency: { stt_ms: 300, total_ms: 900 }, data: {}, created_at: at },
      { _id: 'e2', log_id: LOG, provider: 'VOBIZ', kind: 'COST', level: 'INFO', message: 'Call cost', data: { billed_seconds: 61 }, created_at: null },
    ]);
    const limit = jest.fn(() => ({ lean }));
    const sort = jest.fn(() => ({ limit }));
    (CallEventModel.find as jest.Mock).mockReturnValue({ sort });
    const rows = await callEventService.forLog(LOG);
    expect(CallEventModel.find).toHaveBeenCalledWith({ log_id: LOG });
    expect(sort).toHaveBeenCalledWith({ created_at: 1 });
    expect(rows[0]).toEqual(expect.objectContaining({ id: 'e1', level: 'INFO', mode: '', stt_ms: 300, llm_first_token_ms: null, total_ms: 900, data: '', created_at: at.toISOString() }));
    expect(rows[1]).toEqual(expect.objectContaining({ data: '{"billed_seconds":61}', created_at: null }));
    expect(await callEventService.forLog('bad')).toEqual([]);
  });

  it('pages every event for the portal table', async () => {
    (runTableQuery as jest.Mock).mockResolvedValue({ docs: [{ _id: 'e1', log_id: LOG, provider: 'TWILIO', kind: 'STATUS', message: 'Call ringing' }], total: 1, page: 1, page_size: 25 });
    const page = await callEventService.table({ page: 1 });
    expect(page).toMatchObject({ total: 1, rows: [expect.objectContaining({ id: 'e1', kind: 'STATUS' })] });
  });
});
