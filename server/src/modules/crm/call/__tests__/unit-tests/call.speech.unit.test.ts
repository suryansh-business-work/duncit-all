/** What the CRM does with a call's transcript, and how a Twilio recording is fetched for it. */
jest.mock('@modules/ai/speech/integration/speech.integrations', () => ({ registerSpeechIntegration: jest.fn() }));
jest.mock('@modules/ai/speech/media/speech.media', () => ({ registerMediaLoader: jest.fn(), fetchLimited: jest.fn() }));
jest.mock('@modules/ai/speech/job/speech.jobs', () => ({ enqueueTranscription: jest.fn() }));
jest.mock('@modules/crm/communicationLog/communicationLog.service', () => ({ communicationLogService: { saveTranscript: jest.fn() } }));
jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn() }));
jest.mock('@observability/log', () => ({ logs: { server: { error: jest.fn() } } }));
jest.mock('../../call.summary', () => ({ summarizeCall: jest.fn(), summarizeCallInBackground: jest.fn() }));

import { GraphQLError } from 'graphql';
import { registerSpeechIntegration, type CompletedTranscript, type SpeechIntegration, type SpeechJobView } from '@modules/ai/speech/integration/speech.integrations';
import { fetchLimited, registerMediaLoader } from '@modules/ai/speech/media/speech.media';
import { enqueueTranscription } from '@modules/ai/speech/job/speech.jobs';
import { communicationLogService } from '@modules/crm/communicationLog/communicationLog.service';
import { getRuntimeEnvValue } from '@config/runtimeEnv';
import { logs } from '@observability/log';
import type { MediaLoader } from '@modules/ai/speech/speech.types';
import '../../call.speech';
import { isTwilioRecording, requestCallTranscript } from '../../call.speech.request';
import { summarizeCall, summarizeCallInBackground } from '../../call.summary';

const registered = (registerSpeechIntegration as jest.Mock).mock.calls.map(([row]) => row as SpeechIntegration);
const [loaderKind, load] = (registerMediaLoader as jest.Mock).mock.calls[0] as [string, MediaLoader];
const save = communicationLogService.saveTranscript as jest.Mock;
const env = getRuntimeEnvValue as jest.Mock;
const fetched = fetchLimited as jest.Mock;
const enqueue = enqueueTranscription as jest.Mock;
const summarize = summarizeCall as jest.Mock;
const TWILIO = 'https://api.twilio.com/2010-04-01/Accounts/AC1/Recordings/RE1.mp3';
const job: SpeechJobView = { id: 'j1', integration: 'crm_device_call', source_id: 'log-1', requested_by: 'u1', media: { kind: 'UPLOAD', value: 'f1' }, file_name: 'a.m4a' };
const words: CompletedTranscript = { transcript_id: 't1', text: 'Namaste', language: 'hi', duration_ms: 900, provider: 'LOCAL_WHISPER', model: 'small' };

beforeEach(() => jest.resetAllMocks());

describe('both kinds of CRM call', () => {
  it('are registered apart, readable by the same CRM roles and nobody else', () => {
    expect(registered.map(({ key }) => key)).toEqual(['crm_device_call', 'crm_call_recording']);
    expect(registered[0].read_roles).toEqual(['CRM_MANAGER', 'CITY_ADMIN', 'ZONAL_ADMIN', 'SUPPORT_USER']);
    expect(registered[1].read_roles).toEqual(registered[0].read_roles);
  });

  it('put a finished transcript on the log and have the call summarised', async () => {
    await registered[0].onCompleted?.(job, words);
    expect(save).toHaveBeenCalledWith('log-1', { transcript: 'Namaste' });
    expect(summarizeCallInBackground).toHaveBeenCalledWith('log-1');
  });

  it('put the reason on the log when there will be no transcript', async () => {
    await registered[1].onFailed?.(job, 'The recording is empty.');
    expect(save).toHaveBeenCalledWith('log-1', { error: 'The recording is empty.' });
    expect(summarizeCallInBackground).not.toHaveBeenCalled();
  });

  it('replace the words a person corrected and summarise again, a failed summary only logged', async () => {
    summarize.mockRejectedValue(new Error('AI is off'));
    await registered[0].onCorrected?.(job, 'Corrected');
    await new Promise((resolve) => setImmediate(resolve));
    expect(save).toHaveBeenCalledWith('log-1', { transcript: 'Corrected' });
    expect(summarize).toHaveBeenCalledWith('log-1', { force: true });
    expect(logs.server.error).toHaveBeenCalledWith('crm', 'call-summary', expect.objectContaining({ log_id: 'log-1' }));
  });
});

describe('a Twilio recording', () => {
  it('is fetched with the account’s credentials', async () => {
    env.mockImplementation(async (key: string) => (key === 'TWILIO_ACCOUNT_SID' ? 'AC1' : 'tok'));
    fetched.mockResolvedValue({ bytes: 7, contentType: 'audio/x-wav' });
    expect(await load(TWILIO, '/tmp/x', 99)).toEqual({ fileName: 'call.mp3', mimeType: 'audio/x-wav', sizeBytes: 7 });
    expect(loaderKind).toBe('TWILIO');
    expect(fetched).toHaveBeenCalledWith(TWILIO, '/tmp/x', 99, { Authorization: `Basic ${Buffer.from('AC1:tok').toString('base64')}` });
  });

  it.each([
    ['neither is set', ''],
    ['only the account is set', 'AC1'],
  ])('is asked for without credentials when %s, and is an mp3 when its type is not said', async (_case, sid) => {
    env.mockImplementation(async (key: string) => (key === 'TWILIO_ACCOUNT_SID' ? sid : ''));
    fetched.mockResolvedValue({ bytes: 7, contentType: '' });
    expect(await load(TWILIO, '/tmp/x', 99)).toMatchObject({ mimeType: 'audio/mpeg' });
    expect(fetched).toHaveBeenCalledWith(TWILIO, '/tmp/x', 99, undefined);
  });

  it('is never fetched from an address that is not Twilio’s, so the credentials stay with Twilio', async () => {
    await expect(load('https://api.twilio.com.evil.test/x', '/tmp/x', 99)).rejects.toMatchObject({ code: 'MEDIA_UNAVAILABLE' });
    expect(fetched).not.toHaveBeenCalled();
  });

  it.each([
    [TWILIO, true],
    ['http://api.twilio.com/x', false],
    ['https://example.com/x', false],
    ['not an address', false],
  ])('%s: %s', (url, expected) => {
    expect(isTwilioRecording(url)).toBe(expected);
  });
});

describe('asking for a call’s transcript', () => {
  const ask = (over = {}) => requestCallTranscript({ log_id: 'log-1', recording_url: TWILIO, mode: null, requested_by: 'u1', ...over });

  it('queues a Twilio call, and a call from the app with what its upload said', async () => {
    enqueue.mockResolvedValue({});
    expect(await ask({ force: true })).toBe('');
    expect(enqueue).toHaveBeenLastCalledWith(
      expect.objectContaining({ integration: 'crm_call_recording', source_id: 'log-1', media: { kind: 'TWILIO', value: TWILIO }, file_name: undefined, mime_type: undefined, priority: 'HIGH', force: true })
    );
    await ask({ mode: 'DEVICE', recording_url: 'https://ik.imagekit.io/d/a.m4a', file_name: 'a.m4a', content_type: 'audio/mp4' });
    expect(enqueue).toHaveBeenLastCalledWith(
      expect.objectContaining({ integration: 'crm_device_call', media: { kind: 'MEDIA_URL', value: 'https://ik.imagekit.io/d/a.m4a' }, file_name: 'a.m4a', mime_type: 'audio/mp4' })
    );
  });

  it('answers with the reason it was refused, and lets a fault through', async () => {
    enqueue.mockRejectedValueOnce(new GraphQLError('Transcription is switched off.'));
    expect(await ask()).toBe('Transcription is switched off.');
    enqueue.mockRejectedValueOnce(new Error('database down'));
    await expect(ask()).rejects.toThrow('database down');
  });
});
