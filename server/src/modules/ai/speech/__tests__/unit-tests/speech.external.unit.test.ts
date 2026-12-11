/** The paid providers behind the common interface: what they are sent, and what becomes of their answers. */
jest.mock('@services/servam/servam.service', () => ({ MAX_TRANSCRIBE_BYTES: 25 * 1024 * 1024, servamService: { transcribe: jest.fn() } }));
jest.mock('@services/openai/openai.client', () => ({ resolveConfig: jest.fn(), readError: jest.fn(async () => 'bad audio') }));
jest.mock('@modules/ai/aiFeature/aiFeature.guard', () => ({ isAiFeatureEnabled: jest.fn() }));
jest.mock('@modules/ai/openaiUsage/openaiUsage.service', () => ({ openAiUsageService: { recordUsage: jest.fn().mockResolvedValue(undefined) } }));
jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn() }));

import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { getRuntimeEnvValue } from '@config/runtimeEnv';
import { isAiFeatureEnabled } from '@modules/ai/aiFeature/aiFeature.guard';
import { openAiUsageService } from '@modules/ai/openaiUsage/openaiUsage.service';
import { resolveConfig } from '@services/openai/openai.client';
import { servamService } from '@services/servam/servam.service';
import { openAiProvider, sarvamProvider } from '../../provider/external.providers';
import type { TranscribeRequest } from '../../speech.types';

const sarvam = servamService.transcribe as jest.Mock;
const config = resolveConfig as jest.Mock;
const enabled = isAiFeatureEnabled as jest.Mock;
const env = getRuntimeEnvValue as jest.Mock;
const usage = openAiUsageService.recordUsage as jest.Mock;

let filePath: string;
let fetchMock: jest.SpyInstance;
beforeAll(async () => {
  filePath = path.join(await fs.mkdtemp(path.join(os.tmpdir(), 'ext-')), 'a.wav');
  await fs.writeFile(filePath, 'sound');
});
beforeEach(() => {
  enabled.mockResolvedValue(true);
  config.mockResolvedValue({ apiKey: 'sk', base: 'https://openai.test/v1', model: 'whisper-1', provider: 'OpenAI' });
  usage.mockResolvedValue(undefined);
  fetchMock = jest.spyOn(globalThis, 'fetch');
});
afterEach(() => fetchMock.mockRestore());

const request = (over: Partial<TranscribeRequest> = {}): TranscribeRequest => ({ filePath, fileName: 'a.wav', mimeType: 'audio/wav', sizeBytes: 5, language: 'auto', task: 'TRANSCRIBE', lane: 'BATCH', model: '', wordTimestamps: true, diarize: false, denoise: false, prompt: '', clientJobId: 'c', ...over });

describe('Sarvam', () => {
  it.each([
    ['auto', null],
    ['mixed', null],
    ['hinglish', 'hi-IN'],
    ['ta', 'ta-IN'],
    ['en-GB', 'en-GB'],
  ])('is asked for %s as %p and its phrases become lines', async (language, sent) => {
    sarvam.mockResolvedValue({ ok: true, transcript: 'a b', cues: [{ start_ms: 0, end_ms: 900, text: 'a b' }], language_code: 'hi-IN' });
    const heard = await sarvamProvider.transcribe(request({ language, diarize: true }));
    expect(sarvam).toHaveBeenCalledWith({ bytes: Buffer.from('sound'), fileName: 'a.wav', contentType: 'audio/wav', language: sent, withTimestamps: true });
    expect(heard).toMatchObject({ timed: true, language: 'hi', duration_ms: 900, diarization: 'NOT_SUPPORTED', segments: [{ text: 'a b', speaker: null }] });
  });

  it('without times is marked untimed, and its refusals keep their reason', async () => {
    sarvam.mockResolvedValueOnce({ ok: true, transcript: 'a' });
    expect(await sarvamProvider.transcribe(request())).toMatchObject({ timed: false, segments: [{ text: 'a', end_ms: 0 }], language: '' });
    sarvam.mockResolvedValueOnce({ ok: false, message: 'Servam returned an empty transcript' });
    await expect(sarvamProvider.transcribe(request())).rejects.toMatchObject({ code: 'NOTHING_HEARD' });
    sarvam.mockResolvedValueOnce({ ok: false, message: 'HTTP 500' });
    await expect(sarvamProvider.transcribe(request())).rejects.toMatchObject({ code: 'PROVIDER_UNAVAILABLE' });
    await expect(sarvamProvider.transcribe(request({ sizeBytes: 26 * 1024 * 1024 }))).rejects.toMatchObject({ code: 'FILE_TOO_LARGE' });
    await expect(sarvamProvider.transcribe(request({ task: 'TRANSLATE' }))).rejects.toMatchObject({ code: 'PROVIDER_REJECTED' });
  });

  it('needs its key', async () => {
    env.mockResolvedValueOnce('');
    expect(await sarvamProvider.unavailableReason()).toBe('NO_KEY');
    env.mockResolvedValueOnce('sk');
    expect(await sarvamProvider.unavailableReason()).toBe('');
  });
});

describe('a recording described by nothing but its bytes', () => {
  it('is sent to Sarvam without a type, and an answer without words is an empty line', async () => {
    sarvam.mockResolvedValueOnce({ ok: true });
    expect(await sarvamProvider.transcribe(request({ mimeType: '' }))).toMatchObject({ text: '', duration_ms: 0, diarization: '' });
    expect(sarvam).toHaveBeenLastCalledWith(expect.objectContaining({ contentType: undefined }));
  });

  it('is sent to OpenAI as plain bytes with a plain name, and times it cannot read are the start', async () => {
    fetchMock.mockResolvedValue(Response.json({ text: 'hello', segments: [{ start: 'soon', end: -4, text: 'hello' }, { start: 1, end: 2 }] }));
    const heard = await openAiProvider.transcribe(request({ mimeType: '', fileName: '', diarize: true }));
    const sent = (fetchMock.mock.calls[0][1].body as FormData).get('file') as File;
    expect([sent.name, sent.type]).toEqual(['audio', 'application/octet-stream']);
    expect(heard).toMatchObject({ language: '', duration_ms: 0, diarization: 'NOT_SUPPORTED', segments: [{ start_ms: 0, end_ms: 0, text: 'hello' }] });
    expect(heard.segments).toHaveLength(1);
  });

  it('is still transcribed when the call could not be counted', async () => {
    usage.mockRejectedValueOnce(new Error('no database'));
    fetchMock.mockResolvedValue(Response.json({ text: 'hello' }));
    expect(await openAiProvider.transcribe(request())).toMatchObject({ text: 'hello', timed: false });
  });

  it('is said not to have reached OpenAI in plain words when the fault says nothing itself', async () => {
    fetchMock.mockRejectedValueOnce(null);
    await expect(openAiProvider.transcribe(request())).rejects.toMatchObject({ code: 'PROVIDER_UNAVAILABLE', message: 'OpenAI could not be reached (network error).' });
  });

  it('is transcribed only where OpenAI is the provider set up', async () => {
    expect(await openAiProvider.unavailableReason()).toBe('');
    config.mockResolvedValue({ apiKey: 'sk', provider: 'Other' });
    expect(await openAiProvider.unavailableReason()).toBe('NO_KEY');
  });
});

describe('OpenAI', () => {
  it('with whisper-1 gives times, and the call is counted', async () => {
    fetchMock.mockResolvedValue(Response.json({ text: ' Namaste ji ', language: 'hindi', duration: 2.5, segments: [{ start: 0, end: 1.2, text: ' Namaste ' }, { start: 1.2, end: 2.5, text: ' ' }] }));
    const heard = await openAiProvider.transcribe(request({ language: 'hinglish', prompt: 'Duncit' }));
    expect(heard).toMatchObject({ text: 'Namaste ji', timed: true, duration_ms: 2500, segments: [{ start_ms: 0, end_ms: 1200, text: 'Namaste' }] });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://openai.test/v1/audio/transcriptions');
    expect(Object.fromEntries([...(init.body as FormData)].filter(([key]) => key !== 'file'))).toEqual({ model: 'whisper-1', response_format: 'verbose_json', language: 'hi', prompt: 'Duncit' });
    expect(usage).toHaveBeenCalledWith(expect.objectContaining({ task: 'speech.transcribe', status: 'SUCCESS', model: 'whisper-1' }));
  });

  it('with a newer model has words but no times', async () => {
    config.mockResolvedValue({ apiKey: 'sk', base: 'https://openai.test/v1', model: 'gpt-transcribe', provider: 'OpenAI' });
    fetchMock.mockResolvedValue(Response.json({ text: 'hello' }));
    expect(await openAiProvider.transcribe(request({ language: 'en' }))).toMatchObject({ timed: false, segments: [{ text: 'hello' }] });
    expect((fetchMock.mock.calls[0][1].body as FormData).get('response_format')).toBe('json');
  });

  it('is not told a language for a mixed call: it works the language out itself', async () => {
    fetchMock.mockResolvedValue(Response.json({ text: 'hello', language: 'english', duration: 1, segments: [] }));
    await openAiProvider.transcribe(request({ language: 'mixed' }));
    expect((fetchMock.mock.calls[0][1].body as FormData).has('language')).toBe(false);
  });

  it.each([
    [429, 'PROVIDER_UNAVAILABLE'],
    [500, 'PROVIDER_UNAVAILABLE'],
    [400, 'PROVIDER_REJECTED'],
  ])('answering %i is %s', async (status, code) => {
    fetchMock.mockResolvedValue(new Response('x', { status }));
    await expect(openAiProvider.transcribe(request())).rejects.toMatchObject({ code, message: 'bad audio' });
    expect(usage).toHaveBeenCalledWith(expect.objectContaining({ status: 'FAILED', error_message: 'bad audio' }));
  });

  it('unreachable, silent, too large or not set up is said plainly', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('fetch failed'));
    await expect(openAiProvider.transcribe(request())).rejects.toMatchObject({ code: 'PROVIDER_UNAVAILABLE' });
    fetchMock.mockResolvedValueOnce(new Response('not json'));
    await expect(openAiProvider.transcribe(request())).rejects.toMatchObject({ code: 'NOTHING_HEARD' });
    await expect(openAiProvider.transcribe(request({ sizeBytes: 26 * 1024 * 1024 }))).rejects.toMatchObject({ code: 'FILE_TOO_LARGE' });
    config.mockResolvedValue({ apiKey: '', provider: 'OpenAI' });
    await expect(openAiProvider.transcribe(request())).rejects.toMatchObject({ code: 'PROVIDER_UNAVAILABLE' });
    expect(await openAiProvider.unavailableReason()).toBe('NO_KEY');
    enabled.mockResolvedValue(false);
    expect(await openAiProvider.unavailableReason()).toBe('DISABLED');
  });
});
