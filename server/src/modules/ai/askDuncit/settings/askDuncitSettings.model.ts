import { Schema, model, type Types } from 'mongoose';
import { ASK_DUNCIT_ROLE_KEYS } from '../askDuncit.constants';
import { DEFAULT_CONTEXT, DEFAULT_FEATURES, DEFAULT_GUARD, DEFAULT_SETTINGS } from './askDuncitSettings.defaults';
import {
  FLAGGED_CONTENT_MODES,
  GUARD_STRICTNESS,
  type AskDuncitContextSources,
  type AskDuncitFeatures,
  type AskDuncitGuard,
  type AskDuncitRolePolicy,
} from './askDuncitSettings.types';

/**
 * The one Ask Duncit settings document (`key: 'default'`). Roles missing from
 * `roles` fall back to their seeded policy on read (settings service), so a new
 * assistant role ships without a migration.
 */
export interface IAskDuncitSettings {
  _id: Types.ObjectId;
  key: string;
  enabled: boolean;
  kill_switch: boolean;
  kill_switch_reason: string;
  default_model: string;
  evaluator_model: string;
  transcription_model: string;
  speech_model: string;
  speech_voice: string;
  temperature: number;
  max_output_tokens: number;
  max_tool_rounds: number;
  history_turns: number;
  max_input_chars: number;
  max_attachments: number;
  max_attachment_mb: number;
  low_confidence_threshold: number;
  features: AskDuncitFeatures;
  guard: AskDuncitGuard;
  context: AskDuncitContextSources;
  roles: AskDuncitRolePolicy[];
  updated_by: Types.ObjectId | null;
  created_at: Date;
  updated_at: Date;
}

const suggestionSchema = new Schema(
  {
    id: { type: String, required: true },
    label_key: { type: String, default: null },
    label: { type: String, default: null },
    context: { type: String, default: null },
  },
  { _id: false }
);

const rolePolicySchema = new Schema(
  {
    role_key: { type: String, enum: ASK_DUNCIT_ROLE_KEYS, required: true },
    enabled: { type: Boolean, default: true },
    kill_switch: { type: Boolean, default: false },
    model: { type: String, default: '' },
    max_output_tokens: { type: Number, default: 1200 },
    allow_write: { type: Boolean, default: true },
    allowed_categories: { type: [String], default: [] },
    allowed_tools: { type: [String], default: [] },
    blocked_tools: { type: [String], default: [] },
    approval_tools: { type: [String], default: [] },
    app_tools_only: { type: Boolean },
    approve_all_writes: { type: Boolean, default: true },
    messages_per_minute: { type: Number, default: 10 },
    messages_per_day: { type: Number, default: 200 },
    tokens_per_day: { type: Number, default: 300_000 },
    instructions: { type: String, default: '' },
    suggestions: { type: [suggestionSchema], default: [] },
  },
  { _id: false }
);

const guardSchema = new Schema<AskDuncitGuard>(
  {
    strictness: { type: String, enum: GUARD_STRICTNESS, default: DEFAULT_GUARD.strictness },
    block_escalation: { type: Boolean, default: DEFAULT_GUARD.block_escalation },
    flagged_content: { type: String, enum: FLAGGED_CONTENT_MODES, default: DEFAULT_GUARD.flagged_content },
    block_external_links: { type: Boolean, default: DEFAULT_GUARD.block_external_links },
    blocked_phrases: { type: [String], default: [] },
    auto_suspend: { type: Boolean, default: DEFAULT_GUARD.auto_suspend },
    suspend_after: { type: Number, default: DEFAULT_GUARD.suspend_after },
    suspend_window_minutes: { type: Number, default: DEFAULT_GUARD.suspend_window_minutes },
    suspend_hours: { type: Number, default: DEFAULT_GUARD.suspend_hours },
  },
  { _id: false }
);

const contextFields = Object.fromEntries(
  Object.entries(DEFAULT_CONTEXT).map(([key, value]) => [key, { type: typeof value === 'number' ? Number : Boolean, default: value }])
);

const featureFields = Object.fromEntries(
  Object.entries(DEFAULT_FEATURES).map(([key, value]) => [key, { type: Boolean, default: value }])
);

const settingsSchema = new Schema<IAskDuncitSettings>(
  {
    key: { type: String, required: true, unique: true, default: 'default' },
    enabled: { type: Boolean, default: DEFAULT_SETTINGS.enabled },
    kill_switch: { type: Boolean, default: DEFAULT_SETTINGS.kill_switch },
    kill_switch_reason: { type: String, default: DEFAULT_SETTINGS.kill_switch_reason },
    default_model: { type: String, default: DEFAULT_SETTINGS.default_model },
    evaluator_model: { type: String, default: DEFAULT_SETTINGS.evaluator_model },
    transcription_model: { type: String, default: DEFAULT_SETTINGS.transcription_model },
    speech_model: { type: String, default: DEFAULT_SETTINGS.speech_model },
    speech_voice: { type: String, default: DEFAULT_SETTINGS.speech_voice },
    temperature: { type: Number, default: DEFAULT_SETTINGS.temperature },
    max_output_tokens: { type: Number, default: DEFAULT_SETTINGS.max_output_tokens },
    max_tool_rounds: { type: Number, default: DEFAULT_SETTINGS.max_tool_rounds },
    history_turns: { type: Number, default: DEFAULT_SETTINGS.history_turns },
    max_input_chars: { type: Number, default: DEFAULT_SETTINGS.max_input_chars },
    max_attachments: { type: Number, default: DEFAULT_SETTINGS.max_attachments },
    max_attachment_mb: { type: Number, default: DEFAULT_SETTINGS.max_attachment_mb },
    low_confidence_threshold: { type: Number, default: DEFAULT_SETTINGS.low_confidence_threshold },
    features: { type: new Schema(featureFields, { _id: false }), default: () => ({ ...DEFAULT_FEATURES }) },
    guard: { type: guardSchema, default: () => ({ ...DEFAULT_GUARD }) },
    context: { type: new Schema(contextFields, { _id: false }), default: () => ({ ...DEFAULT_CONTEXT }) },
    roles: { type: [rolePolicySchema], default: [] },
    updated_by: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

export const AskDuncitSettingsModel = model<IAskDuncitSettings>('AskDuncitSettings', settingsSchema);
