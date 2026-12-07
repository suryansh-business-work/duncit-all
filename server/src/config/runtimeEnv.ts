import { EnvEntryModel, type EnvCategory } from '@modules/platform/envEntry/envEntry.model';
import { ENV_KEY_MAP } from '@modules/platform/envEntry/envEntry.fields';

type StoredConfig = Record<string, string | number | boolean | null> | undefined;

/**
 * How long a fallback category's entry is reused. url-configs reads all
 * nineteen Product Domains keys on every email and link it builds; one query
 * per few seconds instead of nineteen per call, and a Tech portal edit shows
 * within this window.
 */
export const FALLBACK_CATEGORY_TTL_MS = 5_000;

const fallbackCache = new Map<EnvCategory, { at: number; config: Promise<StoredConfig> }>();

async function readDefault(category: EnvCategory): Promise<StoredConfig> {
  const entry = await EnvEntryModel.findOne({ category, is_active: true, is_default: true }).lean();
  return entry?.config as StoredConfig;
}

function cachedDefault(category: EnvCategory): Promise<StoredConfig> {
  const hit = fallbackCache.get(category);
  if (hit && Date.now() - hit.at < FALLBACK_CATEGORY_TTL_MS) return hit.config;
  const config = readDefault(category);
  fallbackCache.set(category, { at: Date.now(), config });
  // A failed read is not remembered: the next caller asks the database again.
  config.catch(() => fallbackCache.delete(category));
  return config;
}

/** Forget cached entries, so the next read sees a just-saved Tech portal value. */
export function clearRuntimeEnvCache(): void {
  fallbackCache.clear();
}

/**
 * Resolve a server-side config value for a legacy env key.
 *
 * For keys that map to a managed category (Email/ImageKit/Pexels/Google/Twilio/
 * AI) the value comes EXCLUSIVELY from the active default EnvEntry — there
 * is no `.env` fallback, since those credentials are owned by the Tech portal.
 *
 * The exception is a category the registry marks `envFallback` (Product
 * Domains): a field left blank there falls back to process.env, so a server
 * whose deploy still writes the value keeps working before the entry exists.
 *
 * Keys NOT mapped to a category (dev flags, JWT secret, etc.) still read
 * from process.env, because they aren't part of the env-entry system.
 *
 * Signature is unchanged so every existing caller works as before.
 */
export async function getRuntimeEnvValue(key: string): Promise<string> {
  const normalized = key.toUpperCase();
  const mapping = ENV_KEY_MAP[normalized];
  if (!mapping) return process.env[normalized] ?? '';
  const config = mapping.envFallback ? await cachedDefault(mapping.category) : await readDefault(mapping.category);
  const raw = config?.[mapping.field];
  const value = raw === undefined || raw === null ? '' : String(raw);
  if (value === '' && mapping.envFallback) return process.env[normalized] ?? '';
  return value;
}
