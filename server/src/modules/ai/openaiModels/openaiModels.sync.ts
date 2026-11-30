import { GraphQLError } from 'graphql';
import { getRuntimeEnvValue } from '@config/runtimeEnv';
import { logs } from '@observability/log';
import { openAiUsageService } from '@modules/ai/openaiUsage/openaiUsage.service';
import { startClusterJob } from '@utils/clusterJob';
import { describeModel, isShutDown } from './openaiModels.classify';
import { OpenAiModelModel, OpenAiModelSettingsModel, type IOpenAiModel, type IOpenAiModelSettings } from './openaiModels.model';
import { clearShippedPins, pinnedModels } from './openaiModels.pins';
import { clearOpenAiModelCache } from './openaiModels.resolve';
import { readSources, type FeedModel, type ModelSources } from './openaiModels.sources';
import { DEFAULT_KINDS, SEED_DEFAULTS, reasonOf } from './openaiModels.types';

/**
 * Reads the live model list, prices, efforts and shutdown dates into the
 * catalogue. Runs from the Tech portal's button, when its page opens on a list
 * older than an hour, and twice a day.
 *
 * The first sync also chooses a default for every kind (the models the product
 * already ran on, or the replacement OpenAI names for one it closed), switches
 * on every model in use, and lets the places that shipped pinned to a model
 * follow the default from then on.
 */

const HOUR_MS = 60 * 60 * 1000;
const STALE_MS = HOUR_MS;
const JOB_INTERVAL_MS = 12 * HOUR_MS;
const DEFAULT_BASE = 'https://api.openai.com/v1';

export async function openAiCredentials(): Promise<{ apiKey: string; base: string }> {
  const [apiKey, base] = await Promise.all([getRuntimeEnvValue('OPENAI_API_KEY'), getRuntimeEnvValue('OPENAI_BASE_URL')]);
  return { apiKey: apiKey.trim(), base: (base.trim() || DEFAULT_BASE).replace(/\/$/, '') };
}

async function storeModels(sources: ModelSources, now: Date): Promise<void> {
  const previous = new Map((await OpenAiModelModel.find().lean<IOpenAiModel[]>()).map((m) => [m.model_id, m]));
  await OpenAiModelModel.bulkWrite(
    sources.listed.map((listed) => ({
      updateOne: {
        filter: { model_id: listed.id },
        update: {
          $set: { ...describeModel(listed, sources, previous.get(listed.id)), available: true, synced_at: now },
          $setOnInsert: { enabled: false, effort: '' },
        },
        upsert: true,
      },
    })),
    { ordered: false },
  );
  await OpenAiModelModel.updateMany({ model_id: { $nin: sources.listed.map((m) => m.id) } }, { $set: { available: false } });
}

/** The seed while OpenAI serves it, else the replacement OpenAI names, followed until one is served. */
export function seedFor(seed: string, models: ReadonlyMap<string, IOpenAiModel>, feed: ReadonlyMap<string, FeedModel>, now: Date): string {
  const seen = new Set<string>();
  let current = seed;
  while (current && !seen.has(current)) {
    seen.add(current);
    const row = models.get(current);
    if (row?.available && !isShutDown(row, now)) return current;
    current = row?.successor || feed.get(current)?.successor_model || '';
  }
  return '';
}

/** A default for every kind that has none yet. Returns the ones it chose. */
async function chooseMissingDefaults(settings: IOpenAiModelSettings, sources: ModelSources, now: Date): Promise<string[]> {
  const missing = DEFAULT_KINDS.filter((kind) => !settings.defaults[kind]);
  if (missing.length === 0) return [];
  const models = new Map((await OpenAiModelModel.find().lean<IOpenAiModel[]>()).map((m) => [m.model_id, m]));
  const envModel = (await getRuntimeEnvValue('OPENAI_MODEL')).trim();
  const chosen: Record<string, string> = {};
  for (const kind of missing) {
    const seed = kind === 'CHAT' && envModel ? envModel : SEED_DEFAULTS[kind];
    const id = seedFor(seed, models, sources.feed, now);
    if (models.get(id)?.kinds.includes(kind)) chosen[`defaults.${kind}`] = id;
  }
  if (Object.keys(chosen).length) await OpenAiModelSettingsModel.updateOne({ key: 'default' }, { $set: chosen });
  return Object.values(chosen);
}

/** The first run only: switch on what is in use, then let shipped pins follow the defaults. */
async function firstRun(chosen: readonly string[]): Promise<void> {
  const inUse = [...(await pinnedModels()).keys()];
  await OpenAiModelModel.updateMany({ model_id: { $in: [...new Set([...chosen, ...inUse])] }, available: true }, { $set: { enabled: true } });
  await clearShippedPins();
  await OpenAiModelSettingsModel.updateOne({ key: 'default' }, { $set: { pins_cleared_at: new Date() } });
}

/** The rate card prices every usage row; a switched-on model must be on it at today's rate. */
export async function refreshRateCard(): Promise<void> {
  const rows = await OpenAiModelModel.find({ enabled: true }).lean<IOpenAiModel[]>();
  // A model billed by the minute or the character has no token rate to put there.
  await openAiUsageService.applyLiveRates(
    rows.flatMap((m) => (m.input_per_1m === null ? [] : [{ model: m.model_id, input_per_1m: m.input_per_1m, output_per_1m: m.output_per_1m ?? 0 }])),
  );
}

export async function readSettings(): Promise<IOpenAiModelSettings> {
  return OpenAiModelSettingsModel.findOneAndUpdate({ key: 'default' }, { $setOnInsert: { key: 'default' } }, { new: true, upsert: true, setDefaultsOnInsert: true }).lean<IOpenAiModelSettings>() as Promise<IOpenAiModelSettings>;
}

async function runSync(): Promise<void> {
  const { apiKey, base } = await openAiCredentials();
  if (!apiKey) {
    throw new GraphQLError('No OpenAI API key is set. Add one in Tech › Environment › OpenAI.', { extensions: { code: 'FAILED_PRECONDITION' } });
  }
  const settings = await readSettings();
  const now = new Date();
  let sources: ModelSources;
  try {
    sources = await readSources(base, apiKey);
  } catch (error) {
    const message = reasonOf(error);
    await OpenAiModelSettingsModel.updateOne({ key: 'default' }, { $set: { sync_error: message } });
    throw new GraphQLError(`OpenAI could not list the models: ${message}`, { extensions: { code: 'AI_UPSTREAM_ERROR' } });
  }
  await storeModels(sources, now);
  const chosen = await chooseMissingDefaults(settings, sources, now);
  if (!settings.pins_cleared_at) await firstRun(chosen);
  else if (chosen.length) await OpenAiModelModel.updateMany({ model_id: { $in: chosen } }, { $set: { enabled: true } });
  await refreshRateCard();
  await OpenAiModelSettingsModel.updateOne(
    { key: 'default' },
    { $set: { synced_at: now, sync_error: '', source_errors: sources.errors, ...(sources.prices.size ? { price_synced_at: now } : {}) } },
  );
  clearOpenAiModelCache();
  logs.server.info('openaiModels', 'sync', { models: sources.listed.length, priced: sources.prices.size, missing_sources: sources.errors.length });
}

let running: Promise<void> | null = null;

/** One sync at a time per process: a second caller waits for the one in flight. */
export function syncOpenAiModels(): Promise<void> {
  running ??= runSync().finally(() => {
    running = null;
  });
  return running;
}

/** Sync when the list is older than an hour — what opening the page does. */
export async function syncIfStale(maxAgeMs = STALE_MS): Promise<void> {
  const settings = await readSettings();
  if (settings.synced_at && Date.now() - settings.synced_at.getTime() < maxAgeMs) return;
  await syncOpenAiModels();
}

/** Keeps prices and shutdown dates current without anybody opening the page. */
export function startOpenAiModelSync(): () => void {
  return startClusterJob({
    component: 'openai-models',
    operation: 'sync',
    firstDelayMs: 2 * 60 * 1000,
    intervalMs: JOB_INTERVAL_MS,
    run: async () => {
      const { apiKey } = await openAiCredentials();
      if (apiKey) await syncIfStale(JOB_INTERVAL_MS / 2);
    },
  });
}
