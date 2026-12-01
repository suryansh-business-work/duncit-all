import { Schema, model, type Types } from 'mongoose';
import type { OpenAiModelFacts, OpenAiModelKind } from './openaiModels.types';

/**
 * The OpenAI models the configured key can use (one row per model id), and the
 * one settings document beside them.
 *
 * A sync writes what it read (`OpenAiModelFacts`, `available`); the operator
 * owns `enabled` and `effort`, which a sync never touches. A model OpenAI stops
 * listing stays as a row with `available: false`, so its switch, its usage and
 * the warning about it survive.
 */
export interface IOpenAiModel extends OpenAiModelFacts {
  _id: Types.ObjectId;
  /** Offered in every model picker of the portals. */
  enabled: boolean;
  /** The reasoning effort it is called with; '' leaves it to OpenAI. */
  effort: string;
  /** Present in the last list OpenAI returned. */
  available: boolean;
  updated_by_id: string;
  updated_by_name: string;
  synced_at: Date;
  created_at: Date;
  updated_at: Date;
}

const nullable = { type: Number, default: null };

const openAiModelSchema = new Schema<IOpenAiModel>(
  {
    model_id: { type: String, required: true, unique: true },
    kinds: { type: [String], default: [], index: true },
    efforts: { type: [String], default: [] },
    default_effort: { type: String, default: '' },
    reasoning: { type: Boolean, default: false },
    responses_only: { type: Boolean, default: false },
    context_tokens: nullable,
    max_output_tokens: nullable,
    input_per_1m: nullable,
    output_per_1m: nullable,
    cached_input_per_1m: nullable,
    per_minute: nullable,
    per_1m_chars: nullable,
    price_source: { type: String, default: '' },
    shutdown_date: { type: String, default: '' },
    successor: { type: String, default: '' },
    released_at: { type: Date, default: null },
    enabled: { type: Boolean, default: false, index: true },
    effort: { type: String, default: '' },
    available: { type: Boolean, default: true },
    updated_by_id: { type: String, default: '' },
    updated_by_name: { type: String, default: '' },
    synced_at: { type: Date, default: () => new Date() },
  },
  { collection: 'openai_models', timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } },
);

export const OpenAiModelModel = model<IOpenAiModel>('OpenAiModel', openAiModelSchema);

export interface IOpenAiModelSettings {
  _id: Types.ObjectId;
  key: string;
  /** Default model per kind; a kind with no default falls back as before this console existed. */
  defaults: Partial<Record<OpenAiModelKind, string>>;
  /** A model at or above either rate is marked high cost. USD per 1,000,000 tokens. */
  high_input_per_1m: number;
  high_output_per_1m: number;
  /** How many days before its shutdown a model starts to be warned about. */
  shutdown_warn_days: number;
  synced_at: Date | null;
  price_synced_at: Date | null;
  sync_error: string;
  /** What a source could not answer on the last sync, shown next to the prices. */
  source_errors: string[];
  /** Set once the shipped model pins were cleared, so it happens exactly once. */
  pins_cleared_at: Date | null;
  updated_by_id: string;
  updated_by_name: string;
}

/** The warning thresholds a fresh install starts from; editable in the Tech portal. */
export const DEFAULT_LIMITS = { high_input_per_1m: 5, high_output_per_1m: 20, shutdown_warn_days: 90 } as const;

const openAiModelSettingsSchema = new Schema<IOpenAiModelSettings>(
  {
    key: { type: String, required: true, unique: true, default: 'default' },
    defaults: { type: Schema.Types.Mixed, default: {} },
    high_input_per_1m: { type: Number, default: DEFAULT_LIMITS.high_input_per_1m },
    high_output_per_1m: { type: Number, default: DEFAULT_LIMITS.high_output_per_1m },
    shutdown_warn_days: { type: Number, default: DEFAULT_LIMITS.shutdown_warn_days },
    synced_at: { type: Date, default: null },
    price_synced_at: { type: Date, default: null },
    sync_error: { type: String, default: '' },
    source_errors: { type: [String], default: [] },
    pins_cleared_at: { type: Date, default: null },
    updated_by_id: { type: String, default: '' },
    updated_by_name: { type: String, default: '' },
  },
  { collection: 'openai_model_settings', minimize: false, timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } },
);

export const OpenAiModelSettingsModel = model<IOpenAiModelSettings>('OpenAiModelSettings', openAiModelSettingsSchema);
