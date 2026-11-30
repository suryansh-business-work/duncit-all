/**
 * How a call is put on OpenAI's wire. A model that does not reason must be sent
 * exactly what it was sent before there were efforts; a reasoning model must
 * never be sent the settings it refuses.
 */
import { emptyAccumulator } from '../../openai.sse';
import { applyResponsesEvent, problemOfResponse, textOfResponse, toInput, usageOfResponse, type WireMessage, type WireTool } from '../../openai.responses';
import { buildCall, postCall, readAnswer, readError, reasoningLimit, withoutRefused, type WireModel } from '../../openai.wire';

const OFFICIAL = 'https://api.openai.com/v1';
const PROXY = 'https://proxy.example/v1';
const plain: WireModel = { model: 'gpt-4o', effort: '', reasoning: false, maxOutputTokens: 16_384 };
const thinker: WireModel = { model: 'gpt-6.2-sol', effort: 'low', reasoning: true, maxOutputTokens: 128_000 };
const messages: WireMessage[] = [
  { role: 'system', content: 'Rules' },
  { role: 'user', content: 'Hello' },
];
const tool: WireTool = { type: 'function', function: { name: 'find', description: 'Finds', parameters: { type: 'object', properties: {} } } };

const respond = (status: number, body: unknown) =>
  ({ ok: status < 300, status, json: async () => body, text: async () => (typeof body === 'string' ? body : JSON.stringify(body)) }) as unknown as Response;

describe('buildCall', () => {
  it('sends a model that does not reason the plain chat request', () => {
    expect(buildCall(OFFICIAL, { messages, temperature: 0.2, max_tokens: 100, json: true }, plain)).toEqual({
      path: '/chat/completions',
      body: { model: 'gpt-4o', messages, temperature: 0.2, max_tokens: 100, response_format: { type: 'json_object' } },
    });
  });

  it('streams a plain chat request with its tools and usage', () => {
    expect(buildCall(OFFICIAL, { messages, tools: [tool], stream: true }, plain).body).toEqual({
      model: 'gpt-4o',
      messages,
      stream: true,
      stream_options: { include_usage: true },
      tools: [tool],
      tool_choice: 'auto',
    });
  });

  it('calls a reasoning model through the Responses API with its effort and no temperature', () => {
    const call = buildCall(OFFICIAL, { messages, temperature: 0.2, max_tokens: 100, json: true, tools: [tool], stream: true }, thinker);
    expect(call.path).toBe('/responses');
    expect(call.body).toEqual({
      model: 'gpt-6.2-sol',
      input: [
        { role: 'system', content: 'Rules' },
        { role: 'user', content: 'Hello' },
      ],
      store: false,
      max_output_tokens: 4100,
      reasoning: { effort: 'low' },
      text: { format: { type: 'json_object' } },
      tools: [{ type: 'function', name: 'find', description: 'Finds', parameters: { type: 'object', properties: {} }, strict: false }],
      tool_choice: 'auto',
      stream: true,
    });
  });

  it('leaves the effort and the limit to OpenAI when neither is set', () => {
    expect(buildCall(OFFICIAL, { messages }, { ...thinker, effort: '' }).body).toEqual({ model: 'gpt-6.2-sol', input: expect.any(Array), store: false });
  });

  it('keeps a proxy on chat/completions, with the names a reasoning model takes there', () => {
    expect(buildCall(PROXY, { messages, temperature: 0.2, max_tokens: 100 }, thinker)).toEqual({
      path: '/chat/completions',
      body: { model: 'gpt-6.2-sol', messages, max_completion_tokens: 4100, reasoning_effort: 'low' },
    });
    expect(buildCall(PROXY, { messages }, { ...thinker, effort: '' }).body).toEqual({ model: 'gpt-6.2-sol', messages });
  });
});

describe('reasoningLimit', () => {
  it('adds room to think by effort, and never passes the model’s own maximum', () => {
    expect(reasoningLimit(undefined, thinker)).toBeUndefined();
    expect(reasoningLimit(30, { ...thinker, effort: 'none' })).toBe(30);
    expect(reasoningLimit(30, { ...thinker, effort: '' })).toBe(12_030);
    expect(reasoningLimit(30, { ...thinker, effort: 'max', maxOutputTokens: 50_000 })).toBe(50_000);
    expect(reasoningLimit(30, { ...thinker, effort: 'max', maxOutputTokens: null })).toBe(64_030);
  });
});

describe('toInput', () => {
  it('turns images, files, tool calls and tool results into Responses items', () => {
    expect(
      toInput([
        { role: 'user', content: [{ type: 'text', text: 'Look' }, { type: 'image_url', image_url: { url: 'data:image/png;base64,AA', detail: 'high' } }, { type: 'image_url', image_url: { url: 'https://x/y.png' } }, { type: 'file', file: { filename: 'a.pdf', file_data: 'data:application/pdf;base64,AA' } }] },
        { role: 'assistant', content: null, tool_calls: [{ id: 'c1', type: 'function', function: { name: 'find', arguments: '{"q":1}' } }] },
        { role: 'tool', tool_call_id: 'c1', content: 'found' },
        { role: 'assistant', content: [{ type: 'text', text: 'Here' }] },
        { role: 'assistant', content: 'Also', tool_calls: [{ id: 'c2', type: 'function', function: { name: 'find', arguments: '{}' } }] },
      ]),
    ).toEqual([
      {
        role: 'user',
        content: [
          { type: 'input_text', text: 'Look' },
          { type: 'input_image', image_url: 'data:image/png;base64,AA', detail: 'high' },
          { type: 'input_image', image_url: 'https://x/y.png', detail: 'auto' },
          { type: 'input_file', filename: 'a.pdf', file_data: 'data:application/pdf;base64,AA' },
        ],
      },
      { type: 'function_call', call_id: 'c1', name: 'find', arguments: '{"q":1}' },
      { type: 'function_call_output', call_id: 'c1', output: 'found' },
      { role: 'assistant', content: [{ type: 'output_text', text: 'Here' }] },
      { role: 'assistant', content: 'Also' },
      { type: 'function_call', call_id: 'c2', name: 'find', arguments: '{}' },
    ]);
  });

  it('sends what it has when a part is missing its body', () => {
    expect(
      toInput([
        { role: 'user', content: [{ type: 'image_url' }, { type: 'file' }, { type: 'text' }] },
        { role: 'tool', content: { rows: 2 } },
        { role: 'tool', content: undefined },
      ]),
    ).toEqual([
      { role: 'user', content: [{ type: 'input_image', image_url: '', detail: 'auto' }, { type: 'input_file' }, { type: 'input_text', text: '' }] },
      { type: 'function_call_output', call_id: '', output: '{"rows":2}' },
      { type: 'function_call_output', call_id: '', output: '""' },
    ]);
  });

  it('never drops a turn that is empty and calls nothing', () => {
    expect(toInput([{ role: 'user', content: '' }, { role: 'user', content: { a: 1 } }])).toEqual([
      { role: 'user', content: '' },
      { role: 'user', content: '{"a":1}' },
    ]);
  });
});

describe('reading a Responses answer', () => {
  it('joins the text of every message and counts the usage', async () => {
    const payload = {
      status: 'completed',
      output: [{ type: 'reasoning' }, { type: 'message', content: [{ type: 'output_text', text: 'Hel' }, { type: 'output_text', text: 'lo' }] }],
      usage: { input_tokens: 10, output_tokens: 5 },
    };
    expect(textOfResponse(payload)).toBe('Hello');
    await expect(readAnswer(respond(200, payload), '/responses')).resolves.toEqual({ content: 'Hello', usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 }, problem: '' });
    expect(usageOfResponse(null)).toBeNull();
  });

  it('reads a message without text, and usage without counts, as nothing', () => {
    expect(textOfResponse({})).toBe('');
    expect(textOfResponse({ output: [{ type: 'message' }, { type: 'message', content: [{ type: 'refusal', refusal: 'No.' }] }] })).toBe('');
    expect(usageOfResponse({})).toEqual({ prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 });
    expect(usageOfResponse({ total_tokens: 9 })).toEqual({ prompt_tokens: 0, completion_tokens: 0, total_tokens: 9 });
    expect(problemOfResponse({ output: [{ type: 'reasoning' }] })).toBe('');
  });

  it('gives the reason in an error body, however it is written', async () => {
    await expect(readError(respond(400, { error: { message: 'bad model' } }))).resolves.toBe('bad model');
    await expect(readError(respond(400, { detail: 'odd' }))).resolves.toBe('{"detail":"odd"}');
    await expect(readError(respond(502, 'Bad Gateway'))).resolves.toBe('Bad Gateway');
    await expect(readError({ text: async () => Promise.reject(new Error('gone')) } as unknown as Response)).resolves.toBe('');
  });

  it('says why an answer is empty', () => {
    expect(problemOfResponse({ error: { message: 'boom' } })).toBe('boom');
    expect(problemOfResponse({ status: 'incomplete', incomplete_details: { reason: 'max_output_tokens' } })).toContain('token limit');
    expect(problemOfResponse({ output: [{ type: 'message', content: [{ type: 'refusal', refusal: 'No.' }] }] })).toBe('No.');
    expect(problemOfResponse({ status: 'completed' })).toBe('');
  });

  it('reads a chat/completions answer as before, and an unreadable body as empty', async () => {
    await expect(readAnswer(respond(200, { choices: [{ message: { content: 'Hi' } }], usage: { prompt_tokens: 1 } }), '/chat/completions')).resolves.toEqual({ content: 'Hi', usage: { prompt_tokens: 1 }, problem: '' });
    const broken = { ok: true, status: 200, json: async () => Promise.reject(new Error('not json')) } as unknown as Response;
    await expect(readAnswer(broken, '/chat/completions')).resolves.toMatchObject({ content: '' });
    await expect(readAnswer(broken, '/responses')).resolves.toMatchObject({ content: '', problem: '' });
  });
});

describe('applyResponsesEvent', () => {
  const feed = (...events: unknown[]) => {
    const acc = emptyAccumulator();
    const added = events.map((event) => applyResponsesEvent(acc, typeof event === 'string' ? event : JSON.stringify(event)));
    return { acc, added: added.join('') };
  };

  it('streams text and keeps the finished tool calls and the usage', () => {
    const { acc, added } = feed(
      { type: 'response.created' },
      { type: 'response.output_text.delta', delta: 'He' },
      { type: 'response.output_text.delta', delta: 'y' },
      { type: 'response.output_item.done', item: { type: 'message' } },
      { type: 'response.output_item.done', item: { type: 'function_call', call_id: 'c1', name: 'find', arguments: '{}' } },
      { type: 'response.completed', response: { status: 'completed', usage: { input_tokens: 3, output_tokens: 4, total_tokens: 7 } } },
    );
    expect(added).toBe('Hey');
    expect(acc).toMatchObject({ content: 'Hey', toolCalls: [{ id: 'c1', name: 'find', arguments: '{}' }], finishReason: 'completed', usage: { total_tokens: 7 }, error: null });
  });

  it('reports an answer that never came, and keeps one that was only cut short', () => {
    const cut = { type: 'response.incomplete', response: { status: 'incomplete', incomplete_details: { reason: 'max_output_tokens' } } };
    expect(feed(cut).acc.error).toContain('token limit');
    expect(feed({ type: 'response.output_text.delta', delta: 'Part' }, cut).acc.error).toBeNull();
  });

  it('keeps the usage it has when an event carries none', () => {
    const usage = { input_tokens: 3, output_tokens: 4 };
    const { acc, added } = feed(
      { type: 'response.output_text.delta' },
      { type: 'response.output_item.done', item: { type: 'function_call' } },
      { type: 'response.output_item.done' },
      { type: 'response.completed', response: { usage } },
      { type: 'response.completed' },
    );
    expect(added).toBe('');
    expect(acc).toMatchObject({ toolCalls: [{ id: '', name: '', arguments: '' }], finishReason: 'completed', usage: { total_tokens: 7 }, error: null });
    expect(feed({ type: 'response.failed', response: { usage } }).acc).toMatchObject({ usage: { total_tokens: 7 }, error: 'The provider failed while streaming' });
    expect(feed({ type: 'error' }).acc.error).toBe('The provider failed while streaming');
  });

  it('reports a failure, and ignores what it cannot read', () => {
    expect(feed({ type: 'response.failed', response: { error: { message: 'down' } } }).acc.error).toBe('down');
    expect(feed({ type: 'response.failed' }).acc.error).toContain('failed');
    expect(feed({ type: 'error', message: 'bad key' }).acc.error).toBe('bad key');
    expect(feed('not json', { type: 'something.new' }).acc.error).toBeNull();
  });
});

describe('a setting the model refuses', () => {
  const call = (body: Record<string, unknown>) => ({ path: '/chat/completions' as const, body });

  it('is dropped, and only that one', () => {
    expect(withoutRefused(call({ model: 'm', max_tokens: 5, temperature: 1 }), "Use 'max_completion_tokens' instead.")?.body).toEqual({ model: 'm', temperature: 1, max_completion_tokens: 5 });
    expect(withoutRefused(call({ model: 'm', temperature: 1 }), "Unsupported value: 'temperature'")?.body).toEqual({ model: 'm' });
    expect(withoutRefused(call({ model: 'm', reasoning_effort: 'max' }), 'reasoning_effort does not support max')?.body).toEqual({ model: 'm' });
    expect(withoutRefused({ path: '/responses', body: { model: 'm', reasoning: { effort: 'max' } } }, 'reasoning.effort is invalid')?.body).toEqual({ model: 'm' });
    expect(withoutRefused(call({ model: 'm' }), 'temperature')).toBeNull();
  });

  describe('postCall', () => {
    const realFetch = globalThis.fetch;
    const fetchMock = jest.fn();
    beforeEach(() => {
      fetchMock.mockReset();
      globalThis.fetch = fetchMock as unknown as typeof fetch;
    });
    afterAll(() => {
      globalThis.fetch = realFetch;
    });

    it('sends the call again without it', async () => {
      fetchMock.mockResolvedValueOnce(respond(400, { error: { message: "Unsupported parameter: 'temperature'" } })).mockResolvedValueOnce(respond(200, {}));
      const out = await postCall(OFFICIAL, 'sk', call({ model: 'm', temperature: 1 }));
      expect(out.res.status).toBe(200);
      expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({ model: 'm' });
    });

    it('stops after two, and never repeats any other refusal', async () => {
      fetchMock.mockResolvedValue(respond(400, { error: { message: "Use max_completion_tokens; 'temperature' is unsupported; effort is unsupported" } }));
      const out = await postCall(OFFICIAL, 'sk', call({ model: 'm', max_tokens: 1, temperature: 1, reasoning_effort: 'low' }));
      expect(fetchMock).toHaveBeenCalledTimes(3);
      expect(out.error).toContain('max_completion_tokens');

      fetchMock.mockReset().mockResolvedValue(respond(429, 'slow down'));
      await expect(postCall(OFFICIAL, 'sk', call({ model: 'm', temperature: 1 }))).resolves.toMatchObject({ error: 'slow down' });
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });
  });
});
