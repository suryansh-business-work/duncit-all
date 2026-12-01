/**
 * The AI usage limit in the one OpenAI funnel: a person over their limit never
 * reaches OpenAI on any of its doors — chat, stream, embeddings, voice — and
 * every refusal leaves a SKIPPED usage row that says why, and costs nothing.
 */
jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn() }));
jest.mock('@modules/ai/aiFeature/aiFeature.guard', () => ({ isAiFeatureEnabled: jest.fn() }));
jest.mock('@modules/ai/aiLimits/aiLimits.guard', () => ({ aiLimitRefusal: jest.fn() }));
jest.mock('@modules/ai/openaiUsage/openaiUsage.service', () => ({ openAiUsageService: { recordUsage: jest.fn() } }));
// Voice asks Duncit's own speech engine first; here it leaves the work to OpenAI, whose door this suite is about.
jest.mock('@modules/ai/speech/speech.interactive', () => ({ transcribeVoice: jest.fn(async () => ({ handled: false })) }));
jest.mock('@modules/ai/openaiModels/openaiModels.resolve', () => ({ resolveOpenAiModel: jest.fn() }));

import { getRuntimeEnvValue } from '@config/runtimeEnv';
import { isAiFeatureEnabled } from '@modules/ai/aiFeature/aiFeature.guard';
import { aiLimitRefusal } from '@modules/ai/aiLimits/aiLimits.guard';
import { resolveOpenAiModel } from '@modules/ai/openaiModels/openaiModels.resolve';
import { openAiUsageService } from '@modules/ai/openaiUsage/openaiUsage.service';
import { speak, transcribe } from '@modules/ai/askDuncit/voice/askDuncit.voice';
import { transcribeVoice } from '@modules/ai/speech/speech.interactive';
import { isRefusal, openaiChat } from '../../openai.client';
import { openaiEmbed } from '../../openai.embeddings';
import { openAiGraphQLError } from '../../openai.errors';
import { openaiChatStream } from '../../openai.stream';

const limit = aiLimitRefusal as unknown as jest.Mock;
const featureOn = isAiFeatureEnabled as unknown as jest.Mock;
const recordUsage = openAiUsageService.recordUsage as unknown as jest.Mock;
const realFetch = globalThis.fetch;
const fetchMock = jest.fn();
const message = 'Your AI usage limit of $5 is used up.';
const messages = [{ role: 'user' as const, content: 'Hello' }];

beforeEach(() => {
  (getRuntimeEnvValue as unknown as jest.Mock).mockImplementation(async (key: string) => (key === 'OPENAI_API_KEY' ? 'sk-test' : ''));
  (resolveOpenAiModel as unknown as jest.Mock).mockResolvedValue({ model: 'gpt-4o', effort: '', reasoning: false, maxOutputTokens: null });
  featureOn.mockResolvedValue(true);
  limit.mockReset().mockResolvedValue({ message });
  recordUsage.mockReset().mockResolvedValue(undefined);
  fetchMock.mockReset();
  globalThis.fetch = fetchMock as unknown as typeof fetch;
});
afterAll(() => {
  globalThis.fetch = realFetch;
});

const expectRefused = (result: unknown) => {
  expect(result).toMatchObject({ ok: false, code: 'LIMIT_REACHED', message });
  expect(fetchMock).not.toHaveBeenCalled();
  expect(recordUsage.mock.calls[0][0]).toMatchObject({ status: 'SKIPPED', error_message: message, total_tokens: 0 });
};

it('refuses a chat', async () => {
  expectRefused(await openaiChat({ task: 'ask_duncit.chat', messages, user_id: 'u1' }));
  expect(limit).toHaveBeenCalledWith(expect.objectContaining({ task: 'ask_duncit.chat', user_id: 'u1' }));
});

it('refuses a streamed turn', async () => {
  expectRefused(await openaiChatStream({ task: 'intel.chat', messages, user_id: 'u1' }));
});

it('refuses embeddings', async () => {
  expectRefused(await openaiEmbed({ task: 'intel.embed', inputs: ['one'], model: 'text-embedding-3-small', user_id: 'u1' }));
});

it('refuses voice in both directions, for the person speaking', async () => {
  expectRefused(await transcribe(Buffer.from('sound'), 'audio/webm', { model: '', userId: 'u1' }));
  recordUsage.mockClear();
  expectRefused(await speak('Hi', { model: '', voice: 'alloy', userId: 'u1' }));
  expect(limit).toHaveBeenLastCalledWith({ task: 'ask_duncit.speak', user_id: 'u1' });
});

it('does not hear a person whose AI is switched off, on our own engine either', async () => {
  (transcribeVoice as unknown as jest.Mock).mockClear();
  expectRefused(await transcribe(Buffer.from('sound'), 'audio/webm', { model: '', userId: 'u1' }));
  expect(limit).toHaveBeenCalledWith({ task: 'ask_duncit.transcribe', user_id: 'u1' }, { switchedOffOnly: true });
  expect(transcribeVoice).not.toHaveBeenCalled();
});

it('hears a person over their limit on our own engine, which costs nothing, and never on the paid one', async () => {
  limit.mockImplementation(async (_call: unknown, options?: { switchedOffOnly?: boolean }) => (options?.switchedOffOnly ? null : { message }));
  (transcribeVoice as unknown as jest.Mock).mockResolvedValueOnce({ handled: true, ok: true, text: 'kal milte hain' });
  expect(await transcribe(Buffer.from('sound'), 'audio/webm', { model: '', userId: 'u1' })).toEqual({ ok: true, value: 'kal milte hain' });
  expectRefused(await transcribe(Buffer.from('sound'), 'audio/webm', { model: '', userId: 'u1' }));
});

it('never asks about a limit for a feature that is switched off', async () => {
  featureOn.mockResolvedValue(false);
  expect(await openaiChat({ task: 'ask_duncit.chat', messages })).toMatchObject({ code: 'DISABLED' });
  expect(limit).not.toHaveBeenCalled();
});

it('tells the caller in the words written for them, under its own code', () => {
  const error = openAiGraphQLError({ ok: false, code: 'LIMIT_REACHED', status: 0, message, model: 'gpt-4o' });
  expect(error.message).toBe(message);
  expect(error.extensions.code).toBe('AI_LIMIT_REACHED');
});

it('knows a refusal from a failure', () => {
  expect(['DISABLED', 'NOT_CONFIGURED', 'LIMIT_REACHED'].every(isRefusal)).toBe(true);
  expect(['NETWORK', 'UPSTREAM', 'EMPTY', 'ABORTED'].some(isRefusal)).toBe(false);
});
