import { Schema, model, type InferSchemaType } from 'mongoose';
import { TELEPHONY_PURPOSES } from './purposes';

/**
 * One voice application on a carrier account (a Vobiz "Application"), as this
 * environment manages it. Each environment's server keeps its own list, so a
 * staging app and a production app are separate rows on separate servers.
 *
 * URLs are not stored: they are rebuilt from the purpose registry and the
 * server's base URL, unless a hook carries an explicit `override_url`.
 * `remote_snapshot` is what the carrier said on the last import, push or
 * check, so a change made by hand in the carrier's console shows as drift.
 */

export const TELEPHONY_PROVIDERS = ['VOBIZ'] as const;
export const HTTP_METHODS = ['POST', 'GET'] as const;
export const SYNC_STATUSES = ['never_synced', 'in_sync', 'drift', 'error'] as const;
export const STREAM_CONTENT_TYPES = ['audio/x-mulaw;rate=8000', 'audio/x-l16;rate=8000', 'audio/x-l16;rate=16000'] as const;

const hookSchema = new Schema(
  {
    method: { type: String, enum: HTTP_METHODS, default: 'POST' },
    override_url: { type: String, trim: true, default: '' },
  },
  { _id: false }
);

const telephonyAppSchema = new Schema(
  {
    provider: { type: String, enum: TELEPHONY_PROVIDERS, default: 'VOBIZ', index: true },
    /** The Tech portal entry (credentials) the app lives on. */
    env_entry_id: { type: Schema.Types.ObjectId, required: true, index: true },
    purpose: { type: String, enum: TELEPHONY_PURPOSES, required: true, index: true },
    name: { type: String, required: true, trim: true },
    /** The carrier's id; null until the app is pushed or imported. */
    remote_app_id: { type: String, default: null, index: true },
    answer: { type: hookSchema, default: () => ({}) },
    hangup: { type: hookSchema, default: () => ({}) },
    fallback: { type: hookSchema, default: () => ({}) },
    public_uri: { type: Boolean, default: false },
    default_endpoint_app: { type: Boolean, default: false },
    attached_numbers: { type: [String], default: [] },
    recording: {
      enabled: { type: Boolean, default: true },
      file_format: { type: String, enum: ['mp3', 'wav'], default: 'mp3' },
    },
    stream: {
      enabled: { type: Boolean, default: false },
      content_type: { type: String, enum: STREAM_CONTENT_TYPES, default: 'audio/x-mulaw;rate=8000' },
      keep_call_alive: { type: Boolean, default: true },
    },
    /** The AI agent's prompt for an `ai_calls` app's incoming calls. */
    ai_prompt_id: { type: String, default: '' },
    ai_voice: { type: String, default: '' },
    portals: { type: [String], default: [] },
    sync: {
      status: { type: String, enum: SYNC_STATUSES, default: 'never_synced' },
      last_synced_at: { type: Date, default: null },
      last_synced_by: { type: String, default: null },
      remote_snapshot: { type: Schema.Types.Mixed, default: null },
      message: { type: String, default: '' },
    },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

telephonyAppSchema.index({ env_entry_id: 1, purpose: 1 });

export type TelephonyAppDoc = InferSchemaType<typeof telephonyAppSchema> & { _id: unknown };
export const TelephonyAppModel = model('TelephonyApp', telephonyAppSchema);
