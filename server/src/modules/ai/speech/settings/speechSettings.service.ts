import { GraphQLError } from 'graphql';
import { validate } from '@utils/validate';
import { speechIntegration } from '../integration/speech.integrations';
import type { SpeechProviderKey } from '../speech.constants';
import { SPEECH_SETTINGS_DEFAULTS, type IntegrationSettings, type SpeechSettings } from './speechSettings.defaults';
import { SpeechSettingsModel } from './speechSettings.model';
import { integrationSettingsSchema, speechSettingsSchema } from './speechSettings.schema';

/** Reads and writes the one settings document. Reads are cached briefly; every save drops the cache. */

const CACHE_MS = 10_000;
let cache: { value: SpeechSettings; revision: number; at: number } | null = null;

function merged(stored: Partial<SpeechSettings> | undefined): SpeechSettings {
  const base = structuredClone(SPEECH_SETTINGS_DEFAULTS);
  return { ...base, ...stored, engine: { ...base.engine, ...stored?.engine }, integrations: { ...base.integrations, ...stored?.integrations } };
}

async function load() {
  if (cache && Date.now() - cache.at < CACHE_MS) return cache;
  const doc = await SpeechSettingsModel.findOne({ key: 'default' }).lean();
  cache = { value: merged(doc?.values), revision: doc?.revision ?? 0, at: Date.now() };
  return cache;
}

const conflict = () =>
  new GraphQLError('These settings were changed by someone else. Reload to see the latest values.', { extensions: { code: 'CONFLICT' } });

/** Save on top of `revision`, so a page opened earlier never undoes a newer save. */
async function save(set: Record<string, unknown>, revision: number, userId: string): Promise<void> {
  const updated = await SpeechSettingsModel.findOneAndUpdate({ key: 'default', revision }, { $set: { ...set, updated_by: userId }, $inc: { revision: 1 } }, { returnDocument: 'after' }).lean();
  if (!updated) {
    if (revision !== 0 || (await SpeechSettingsModel.exists({ key: 'default' }))) throw conflict();
    await SpeechSettingsModel.create({ key: 'default', revision: 0 });
    await save(set, 0, userId);
  }
  cache = null;
}

export interface EffectiveIntegration {
  enabled: boolean;
  provider: SpeechProviderKey | 'AUTO';
  allow_external: boolean;
  analyze: boolean;
}

/** An integration's settings with the defaults its owner declared. */
export function effectiveIntegration(settings: SpeechSettings, key: string): EffectiveIntegration {
  const saved: IntegrationSettings = settings.integrations[key] ?? {};
  return {
    enabled: saved.enabled ?? speechIntegration(key)?.default_enabled ?? false,
    provider: saved.provider ?? 'AUTO',
    allow_external: saved.allow_external ?? false,
    analyze: saved.analyze ?? false,
  };
}

export const speechSettingsService = {
  async get(): Promise<SpeechSettings> {
    return (await load()).value;
  },

  getWithRevision: load,

  async update(input: unknown, revision: number, userId: string) {
    const values = await validate(speechSettingsSchema, input);
    const set = Object.fromEntries(Object.entries(values).map(([key, value]) => [`values.${key}`, value]));
    await save(set, revision, userId);
    return load();
  },

  async updateIntegration(key: string, input: unknown, revision: number, userId: string) {
    if (!speechIntegration(key)) throw new GraphQLError('Unknown integration', { extensions: { code: 'NOT_FOUND' } });
    const values = await validate(integrationSettingsSchema, input);
    const current = await load();
    await save({ 'values.integrations': { ...current.value.integrations, [key]: values } }, revision, userId);
    return load();
  },

  /** For tests: forget the cached document. */
  resetCache() {
    cache = null;
  },
};
