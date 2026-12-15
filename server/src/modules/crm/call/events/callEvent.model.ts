import { Schema, model, type InferSchemaType } from 'mongoose';

/**
 * One thing that happened on a CRM call: a carrier webhook, a status change,
 * an AI turn with its latency, a recording stored, the cost read back, an
 * error, a step the AI took through a Dynamic Content workflow. The
 * Communications portal reads these as each call's timeline and as one log
 * across every call. Never holds a credential; a phone number appears
 * only where the call log itself already holds it.
 */

export const CALL_EVENT_KINDS = ['PLACED', 'STATUS', 'WEBHOOK', 'STREAM', 'AI_TURN', 'RECORDING', 'COST', 'CONTROL', 'ERROR', 'WORKFLOW'] as const;
export type CallEventKind = (typeof CALL_EVENT_KINDS)[number];

export const CALL_EVENT_LEVELS = ['INFO', 'WARN', 'ERROR'] as const;
export type CallEventLevel = (typeof CALL_EVENT_LEVELS)[number];

/** Kept for half a year: long enough to audit a month's bill, short enough not to grow forever. */
const RETENTION_SECONDS = 180 * 24 * 60 * 60;

const callEventSchema = new Schema(
  {
    log_id: { type: Schema.Types.ObjectId, required: true },
    provider: { type: String, enum: ['TWILIO', 'VOBIZ'], required: true },
    mode: { type: String, default: '' },
    kind: { type: String, enum: CALL_EVENT_KINDS, required: true },
    level: { type: String, enum: CALL_EVENT_LEVELS, default: 'INFO' },
    message: { type: String, default: '' },
    /** The figures the portal charts: STT, model and voice latency of an AI turn, or the whole call's. */
    latency: {
      stt_ms: { type: Number, default: null },
      llm_first_token_ms: { type: Number, default: null },
      tts_first_audio_ms: { type: Number, default: null },
      total_ms: { type: Number, default: null },
    },
    data: { type: Schema.Types.Mixed, default: {} },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: false } }
);

callEventSchema.index({ log_id: 1, created_at: 1 });
// Serves the newest-first log too: an index reads either way.
callEventSchema.index({ created_at: 1 }, { expireAfterSeconds: RETENTION_SECONDS, name: 'call_event_ttl' });

export type CallEventDoc = InferSchemaType<typeof callEventSchema> & { _id: unknown };
export const CallEventModel = model('CrmCallEvent', callEventSchema);
