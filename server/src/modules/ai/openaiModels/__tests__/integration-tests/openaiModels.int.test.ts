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
jest.mock('@utils/clusterJob', () => ({ startClusterJob: jest.fn() }));

import { Types } from 'mongoose';
import { makeContext } from '@test/harness';
import { getRuntimeEnvValue } from '@config/runtimeEnv';
import { AskDuncitSettingsModel } from '@modules/ai/askDuncit/settings/askDuncitSettings.model';
import { intelDeepThinkModel, intelModels, pickModel } from '@modules/ai/intel/settings/intel.modelChoice';
import { INTEL_SETTINGS_DEFAULTS } from '@modules/ai/intel/settings/intelSettings.defaults';
import { IntelSettingsModel } from '@modules/ai/intel/settings/intelSettings.model';
import { OpenAiModelPriceModel } from '@modules/ai/openaiUsage/openaiUsage.model';
import { openAiUsageService } from '@modules/ai/openaiUsage/openaiUsage.service';
import { AiPromptModel } from '@modules/ai/prompt/prompt.model';
import { OpenAiModelModel, OpenAiModelSettingsModel } from '../../openaiModels.model';
import { clearOpenAiModelCache, resolveOpenAiModel } from '../../openaiModels.resolve';
import { openAiModelResolvers } from '../../openaiModels.resolver';
import { openAiModelService } from '../../openaiModels.service';
import type { IOpenAiModel } from '../../openaiModels.model';
import { EFFORT_FEED_URL, MODEL_FEED_URL, PRICING_PAGE_URL } from '../../openaiModels.sources';
import { seedFor, startOpenAiModelSync, syncIfStale, syncOpenAiModels } from '../../openaiModels.sync';
import { startClusterJob, type ClusterJob } from '@utils/clusterJob';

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

  it('leaves the model somebody chose, and one that is not the shipped list, alone', async () => {
    await AskDuncitSettingsModel.create({ key: 'default', default_model: 'gpt-6-luna', evaluator_model: '', transcription_model: 'whisper-1', speech_model: 'tts-1', roles: [{ role_key: 'MEMBER', model: 'gpt-6.2-sol' }] });
    await IntelSettingsModel.create({ key: 'default', sections: { models: [{ id: 'gpt-6-luna', enabled: true }, { id: 'gpt-6.2-astra', enabled: false }], media: { vision_model: 'gpt-6-luna' } } });
    await syncOpenAiModels();
    expect(await AskDuncitSettingsModel.findOne().lean()).toMatchObject({ default_model: 'gpt-6-luna', transcription_model: 'whisper-1', speech_model: 'tts-1' });
    expect((await IntelSettingsModel.findOne().lean())?.sections).toMatchObject({ models: [{ id: 'gpt-6-luna' }, { id: 'gpt-6.2-astra' }], media: { vision_model: 'gpt-6-luna' } });
    // A role's own model is in use; one Intel has switched off is not.
    expect(await row('gpt-6.2-sol')).toMatchObject({ enabled: true });
    expect(await row('gpt-6.2-astra')).toMatchObject({ enabled: false });
  });

  it('leaves Intel settings without a model or media section as they are', async () => {
    await IntelSettingsModel.create({ key: 'default', sections: { general: { app_title: 'Intel' } } });
    await syncOpenAiModels();
    expect((await IntelSettingsModel.findOne().lean())?.sections).toEqual({ general: { app_title: 'Intel' } });
  });

  it('chooses no default from models that cannot do the work, and one as soon as OpenAI lists it', async () => {
    listed = ['sora-9'];
    await syncOpenAiModels();
    const before = await openAiModelService.catalog();
    expect(before.defaults.map((d) => [d.model, d.runs_on, d.details])).toEqual(Array(6).fill(['', '', null]));
    expect(await OpenAiModelModel.countDocuments({ enabled: true })).toBe(0);
    expect(await OpenAiModelPriceModel.countDocuments()).toBe(0);

    listed = LISTED;
    await syncOpenAiModels();
    const after = await openAiModelService.catalog();
    expect(after.defaults.find((d) => d.kind === 'EMBEDDING')).toMatchObject({ model: 'text-embedding-3-small', details: { enabled: true } });
    expect(await row('gpt-4o-mini')).toMatchObject({ enabled: true });
  });

  it('never makes a model the default of a kind it is not', async () => {
    fetchMock.mockImplementation(async (url: string) => (url === MODEL_FEED_URL ? json({ ...FEED, 'gpt-4o-mini-tts': { litellm_provider: 'openai', mode: 'realtime' } }) : answer(url)));
    await syncOpenAiModels();
    expect((await OpenAiModelSettingsModel.findOne().lean())?.defaults).not.toHaveProperty('SPEECH');
  });

  it('says why when it cannot read OpenAI again for a list that is old', async () => {
    await syncOpenAiModels();
    await OpenAiModelSettingsModel.updateOne({ key: 'default' }, { $set: { synced_at: new Date(0) } });
    down = ['api.openai.com'];
    const catalog = await openAiModelService.catalog();
    expect(catalog.sync_error).toContain('HTTP 503');
    expect(catalog.total).toBe(LISTED.length);
  });

  it('keeps the time of the last prices when none came this time', async () => {
    await syncOpenAiModels();
    const { price_synced_at } = await openAiModelService.catalog();
    down = ['developers.openai.com'];
    await syncOpenAiModels();
    expect((await openAiModelService.catalog()).price_synced_at).toBe(price_synced_at);
  });

  it('runs twice a day on its own, and does nothing without a key', async () => {
    startOpenAiModelSync();
    const job = (startClusterJob as unknown as jest.Mock).mock.calls[0][0] as ClusterJob;
    expect(job).toMatchObject({ component: 'openai-models', intervalMs: 12 * 60 * 60 * 1000 });
    env.mockResolvedValue('');
    await job.run();
    expect(fetchMock).not.toHaveBeenCalled();
    env.mockImplementation(async (key: string) => (key === 'OPENAI_API_KEY' ? 'sk-test' : ''));
    await job.run();
    expect(await OpenAiModelModel.countDocuments()).toBe(LISTED.length);
    // Read a moment ago: the next run has nothing to do.
    fetchMock.mockClear();
    await job.run();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('reads the list from the entry’s own base address', async () => {
    env.mockImplementation(async (key: string) => ({ OPENAI_API_KEY: 'sk-test', OPENAI_BASE_URL: 'https://proxy.example/v1/' })[key] ?? '');
    await syncOpenAiModels();
    expect(fetchMock.mock.calls.map(([url]) => url)).toContain('https://proxy.example/v1/models');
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

describe('seedFor', () => {
  const models = (rows: Record<string, Partial<IOpenAiModel>>) => new Map(Object.entries(rows).map(([id, r]) => [id, { model_id: id, available: true, shutdown_date: '', successor: '', ...r } as IOpenAiModel]));

  it('follows the replacements OpenAI names, from the list or the feed, to one that is served', () => {
    const closed = models({ a: { available: false, successor: 'b' }, b: { shutdown_date: '2020-01-01' }, c: {} });
    expect(seedFor('a', closed, new Map([['b', { successor_model: 'c' }]]), NOW)).toBe('c');
    expect(seedFor('c', closed, new Map(), NOW)).toBe('c');
  });

  it('chooses nothing when no replacement is served, or they name each other', () => {
    expect(seedFor('gone', models({}), new Map(), NOW)).toBe('');
    expect(seedFor('a', models({ a: { available: false, successor: 'b' }, b: { available: false, successor: 'a' } }), new Map(), NOW)).toBe('');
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

  it('uses the cheapest switched-on model when nothing replaces a closed default', async () => {
    await OpenAiModelModel.updateOne({ model_id: 'gpt-4o-mini' }, { $set: { shutdown_date: '2026-01-01', successor: '' } });
    await OpenAiModelModel.updateOne({ model_id: 'gpt-4o' }, { $set: { output_per_1m: null } });
    await openAiModelService.setEnabled('gpt-6-luna', true, actor);
    expect((await runsOn('CHAT')).model).toBe('gpt-6-luna');
    await OpenAiModelModel.updateMany({ model_id: { $nin: ['gpt-4o', 'gpt-4o-mini', 'gpt-6.2-sol'] } }, { $set: { enabled: false } });
    await OpenAiModelModel.updateOne({ model_id: 'gpt-6.2-astra' }, { $set: { enabled: true, output_per_1m: null } });
    clearOpenAiModelCache();
    // A model without a known price is the last one taken.
    expect((await runsOn('CHAT')).model).toBe('gpt-6.2-sol');
  });

  it('runs as asked while the catalogue cannot be read, and never fails the call', async () => {
    const broken = jest.spyOn(OpenAiModelModel, 'find').mockImplementation(() => {
      throw new Error('db down');
    });
    clearOpenAiModelCache();
    expect(await runsOn('CHAT', 'gpt-5-mini')).toEqual({ model: 'gpt-5-mini', effort: '', reasoning: true, maxOutputTokens: null });
    expect(await resolveOpenAiModel({ kind: 'CHAT', fallback: 'fallback-model' })).toMatchObject({ model: 'fallback-model', reasoning: false });
    broken.mockRestore();
    expect((await resolveOpenAiModel({ kind: 'CHAT', fallback: 'fallback-model' })).model).toBe('gpt-4o-mini');
  });

  it('keeps a pinned model OpenAI closed without a replacement while there is no default', async () => {
    await OpenAiModelSettingsModel.updateOne({ key: 'default' }, { $set: { defaults: {} } });
    await OpenAiModelModel.updateOne({ model_id: 'gpt-4o' }, { $set: { shutdown_date: '2020-01-01', successor: '' } });
    clearOpenAiModelCache();
    expect((await runsOn('CHAT', 'gpt-4o')).model).toBe('gpt-4o');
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

  it('compares nothing with a default that is not chosen, and shows a model without dates', async () => {
    await OpenAiModelSettingsModel.updateOne({ key: 'default' }, { $set: { defaults: {} } });
    await OpenAiModelModel.updateOne({ model_id: 'gpt-4o' }, { $set: { released_at: null } });
    await OpenAiModelModel.updateOne({ model_id: 'gpt-6-luna' }, { $set: { kinds: ['OTHER'] } });
    const { rows } = await openAiModelService.table();
    expect(rows.find((r) => r.id === 'gpt-4o')).toMatchObject({ times_default: null, released_at: null, shutdown_date: '2027-01-14' });
    expect(rows.find((r) => r.id === 'gpt-6-luna')).toMatchObject({ times_default: null, shutdown_date: null, successor: null, updated_by_name: null });
    expect(rows.find((r) => r.id === 'gpt-6.2-sol')?.released_at).toMatch(/^2023-/);
  });

  it('describes the models a console keeps of its own', async () => {
    const found = await openAiModelService.describe(['gpt-6-luna', 'gemini-2.5-pro']);
    expect([...found.keys()]).toEqual(['gpt-6-luna']);
    expect(found.get('gpt-6-luna')).toMatchObject({ efforts: ['none', 'low', 'medium', 'high'], output_per_1m: 0.5, pinned_in: 0 });
    expect((await openAiModelService.describe([])).size).toBe(0);
  });

  it('stops offering a model without touching its rate', async () => {
    await openAiModelService.setEnabled('gpt-6-luna', true, actor);
    expect(await OpenAiModelPriceModel.findOne({ model: 'gpt-6-luna' }).lean()).toMatchObject({ output_per_1m: 0.5 });
    expect(await openAiModelService.setEnabled('gpt-6-luna', false, actor)).toMatchObject({ id: 'gpt-6-luna', enabled: false });
    expect((await openAiModelService.options('CHAT')).options.map((o) => o.id)).not.toContain('gpt-6-luna');
    expect(await OpenAiModelPriceModel.findOne({ model: 'gpt-6-luna' }).lean()).toMatchObject({ output_per_1m: 0.5 });
  });

  it('refuses a model the catalogue does not have', async () => {
    await expect(openAiModelService.setEffort('nope', '', actor)).rejects.toThrow(/not found/);
    await expect(openAiModelService.setDefault('CHAT', 'nope', actor)).rejects.toThrow(/not found/);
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

    // Nothing to write when every rate on offer was typed.
    const write = jest.spyOn(OpenAiModelPriceModel, 'bulkWrite');
    await openAiUsageService.applyLiveRates([{ model: 'gpt-4o', input_per_1m: 99, output_per_1m: 99 }]);
    expect(write).not.toHaveBeenCalled();
    write.mockRestore();
    expect((await card('gpt-4o'))?.input_per_1m).toBe(1);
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
    expect(await pickModel('', own)).toBe('gpt-6.2-sol');
  });

  it('falls back to its own list when no chat model is switched on', async () => {
    await syncOpenAiModels();
    await OpenAiModelModel.updateMany({ kinds: 'CHAT' }, { $set: { enabled: false } });
    clearOpenAiModelCache();
    expect((await intelModels(settings(), NOW)).map((m) => m.id)).toEqual(['gpt-4o']);
  });

  it('starts on the newest model when none of the defaults is on offer, whatever has no date', async () => {
    await syncOpenAiModels();
    await OpenAiModelModel.updateMany({ model_id: { $in: ['gpt-4o', 'gpt-4o-mini'] } }, { $set: { enabled: false } });
    await OpenAiModelModel.updateOne({ model_id: 'gpt-6.2-sol' }, { $set: { released_at: null } });
    await openAiModelService.setEnabled('gpt-6-luna', true, actor);
    await OpenAiModelSettingsModel.updateOne({ key: 'default' }, { $set: { defaults: {} } });
    clearOpenAiModelCache();
    const models = await intelModels(settings(), NOW);
    expect(models.map((m) => [m.id, m.is_default])).toEqual([['gpt-6-luna', true], ['gpt-6.2-sol', false]]);
    await OpenAiModelModel.updateOne({ model_id: 'gpt-6-luna' }, { $set: { released_at: null } });
    clearOpenAiModelCache();
    expect((await intelModels(settings(), NOW)).filter((m) => m.is_default)).toHaveLength(1);
  });

  it('offers Deep think on a reasoning model it has, and not at all without one', async () => {
    await syncOpenAiModels();
    const option = (id: string) => ({ id, label: id, enabled: true, is_default: false });
    expect(await intelDeepThinkModel([option('gpt-4o'), option('gpt-6-luna')], NOW)).toBe('gpt-6-luna');
    expect(await intelDeepThinkModel([option('gpt-4o'), option('gemini-2.5-pro')], NOW)).toBe('');
  });

  it('works before the catalogue was ever read', async () => {
    expect(await intelModels(settings())).toEqual([{ id: 'gpt-4o', label: 'gpt-4o', enabled: true, is_default: true }]);
    const own = settings({ models: [{ id: 'gpt-x', label: 'X', enabled: true, is_default: true }] });
    expect(await pickModel('gone', own)).toBe('gpt-x');
    const unmarked = settings({ models: [{ id: 'gpt-y', label: 'Y', enabled: true, is_default: false }] });
    expect(await pickModel('', unmarked)).toBe('gpt-y');
    expect(await intelDeepThinkModel([])).toBe('');
    const broken = jest.spyOn(OpenAiModelModel, 'find').mockImplementation(() => {
      throw new Error('db down');
    });
    clearOpenAiModelCache();
    expect(await intelDeepThinkModel([{ id: 'gpt-x', label: 'X', enabled: true, is_default: true }])).toBe('');
    expect(await pickModel('gpt-x', own)).toBe('gpt-x');
    broken.mockRestore();
  });
});

describe('who may do what', () => {
  const { Query, Mutation } = openAiModelResolvers;
  const as = (...roles: string[]) => makeContext({ roles });

  beforeEach(() => syncOpenAiModels());

  it('lets Tech manage and every console with a picker read its options', async () => {
    await expect(Query.openAiModelCatalog(null, {}, as('TECH_MANAGER'))).resolves.toMatchObject({ configured: true });
    await expect(Query.openAiModelsTable(null, {}, as('SUPER_ADMIN'))).resolves.toMatchObject({ total: LISTED.length });
    // CRM_MANAGER: the AI Call dialog lets the agent pick the model the call's agent speaks with.
    for (const role of ['AI_MANAGER', 'INTEL_MANAGER', 'TECH_MANAGER', 'CRM_MANAGER']) {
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
    expect(() => Mutation.setOpenAiModelEnabled(null, { model: 'gpt-4o', enabled: false }, as('CRM_MANAGER'))).toThrow();
  });
});
