import { describeFetchFailure } from '@utils/outboundFetch';
import { logs } from '@observability/log';
import { MIN_PRICED_MODELS, parsePricingPage } from './openaiModels.pricing';
import type { OpenAiModelRates } from './openaiModels.types';

/**
 * Where the catalogue is read from, live, on every sync:
 *
 *  - OpenAI's model list, with the Tech portal key — what that key can call.
 *    The only source a sync cannot do without;
 *  - OpenAI's pricing page — the rates OpenAI bills at;
 *  - the public LiteLLM feed — what a model can do (images, reasoning, audio),
 *    when OpenAI shuts it down and what replaces it, and the rates of models
 *    the pricing page leaves out;
 *  - the public OpenRouter list — which reasoning efforts a model accepts.
 *
 * OpenAI's list carries nothing but ids, so the last three are what make it
 * readable. None of them is sent anything about us. Each may fail alone: the
 * catalogue keeps what it knew and says which source did not answer.
 */

export const PRICING_PAGE_URL = 'https://developers.openai.com/api/docs/pricing.md';
export const MODEL_FEED_URL = 'https://raw.githubusercontent.com/BerriAI/litellm/main/model_prices_and_context_window.json';
export const EFFORT_FEED_URL = 'https://openrouter.ai/api/v1/models';
const TIMEOUT_MS = 30_000;

export interface ListedModel {
  id: string;
  /** Unix seconds, as OpenAI sends it. */
  created?: number;
}

/** One model in the LiteLLM feed — only the fields read here. */
export interface FeedModel {
  mode?: string;
  litellm_provider?: string;
  input_cost_per_token?: number;
  output_cost_per_token?: number;
  cache_read_input_token_cost?: number;
  input_cost_per_second?: number;
  input_cost_per_character?: number;
  max_input_tokens?: number;
  max_output_tokens?: number;
  deprecation_date?: string;
  successor_model?: string;
  supported_endpoints?: string[];
  supports_vision?: boolean;
  supports_reasoning?: boolean;
  supports_none_reasoning_effort?: boolean;
  supports_minimal_reasoning_effort?: boolean;
  supports_low_reasoning_effort?: boolean;
  supports_xhigh_reasoning_effort?: boolean;
  supports_max_reasoning_effort?: boolean;
  reasoning_effort_levels?: string[];
  default_reasoning_effort?: string;
}

/** One OpenAI model in the OpenRouter list. */
export interface EffortModel {
  efforts: string[];
  default_effort: string;
  reads_images: boolean;
  reasoning: boolean;
}

export interface ModelSources {
  listed: ListedModel[];
  prices: Map<string, OpenAiModelRates>;
  feed: Map<string, FeedModel>;
  efforts: Map<string, EffortModel>;
  /** Which of the optional sources did not answer, in words. */
  errors: string[];
}

async function get(url: string, headers: Record<string, string> = {}): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(url, { headers, signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch (err) {
    const detail = describeFetchFailure(err) || (err instanceof Error ? err.message : 'request failed');
    throw new Error(`${new URL(url).host} is unreachable (${detail})`);
  }
  if (!res.ok) throw new Error(`${new URL(url).host} answered HTTP ${res.status}`);
  return res;
}

/** The models this key can call, straight from OpenAI. */
export async function fetchListedModels(base: string, apiKey: string): Promise<ListedModel[]> {
  const res = await get(`${base}/models`, { Authorization: `Bearer ${apiKey}` });
  const body = (await res.json()) as { data?: Array<{ id?: string; created?: number }> };
  const listed = (body.data ?? []).flatMap((m) => (m.id ? [{ id: m.id, created: m.created }] : []));
  if (listed.length === 0) throw new Error('OpenAI returned an empty model list');
  return listed;
}

export async function fetchPrices(): Promise<Map<string, OpenAiModelRates>> {
  const res = await get(PRICING_PAGE_URL);
  const prices = parsePricingPage(await res.text());
  if (prices.size < MIN_PRICED_MODELS) throw new Error('OpenAI’s pricing page could not be read');
  return prices;
}

export async function fetchFeed(): Promise<Map<string, FeedModel>> {
  const res = await get(MODEL_FEED_URL);
  const body = (await res.json()) as Record<string, FeedModel>;
  return new Map(Object.entries(body).filter(([, m]) => m?.litellm_provider === 'openai'));
}

interface RouterModel {
  id?: string;
  architecture?: { input_modalities?: string[] };
  reasoning?: { supported_efforts?: string[]; default_effort?: string };
}

const ROUTER_PREFIX = 'openai/';

export async function fetchEfforts(): Promise<Map<string, EffortModel>> {
  const res = await get(EFFORT_FEED_URL);
  const body = (await res.json()) as { data?: RouterModel[] };
  const out = new Map<string, EffortModel>();
  for (const model of body.data ?? []) {
    if (!model.id?.startsWith(ROUTER_PREFIX)) continue;
    out.set(model.id.slice(ROUTER_PREFIX.length), {
      efforts: model.reasoning?.supported_efforts ?? [],
      default_effort: model.reasoning?.default_effort ?? '',
      reads_images: (model.architecture?.input_modalities ?? []).includes('image'),
      reasoning: Boolean(model.reasoning),
    });
  }
  return out;
}

/** An optional source: its answer, or nothing plus the reason it has none. */
async function optional<T>(label: string, read: () => Promise<Map<string, T>>, errors: string[]): Promise<Map<string, T>> {
  try {
    return await read();
  } catch (error) {
    const reason = error instanceof Error ? error.message : 'did not answer';
    errors.push(`${label}: ${reason}`);
    logs.server.warn('openaiModels', 'source', { msg: `${label} could not be read`, reason });
    return new Map<string, T>();
  }
}

/** Everything one sync needs. Throws only when OpenAI itself cannot be listed. */
export async function readSources(base: string, apiKey: string): Promise<ModelSources> {
  const errors: string[] = [];
  const [listed, prices, feed, efforts] = await Promise.all([
    fetchListedModels(base, apiKey),
    optional('OpenAI pricing', fetchPrices, errors),
    optional('Model feed', fetchFeed, errors),
    optional('Effort feed', fetchEfforts, errors),
  ]);
  return { listed, prices, feed, efforts, errors };
}
