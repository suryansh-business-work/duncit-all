import { Schema, model, type Document } from 'mongoose';
import { makeAppendOnly } from '@utils/appendOnly';
import { ACTOR_KINDS, LOG_CATEGORIES, LOG_RESULTS, type ActorKind, type LogCategory, type LogResult } from '../simulator.constants';

/**
 * One line of the simulator's history. Rows are only ever added: Mongoose
 * refuses to change one, and the security categories are also a hash chain, so
 * a row changed or removed behind Mongoose's back no longer adds up
 * (events/simulatorEvent.chain.ts). `expires_at` is how retention ends a row.
 */
export interface ISimulatorEvent extends Document {
  at: Date;
  category: LogCategory;
  type: string;
  result: LogResult;
  correlation_id: string;
  actor_id: string;
  actor_kind: ActorKind;
  application_key: string;
  environment: string;
  device_name: string;
  account_id: string;
  session_id: string;
  recording_id: string;
  project_id: string;
  operation: string;
  duration_ms: number;
  error_code: string;
  message: string;
  data: Map<string, string | number | boolean>;
  /** Place in the chain; null for a category that is not chained. */
  chain_seq: number | null;
  chain_prev: string;
  chain_digest: string;
  expires_at: Date;
}

const text = { type: String, default: '' };

const simulatorEventSchema = new Schema<ISimulatorEvent>(
  {
    at: { type: Date, required: true },
    category: { type: String, enum: LOG_CATEGORIES, required: true },
    type: { type: String, required: true },
    result: { type: String, enum: LOG_RESULTS, required: true },
    correlation_id: text,
    actor_id: text,
    actor_kind: { type: String, enum: ACTOR_KINDS, required: true },
    application_key: text,
    environment: text,
    device_name: text,
    account_id: text,
    session_id: text,
    recording_id: text,
    project_id: text,
    operation: text,
    duration_ms: { type: Number, default: 0 },
    error_code: text,
    message: text,
    data: { type: Map, of: Schema.Types.Mixed, default: {} },
    chain_seq: { type: Number, default: null },
    chain_prev: text,
    chain_digest: text,
    expires_at: { type: Date, required: true, index: { expires: 0 } },
  },
  { collection: 'simulator_events', versionKey: false }
);

simulatorEventSchema.index({ category: 1, at: -1 });
simulatorEventSchema.index({ session_id: 1, at: 1 });
simulatorEventSchema.index({ actor_id: 1, at: -1 });
simulatorEventSchema.index({ correlation_id: 1 });
simulatorEventSchema.index({ chain_seq: 1 }, { unique: true, partialFilterExpression: { chain_seq: { $type: 'number' } } });

makeAppendOnly(simulatorEventSchema, 'Simulator history is append-only');

export const SimulatorEventModel = model<ISimulatorEvent>('SimulatorEvent', simulatorEventSchema);
