import type { EffortModel, FeedModel, ListedModel, ModelSources } from './openaiModels.sources';
import { NO_RATES, hasRate, sortEfforts, type OpenAiEffort, type OpenAiModelFacts, type OpenAiModelKind, type OpenAiModelRates, type OpenAiModelWarning } from './openaiModels.types';

/**
 * Turns one model OpenAI lists into what the catalogue says about it: what it
 * can be picked for, the efforts it takes, what it costs and when it closes.
 * Pure — the sync reads the sources, this reads them together.
 */

const DATE_SUFFIX = /-\d{4}-\d{2}-\d{2}$/;
const CHAT_ID = /^(?:gpt-|chatgpt-|chat-|o\d)/;
const REASONING_ID = /^(?:o\d|gpt-5(?!-chat)|gpt-[6-9])/;
/** Chat models by name that cannot answer a plain chat turn, whatever a feed says. */
const NOT_CHAT_ID = /(?:audio|realtime|live|tts|transcribe|image|embedding|moderation|whisper|search|instruct|deep-research|computer-use)/;
const PER_MILLION = 1_000_000;

/** Reasoning models by name — for a model the catalogue has no row for yet. */
export const looksLikeReasoning = (id: string): boolean => REASONING_ID.test(id) && !NOT_CHAT_ID.test(id);

/** A dated snapshot answers to its family where a source only names the family. */
function lookup<T>(map: ReadonlyMap<string, T>, id: string): T | undefined {
  return map.get(id) ?? map.get(id.replace(DATE_SUFFIX, ''));
}

const perMillion = (perToken: number | undefined): number | null => (typeof perToken === 'number' ? Math.round(perToken * PER_MILLION * 1e6) / 1e6 : null);

function feedRates(feed: FeedModel | undefined): OpenAiModelRates {
  if (!feed) return NO_RATES;
  return {
    input_per_1m: perMillion(feed.input_cost_per_token),
    output_per_1m: perMillion(feed.output_cost_per_token),
    cached_input_per_1m: perMillion(feed.cache_read_input_token_cost),
    per_minute: typeof feed.input_cost_per_second === 'number' ? Math.round(feed.input_cost_per_second * 60 * 1e6) / 1e6 : null,
    per_1m_chars: perMillion(feed.input_cost_per_character),
  };
}

type Priced = Pick<OpenAiModelFacts, 'price_source'> & OpenAiModelRates;

/**
 * The exact id before its family in both sources — an older snapshot can cost
 * more than the family it is dated from — and OpenAI's page before the feed.
 * What we already knew is kept when neither has a price.
 */
function priceOf(id: string, sources: ModelSources, previous: Priced | undefined): Priced {
  for (const name of new Set([id, id.replace(DATE_SUFFIX, '')])) {
    const official = sources.prices.get(name);
    if (official) return { ...official, price_source: 'OPENAI' };
    const fed = feedRates(sources.feed.get(name));
    if (hasRate(fed)) return { ...fed, price_source: 'FEED' };
  }
  if (previous && hasRate(previous)) {
    const { input_per_1m, output_per_1m, cached_input_per_1m, per_minute, per_1m_chars, price_source } = previous;
    return { input_per_1m, output_per_1m, cached_input_per_1m, per_minute, per_1m_chars, price_source };
  }
  return { ...NO_RATES, price_source: '' };
}

const TRANSCRIPTION_ENDPOINT = '/v1/audio/transcriptions';

/** What the feed's `mode` means here, for the modes that are not chat. */
function audioOrMediaKind(id: string, feed: FeedModel | undefined): OpenAiModelKind {
  const mode = feed?.mode;
  if (mode === 'embedding' || id.includes('embedding')) return 'EMBEDDING';
  if (mode === 'audio_transcription') {
    const endpoints = feed?.supported_endpoints;
    return !endpoints || endpoints.includes(TRANSCRIPTION_ENDPOINT) ? 'TRANSCRIPTION' : 'OTHER';
  }
  if (mode === 'audio_speech') return 'SPEECH';
  if (mode === 'image_generation') return 'IMAGE';
  if (feed) return 'OTHER';
  if (/(?:realtime|live|search|moderation|audio)/.test(id)) return 'OTHER';
  if (/(?:transcribe|whisper)/.test(id)) return 'TRANSCRIPTION';
  if (id.includes('tts')) return 'SPEECH';
  if (/(?:image|dall-e)/.test(id)) return 'IMAGE';
  return 'OTHER';
}

function isChat(id: string, feed: FeedModel | undefined): boolean {
  if (NOT_CHAT_ID.test(id)) return false;
  if (feed?.mode) return feed.mode === 'chat' || feed.mode === 'responses';
  return CHAT_ID.test(id);
}

/** The efforts by the feed's per-effort flags, for a model OpenRouter does not list. */
function feedEfforts(feed: FeedModel): string[] {
  if (feed.reasoning_effort_levels?.length) return feed.reasoning_effort_levels;
  const out = ['medium', 'high'];
  if (feed.supports_low_reasoning_effort !== false) out.push('low');
  if (feed.supports_none_reasoning_effort) out.push('none');
  if (feed.supports_minimal_reasoning_effort) out.push('minimal');
  if (feed.supports_xhigh_reasoning_effort) out.push('xhigh');
  if (feed.supports_max_reasoning_effort) out.push('max');
  return out;
}

function effortsOf(reasoning: boolean, listed: EffortModel | undefined, feed: FeedModel | undefined, previous: OpenAiModelFacts | undefined): OpenAiEffort[] {
  if (!reasoning) return [];
  if (listed?.efforts.length) return sortEfforts(listed.efforts);
  if (feed) return sortEfforts(feedEfforts(feed));
  return previous?.efforts.length ? previous.efforts : sortEfforts(['low', 'medium', 'high']);
}

/** Everything the catalogue stores about one listed model. */
export function describeModel(listed: ListedModel, sources: ModelSources, previous?: OpenAiModelFacts): OpenAiModelFacts {
  const id = listed.id;
  const feed = lookup(sources.feed, id);
  const effort = lookup(sources.efforts, id);
  const price = priceOf(id, sources, previous);
  const released_at = listed.created ? new Date(listed.created * 1000) : (previous?.released_at ?? null);
  const base = { model_id: id, ...price, released_at };

  // Neither feed answered about this model: keep what an earlier sync learnt.
  if (!feed && !effort && previous?.kinds.length) {
    const { kinds, efforts, default_effort, reasoning, responses_only, context_tokens, max_output_tokens, shutdown_date, successor } = previous;
    return { ...base, kinds, efforts, default_effort, reasoning, responses_only, context_tokens, max_output_tokens, shutdown_date, successor };
  }

  const chat = isChat(id, feed);
  const reasoning = chat && Boolean(feed?.supports_reasoning ?? effort?.reasoning ?? looksLikeReasoning(id));
  const kinds: OpenAiModelKind[] = chat ? ['CHAT'] : [audioOrMediaKind(id, feed)];
  if (chat && (feed?.supports_vision ?? effort?.reads_images)) kinds.push('VISION');
  if (reasoning) kinds.push('REASONING');
  return {
    ...base,
    kinds,
    efforts: effortsOf(reasoning, effort, feed, previous),
    default_effort: reasoning ? effort?.default_effort || feed?.default_reasoning_effort || '' : '',
    reasoning,
    responses_only: chat && feed?.mode === 'responses',
    context_tokens: feed?.max_input_tokens ?? null,
    max_output_tokens: feed?.max_output_tokens ?? null,
    shutdown_date: feed?.deprecation_date ?? '',
    successor: feed?.successor_model ?? '',
  };
}

/* -------------------------------- warnings ------------------------------ */

export interface WarningLimits {
  high_input_per_1m: number;
  high_output_per_1m: number;
  shutdown_warn_days: number;
}

type Costed = Pick<OpenAiModelFacts, 'input_per_1m' | 'output_per_1m'>;

/** Whether either rate reaches the admin's high-cost mark. */
export const isHighCost = (model: Costed, limits: WarningLimits): boolean =>
  (model.input_per_1m ?? 0) >= limits.high_input_per_1m || (model.output_per_1m ?? 0) >= limits.high_output_per_1m;

/**
 * How many times the default's price this model is — by output rate, which is
 * what a generated answer is billed at. Null when either has no output rate.
 */
export function timesDefault(model: Costed, reference: Costed | null | undefined): number | null {
  const own = model.output_per_1m;
  const base = reference?.output_per_1m;
  if (own === null || own === undefined || !base) return null;
  return Math.round((own / base) * 10) / 10;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Whole days from `now` until the shutdown date; negative once it has passed. */
export function daysUntil(date: string, now: Date): number | null {
  const at = Date.parse(`${date}T00:00:00Z`);
  return Number.isNaN(at) ? null : Math.ceil((at - now.getTime()) / DAY_MS);
}

/** Past its shutdown date, so a call to it fails even while OpenAI still lists it. */
export const isShutDown = (model: Pick<OpenAiModelFacts, 'shutdown_date'>, now: Date): boolean => {
  const days = model.shutdown_date ? daysUntil(model.shutdown_date, now) : null;
  return days !== null && days <= 0;
};

const HIGH_EFFORTS: ReadonlySet<string> = new Set(['high', 'xhigh', 'max']);

export function warningsOf(
  model: OpenAiModelFacts & { available: boolean; effort: string },
  limits: WarningLimits,
  now: Date,
): OpenAiModelWarning[] {
  const out: OpenAiModelWarning[] = [];
  const add = (code: OpenAiModelWarning['code'], extra: Partial<OpenAiModelWarning> = {}) =>
    out.push({ code, date: null, successor: null, days: null, ...extra });
  const days = model.shutdown_date ? daysUntil(model.shutdown_date, now) : null;
  const closing = { date: model.shutdown_date || null, successor: model.successor || null, days };
  if (days !== null && days <= 0) add('SHUT_DOWN', closing);
  else if (!model.available) add('NOT_AVAILABLE', closing);
  else if (days !== null && days <= limits.shutdown_warn_days) add('SHUTDOWN_SOON', closing);
  if (isHighCost(model, limits)) add('HIGH_COST');
  if (HIGH_EFFORTS.has(model.effort)) add('HIGH_EFFORT');
  if (!hasRate(model)) add('UNPRICED');
  if (model.model_id.includes('preview')) add('PREVIEW');
  return out;
}
