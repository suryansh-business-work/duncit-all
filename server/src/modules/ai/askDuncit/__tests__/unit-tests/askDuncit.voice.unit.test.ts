/**
 * Ask Duncit's voice: each direction asks for the model of its own kind, so an
 * unset model follows the Tech portal default and never a chat model.
 */
jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn() }));
jest.mock('@modules/ai/aiFeature/aiFeature.guard', () => ({ isAiFeatureEnabled: jest.fn() }));
jest.mock('@modules/ai/openaiUsage/openaiUsage.service', () => ({ openAiUsageService: { recordUsage: jest.fn() } }));
jest.mock('@modules/ai/speech/speech.interactive', () => ({ transcribeVoice: jest.fn() }));
jest.mock('@modules/ai/openaiModels/openaiModels.resolve', () => ({ resolveOpenAiModel: jest.fn() }));

import { getRuntimeEnvValue } from '@config/runtimeEnv';
import { isAiFeatureEnabled } from '@modules/ai/aiFeature/aiFeature.guard';
import { resolveOpenAiModel } from '@modules/ai/openaiModels/openaiModels.resolve';
import { transcribeVoice } from '@modules/ai/speech/speech.interactive';
import { openAiUsageService } from '@modules/ai/openaiUsage/openaiUsage.service';
import { HARD_LIMITS } from '../../askDuncit.constants';
import { speak, transcribe } from '../../voice/askDuncit.voice';

const ownEngine = transcribeVoice as unknown as jest.Mock;
const env = getRuntimeEnvValue as unknown as jest.Mock;
const featureOn = isAiFeatureEnabled as unknown as jest.Mock;
const resolve = resolveOpenAiModel as unknown as jest.Mock;
const recordUsage = openAiUsageService.recordUsage as unknown as jest.Mock;
const realFetch = globalThis.fetch;
const fetchMock = jest.fn();
const sound = Buffer.from('sound');
const recorded = () => recordUsage.mock.calls[0][0] as Record<string, unknown>;

beforeEach(() => {
  ownEngine.mockReset().mockResolvedValue({ handled: false });
  env.mockImplementation(async (key: string) => (key === 'OPENAI_API_KEY' ? 'sk-test' : ''));
  featureOn.mockResolvedValue(true);
  resolve.mockReset().mockImplementation(async (req: { kind: string }) => ({ model: req.kind === 'SPEECH' ? 'tts-default' : 'transcribe-default', effort: '', reasoning: false, maxOutputTokens: null }));
  recordUsage.mockReset().mockResolvedValue(undefined);
  fetchMock.mockReset();
  globalThis.fetch = fetchMock as unknown as typeof fetch;
});
afterAll(() => {
  globalThis.fetch = realFetch;
});

describe('transcribe', () => {
  it('asks our own engine first, and OpenAI hears nothing of what it answers', async () => {
    ownEngine.mockResolvedValueOnce({ handled: true, ok: true, text: 'Namaste' });
    await expect(transcribe(sound, 'audio/webm', { model: '', userId: 'u', language: 'hi' })).resolves.toEqual({ ok: true, value: 'Namaste' });
    expect(ownEngine).toHaveBeenCalledWith({ integration: 'ask_duncit_voice', audio: sound, mimeType: 'audio/webm', language: 'hi', userId: 'u' });
    ownEngine.mockResolvedValueOnce({ handled: true, ok: false, code: 'NOTHING_HEARD', message: 'silence' });
    await expect(transcribe(sound, 'audio/webm', { model: '', userId: 'u', task: 'intel.transcribe' })).resolves.toEqual({ ok: false, code: 'EMPTY', message: 'silence' });
    expect(ownEngine).toHaveBeenLastCalledWith(expect.objectContaining({ integration: 'intel_voice' }));
    ownEngine.mockResolvedValueOnce({ handled: true, ok: true, text: 'hello' });
    await expect(transcribe(sound, 'audio/webm', { model: '', userId: 'u', task: 'chat.transcribe' })).resolves.toEqual({ ok: true, value: 'hello' });
    expect(ownEngine).toHaveBeenLastCalledWith(expect.objectContaining({ integration: 'chat_voice' }));
    ownEngine.mockResolvedValueOnce({ handled: true, ok: false, code: 'TIMED_OUT', message: 'slow' });
    await expect(transcribe(sound, 'audio/webm', { model: '', userId: 'u' })).resolves.toMatchObject({ code: 'UPSTREAM' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('keeps the switch of the AI Features page over our own engine too', async () => {
    featureOn.mockResolvedValue(false);
    await expect(transcribe(sound, 'audio/webm', { model: '', userId: 'u' })).resolves.toMatchObject({ code: 'DISABLED' });
    expect(ownEngine).not.toHaveBeenCalled();
  });

  it('hears on the default speech-to-text model when none is set', async () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ text: ' Namaste ' }) });
    await expect(transcribe(sound, 'audio/mp4', { model: '', userId: 'u', language: 'hi' })).resolves.toEqual({ ok: true, value: 'Namaste' });
    expect(resolve).toHaveBeenCalledWith(expect.objectContaining({ kind: 'TRANSCRIPTION', pinned: '' }));
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.openai.com/v1/audio/transcriptions');
    expect([(init.body as FormData).get('model'), (init.body as FormData).get('language')]).toEqual(['transcribe-default', 'hi']);
    expect(recorded()).toMatchObject({ task: 'ask_duncit.transcribe', model: 'transcribe-default', status: 'SUCCESS' });
  });

  it('counts under the task of the console that asked', async () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => Promise.reject(new Error('not json')) });
    await expect(transcribe(sound, 'audio/webm', { model: 'whisper-1', userId: 'u', task: 'intel.transcribe' })).resolves.toMatchObject({ ok: false, code: 'EMPTY' });
    expect(resolve).toHaveBeenCalledWith(expect.objectContaining({ pinned: 'whisper-1' }));
    expect(recorded()).toMatchObject({ task: 'intel.transcribe', status: 'FAILED' });
  });

  it('spends nothing on no sound, too much of it, a switched-off feature or a missing key', async () => {
    await expect(transcribe(Buffer.alloc(0), 'audio/webm', { model: '', userId: 'u' })).resolves.toMatchObject({ code: 'EMPTY' });
    await expect(transcribe(Buffer.alloc(HARD_LIMITS.maxAudioBytes + 1), 'audio/webm', { model: '', userId: 'u' })).resolves.toMatchObject({ code: 'TOO_LARGE' });
    featureOn.mockResolvedValueOnce(false);
    await expect(transcribe(sound, 'audio/webm', { model: '', userId: 'u' })).resolves.toMatchObject({ code: 'DISABLED' });
    expect(recorded()).toMatchObject({ status: 'SKIPPED' });
    env.mockResolvedValue('');
    await expect(transcribe(sound, 'audio/webm', { model: '', userId: 'u' })).resolves.toMatchObject({ code: 'NOT_CONFIGURED' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('never sends sound to another provider', async () => {
    env.mockResolvedValue('some-key');
    await expect(transcribe(sound, 'audio/webm', { model: 'gemini-2.5-pro', userId: 'u' })).resolves.toMatchObject({ code: 'NOT_CONFIGURED' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('passes on what OpenAI refused, and survives a usage row that cannot be written', async () => {
    recordUsage.mockRejectedValue(new Error('db down'));
    fetchMock.mockResolvedValue({ ok: false, text: async () => JSON.stringify({ error: { message: 'bad audio' } }) });
    await expect(transcribe(sound, 'audio/x-wav', { model: '', userId: 'u' })).resolves.toEqual({ ok: false, code: 'UPSTREAM', message: 'bad audio' });
  });
});

describe('speak', () => {
  it('reads aloud on the default text-to-speech model, without Markdown marks', async () => {
    fetchMock.mockResolvedValue({ ok: true, arrayBuffer: async () => new TextEncoder().encode('mp3').buffer });
    const out = await speak('**Two** pods', { model: '', voice: 'alloy', userId: 'u' });
    expect(out).toMatchObject({ ok: true });
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ model: 'tts-default', voice: 'alloy', input: 'Two pods', response_format: 'mp3' });
    expect(resolve).toHaveBeenCalledWith(expect.objectContaining({ kind: 'SPEECH' }));
    expect(recorded()).toMatchObject({ task: 'ask_duncit.speak', model: 'tts-default', status: 'SUCCESS' });
  });

  it('says why it cannot', async () => {
    await expect(speak(' ** ', { model: '', voice: 'alloy', userId: 'u' })).resolves.toMatchObject({ code: 'EMPTY' });
    featureOn.mockResolvedValueOnce(false);
    await expect(speak('Hi', { model: '', voice: 'alloy', userId: 'u' })).resolves.toMatchObject({ code: 'DISABLED' });
    fetchMock.mockResolvedValue({ ok: false, text: async () => 'down' });
    await expect(speak('Hi', { model: '', voice: 'alloy', userId: 'u' })).resolves.toEqual({ ok: false, code: 'UPSTREAM', message: 'down' });
  });
});
