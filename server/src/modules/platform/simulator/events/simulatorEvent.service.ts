import { auditActorName } from '@utils/audit-actor';
import { runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import { can, isSimulatorAdmin, type SimulatorActor } from '../access/simulatorAccess.service';
import { SimulatorSessionModel } from '../sessions/simulatorSession.model';
import { LOG_CATEGORIES, OBJECT_ID, SECURITY_CATEGORIES, type LogCategory } from '../simulator.constants';
import { forbidden } from '../simulator.errors';
import { verifyChain } from './simulatorEvent.chain';
import { SimulatorEventModel, type ISimulatorEvent } from './simulatorEvent.model';
import { recordSimulatorEvent } from './simulatorEvent.recorder';

/** Allowlists for the shared table engine (simulatorEventsTable). */
export const EVENT_TABLE: TableEntityConfig = {
  searchFields: ['type', 'operation', 'message', 'error_code', 'correlation_id', 'application_key', 'device_name'],
  sortFields: { at: 'at', type: 'type', result: 'result', application_key: 'application_key', environment: 'environment', duration_ms: 'duration_ms' },
  filterFields: {
    at: { type: 'date' },
    type: { type: 'string' },
    result: { type: 'enum' },
    actor_kind: { type: 'enum' },
    actor_id: { type: 'string' },
    application_key: { type: 'string' },
    environment: { type: 'enum' },
    session_id: { type: 'string' },
    recording_id: { type: 'string' },
    project_id: { type: 'string' },
    account_id: { type: 'string' },
    correlation_id: { type: 'string' },
    duration_ms: { type: 'number' },
  },
  defaultSort: { at: -1 },
};

async function toEventPubs(docs: readonly ISimulatorEvent[]) {
  const names = new Map(await Promise.all([...new Set(docs.map((doc) => doc.actor_id).filter(Boolean))].map(async (id) => [id, await auditActorName(id)] as const)));
  return docs.map((doc) => ({
    id: String(doc._id),
    at: doc.at.toISOString(),
    category: doc.category,
    type: doc.type,
    result: doc.result,
    correlation_id: doc.correlation_id,
    actor_id: doc.actor_id,
    actor_name: names.get(doc.actor_id) ?? '',
    actor_kind: doc.actor_kind,
    application_key: doc.application_key,
    environment: doc.environment,
    device_name: doc.device_name,
    account_id: doc.account_id,
    session_id: doc.session_id,
    recording_id: doc.recording_id,
    project_id: doc.project_id,
    operation: doc.operation,
    duration_ms: doc.duration_ms,
    error_code: doc.error_code,
    message: doc.message,
    data_json: JSON.stringify(Object.fromEntries(doc.data)),
    chain_seq: doc.chain_seq,
  }));
}

/** Security lines have their own permission; the rest is everybody's who may read logs. */
function scopeFor(category: LogCategory | null | undefined, actor: SimulatorActor): Record<string, unknown> {
  const security = can(actor, 'simulator.logs.security');
  if (category && SECURITY_CATEGORIES.has(category) && !security) throw forbidden('You may not read security logs.', 'SECURITY_LOGS');
  const mine = isSimulatorAdmin(actor) || security ? {} : { actor_id: actor.id };
  if (category) return { ...mine, category };
  const readable = LOG_CATEGORIES.filter((entry) => security || !SECURITY_CATEGORIES.has(entry));
  return { ...mine, category: { $in: readable } };
}

const CSV_LIMIT = 5_000;
const CSV_FIELDS = ['at', 'category', 'type', 'result', 'actor_kind', 'actor_name', 'application_key', 'environment', 'device_name', 'session_id', 'correlation_id', 'operation', 'duration_ms', 'error_code', 'message'] as const;

/** A cell no spreadsheet will run: a leading =, +, - or @ is kept as text. */
export function csvCell(value: unknown): string {
  const text = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
}

export const simulatorEventService = {
  async table(category: LogCategory | null | undefined, query: TableQueryInput | null | undefined, actor: SimulatorActor) {
    const { docs, total, page, page_size } = await runTableQuery<ISimulatorEvent>(SimulatorEventModel, scopeFor(category, actor), query, EVENT_TABLE);
    return { rows: await toEventPubs(docs), total, page, page_size };
  },

  /** Everything that happened in one session, in order. Its owner sees what the browser itself reported too, which is nobody's. */
  async timeline(sessionId: string, actor: SimulatorActor) {
    const scope = scopeFor(null, actor);
    const own = OBJECT_ID.test(sessionId) && (await SimulatorSessionModel.exists({ _id: sessionId, owner_id: actor.id }));
    const docs = await SimulatorEventModel.find({ ...(own ? { category: scope.category } : scope), session_id: sessionId }).sort({ at: 1 }).limit(1000);
    return toEventPubs(docs);
  },

  async csv(category: LogCategory | null | undefined, actor: SimulatorActor): Promise<string> {
    const docs = await SimulatorEventModel.find(scopeFor(category, actor)).sort({ at: -1 }).limit(CSV_LIMIT);
    const rows = await toEventPubs(docs);
    await recordSimulatorEvent({ category: 'SECURITY', type: 'LOGS_EXPORTED', result: 'OK', actor, operation: 'exportSimulatorLogs', data: { rows: rows.length, log: category ?? 'ALL' } });
    return [CSV_FIELDS.join(','), ...rows.map((row) => CSV_FIELDS.map((field) => csvCell(row[field])).join(','))].join('\n');
  },

  /** Whether the security history still adds up. */
  async verify(actor: SimulatorActor) {
    const report = await verifyChain();
    await recordSimulatorEvent({ category: 'SECURITY', type: 'LOG_VERIFIED', result: report.ok ? 'OK' : 'FAILED', actor, operation: 'verifySimulatorLogs', data: { checked: report.checked, broken_at: report.broken_at } });
    return report;
  },
};
