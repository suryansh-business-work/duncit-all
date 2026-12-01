import { logs } from '@observability/log';
import { SECURITY_CATEGORIES, type ActorKind, type LogCategory, type LogResult } from '../simulator.constants';
import { simulatorSettings } from '../settings/simulatorSettings.store';
import { appendChained, type ChainableEvent } from './simulatorEvent.chain';
import { SimulatorEventModel } from './simulatorEvent.model';
import { cleanData, cleanText } from './simulatorEvent.redact';

/** What a caller knows about the thing that happened. */
export interface SimulatorEventInput {
  category: LogCategory;
  type: string;
  result: LogResult;
  actor?: { id: string; kind: ActorKind } | null;
  at?: Date;
  operation?: string;
  correlation_id?: string;
  application_key?: string;
  environment?: string;
  device_name?: string;
  account_id?: string;
  session_id?: string;
  recording_id?: string;
  project_id?: string;
  duration_ms?: number;
  error_code?: string;
  message?: string;
  data?: Record<string, unknown>;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_MESSAGE = 300;

function rowOf(input: SimulatorEventInput, retentionDays: number): ChainableEvent {
  const at = input.at ?? new Date();
  return {
    at,
    category: input.category,
    type: input.type,
    result: input.result,
    correlation_id: input.correlation_id ?? '',
    actor_id: input.actor?.id ?? '',
    actor_kind: input.actor?.kind ?? 'SYSTEM',
    application_key: input.application_key ?? '',
    environment: input.environment ?? '',
    device_name: input.device_name ?? '',
    account_id: input.account_id ?? '',
    session_id: input.session_id ?? '',
    recording_id: input.recording_id ?? '',
    project_id: input.project_id ?? '',
    operation: input.operation ?? '',
    duration_ms: Math.max(0, Math.round(input.duration_ms ?? 0)),
    error_code: cleanText(input.error_code ?? '', 80),
    message: cleanText(input.message ?? '', MAX_MESSAGE),
    data: cleanData(input.data ?? {}),
    expires_at: new Date(at.getTime() + retentionDays * DAY_MS),
  };
}

/**
 * Writes one line of history. A security line is chained and must be written:
 * a sign-in or a refusal nobody recorded did not happen as far as an audit is
 * concerned, so its failure reaches the caller. Any other line is best effort.
 */
export async function recordSimulatorEvent(input: SimulatorEventInput): Promise<void> {
  const { retention } = await simulatorSettings();
  if (SECURITY_CATEGORIES.has(input.category)) {
    await appendChained(rowOf(input, retention.security_days));
    return;
  }
  try {
    await SimulatorEventModel.create({ ...rowOf(input, retention.activity_days), chain_seq: null });
  } catch (error) {
    logs.server.warn('simulator', 'event', { error, category: input.category, type: input.type });
  }
}

/** Many lines at once (a poll of a browser's own log), none of them chained. */
export async function recordActivity(inputs: readonly SimulatorEventInput[]): Promise<void> {
  if (inputs.length === 0) return;
  const { retention } = await simulatorSettings();
  try {
    await SimulatorEventModel.insertMany(
      inputs.map((input) => ({ ...rowOf(input, retention.activity_days), chain_seq: null })),
      { ordered: false }
    );
  } catch (error) {
    logs.server.warn('simulator', 'activity', { error, count: inputs.length });
  }
}
