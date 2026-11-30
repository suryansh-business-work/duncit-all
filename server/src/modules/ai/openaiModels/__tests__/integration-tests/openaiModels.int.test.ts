/**
 * The OpenAI model catalogue end to end, with the four live sources answered by
 * a mocked fetch.
 *
 * What has to hold:
 *  - a sync stores what the sources say and never touches a switch or an effort;
 *  - the first sync chooses a default per kind, switches on what is in use and
 *    lets shipped pins follow the default, once;
 *  - a call that names no model runs on the default of its kind with its effort,
 *    and a switched-off or closed model is replaced by it;
 *  - a default cannot be switched off, and a closed model cannot be chosen;
 *  - prices reach the rate card unless somebody typed one;
 *  - only the roles that own the key can change any of it.
 */
jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn() }));

import { Types } from 'mongoose';
import { makeContext } from '@test/harness';
import { getRuntimeEnvValue } from '@config/runtimeEnv';
import { AskDuncitSettingsModel } from '@modules/ai/askDuncit/settings/askDuncitSettings.model';
import { intelDeepThinkModel, intelDefaultModel, intelModels, pickModel } from '@modules/ai/intel/settings/intel.modelChoice';
import { INTEL_SETTINGS_DEFAULTS } from '@modules/ai/intel/settings/intelSettings.defaults';
import { IntelSettingsModel } from '@modules/ai/intel/settings/intelSettings.model';
import { OpenAiModelPriceModel } from '@modules/ai/openaiUsage/openaiUsage.model';
import { openAiUsageService } from '@modules/ai/openaiUsage/openaiUsage.service';
import { AiPromptModel } from '@modules/ai/prompt/prompt.model';
import { OpenAiModelModel, OpenAiModelSettingsModel } from '../../openaiModels.model';
import { clearOpenAiModelCache, resolveOpenAiModel } from '../../openaiModels.resolve';
import { openAiModelResolvers } from '../../openaiModels.resolver';
import { openAiModelService } from '../../openaiModels.service';
import { EFFORT_FEED_URL, MODEL_FEED_URL, PRICING_PAGE_URL } from '../../openaiModels.sources';
import { syncIfStale, syncOpenAiModels } from '../../openaiModels.sync';

const env = getRuntimeEnvValue as unknown as jest.Mock;
const realFetch = globalThis.fetch;
const fetchMock = jest.fn();
const NOW = new Date('2026-11-30T10:00:00Z');

const PAGE = [
  '| Model | Input | Output | Cached input |',
  '| --- | --- | --- | --- |',
  '| gpt-4o | $2.50 | $10.00 | - |',
  '| gpt-4o-mini | $0.15 | $0.60 | - |',
  '| gpt-6-luna | $0.10 | $0.50 | - |',
  '| gpt-6.2-sol | $2.00 | $10.00 | - |',
  '| gpt-6.2-astra | $8.00 | $40.00 | - |',
  '| text-embedding-3-small | $0.02 | - | - |',
].join('\n');

const thinking = { litellm_provider: 'openai', mode: 'chat', supports_vision: true, supports_reasoning: true, max_output_tokens: 128_000 };
const FEED = {
  'gpt-4o': { litellm_provider: 'openai', mode: 'chat', supports_vision: true, deprecation_date: '2027-01-14', successor_model: 'gpt-6-luna' },
  'gpt-4o-mini': { litellm_provider: 'openai', mode: 'chat', supports_vision: true, deprecation_date: '2027-01-14', successor_model: 'gpt-6-luna' },
  'gpt-6-luna': thinking,
  'gpt-6.2-sol': thinking,
  'gpt-6.2-astra': thinking,
  'o4-mini': { ...thinking, deprecation_date: '2026-10-23', successor_model: 'gpt-6.2-sol' },
  'text-embedding-3-small': { litellm_provider: 'openai', mode: 'embedding' },
  'gpt-4o-mini-transcribe': { litellm_provider: 'openai', mode: 'audio_transcription' },
  'gpt-4o-mini-tts': { litellm_provider: 'openai', mode: 'audio_speech', deprecation_date: '2027-01-06', successor_model: 'gpt-realtime-3' },
  'claude-x': { litellm_provider: 'anthropic', mode: 'chat' },
};
const EFFORTS = {
  data: [
    { id: 'openai/gpt-6-luna', architecture: { input_modalities: ['text', 'image'] }, reasoning: { supported_efforts: ['high', 'medium', 'low', 'none'], default_effort: 'medium' } },
    { id: 'openai/gpt-6.2-sol', reasoning: { supported_efforts: ['max', 'high', 'medium', 'low'], default_effort: 'medium' } },
    { id: 'other/x', reasoning: {} },
    { id: 'openai/gpt-4o' },
  ],
};
const LISTED = ['gpt-4o', 'gpt-4o-mini', 'gpt-6-luna', 'gpt-6.2-sol', 'gpt-6.2-astra', 'text-embedding-3-small', 'gpt-4o-mini-transcribe', 'gpt-4o-mini-tts'];

const json = (body: unknown) => ({ ok: true, status: 200, json: async () => body, text: async () => String(body) }) as unknown as Response;

let listed: string[] = LISTED;
let down: string[] = [];

const answer = async (url: string): Promise<Response> => {
  if (down.some((part) => url.includes(part))) return { ok: false, status: 503 } as Response;
  if (url === PRICING_PAGE_URL) return { ok: true, status: 200, text: async () => PAGE } as unknown as Response;
  if (url === MODEL_FEED_URL) return json(FEED);
  if (url === EFFORT_FEED_URL) return json(EFFORTS);
  return json({ data: listed.map((id, i) => ({ id, created: 1_700_000_000 + i })) });
};

const actor = new Types.ObjectId().toHexString();
const row = (id: string) => OpenAiModelModel.findOne({ model_id: id }).lean();
const runsOn = (kind: 'CHAT' | 'VISION' | 'SPEECH' | 'EMBEDDING', pinned = '', effort?: string, now = NOW) => resolveOpenAiModel({ kind, pinned, effort, fallback: 'fallback-model' }, now);

// Index builds are awaited here so the first sync is not charged for them.
beforeAll(async () => {
  await Promise.all([OpenAiModelModel.init(), OpenAiModelSettingsModel.init(), OpenAiModelPriceModel.init(), AiPromptModel.init(), AskDuncitSettingsModel.init(), IntelSettingsModel.init()]);
}, 60_000);

beforeEach(() => {
  listed = LISTED;
  down = [];
  clearOpenAiModelCache();
  env.mockImplementation(async (key: string) => (key === 'OPENAI_API_KEY' ? 'sk-test' : ''));
  fetchMock.mockReset().mockImplementation(answer);
  globalThis.fetch = fetchMock as unknown as typeof fetch;
});
afterAll(() => {
  globalThis.fetch = realFetch;
});

describe('sync', () => {
  it('stores what the sources say about every listed model', async () => {
    await syncOpenAiModels();
    expect(await OpenAiModelModel.countDocuments()).toBe(LISTED.length);
    expect(await row('gpt-6-luna')).toMatchObject({ kinds: ['CHAT', 'VISION', 'REASONING'], efforts: ['none', 'low', 'medium', 'high'], default_effort: 'medium', input_per_1m: 0.1, output_per_1m: 0.5, price_source: 'OPENAI' });
    expect(await row('gpt-4o-mini')).toMatchObject({ shutdown_date: '2027-01-14', successor: 'gpt-6-luna' });
    const call = fetchMock.mock.calls.find(([url]) => String(url).endsWith('/models') && String(url).includes('api.openai.com'));
    expect(call?.[1].headers).toEqual({ Authorization: 'Bearer sk-test' });
    // No key ever leaves for a source that is not OpenAI.
    for (const [url, init] of fetchMock.mock.calls) if (!String(url).includes('api.openai.com')) expect(init.headers).toEqual({});
  });

  it('chooses a default per kind — the model in use, or the replacement of a closed one — and switches them on', async () => {
    await syncOpenAiModels();
    const settings = await OpenAiModelSettingsModel.findOne({ key: 'default' }).lean();
    expect(settings?.defaults).toEqual({
      CHAT: 'gpt-4o-mini',
      VISION: 'gpt-4o',
      REASONING: 'gpt-6.2-sol',
      EMBEDDING: 'text-embedding-3-small',
      TRANSCRIPTION: 'gpt-4o-mini-transcribe',
      SPEECH: 'gpt-4o-mini-tts',
    });
    const on = (await OpenAiModelModel.find({ enabled: true }).lean()).map((m) => m.model_id).sort((a, b) => a.localeCompare(b));
    expect(on).toEqual(['gpt-4o', 'gpt-4o-mini', 'gpt-4o-mini-transcribe', 'gpt-4o-mini-tts', 'gpt-6.2-sol', 'text-embedding-3-small']);
  });

  it('starts from the model the Tech portal entry names', async () => {
    env.mockImplementation(async (key: string) => ({ OPENAI_API_KEY: 'sk-test', OPENAI_MODEL: 'gpt-6-luna' })[key] ?? '');
    await syncOpenAiModels();
    expect((await runsOn('CHAT')).model).toBe('gpt-6-luna');
  });

  it('lets shipped pins follow the default once, and keeps every other choice', async () => {
    await AiPromptModel.create([
      { key: 'p.shipped', kind: 'CODE', name: 'Shipped', content: 'x', target_model: 'gpt-4o-mini' },
      { key: 'p.claude', kind: 'CODE', name: 'Claude', content: 'x', target_model: 'claude-opus-5-5' },
      { key: 'p.mine', kind: 'AI', name: 'Mine', content: 'x', target_model: 'gpt-6.2-astra' },
    ]);
    await AskDuncitSettingsModel.create({ key: 'default', default_model: 'gpt-4o', evaluator_model: 'gpt-6-luna', transcription_model: 'gpt-4o-mini-transcribe', speech_model: 'gpt-4o-mini-tts' });
    await IntelSettingsModel.create({ key: 'default', sections: { models: [{ id: 'gpt-4o', enabled: true }, { id: 'gpt-4o-mini', enabled: true }], media: { vision_model: 'gpt-4o-mini', max_file_mb: 5 } } });

    await syncOpenAiModels();
    const pin = async (key: string) => (await AiPromptModel.findOne({ key }).lean())?.target_model;
    expect([await pin('p.shipped'), await pin('p.claude'), await pin('p.mine')]).toEqual(['', 'claude-opus-5-5', 'gpt-6.2-astra']);
    expect(await AskDuncitSettingsModel.findOne().lean()).toMatchObject({ default_model: '', evaluator_model: 'gpt-6-luna', transcription_model: '', speech_model: '' });
    expect((await IntelSettingsModel.findOne().lean())?.sections).toEqual({ models: [], media: { vision_model: '', max_file_mb: 5 } });
    // What was pinned stays offered.
    expect(await row('gpt-6.2-astra')).toMatchObject({ enabled: true });
    expect(await row('gpt-6-luna')).toMatchObject({ enabled: true });

    await AiPromptModel.updateOne({ key: 'p.shipped' }, { $set: { target_model: 'gpt-4o-mini' } });
    await syncOpenAiModels();
    expect(await pin('p.shipped')).toBe('gpt-4o-mini');
  });

  it('never touches a switch or an effort, and marks a model OpenAI stopped listing', async () => {
    await syncOpenAiModels();
    await openAiModelService.setEnabled('gpt-6-luna', true, actor);
    await openAiModelService.setEffort('gpt-6-luna', 'low', actor);
    listed = LISTED.filter((id) => id !== 'gpt-6.2-astra');
    await syncOpenAiModels();
    expect(await row('gpt-6-luna')).toMatchObject({ enabled: true, effort: 'low', available: true });
    expect(await row('gpt-6.2-astra')).toMatchObject({ available: false });
  });

  it('keeps known prices and says which source was down', async () => {
    await syncOpenAiModels();
    down = ['developers.openai.com', 'githubusercontent', 'openrouter'];
    await syncOpenAiModels();
    expect(await row('gpt-6-luna')).toMatchObject({ output_per_1m: 0.5, kinds: ['CHAT', 'VISION', 'REASONING'], efforts: ['none', 'low', 'medium', 'high'] });
    const catalog = await openAiModelService.catalog();
    expect(catalog.source_errors).toHaveLength(3);
    expect(catalog.source_errors[0]).toContain('HTTP 503');
  });

  it('reports OpenAI being down and keeps the last list', async () => {
    await syncOpenAiModels();
    down = ['api.openai.com'];
    await expect(syncOpenAiModels()).rejects.toThrow(/HTTP 503/);
    expect(await OpenAiModelModel.countDocuments({ available: true })).toBe(LISTED.length);
    expect((await openAiModelService.catalog()).sync_error).toContain('503');

    down = [];
    fetchMock.mockImplementation(async (url: string) => (url.includes('api.openai.com') ? json({ data: [] }) : answer(url)));
    await expect(syncOpenAiModels()).rejects.toThrow(/empty model list/);
    fetchMock.mockRejectedValue(new Error('offline'));
    await expect(syncOpenAiModels()).rejects.toThrow(/unreachable/);
  });

  it('needs a key', async () => {
    env.mockResolvedValue('');
    await expect(syncOpenAiModels()).rejects.toThrow(/No OpenAI API key/);
    expect(await openAiModelService.catalog()).toMatchObject({ configured: false, total: 0 });
  });

  it('reads the live sources again only when the list is old, and once at a time', async () => {
    await Promise.all([syncOpenAiModels(), syncOpenAiModels()]);
    expect(fetchMock).toHaveBeenCalledTimes(4);
    await syncIfStale();
    expect(fetchMock).toHaveBeenCalledTimes(4);
    await OpenAiModelSettingsModel.updateOne({ key: 'default' }, { $set: { synced_at: new Date(Date.now() - 2 * 60 * 60 * 1000) } });
    await openAiModelService.catalog();
    expect(fetchMock).toHaveBeenCalledTimes(8);
  });
});

describe('what a call runs on', () => {
  beforeEach(() => syncOpenAiModels());

  it('runs an unpinned call on the default of its kind, with the effort set on it', async () => {
    expect(await runsOn('CHAT')).toEqual({ model: 'gpt-4o-mini', effort: '', reasoning: false, maxOutputTokens: null });
    await openAiModelService.setDefault('CHAT', 'gpt-6-luna', actor);
    await openAiModelService.setEffort('gpt-6-luna', 'low', actor);
    expect(await runsOn('CHAT')).toEqual({ model: 'gpt-6-luna', effort: 'low', reasoning: true, maxOutputTokens: 128_000 });
    expect((await runsOn('CHAT', '', 'high')).effort).toBe('high');
    expect((await runsOn('CHAT', '', 'max')).effort).toBe('low');
  });

  it('keeps a pinned model that is on, and one the catalogue does not know', async () => {
    expect((await runsOn('CHAT', 'gpt-4o')).model).toBe('gpt-4o');
    expect((await runsOn('CHAT', 'ft:gpt-mine')).model).toBe('ft:gpt-mine');
  });

  it('replaces a pinned model that is off, or closed, by the default — but never an embedding', async () => {
    expect((await runsOn('CHAT', 'gpt-6.2-astra')).model).toBe('gpt-4o-mini');
    const after = new Date('2027-02-01T00:00:00Z');
    expect((await runsOn('VISION', 'gpt-4o-mini', undefined, after)).model).toBe('gpt-6-luna');
    await OpenAiModelModel.updateOne({ model_id: 'text-embedding-3-small' }, { $set: { enabled: false } });
    clearOpenAiModelCache();
    expect((await runsOn('EMBEDDING', 'text-embedding-3-small')).model).toBe('text-embedding-3-small');
  });

  it('moves a closed default to the replacement OpenAI names, when it is of the same kind', async () => {
    const after = new Date('2027-02-01T00:00:00Z');
    expect((await runsOn('CHAT', '', undefined, after)).model).toBe('gpt-6-luna');
    // gpt-realtime-3 cannot read text aloud on the speech endpoint, so nothing replaces it.
    expect((await runsOn('SPEECH', '', undefined, after)).model).toBe('gpt-4o-mini-tts');
  });

  it('falls back to what ran before while there is no default', async () => {
    await OpenAiModelSettingsModel.updateOne({ key: 'default' }, { $set: { defaults: {} } });
    clearOpenAiModelCache();
    expect((await runsOn('CHAT')).model).toBe('fallback-model');
    expect((await runsOn('CHAT', 'gpt-6.2-astra')).model).toBe('gpt-6.2-astra');
  });
});

describe('the Tech portal', () => {
  beforeEach(() => syncOpenAiModels());

  it('lists models with their price, warnings and place in the product', async () => {
    const page = await openAiModelService.table({ filters: [{ field: 'kinds', op: 'eq', value: 'REASONING' }], sort_by: 'output_per_1m', sort_dir: 'desc' });
    expect(page.rows.map((r) => r.id)).toEqual(['gpt-6.2-astra', 'gpt-6.2-sol', 'gpt-6-luna']);
    expect(page.rows[0]).toMatchObject({ high_cost: true, times_default: 66.7, default_for: [] });
    expect(page.rows[0].warnings.map((w) => w.code)).toEqual(['HIGH_COST']);
    expect(page.rows[1].default_for).toEqual(['REASONING']);
  });

  it('counts where a model is pinned', async () => {
    await AiPromptModel.create({ key: 'p.x', kind: 'AI', name: 'X', content: 'x', target_model: 'gpt-6-luna' });
    const { rows } = await openAiModelService.table({ search: 'gpt-6-luna' });
    expect(rows.find((r) => r.id === 'gpt-6-luna')?.pinned_in).toBe(1);
  });

  it('offers switched-on models of one kind with the default, and drops a closed one', async () => {
    await openAiModelService.setEnabled('gpt-6-luna', true, actor);
    const options = await openAiModelService.options('VISION');
    expect(options.default_model).toBe('gpt-4o');
    expect(options.options.map((o) => o.id).sort((a, b) => a.localeCompare(b))).toEqual(['gpt-4o', 'gpt-4o-mini', 'gpt-6-luna', 'gpt-6.2-sol']);
    await OpenAiModelModel.updateOne({ model_id: 'gpt-4o-mini' }, { $set: { shutdown_date: '2020-01-01' } });
    expect((await openAiModelService.options('VISION')).options.map((o) => o.id)).not.toContain('gpt-4o-mini');
    expect((await openAiModelService.options('IMAGE')).default_model).toBe('');
  });

  it('refuses to switch off a default or to switch on a closed or missing model', async () => {
    await expect(openAiModelService.setEnabled('gpt-4o', false, actor)).rejects.toThrow(/Choose another default first/);
    await OpenAiModelModel.updateOne({ model_id: 'gpt-6.2-astra' }, { $set: { shutdown_date: '2020-01-01', successor: 'gpt-7' } });
    await expect(openAiModelService.setEnabled('gpt-6.2-astra', true, actor)).rejects.toThrow(/shut gpt-6.2-astra down on 2020-01-01.*gpt-7/);
    await OpenAiModelModel.updateOne({ model_id: 'gpt-6-luna' }, { $set: { available: false } });
    await expect(openAiModelService.setEnabled('gpt-6-luna', true, actor)).rejects.toThrow(/not in the list/);
    await expect(openAiModelService.setEnabled('nope', true, actor)).rejects.toThrow(/not found/);
    expect(await openAiModelService.setEnabled('gpt-6.2-sol', true, actor)).toMatchObject({ enabled: true });
  });

  it('takes an effort the model supports, or none, and no other', async () => {
    expect(await openAiModelService.setEffort('gpt-6.2-sol', 'max', actor)).toMatchObject({ effort: 'max' });
    expect((await openAiModelService.setEffort('gpt-6.2-sol', 'max', actor)).warnings.map((w) => w.code)).toEqual(['HIGH_EFFORT']);
    expect(await openAiModelService.setEffort('gpt-6.2-sol', '', actor)).toMatchObject({ effort: '' });
    await expect(openAiModelService.setEffort('gpt-6.2-sol', 'none', actor)).rejects.toThrow(/It takes: low, medium, high, max/);
    await expect(openAiModelService.setEffort('gpt-4o', 'low', actor)).rejects.toThrow(/takes no effort/);
    await expect(openAiModelService.setEffort('gpt-6.2-sol', 'huge', actor)).rejects.toThrow(/does not support/);
  });

  it('chooses a default only among models of that kind, and switches it on', async () => {
    const catalog = await openAiModelService.setDefault('CHAT', 'gpt-6-luna', actor);
    expect(catalog.defaults.find((d) => d.kind === 'CHAT')).toMatchObject({ model: 'gpt-6-luna', runs_on: 'gpt-6-luna', details: { enabled: true } });
    await expect(openAiModelService.setDefault('EMBEDDING', 'gpt-6-luna', actor)).rejects.toThrow(/cannot be used for EMBEDDING/);
    await expect(openAiModelService.setDefault('OTHER', 'gpt-6-luna', actor)).rejects.toThrow(/has no default/);
    await OpenAiModelModel.updateOne({ model_id: 'gpt-6.2-astra' }, { $set: { available: false } });
    await expect(openAiModelService.setDefault('CHAT', 'gpt-6.2-astra', actor)).rejects.toThrow(/not in the list/);
  });

  it('moves the high-cost mark, within bounds', async () => {
    const saved = await openAiModelService.updateLimits({ high_input_per_1m: 1, high_output_per_1m: 9, shutdown_warn_days: 30 }, actor);
    expect(saved).toMatchObject({ high_input_per_1m: 1, high_output_per_1m: 9, shutdown_warn_days: 30 });
    expect((await openAiModelService.options('VISION')).options.find((o) => o.id === 'gpt-4o')).toMatchObject({ high_cost: true });
    await expect(openAiModelService.updateLimits({ high_input_per_1m: 0, high_output_per_1m: 9, shutdown_warn_days: 30 }, actor)).rejects.toThrow(/Validation failed/);
  });

  it('puts live rates on the rate card and never over one somebody typed', async () => {
    const card = async (model: string) => OpenAiModelPriceModel.findOne({ model }).lean();
    expect(await card('gpt-4o')).toMatchObject({ input_per_1m: 2.5, output_per_1m: 10, source: 'LIVE' });
    expect(await card('text-embedding-3-small')).toMatchObject({ input_per_1m: 0.02, output_per_1m: 0 });
    expect(await card('gpt-6.2-astra')).toBeNull();

    await openAiUsageService.upsertPrice({ model: 'gpt-4o', input_per_1m: 1, output_per_1m: 2 });
    await openAiModelService.sync();
    expect(await card('gpt-4o')).toMatchObject({ input_per_1m: 1, output_per_1m: 2, source: 'MANUAL' });

    // Rows from before `source`: a typed one is kept, a seeded one follows.
    await OpenAiModelPriceModel.collection.updateOne({ model: 'gpt-4o' }, { $unset: { source: '' } });
    await OpenAiModelPriceModel.collection.updateOne({ model: 'gpt-4o-mini' }, { $unset: { source: '' } });
    await openAiModelService.sync();
    expect((await card('gpt-4o'))?.input_per_1m).toBe(1);
    expect((await card('gpt-4o-mini'))?.source).toBe('LIVE');
    const prices = await openAiUsageService.prices();
    expect(prices.find((p) => p.model === 'gpt-4o')?.source).toBe('MANUAL');
  });
});

describe('Duncit Intel', () => {
  const settings = (over: Partial<typeof INTEL_SETTINGS_DEFAULTS> = {}) => ({ ...structuredClone(INTEL_SETTINGS_DEFAULTS), ...over });

  it('offers every switched-on chat model, with the default for reading images selected', async () => {
    await syncOpenAiModels();
    const models = await intelModels(settings(), NOW);
    expect(models.map((m) => m.id)).toEqual(['gpt-6.2-sol', 'gpt-4o-mini', 'gpt-4o']);
    expect(models.filter((m) => m.is_default).map((m) => m.id)).toEqual(['gpt-4o']);
    await openAiModelService.setEnabled('gpt-6-luna', true, actor);
    expect((await intelModels(settings(), NOW)).map((m) => m.id)).toContain('gpt-6-luna');
    expect(await pickModel('gpt-6-luna', settings())).toBe('gpt-6-luna');
    expect(await pickModel('gpt-6.2-astra', settings())).toBe('gpt-4o');
    expect(await intelDeepThinkModel(models, NOW)).toBe('gpt-6.2-sol');
  });

  it('keeps Intel’s own label, off switch, default and Gemini models', async () => {
    await syncOpenAiModels();
    const own = settings({
      models: [
        { id: 'gpt-4o', label: 'Omni', enabled: true, is_default: false },
        { id: 'gpt-4o-mini', label: 'Mini', enabled: false, is_default: false },
        { id: 'gpt-6.2-sol', label: 'Sol', enabled: true, is_default: true },
        { id: 'gemini-2.5-pro', label: 'Gemini', enabled: true, is_default: false },
        { id: 'gpt-6.2-astra', label: 'Astra', enabled: true, is_default: false },
      ],
    });
    expect(await intelModels(own, NOW)).toEqual([
      { id: 'gpt-6.2-sol', label: 'Sol', enabled: true, is_default: true },
      { id: 'gpt-4o', label: 'Omni', enabled: true, is_default: false },
      { id: 'gemini-2.5-pro', label: 'Gemini', enabled: true, is_default: false },
    ]);
    expect(await intelDefaultModel(own)).toBe('gpt-6.2-sol');
  });

  it('works before the catalogue was ever read', async () => {
    expect(await intelModels(settings())).toEqual([{ id: 'gpt-4o', label: 'gpt-4o', enabled: true, is_default: true }]);
    const own = settings({ models: [{ id: 'gpt-x', label: 'X', enabled: true, is_default: true }] });
    expect(await intelDefaultModel(own)).toBe('gpt-x');
    expect(await intelDeepThinkModel([])).toBe('');
  });
});

describe('who may do what', () => {
  const { Query, Mutation } = openAiModelResolvers;
  const as = (...roles: string[]) => makeContext({ roles });

  beforeEach(() => syncOpenAiModels());

  it('lets Tech manage and every console with a picker read its options', async () => {
    await expect(Query.openAiModelCatalog(null, {}, as('TECH_MANAGER'))).resolves.toMatchObject({ configured: true });
    await expect(Query.openAiModelsTable(null, {}, as('SUPER_ADMIN'))).resolves.toMatchObject({ total: LISTED.length });
    for (const role of ['AI_MANAGER', 'INTEL_MANAGER', 'TECH_MANAGER']) {
      await expect(Query.openAiModelOptions(null, { kind: 'CHAT' }, as(role))).resolves.toMatchObject({ kind: 'CHAT' });
    }
    await expect(Mutation.setOpenAiModelEnabled(null, { model: 'gpt-6-luna', enabled: true }, as('TECH_MANAGER'))).resolves.toMatchObject({ enabled: true });
    await expect(Mutation.setOpenAiModelEffort(null, { model: 'gpt-6-luna', effort: 'low' }, as('TECH_MANAGER'))).resolves.toMatchObject({ effort: 'low' });
    await expect(Mutation.setOpenAiDefaultModel(null, { kind: 'CHAT', model: 'gpt-6-luna' }, as('TECH_MANAGER'))).resolves.toBeTruthy();
    await expect(Mutation.updateOpenAiModelLimits(null, { input: { high_input_per_1m: 2, high_output_per_1m: 9, shutdown_warn_days: 5 } }, as('TECH_MANAGER'))).resolves.toBeTruthy();
    await expect(Mutation.syncOpenAiModels(null, {}, as('TECH_MANAGER'))).resolves.toBeTruthy();
  });

  it('refuses everybody else', () => {
    for (const ctx of [as('AI_MANAGER'), as('USER')]) {
      expect(() => Query.openAiModelCatalog(null, {}, ctx)).toThrow();
      expect(() => Query.openAiModelsTable(null, {}, ctx)).toThrow();
      expect(() => Mutation.syncOpenAiModels(null, {}, ctx)).toThrow();
      expect(() => Mutation.setOpenAiModelEnabled(null, { model: 'gpt-4o', enabled: false }, ctx)).toThrow();
      expect(() => Mutation.setOpenAiModelEffort(null, { model: 'gpt-4o', effort: '' }, ctx)).toThrow();
      expect(() => Mutation.setOpenAiDefaultModel(null, { kind: 'CHAT', model: 'gpt-4o' }, ctx)).toThrow();
      expect(() => Mutation.updateOpenAiModelLimits(null, { input: { high_input_per_1m: 2, high_output_per_1m: 9, shutdown_warn_days: 5 } }, ctx)).toThrow();
    }
    expect(() => Query.openAiModelOptions(null, { kind: 'CHAT' }, as('USER'))).toThrow();
  });
});
