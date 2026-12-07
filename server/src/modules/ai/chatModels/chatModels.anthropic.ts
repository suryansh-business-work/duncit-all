import Anthropic from '@anthropic-ai/sdk';
import { getRuntimeEnvValue } from '@config/runtimeEnv';
import { claudeDefaultModel } from '@services/anthropic/anthropic.client';
import { logs } from '@observability/log';

/**
 * The Claude models the Anthropic key can use, read live from Anthropic's
 * Models API: id, name and the efforts each one accepts. Read again at most
 * every ten minutes — a picker opening is not a reason to ask Anthropic twice.
 */

/** Anthropic's effort ladder, least to most. A model offers the ones its capabilities mark supported. */
export const CLAUDE_EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max'] as const;
const TTL_MS = 10 * 60_000;
const PAGE_LIMIT = 100;

export interface ChatModelOption {
  id: string;
  label: string;
  efforts: string[];
  /** What the provider uses when no effort is sent; empty when it does not say. */
  default_effort: string;
}

export interface ClaudeCatalogue {
  configured: boolean;
  default_model: string;
  models: ChatModelOption[];
  /** Why the list could not be read; empty when it was. */
  error: string;
}

let cached: { key: string; at: number; value: ClaudeCatalogue } | null = null;

/** The supported leaves of a model's `capabilities.effort` tree, in ladder order. */
export function effortsOf(capabilities: unknown): string[] {
  const effort = (capabilities as { effort?: Record<string, { supported?: boolean } | boolean | undefined> } | null | undefined)?.effort;
  if (!effort || effort.supported === false) return [];
  return CLAUDE_EFFORTS.filter((level) => {
    const leaf = effort[level];
    return typeof leaf === 'object' && leaf?.supported === true;
  });
}

async function read(apiKey: string): Promise<ChatModelOption[]> {
  const client = new Anthropic({ apiKey, maxRetries: 1 });
  const models: ChatModelOption[] = [];
  // The SDK pages on its own when the list is iterated.
  for await (const model of client.models.list({ limit: PAGE_LIMIT })) {
    models.push({ id: model.id, label: model.display_name || model.id, efforts: effortsOf((model as { capabilities?: unknown }).capabilities), default_effort: '' });
  }
  return models;
}

/** Forget the cached list (tests, and a key changed in the Tech portal). */
export function resetClaudeCatalogue(): void {
  cached = null;
}

export async function claudeCatalogue(now = Date.now()): Promise<ClaudeCatalogue> {
  const apiKey = (await getRuntimeEnvValue('ANTHROPIC_API_KEY')).trim();
  const default_model = await claudeDefaultModel();
  if (!apiKey) return { configured: false, default_model, models: [], error: '' };
  if (cached?.key === apiKey && now - cached.at < TTL_MS) return cached.value;
  try {
    const value: ClaudeCatalogue = { configured: true, default_model, models: await read(apiKey), error: '' };
    cached = { key: apiKey, at: now, value };
    return value;
  } catch (error) {
    // A failed read is not cached: the next picker that opens asks again.
    logs.server.warn('chatModels', 'anthropic', { error });
    const message = error instanceof Error ? error.message : String(error);
    return { configured: true, default_model, models: [], error: `Anthropic's model list could not be read (${message.slice(0, 200)})` };
  }
}
