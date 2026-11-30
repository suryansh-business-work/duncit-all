/**
 * `openaiEmbed` — an index is only as good as the model it was built with, so
 * the model asked for is the one sent, whatever the catalogue's default is.
 */
jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn() }));
jest.mock('@modules/ai/aiFeature/aiFeature.guard', () => ({ isAiFeatureEnabled: jest.fn() }));
jest.mock('@modules/ai/openaiUsage/openaiUsage.service', () => ({ openAiUsageService: { recordUsage: jest.fn() } }));
jest.mock('@modules/ai/openaiModels/openaiModels.resolve', () => ({ resolveOpenAiModel: jest.fn() }));

import { getRuntimeEnvValue } from '@config/runtimeEnv';
import { isAiFeatureEnabled } from '@modules/ai/aiFeature/aiFeature.guard';
import { resolveOpenAiModel } from '@modules/ai/openaiModels/openaiModels.resolve';
import { openAiUsageService } from '@modules/ai/openaiUsage/openaiUsage.service';
import { openaiEmbed, type EmbedRequest } from '../../openai.embeddings';

const env = getRuntimeEnvValue as unknown as jest.Mock;
const featureOn = isAiFeatureEnabled as unknown as jest.Mock;
const resolve = resolveOpenAiModel as unknown as jest.Mock;
const recordUsage = openAiUsageService.recordUsage as unknown as jest.Mock;
const realFetch = globalThis.fetch;
const fetchMock = jest.fn();

const respond = (status: number, body: unknown) => ({ ok: status < 300, status, json: async () => body, text: async () => JSON.stringify(body) }) as unknown as Response;
const recorded = () => recordUsage.mock.calls[0][0] as Record<string, unknown>;
const request = (over: Partial<EmbedRequest> = {}): EmbedRequest => ({ task: 'intel.embed', inputs: ['one', 'two'], model: 'text-embedding-3-small', ...over });

beforeEach(() => {
  env.mockImplementation(async (key: string) => (key === 'OPENAI_API_KEY' ? 'sk-test' : ''));
  featureOn.mockResolvedValue(true);
  resolve.mockResolvedValue({ model: 'text-embedding-3-small', effort: '', reasoning: false, maxOutputTokens: null });
  recordUsage.mockReset().mockResolvedValue(undefined);
  fetchMock.mockReset();
  globalThis.fetch = fetchMock as unknown as typeof fetch;
});
afterAll(() => {
  globalThis.fetch = realFetch;
});

it('embeds in the order asked, with the model asked for, and counts the tokens', async () => {
  fetchMock.mockResolvedValue(respond(200, { data: [{ index: 1, embedding: [2] }, { index: 0, embedding: [1] }], usage: { prompt_tokens: 4, total_tokens: 4 } }));
  await expect(openaiEmbed(request({ dimensions: 256, detail: 'docs' }))).resolves.toEqual({ ok: true, vectors: [[1], [2]], tokens: 4, model: 'text-embedding-3-small' });
  expect(resolve).toHaveBeenCalledWith(expect.objectContaining({ kind: 'EMBEDDING', pinned: 'text-embedding-3-small' }));
  const [url, init] = fetchMock.mock.calls[0];
  expect(url).toBe('https://api.openai.com/v1/embeddings');
  expect(JSON.parse(init.body)).toEqual({ model: 'text-embedding-3-small', input: ['one', 'two'], dimensions: 256 });
  expect(recorded()).toMatchObject({ status: 'SUCCESS', total_tokens: 4, detail: 'docs' });
});

it('spends nothing when there is nothing to embed', async () => {
  await expect(openaiEmbed(request({ inputs: [] }))).resolves.toMatchObject({ ok: true, vectors: [], tokens: 0 });
  expect(fetchMock).not.toHaveBeenCalled();
});

it('refuses a switched-off feature, another provider’s model and a missing key', async () => {
  featureOn.mockResolvedValueOnce(false);
  expect(await openaiEmbed(request())).toMatchObject({ ok: false, code: 'DISABLED' });
  expect(recorded()).toMatchObject({ status: 'SKIPPED' });
  expect(await openaiEmbed(request({ model: 'gemini-embedding' }))).toMatchObject({ code: 'UPSTREAM', message: 'Embeddings need an OpenAI model.' });
  env.mockResolvedValue('');
  expect(await openaiEmbed(request())).toMatchObject({ code: 'NOT_CONFIGURED' });
  expect(fetchMock).not.toHaveBeenCalled();
});

it('uses a named Tech portal entry', async () => {
  fetchMock.mockResolvedValue(respond(200, { data: [{ index: 0, embedding: [1] }, { index: 1, embedding: [2] }] }));
  await expect(openaiEmbed(request({ credentials: { apiKey: 'sk-entry', base: 'https://entry.example/v1' } }))).resolves.toMatchObject({ ok: true, tokens: 0 });
  expect(fetchMock.mock.calls[0][0]).toBe('https://entry.example/v1/embeddings');
  expect(fetchMock.mock.calls[0][1].headers.Authorization).toBe('Bearer sk-entry');
});

it('says what went wrong', async () => {
  fetchMock.mockRejectedValueOnce(Object.assign(new TypeError('fetch failed'), { cause: Object.assign(new Error('refused'), { code: 'ECONNREFUSED' }) }));
  expect(await openaiEmbed(request())).toMatchObject({ code: 'NETWORK', message: expect.stringContaining('ECONNREFUSED') });
  fetchMock.mockRejectedValueOnce(new Error('odd'));
  expect(await openaiEmbed(request())).toMatchObject({ code: 'NETWORK', message: 'OpenAI request failed' });
  fetchMock.mockResolvedValueOnce(respond(400, { error: { message: 'bad input' } }));
  expect(await openaiEmbed(request())).toMatchObject({ code: 'UPSTREAM', status: 400, message: 'bad input' });
  fetchMock.mockResolvedValueOnce({ ok: true, status: 200, json: async () => Promise.reject(new Error('not json')) } as unknown as Response);
  expect(await openaiEmbed(request())).toMatchObject({ code: 'EMPTY' });
});
