import { daysUntil, describeModel, isHighCost, isShutDown, looksLikeReasoning, timesDefault, warningsOf } from '../../openaiModels.classify';
import type { EffortModel, FeedModel, ModelSources } from '../../openaiModels.sources';
import { NO_RATES, type OpenAiModelFacts, type OpenAiModelRates } from '../../openaiModels.types';

const rates = (over: Partial<OpenAiModelRates>): OpenAiModelRates => ({ ...NO_RATES, ...over });

const sources = (over: { prices?: Record<string, OpenAiModelRates>; feed?: Record<string, FeedModel>; efforts?: Record<string, EffortModel> } = {}): ModelSources => ({
  listed: [],
  prices: new Map(Object.entries(over.prices ?? {})),
  feed: new Map(Object.entries(over.feed ?? {})),
  efforts: new Map(Object.entries(over.efforts ?? {})),
  errors: [],
});

const CHAT_FEED: FeedModel = { mode: 'chat', supports_vision: true, supports_reasoning: true, max_input_tokens: 900_000, max_output_tokens: 128_000 };

const facts = (over: Partial<OpenAiModelFacts> = {}): OpenAiModelFacts => ({
  ...NO_RATES,
  model_id: 'gpt-x',
  kinds: ['CHAT'],
  efforts: [],
  default_effort: '',
  reasoning: false,
  responses_only: false,
  context_tokens: null,
  max_output_tokens: null,
  price_source: '',
  shutdown_date: '',
  successor: '',
  released_at: null,
  ...over,
});

describe('describeModel — what a model can be picked for', () => {
  it('reads a reasoning model that sees images as chat, image reading and deep thinking', () => {
    const model = describeModel(
      { id: 'gpt-6.2-sol', created: 1_700_000_000 },
      sources({ feed: { 'gpt-6.2-sol': CHAT_FEED }, efforts: { 'gpt-6.2-sol': { efforts: ['max', 'high', 'low'], default_effort: 'medium', reads_images: true, reasoning: true } } }),
    );
    expect(model).toMatchObject({ kinds: ['CHAT', 'VISION', 'REASONING'], reasoning: true, efforts: ['low', 'high', 'max'], default_effort: 'medium', max_output_tokens: 128_000, responses_only: false });
    expect(model.released_at).toEqual(new Date(1_700_000_000_000));
  });

  it('takes the efforts from the feed flags when the effort list has none', () => {
    const model = describeModel({ id: 'gpt-5.5-pro' }, sources({ feed: { 'gpt-5.5-pro': { ...CHAT_FEED, mode: 'responses', supports_low_reasoning_effort: false, supports_xhigh_reasoning_effort: true } } }));
    expect(model).toMatchObject({ efforts: ['medium', 'high', 'xhigh'], responses_only: true });
    const all = describeModel(
      { id: 'gpt-a' },
      sources({ feed: { 'gpt-a': { ...CHAT_FEED, supports_none_reasoning_effort: true, supports_minimal_reasoning_effort: true, supports_max_reasoning_effort: true } } }),
    );
    expect(all.efforts).toEqual(['none', 'minimal', 'low', 'medium', 'high', 'max']);
    expect(describeModel({ id: 'gpt-5-pro' }, sources({ feed: { 'gpt-5-pro': { ...CHAT_FEED, reasoning_effort_levels: ['high'] } } })).efforts).toEqual(['high']);
  });

  it.each([
    ['gpt-4o', { mode: 'chat', supports_vision: true }, ['CHAT', 'VISION']],
    ['text-embedding-3-small', { mode: 'embedding' }, ['EMBEDDING']],
    ['gpt-transcribe', { mode: 'audio_transcription', supported_endpoints: ['/v1/audio/transcriptions'] }, ['TRANSCRIPTION']],
    ['gpt-live-transcribe', { mode: 'audio_transcription', supported_endpoints: ['/v1/realtime'] }, ['OTHER']],
    ['whisper-1', { mode: 'audio_transcription' }, ['TRANSCRIPTION']],
    ['tts-1', { mode: 'audio_speech' }, ['SPEECH']],
    ['gpt-image-2', { mode: 'image_generation' }, ['IMAGE']],
    ['gpt-realtime-2', { mode: 'realtime' }, ['OTHER']],
    ['gpt-audio-1.5', { mode: 'chat' }, ['OTHER']],
    ['o3-deep-research', { mode: 'responses', supports_reasoning: true }, ['OTHER']],
  ])('%s is %j', (id, feed, kinds) => {
    expect(describeModel({ id }, sources({ feed: { [id]: feed as FeedModel } })).kinds).toEqual(kinds);
  });

  it.each([
    ['gpt-9-nova', ['CHAT', 'REASONING']],
    ['gpt-4-next', ['CHAT']],
    ['gpt-9-realtime', ['OTHER']],
    ['gpt-9-transcribe', ['TRANSCRIPTION']],
    ['tts-3', ['SPEECH']],
    ['dall-e-4', ['IMAGE']],
    ['text-embedding-5', ['EMBEDDING']],
    ['sora-9', ['OTHER']],
  ])('reads a model no feed knows by its name: %s is %j', (id, kinds) => {
    expect(describeModel({ id }, sources()).kinds).toEqual(kinds);
  });

  it('gives an unknown reasoning model the three efforts every one of them takes', () => {
    expect(describeModel({ id: 'gpt-9-nova' }, sources()).efforts).toEqual(['low', 'medium', 'high']);
  });

  it('keeps what an earlier sync learnt when no feed answers this time', () => {
    const previous = facts({ model_id: 'gpt-9-nova', kinds: ['CHAT', 'VISION'], shutdown_date: '2027-05-01', successor: 'gpt-10', ...rates({ output_per_1m: 8 }), price_source: 'FEED', released_at: new Date(1) });
    expect(describeModel({ id: 'gpt-9-nova' }, sources(), previous)).toEqual(previous);
  });

  it('keeps the efforts it knew when the effort list names the model without any', () => {
    const listed = sources({ efforts: { 'gpt-9-nova': { efforts: [], default_effort: '', reads_images: false, reasoning: true } } });
    const previous = facts({ model_id: 'gpt-9-nova', kinds: ['CHAT', 'REASONING'], reasoning: true, efforts: ['low', 'max'] });
    expect(describeModel({ id: 'gpt-9-nova' }, listed, previous).efforts).toEqual(['low', 'max']);
    expect(describeModel({ id: 'gpt-9-nova' }, listed, { ...previous, efforts: [] }).efforts).toEqual(['low', 'medium', 'high']);
  });

  it('knows a dated snapshot by its family', () => {
    const model = describeModel({ id: 'gpt-6.2-sol-2026-11-17' }, sources({ feed: { 'gpt-6.2-sol': CHAT_FEED }, prices: { 'gpt-6.2-sol': rates({ input_per_1m: 2, output_per_1m: 10 }) } }));
    expect(model).toMatchObject({ kinds: ['CHAT', 'VISION', 'REASONING'], input_per_1m: 2, price_source: 'OPENAI' });
  });
});

describe('describeModel — what it costs', () => {
  const feed: FeedModel = { mode: 'chat', input_cost_per_token: 0.000005, output_cost_per_token: 0.000015, cache_read_input_token_cost: 0.0000025, input_cost_per_second: 0.0001, input_cost_per_character: 0.000015 };

  it('takes OpenAI’s page before the feed', () => {
    const model = describeModel({ id: 'gpt-4o' }, sources({ prices: { 'gpt-4o': rates({ input_per_1m: 2.5, output_per_1m: 10 }) }, feed: { 'gpt-4o': feed } }));
    expect(model).toMatchObject({ input_per_1m: 2.5, output_per_1m: 10, price_source: 'OPENAI' });
  });

  it('takes the feed, per million, where the page has no price', () => {
    expect(describeModel({ id: 'gpt-x' }, sources({ feed: { 'gpt-x': feed } }))).toMatchObject({
      input_per_1m: 5,
      output_per_1m: 15,
      cached_input_per_1m: 2.5,
      per_minute: 0.006,
      per_1m_chars: 15,
      price_source: 'FEED',
    });
  });

  it('never prices an older snapshot at its family’s newer rate', () => {
    const model = describeModel({ id: 'gpt-4o-2024-05-13' }, sources({ prices: { 'gpt-4o': rates({ output_per_1m: 10 }) }, feed: { 'gpt-4o-2024-05-13': feed } }));
    expect(model).toMatchObject({ output_per_1m: 15, price_source: 'FEED' });
  });

  it('has no price when no source has one', () => {
    expect(describeModel({ id: 'gpt-x' }, sources({ feed: { 'gpt-x': { mode: 'chat' } } }))).toMatchObject({ ...NO_RATES, price_source: '' });
  });
});

describe('warnings', () => {
  const limits = { high_input_per_1m: 5, high_output_per_1m: 20, shutdown_warn_days: 90 };
  const now = new Date('2026-11-30T10:00:00Z');
  const codes = (over: Partial<OpenAiModelFacts> & { available?: boolean; effort?: string }) =>
    warningsOf({ ...facts({ output_per_1m: 1, ...over }), available: over.available ?? true, effort: over.effort ?? '' }, limits, now).map((w) => w.code);

  it('marks a model high cost at either limit, and not below both', () => {
    expect(isHighCost({ input_per_1m: 5, output_per_1m: 1 }, limits)).toBe(true);
    expect(isHighCost({ input_per_1m: 1, output_per_1m: 20 }, limits)).toBe(true);
    expect(isHighCost({ input_per_1m: 4.99, output_per_1m: 19.99 }, limits)).toBe(false);
    expect(isHighCost({ input_per_1m: null, output_per_1m: null }, limits)).toBe(false);
    expect(codes({ output_per_1m: 30 })).toEqual(['HIGH_COST']);
  });

  it('warns about a shutdown inside the window, with the day count and the replacement', () => {
    const closing = facts({ output_per_1m: 1, shutdown_date: '2027-01-14', successor: 'gpt-6-luna' });
    expect(warningsOf({ ...closing, available: true, effort: '' }, limits, now)).toEqual([{ code: 'SHUTDOWN_SOON', date: '2027-01-14', successor: 'gpt-6-luna', days: 45 }]);
    expect(codes({ shutdown_date: '2027-06-01' })).toEqual([]);
  });

  it('says a closed model is shut down, and a missing one is not available', () => {
    expect(codes({ shutdown_date: '2026-11-30' })).toEqual(['SHUT_DOWN']);
    expect(codes({ available: false })).toEqual(['NOT_AVAILABLE']);
    expect(isShutDown({ shutdown_date: '2026-12-01' }, now)).toBe(false);
    expect(isShutDown({ shutdown_date: '' }, now)).toBe(false);
    expect(daysUntil('not a date', now)).toBeNull();
  });

  it('warns about a high effort, a missing price and a preview', () => {
    expect(codes({ effort: 'xhigh' })).toEqual(['HIGH_EFFORT']);
    expect(codes({ effort: 'low' })).toEqual([]);
    expect(codes({ output_per_1m: null })).toEqual(['UNPRICED']);
    expect(codes({ model_id: 'gpt-7-preview' })).toEqual(['PREVIEW']);
  });

  it('compares a model with the default by output price', () => {
    expect(timesDefault({ input_per_1m: 1, output_per_1m: 10 }, { input_per_1m: 1, output_per_1m: 0.6 })).toBe(16.7);
    expect(timesDefault({ input_per_1m: 1, output_per_1m: null }, { input_per_1m: 1, output_per_1m: 1 })).toBeNull();
    expect(timesDefault({ input_per_1m: 1, output_per_1m: 1 }, { input_per_1m: 1, output_per_1m: 0 })).toBeNull();
    expect(timesDefault({ input_per_1m: 1, output_per_1m: 1 }, null)).toBeNull();
  });
});

describe('looksLikeReasoning', () => {
  it.each([
    ['o3', true],
    ['gpt-5', true],
    ['gpt-6-luna', true],
    ['gpt-5-chat-latest', false],
    ['gpt-4o', false],
    ['gpt-9-realtime', false],
  ])('%s: %s', (id, expected) => {
    expect(looksLikeReasoning(id)).toBe(expected);
  });
});
