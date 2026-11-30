/**
 * `openaiChatStream` — the streaming half of the one OpenAI funnel. Every ending
 * is a typed result and leaves one usage row; nothing is spent on a feature that
 * is off, on a model that cannot stream or without a key.
 */
jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn() }));
jest.mock('@modules/ai/aiFeature/aiFeature.guard', () => ({ isAiFeatureEnabled: jest.fn() }));
jest.mock('@modules/ai/openaiUsage/openaiUsage.service', () => ({ openAiUsageService: { recordUsage: jest.fn() } }));
jest.mock('@modules/ai/openaiModels/openaiModels.resolve', () => ({ resolveOpenAiModel: jest.fn() }));

import { getRuntimeEnvValue } from '@config/runtimeEnv';
import { isAiFeatureEnabled } from '@modules/ai/aiFeature/aiFeature.guard';
import { resolveOpenAiModel } from '@modules/ai/openaiModels/openaiModels.resolve';
import { openAiUsageService } from '@modules/ai/openaiUsage/openaiUsage.service';
import { openaiChatStream, type StreamChatRequest } from '../../openai.stream';

const env = getRuntimeEnvValue as unknown as jest.Mock;
const featureOn = isAiFeatureEnabled as unknown as jest.Mock;
const resolve = resolveOpenAiModel as unknown as jest.Mock;
const recordUsage = openAiUsageService.recordUsage as unknown as jest.Mock;
const realFetch = globalThis.fetch;
const fetchMock = jest.fn();

const plain = { model: 'gpt-4o', effort: '', reasoning: false, maxOutputTokens: null };
const thinker = { model: 'gpt-6.2-sol', effort: 'low', reasoning: true, maxOutputTokens: 128_000 };

/** A streamed answer, its bytes cut wherever the test says. */
const stream = (...parts: string[]): Response => new Response(new ReadableStream({
  start(controller) {
    for (const piece of parts) controller.enqueue(new TextEncoder().encode(piece));
    controller.close();
  },
}));
const sse = (...events: unknown[]): string => events.map((e) => `data: ${typeof e === 'string' ? e : JSON.stringify(e)}\n\n`).join('');
const refuse = (status: number, body: unknown) => ({ ok: false, status, text: async () => JSON.stringify(body) }) as unknown as Response;
const recorded = () => recordUsage.mock.calls[0][0] as Record<string, unknown>;
const sent = () => {
  const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
  return { url, body: JSON.parse(String(init.body)) as Record<string, unknown>, auth: (init.headers as Record<string, string>).Authorization };
};

const request = (over: Partial<StreamChatRequest> = {}): StreamChatRequest => ({ task: 'intel.chat', messages: [{ role: 'user', content: 'Hello' }], ...over });

beforeEach(() => {
  env.mockImplementation(async (key: string) => (key === 'OPENAI_API_KEY' ? 'sk-test' : ''));
  featureOn.mockResolvedValue(true);
  resolve.mockResolvedValue(plain);
  recordUsage.mockReset().mockResolvedValue(undefined);
  fetchMock.mockReset();
  globalThis.fetch = fetchMock as unknown as typeof fetch;
});
afterAll(() => {
  globalThis.fetch = realFetch;
});

describe('refused before anything is sent', () => {
  it('refuses a feature that is switched off', async () => {
    featureOn.mockResolvedValue(false);
    expect(await openaiChatStream(request())).toMatchObject({ ok: false, code: 'DISABLED', model: 'gpt-4o' });
    expect(recorded()).toMatchObject({ status: 'SKIPPED', error_message: expect.stringContaining('AI Features') });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('refuses a Claude model, which does not stream here', async () => {
    expect(await openaiChatStream(request({ model: 'claude-opus-5-5' }))).toMatchObject({ ok: false, code: 'UPSTREAM', message: expect.stringContaining('OpenAI or Gemini') });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('names the key that is missing', async () => {
    env.mockResolvedValue('');
    expect(await openaiChatStream(request())).toMatchObject({ ok: false, code: 'NOT_CONFIGURED', message: expect.stringContaining('OPENAI API key') });
    expect(await openaiChatStream(request({ model: 'gemini-2.5-pro' }))).toMatchObject({ ok: false, code: 'NOT_CONFIGURED', message: expect.stringContaining('GEMINI API key') });
    expect(recorded()).toMatchObject({ status: 'SKIPPED' });
  });
});

describe('a streamed answer', () => {
  it('asks for the model of the task’s kind with the effort of the call', async () => {
    fetchMock.mockResolvedValue(stream(sse({ choices: [{ delta: { content: 'Hi' } }] }, '[DONE]')));
    await openaiChatStream(request({ effort: 'high', model: 'gpt-4o' }));
    expect(resolve).toHaveBeenCalledWith(expect.objectContaining({ pinned: 'gpt-4o', effort: 'high', kind: expect.any(String) }));
  });

  it('gives each piece of text as it comes, wherever the bytes were cut, and stops at [DONE]', async () => {
    const whole = sse({ choices: [{ delta: { content: 'Hel' } }] }, { choices: [{ delta: {} }] }, { choices: [{ delta: { content: 'lo' }, finish_reason: 'stop' }], usage: { prompt_tokens: 3, completion_tokens: 2, total_tokens: 5 } }, '[DONE]', { choices: [{ delta: { content: ' ignored?' } }] });
    const cut = whole.indexOf('lo"');
    fetchMock.mockResolvedValue(stream(whole.slice(0, cut), whole.slice(cut)));
    const pieces: string[] = [];
    const out = await openaiChatStream(request({ detail: 'chat-1', user_id: 'u-1', onDelta: (t) => pieces.push(t) }));
    expect(pieces.join('')).toContain('Hello');
    expect(out).toMatchObject({ ok: true, finishReason: 'stop', model: 'gpt-4o', usage: { prompt_tokens: 3, completion_tokens: 2, total_tokens: 5 } });
    expect(sent()).toMatchObject({ url: 'https://api.openai.com/v1/chat/completions', auth: 'Bearer sk-test' });
    expect(recorded()).toMatchObject({ status: 'SUCCESS', http_status: 200, total_tokens: 5, detail: 'chat-1', user_id: 'u-1' });
  });

  it('streams a reasoning model over the Responses API with its effort', async () => {
    resolve.mockResolvedValue(thinker);
    fetchMock.mockResolvedValue(
      stream(sse({ type: 'response.output_text.delta', delta: 'Deep' }, { type: 'response.completed', response: { status: 'completed', usage: { input_tokens: 8, output_tokens: 9 } } })),
    );
    const out = await openaiChatStream(request());
    expect(out).toMatchObject({ ok: true, content: 'Deep', finishReason: 'completed', usage: { total_tokens: 17 } });
    expect(sent().url).toBe('https://api.openai.com/v1/responses');
    expect(sent().body).toMatchObject({ model: 'gpt-6.2-sol', reasoning: { effort: 'low' }, stream: true });
  });

  it('keeps tool calls, shows a tool turn as what it was and estimates usage the provider did not send', async () => {
    fetchMock.mockResolvedValue(stream(sse({ choices: [{ delta: { tool_calls: [{ index: 0, id: 'c1', function: { name: 'find', arguments: '{"q":1}' } }] } }] }, '[DONE]')));
    const out = await openaiChatStream(
      request({
        messages: [
          { role: 'user', content: 'Look' },
          { role: 'assistant', content: null, tool_calls: [{ id: 'c0', type: 'function', function: { name: 'find', arguments: '{}' } }] },
          { role: 'tool', tool_call_id: 'c0', content: 'x'.repeat(400) },
        ],
      }),
    );
    expect(out).toMatchObject({ ok: true, content: '', toolCalls: [{ id: 'c1', name: 'find', arguments: '{"q":1}' }] });
    const usage = (out as { usage: { prompt_tokens: number; completion_tokens: number; total_tokens: number } }).usage;
    expect(usage.prompt_tokens).toBeGreaterThan(50);
    expect(usage.total_tokens).toBe(usage.prompt_tokens + usage.completion_tokens);
    expect(recorded()).toMatchObject({ status: 'SUCCESS', response_preview: 'find({"q":1})' });
    const preview = String(recorded().request_preview);
    expect(preview).toContain(`[tool result] ${'x'.repeat(300)}`);
    expect(preview).not.toContain('x'.repeat(301));
  });

  it('uses a named Tech portal entry for OpenAI, and never sends its key to Gemini', async () => {
    const credentials = { apiKey: 'sk-entry', base: 'https://entry.example/v1' };
    fetchMock.mockImplementation(async () => stream(sse({ choices: [{ delta: { content: 'Hi' } }] }, '[DONE]')));
    await openaiChatStream(request({ credentials }));
    expect(sent()).toMatchObject({ url: 'https://entry.example/v1/chat/completions', auth: 'Bearer sk-entry' });

    fetchMock.mockClear();
    env.mockImplementation(async (key: string) => (key === 'GEMINI_API_KEY' ? 'gm-key' : ''));
    await openaiChatStream(request({ credentials, model: 'gemini-2.5-pro' }));
    expect(sent().auth).toBe('Bearer gm-key');
    expect(sent().url).not.toContain('entry.example');
  });
});

describe('when it does not work out', () => {
  it('reports the provider’s refusal with its status', async () => {
    fetchMock.mockResolvedValue(refuse(429, { error: { message: 'Rate limit reached' } }));
    expect(await openaiChatStream(request())).toEqual({ ok: false, code: 'UPSTREAM', status: 429, message: 'Rate limit reached', model: 'gpt-4o' });
    expect(recorded()).toMatchObject({ status: 'FAILED', http_status: 429 });
  });

  it('tells a network failure from a person pressing Stop', async () => {
    fetchMock.mockRejectedValueOnce(Object.assign(new TypeError('fetch failed'), { cause: Object.assign(new Error('refused'), { code: 'ECONNREFUSED' }) }));
    expect(await openaiChatStream(request())).toMatchObject({ code: 'NETWORK', message: expect.stringContaining('ECONNREFUSED') });
    fetchMock.mockRejectedValueOnce(new Error('odd'));
    expect(await openaiChatStream(request())).toMatchObject({ code: 'NETWORK', message: 'OpenAI request failed' });

    const stop = new AbortController();
    stop.abort();
    fetchMock.mockRejectedValueOnce(new Error('aborted'));
    expect(await openaiChatStream(request({ signal: stop.signal }))).toMatchObject({ code: 'ABORTED', status: 0 });
  });

  it('tells a stream that broke off from one that was stopped', async () => {
    const broken = (error: unknown) => ({ ok: true, status: 200, body: { getReader: () => ({ read: async () => Promise.reject(error) }) } }) as unknown as Response;
    fetchMock.mockResolvedValueOnce(broken(new Error('reset by peer')));
    expect(await openaiChatStream(request())).toMatchObject({ code: 'NETWORK', status: 200, message: 'reset by peer' });
    fetchMock.mockResolvedValueOnce(broken('gone'));
    expect(await openaiChatStream(request())).toMatchObject({ code: 'NETWORK', message: 'The stream broke off' });

    const stop = new AbortController();
    fetchMock.mockImplementationOnce(async () => {
      stop.abort();
      return broken(new Error('aborted'));
    });
    expect(await openaiChatStream(request({ signal: stop.signal }))).toMatchObject({ code: 'ABORTED', status: 200 });
  });

  it('reports an error sent inside the stream, and an answer with nothing in it', async () => {
    fetchMock.mockResolvedValueOnce(stream(sse({ error: { message: 'overloaded' } })));
    expect(await openaiChatStream(request())).toMatchObject({ code: 'UPSTREAM', message: 'overloaded' });

    recordUsage.mockClear();
    fetchMock.mockResolvedValueOnce({ ok: true, status: 200, body: null } as unknown as Response);
    expect(await openaiChatStream(request())).toMatchObject({ ok: false, code: 'EMPTY', status: 200 });
    expect(recorded()).toMatchObject({ status: 'FAILED', error_message: 'The model returned nothing' });
  });
});
