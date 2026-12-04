import { isValidObjectId, type Types } from 'mongoose';
import { logs } from '@observability/log';
import { runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import type { CallProvider } from '../call.provider';
import { CallEventModel, type CallEventKind, type CallEventLevel } from './callEvent.model';

export interface CallEventInput {
  log_id: string;
  provider: CallProvider;
  mode?: string | null;
  kind: CallEventKind;
  level?: CallEventLevel;
  message: string;
  latency?: { stt_ms?: number | null; llm_first_token_ms?: number | null; tts_first_audio_ms?: number | null; total_ms?: number | null };
  data?: Record<string, unknown>;
}

const MAX_MESSAGE = 500;

interface CallEventLean {
  _id: Types.ObjectId | string;
  log_id: Types.ObjectId | string;
  provider: string;
  mode?: string | null;
  kind: string;
  level?: string | null;
  message?: string | null;
  latency?: { stt_ms?: number | null; llm_first_token_ms?: number | null; tts_first_audio_ms?: number | null; total_ms?: number | null } | null;
  data?: Record<string, unknown> | null;
  created_at?: Date | null;
}

const pub = (doc: CallEventLean) => ({
  id: String(doc._id),
  log_id: String(doc.log_id),
  provider: doc.provider,
  mode: doc.mode ?? '',
  kind: doc.kind,
  level: doc.level ?? 'INFO',
  message: doc.message ?? '',
  stt_ms: doc.latency?.stt_ms ?? null,
  llm_first_token_ms: doc.latency?.llm_first_token_ms ?? null,
  tts_first_audio_ms: doc.latency?.tts_first_audio_ms ?? null,
  total_ms: doc.latency?.total_ms ?? null,
  data: doc.data && Object.keys(doc.data).length > 0 ? JSON.stringify(doc.data) : '',
  created_at: doc.created_at ? doc.created_at.toISOString() : null,
});

const TABLE_CONFIG: TableEntityConfig = {
  searchFields: ['message', 'kind'],
  sortFields: { created_at: 'created_at', kind: 'kind', level: 'level', provider: 'provider' },
  filterFields: {
    provider: { type: 'enum' },
    kind: { type: 'enum' },
    level: { type: 'enum' },
    mode: { type: 'enum' },
    log_id: { type: 'string' },
    created_at: { type: 'date' },
  },
  defaultSort: { created_at: -1 },
};

export const callEventService = {
  /**
   * Write one event. Never throws and never delays the call: a timeline row
   * that fails to save is logged, while the call it describes carries on.
   */
  record(input: CallEventInput): void {
    if (!isValidObjectId(input.log_id)) return;
    CallEventModel.create({
      ...input,
      mode: input.mode ?? '',
      level: input.level ?? 'INFO',
      message: input.message.slice(0, MAX_MESSAGE),
      latency: input.latency ?? {},
      data: input.data ?? {},
    }).catch((error: unknown) => {
      logs.server.warn('crm', 'call-event', { error, log_id: input.log_id, kind: input.kind, msg: 'Could not store a call event' });
    });
  },

  /** One call's timeline, oldest first. */
  async forLog(logId: string) {
    if (!isValidObjectId(logId)) return [];
    const docs = await CallEventModel.find({ log_id: logId }).sort({ created_at: 1 }).limit(500).lean<CallEventLean[]>();
    return docs.map(pub);
  },

  /** Every call's events, server-paged for the Communications portal. */
  async table(input?: TableQueryInput | null) {
    const { docs, total, page, page_size } = await runTableQuery<CallEventLean>(CallEventModel, {}, input, TABLE_CONFIG);
    // Hydrated documents read the same fields through their getters.
    return { rows: docs.map(pub), total, page, page_size };
  },
};
