/** Following a recording through our own container: every way it ends, and what is said while it goes on. */
jest.mock('../../provider/whisper.client', () => ({
  ...jest.requireActual('../../provider/whisper.client'),
  callWhisper: jest.fn(),
  sendFile: jest.fn(),
}));
jest.mock('../../provider/whisper.config', () => ({ whisperConfig: jest.fn(), whisperMissing: jest.fn() }));
jest.mock('../../settings/speechSettings.service', () => ({ speechSettingsService: { get: jest.fn() } }));

import { localProvider } from '../../provider/local.provider';
import { callWhisper, sendFile, WhisperRefusal } from '../../provider/whisper.client';
import { whisperConfig, whisperMissing } from '../../provider/whisper.config';
import { speechSettingsService } from '../../settings/speechSettings.service';
import type { TranscribeRequest } from '../../speech.types';

const call = callWhisper as jest.Mock;
const send = sendFile as jest.Mock;
const JOB = '/v1/jobs/w1';
const RESULT = { text: 'Namaste', segments: [{ start_ms: 0, end_ms: 900, text: 'Namaste', confidence: 0.9, words: [] }], language: 'hi', language_probability: 0.9, duration_ms: 900, model: 'small', diarization: '' };
const request = (over: Partial<TranscribeRequest> = {}) =>
  ({ clientJobId: 'c1', filePath: '/tmp/a', sizeBytes: 10, fileName: 'a.m4a', mimeType: 'audio/mp4', model: 'small', language: 'auto', task: 'TRANSCRIBE', lane: 'BATCH', wordTimestamps: true, diarize: false, denoise: false, prompt: '', ...over }) satisfies TranscribeRequest;

/** What each look at the job finds, in order; the last one is found from then on. An Error is a look that failed. */
let looks: (object | Error)[];
const run = async (over: Partial<TranscribeRequest> = {}, hooks = {}) => {
  const outcome = localProvider.transcribe(request(over), hooks).then(
    (value) => ({ value, error: undefined }),
    (error: unknown) => ({ value: undefined, error })
  );
  await jest.runAllTimersAsync();
  return outcome;
};

beforeEach(() => {
  jest.resetAllMocks();
  jest.useFakeTimers();
  looks = [{ state: 'COMPLETED' }];
  (whisperConfig as jest.Mock).mockResolvedValue({ timeoutMs: 10_000 });
  (speechSettingsService.get as jest.Mock).mockResolvedValue({ engine: { denoise: false }, vocabulary: 'Duncit', candidate_languages: ['hi', 'en'] });
  send.mockResolvedValue({ id: 'w1' });
  call.mockImplementation(async (path: string) => {
    if (path === `${JOB}/result`) return RESULT;
    const look = looks.length > 1 ? looks.shift() : looks[0];
    if (look instanceof Error) throw look;
    return look;
  });
});
afterEach(() => jest.useRealTimers());

const options = () => send.mock.calls[0][3] as Record<string, unknown>;
const cancelled = () => call.mock.calls.some(([path, init]) => path === JOB && (init as { method?: string } | undefined)?.method === 'DELETE');

it('is available when the container is set up, and says what is missing when it is not', async () => {
  (whisperMissing as jest.Mock).mockReturnValueOnce('NO_KEY').mockReturnValueOnce(null);
  expect(await localProvider.unavailableReason()).toBe('NO_KEY');
  expect(await localProvider.unavailableReason()).toBeNull();
});

describe('what the container is asked for', () => {
  it('is the settings’ own words and noise choice where the request has none', async () => {
    await run();
    expect(options()).toMatchObject({ client_job_id: 'c1', task: 'transcribe', lane: 'batch', prompt: 'Duncit', denoise: false, candidate_languages: ['hi', 'en'] });
  });

  it('is the request’s, where it has them', async () => {
    await run({ task: 'TRANSLATE', lane: 'INTERACTIVE', prompt: 'Pod', denoise: true });
    expect(options()).toMatchObject({ task: 'translate', lane: 'interactive', prompt: 'Pod', denoise: true });
  });
});

describe('a job that finishes', () => {
  it('is read once, after each step was said', async () => {
    looks = [{ state: 'QUEUED', progress: 0 }, { state: 'PREPROCESSING', progress: 5 }, { state: 'TRANSCRIBING', progress: 50 }, { state: 'DIARIZING', progress: 90 }, { state: 'COMPLETED' }];
    const onProgress = jest.fn();
    const { value } = await run({}, { onProgress, isCancelled: async () => false });
    expect(onProgress.mock.calls).toEqual([['PREPROCESSING', 0], ['PREPROCESSING', 5], ['TRANSCRIBING', 50], ['DIARIZING', 90]]);
    expect(value).toMatchObject({ text: 'Namaste', timed: true, language: 'hi', segments: [{ speaker: null, text: 'Namaste' }] });
    expect(call.mock.calls.filter(([path]) => path === `${JOB}/result`)).toHaveLength(1);
  });

  it('forgives looks that failed while the container restarted', async () => {
    (whisperConfig as jest.Mock).mockResolvedValue({ timeoutMs: 60_000 });
    const blip = new Error('ECONNRESET');
    looks = [blip, blip, blip, blip, { state: 'TRANSCRIBING', progress: 10 }, blip, { state: 'COMPLETED' }];
    expect((await run()).value).toMatchObject({ text: 'Namaste' });
  });
});

it('needs nobody listening to finish', async () => {
  expect(await localProvider.transcribe(request())).toMatchObject({ text: 'Namaste', duration_ms: 900 });
});

describe('a job that does not', () => {
  it('fails with the container’s reason', async () => {
    looks = [{ state: 'FAILED', error_code: 'UNSUPPORTED_MEDIA', error_message: 'No sound in it.' }];
    expect((await run()).error).toMatchObject({ code: 'UNSUPPORTED_MEDIA', message: 'No sound in it.' });
  });

  it('fails in words when the container gave none', async () => {
    looks = [{ state: 'FAILED', error_code: 'NEW_CODE', error_message: '' }];
    expect((await run()).error).toMatchObject({ code: 'INTERNAL', message: 'The transcription failed.' });
  });

  it('can be tried again when the container stopped, or lost it', async () => {
    looks = [{ state: 'CANCELLED' }];
    expect((await run()).error).toMatchObject({ code: 'PROVIDER_UNAVAILABLE', message: 'The speech service stopped before finishing.' });
    looks = [new WhisperRefusal('JOB_NOT_FOUND', 'That job is not known here.')];
    expect((await run()).error).toMatchObject({ code: 'PROVIDER_UNAVAILABLE', whisperCode: 'JOB_NOT_FOUND' });
  });

  it('is given up on after five failed looks in a row', async () => {
    looks = [new Error('ECONNREFUSED')];
    expect((await run()).error).toMatchObject({ message: 'ECONNREFUSED' });
    expect(call.mock.calls.filter(([path]) => path === JOB)).toHaveLength(5);
  });

  it('is cancelled in the container when the person cancelled it, even if that call fails', async () => {
    call.mockRejectedValue(new Error('gone'));
    expect((await run({}, { isCancelled: async () => true })).error).toMatchObject({ name: 'SpeechCancelled' });
    expect(cancelled()).toBe(true);
  });

  it('is cancelled in the container when it took longer than allowed', async () => {
    looks = [{ state: 'TRANSCRIBING', progress: 1 }];
    expect((await run()).error).toMatchObject({ code: 'TIMED_OUT' });
    expect(cancelled()).toBe(true);
  });
});

describe('the time allowed', () => {
  it('does not run while the job waits its turn', async () => {
    looks = [...Array.from({ length: 30 }, () => ({ state: 'QUEUED', progress: 0 })), { state: 'COMPLETED' }];
    expect((await run()).error).toBeUndefined();
  });

  it('is a minute per megabyte for a long recording', async () => {
    looks = [...Array.from({ length: 20 }, () => ({ state: 'TRANSCRIBING', progress: 1 })), { state: 'COMPLETED' }];
    expect((await run({ sizeBytes: 1024 * 1024 })).error).toBeUndefined();
  });
});
