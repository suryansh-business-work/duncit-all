/**
 * The words the OpenAI model catalogue is built from.
 *
 * `kind` is what a model can be picked for. One model has several: a reasoning
 * model that reads images is CHAT, VISION and REASONING at once, so it can be
 * the default of any of the three.
 */
export const OPENAI_MODEL_KINDS = ['CHAT', 'VISION', 'REASONING', 'EMBEDDING', 'TRANSCRIPTION', 'SPEECH', 'IMAGE', 'OTHER'] as const;
export type OpenAiModelKind = (typeof OPENAI_MODEL_KINDS)[number];

/** The kinds a default model can be chosen for — the ones the product calls. */
export const DEFAULT_KINDS = ['CHAT', 'VISION', 'REASONING', 'EMBEDDING', 'TRANSCRIPTION', 'SPEECH'] as const;
export type OpenAiDefaultKind = (typeof DEFAULT_KINDS)[number];

export const isDefaultKind = (kind: string): kind is OpenAiDefaultKind => (DEFAULT_KINDS as readonly string[]).includes(kind);

/** What each kind ran on before a default could be chosen — the starting point of the first sync. */
export const SEED_DEFAULTS: Record<OpenAiDefaultKind, string> = {
  CHAT: 'gpt-4o-mini',
  VISION: 'gpt-4o',
  REASONING: 'o4-mini',
  EMBEDDING: 'text-embedding-3-small',
  TRANSCRIPTION: 'gpt-4o-mini-transcribe',
  SPEECH: 'gpt-4o-mini-tts',
};

/** Every reasoning effort OpenAI has, least to most. A model supports some of them. */
export const OPENAI_EFFORTS = ['none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max'] as const;
export type OpenAiEffort = (typeof OPENAI_EFFORTS)[number];

export const isEffort = (value: string): value is OpenAiEffort => (OPENAI_EFFORTS as readonly string[]).includes(value);

/** The efforts in OpenAI's own order, whatever order a feed lists them in. */
export const sortEfforts = (values: readonly string[]): OpenAiEffort[] => OPENAI_EFFORTS.filter((effort) => values.includes(effort));

/** Where a price came from: OpenAI's pricing page, or the public price feed for models that page leaves out. */
export type OpenAiPriceSource = 'OPENAI' | 'FEED' | '';

/** What one model costs. USD; null where the unit does not apply or no source has it. */
export interface OpenAiModelRates {
  input_per_1m: number | null;
  output_per_1m: number | null;
  cached_input_per_1m: number | null;
  per_minute: number | null;
  per_1m_chars: number | null;
}

export const NO_RATES: OpenAiModelRates = { input_per_1m: null, output_per_1m: null, cached_input_per_1m: null, per_minute: null, per_1m_chars: null };

export const hasRate = (rates: OpenAiModelRates): boolean =>
  [rates.input_per_1m, rates.output_per_1m, rates.cached_input_per_1m, rates.per_minute, rates.per_1m_chars].some((value) => value !== null);

/** What the catalogue knows about a model, as one sync read it. */
export interface OpenAiModelFacts extends OpenAiModelRates {
  model_id: string;
  kinds: OpenAiModelKind[];
  efforts: OpenAiEffort[];
  /** The effort OpenAI uses when none is sent; '' when unknown or not a reasoning model. */
  default_effort: string;
  reasoning: boolean;
  /** Served only by the Responses API. */
  responses_only: boolean;
  context_tokens: number | null;
  max_output_tokens: number | null;
  price_source: OpenAiPriceSource;
  /** yyyy-MM-dd OpenAI stops serving it, when announced. */
  shutdown_date: string;
  /** The model OpenAI names as its replacement. */
  successor: string;
  released_at: Date | null;
}

/** What went wrong, in words, whatever was thrown. */
export const reasonOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

export type OpenAiWarningCode = 'HIGH_COST' | 'HIGH_EFFORT' | 'SHUTDOWN_SOON' | 'SHUT_DOWN' | 'NOT_AVAILABLE' | 'UNPRICED' | 'PREVIEW';

export interface OpenAiModelWarning {
  code: OpenAiWarningCode;
  date: string | null;
  successor: string | null;
  days: number | null;
}
