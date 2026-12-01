import { auditActorName } from '@utils/audit-actor';
import { runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import { isSimulatorAdmin, type SimulatorActor } from '../access/simulatorAccess.service';
import { recordSimulatorEvent, type SimulatorEventInput } from '../events/simulatorEvent.recorder';
import { LIVE_STATUSES } from '../simulator.constants';
import { conflict, idOrNotFound, notFound } from '../simulator.errors';
import { SimulatorSessionModel, type ISimulatorSession } from './simulatorSession.model';

/** Allowlists for the shared table engine (simulatorSessionsTable). */
export const SESSION_TABLE: TableEntityConfig = {
  searchFields: ['application_name', 'device_name', 'account_label', 'correlation_id'],
  sortFields: {
    application_name: 'application_name',
    environment: 'environment',
    device_name: 'device_name',
    status: 'status',
    mode: 'mode',
    auth_status: 'auth_status',
    created_at: 'created_at',
    ended_at: 'ended_at',
  },
  filterFields: {
    application_key: { type: 'string' },
    environment: { type: 'enum' },
    status: { type: 'enum' },
    mode: { type: 'enum' },
    auth_status: { type: 'enum' },
    started_by: { type: 'enum' },
    created_at: { type: 'date' },
  },
  defaultSort: { created_at: -1 },
};

export async function toSessionPub(doc: ISimulatorSession) {
  return {
    id: String(doc._id),
    owner_id: doc.owner_id,
    owner_name: await auditActorName(doc.owner_id),
    started_by: doc.started_by,
    correlation_id: doc.correlation_id,
    application_id: doc.application_id,
    application_key: doc.application_key,
    application_name: doc.application_name,
    environment: doc.environment,
    device_id: doc.device_id,
    device_name: doc.device_name,
    browser: doc.browser,
    width: doc.width,
    height: doc.height,
    scale: doc.scale,
    touch: doc.touch,
    frame: doc.frame,
    network_profile: doc.network_profile,
    mode: doc.mode,
    control: doc.control,
    status: doc.status,
    live: LIVE_STATUSES.includes(doc.status),
    read_only: doc.read_only,
    account_id: doc.account_id,
    account_label: doc.account_label,
    auth_status: doc.auth_status,
    auth_code: doc.auth_code,
    verified_roles: [...doc.verified_roles],
    url: doc.url,
    title: doc.title,
    ai_steps: doc.ai_steps,
    recording_id: doc.recording_id,
    error_code: doc.error_code,
    error_message: doc.error_message,
    close_reason: doc.close_reason,
    last_activity_at: doc.last_activity_at.toISOString(),
    created_at: doc.created_at.toISOString(),
    ended_at: doc.ended_at?.toISOString() ?? null,
  };
}

export type SessionPub = Awaited<ReturnType<typeof toSessionPub>>;

/** A session this actor may see: their own, or anybody's when they run the simulator. */
export async function visibleSession(id: string, actor: SimulatorActor): Promise<ISimulatorSession> {
  const doc = await SimulatorSessionModel.findById(idOrNotFound(id, 'session'));
  const visible = doc && (doc.owner_id === actor.id || isSimulatorAdmin(actor));
  if (!visible) throw notFound('session');
  return doc;
}

/** A session this actor may drive: their own, and open. Running the simulator for everyone is not driving for them. */
export async function drivableSession(id: string, actor: SimulatorActor): Promise<ISimulatorSession> {
  const doc = await SimulatorSessionModel.findById(idOrNotFound(id, 'session'));
  if (doc?.owner_id !== actor.id) throw notFound('session');
  assertLive(doc);
  return doc;
}

export function assertLive(doc: ISimulatorSession): void {
  if (!LIVE_STATUSES.includes(doc.status)) throw conflict('This session has ended.', 'SESSION_ENDED');
}

/** An AI stops the moment a person takes over, whatever it was about to do. */
export function assertAiMayDrive(doc: ISimulatorSession, actor: SimulatorActor): void {
  if (actor.kind === 'AI' && doc.control === 'HUMAN') throw conflict('A person has taken over this session.', 'HUMAN_CONTROL');
}

export async function sessionsTable(query: TableQueryInput | null | undefined, actor: SimulatorActor) {
  const scope = isSimulatorAdmin(actor) ? {} : { owner_id: actor.id };
  const { docs, total, page, page_size } = await runTableQuery<ISimulatorSession>(SimulatorSessionModel, scope, query, SESSION_TABLE);
  return { rows: await Promise.all(docs.map(toSessionPub)), total, page, page_size };
}

export async function liveSessions(actor: SimulatorActor) {
  const scope = isSimulatorAdmin(actor) ? {} : { owner_id: actor.id };
  const docs = await SimulatorSessionModel.find({ ...scope, status: { $in: LIVE_STATUSES } }).sort({ created_at: -1 });
  return Promise.all(docs.map(toSessionPub));
}

/** A line of history about a session, with everything that says which one. */
export function logSession(doc: ISimulatorSession, event: Pick<SimulatorEventInput, 'category' | 'type' | 'result'> & Partial<SimulatorEventInput>): Promise<void> {
  return recordSimulatorEvent({
    session_id: String(doc._id),
    correlation_id: doc.correlation_id,
    application_key: doc.application_key,
    environment: doc.environment,
    device_name: doc.device_name,
    account_id: doc.account_id,
    ...event,
  });
}
