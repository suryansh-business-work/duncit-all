/**
 * Reading the four live sources. OpenAI's own list is the only one a sync cannot
 * do without; each of the others may fail alone, and says so in words.
 */
import { fetchEfforts, fetchListedModels, fetchPrices, readSources } from '../../openaiModels.sources';
import { reasonOf } from '../../openaiModels.types';

const realFetch = globalThis.fetch;
const fetchMock = jest.fn();
const answer = (body: unknown, text = '') => ({ ok: true, status: 200, json: async () => body, text: async () => text }) as unknown as Response;

beforeEach(() => {
  fetchMock.mockReset();
  globalThis.fetch = fetchMock as unknown as typeof fetch;
});
afterAll(() => {
  globalThis.fetch = realFetch;
});

describe('OpenAI’s own list', () => {
  it('keeps only entries with an id, and refuses an answer without any', async () => {
    fetchMock.mockResolvedValueOnce(answer({ data: [{ id: 'gpt-6-luna', created: 5 }, { created: 6 }, { id: '' }] }));
    await expect(fetchListedModels('https://api.openai.com/v1', 'sk')).resolves.toEqual([{ id: 'gpt-6-luna', created: 5 }]);
    fetchMock.mockResolvedValueOnce(answer({}));
    await expect(fetchListedModels('https://api.openai.com/v1', 'sk')).rejects.toThrow('empty model list');
  });

  it('says which host did not answer, and why', async () => {
    fetchMock.mockRejectedValueOnce(Object.assign(new TypeError('fetch failed'), { cause: Object.assign(new Error('getaddrinfo failed'), { code: 'ENOTFOUND' }) }));
    await expect(fetchListedModels('https://api.openai.com/v1', 'sk')).rejects.toThrow(/api\.openai\.com is unreachable \(.*ENOTFOUND/);
    fetchMock.mockRejectedValueOnce('socket closed');
    await expect(fetchListedModels('https://api.openai.com/v1', 'sk')).rejects.toThrow('api.openai.com is unreachable (socket closed)');
  });
});

describe('the other sources', () => {
  it('never takes a pricing page with hardly any price for the price list', async () => {
    fetchMock.mockResolvedValueOnce(answer(null, '| Model | Input |\n| --- | --- |\n| gpt-a | $1.00 |'));
    await expect(fetchPrices()).rejects.toThrow('pricing page could not be read');
  });

  it('reads an effort list without models as empty', async () => {
    fetchMock.mockResolvedValueOnce(answer({}));
    await expect(fetchEfforts()).resolves.toEqual(new Map());
    fetchMock.mockResolvedValueOnce(answer({ data: [{}, { id: 'openai/gpt-a' }] }));
    await expect(fetchEfforts()).resolves.toEqual(new Map([['gpt-a', { efforts: [], default_effort: '', reads_images: false, reasoning: false }]]));
  });

  it('carries on without them and names each one with its reason', async () => {
    fetchMock.mockImplementation(async (url: string) => {
      if (url.includes('api.openai.com')) return answer({ data: [{ id: 'gpt-a' }] });
      return { ok: false, status: 503 } as Response;
    });
    const sources = await readSources('https://api.openai.com/v1', 'sk');
    expect(sources.listed).toEqual([{ id: 'gpt-a', created: undefined }]);
    expect(sources.errors).toEqual(
      expect.arrayContaining(['OpenAI pricing: developers.openai.com answered HTTP 503', 'Model feed: raw.githubusercontent.com answered HTTP 503', 'Effort feed: openrouter.ai answered HTTP 503']),
    );
    expect([sources.prices.size, sources.feed.size, sources.efforts.size]).toEqual([0, 0, 0]);
  });

  it('reads what was thrown in words, whatever it is', () => {
    expect(reasonOf(new Error('boom'))).toBe('boom');
    expect(reasonOf('plain text')).toBe('plain text');
    expect(reasonOf(undefined)).toBe('undefined');
  });
});
