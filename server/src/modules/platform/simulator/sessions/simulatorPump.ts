import { logs } from '@observability/log';
import { inSequence } from '@utils/in-sequence';
import { recordActivity, type SimulatorEventInput } from '../events/simulatorEvent.recorder';
import { LIVE_STATUSES, type LogCategory } from '../simulator.constants';
import { isGone, workerJson } from '../worker/simulatorWorker.client';
import type { WorkerEvent, WorkerSessionInfo } from '../worker/simulatorWorker.types';
import { emitSessionEvents } from './simulatorLive';
import { SimulatorSessionModel, type ISimulatorSession } from './simulatorSession.model';

/**
 * Reads what happened in every open browser and keeps it. The worker holds its
 * own log until it is read, so a restart of this server loses nothing: the
 * number of the last line kept is on the session itself.
 */

const CATEGORY: Record<WorkerEvent['category'], LogCategory> = {
  SESSION: 'SESSION',
  INTERACTION: 'INTERACTION',
  CONSOLE: 'CONSOLE',
  NETWORK: 'NETWORK',
  // Blocks the worker made on its own: kept as activity beside the session, not in the audited chain.
  SECURITY: 'SESSION',
  RECORDING: 'RECORDING',
  AUTOMATION: 'AUTOMATION',
};

function resultOf(event: WorkerEvent): SimulatorEventInput['result'] {
  if (event.category === 'SECURITY') return 'DENIED';
  if (event.data.ok === false || event.type === 'FAILED') return 'FAILED';
  return event.data.ok === true ? 'OK' : 'INFO';
}

function toInput(doc: ISimulatorSession, event: WorkerEvent): SimulatorEventInput {
  const { duration_ms, code, ...data } = event.data;
  return {
    at: new Date(event.at),
    category: CATEGORY[event.category],
    type: event.type,
    result: resultOf(event),
    actor: { id: event.actor === 'SYSTEM' ? '' : doc.owner_id, kind: event.actor },
    operation: event.category,
    session_id: String(doc._id),
    correlation_id: doc.correlation_id,
    application_key: doc.application_key,
    environment: doc.environment,
    device_name: doc.device_name,
    account_id: doc.account_id,
    recording_id: doc.recording_id,
    duration_ms: typeof duration_ms === 'number' ? duration_ms : 0,
    error_code: typeof code === 'string' ? code : '',
    data,
  };
}

/** Only a session still open: one that was closed while this waited for the worker keeps its own reason. */
async function markGone(doc: ISimulatorSession): Promise<void> {
  await SimulatorSessionModel.updateOne(
    { _id: doc._id, status: { $in: LIVE_STATUSES } },
    { $set: { status: 'CLOSED', close_reason: 'BROWSER_GONE', ended_at: new Date() } }
  );
}

/** One session's new lines. A browser the worker no longer has is closed here too. */
export async function pumpSession(doc: ISimulatorSession): Promise<number> {
  const id = String(doc._id);
  try {
    const { events, last } = await workerJson<{ events: WorkerEvent[]; last: number }>('browser', `/sessions/${id}/events?after=${doc.last_event_seq}`);
    const info = await workerJson<WorkerSessionInfo>('browser', `/sessions/${id}`);
    await recordActivity(events.map((event) => toInput(doc, event)));
    emitSessionEvents(id, events, info);
    const seen = events.at(-1)?.seq ?? Math.min(doc.last_event_seq, last);
    await SimulatorSessionModel.updateOne(
      { _id: doc._id },
      { $set: { last_event_seq: seen, url: info.url, title: info.title, last_activity_at: new Date(info.last_activity_at) } }
    );
    return events.length;
  } catch (error) {
    if (isGone(error)) await markGone(doc);
    else logs.server.warn('simulator', 'pump', { error, session: id });
    return 0;
  }
}

export async function pumpSessions(): Promise<number> {
  // A session still STARTING has no browser to ask yet.
  const docs = await SimulatorSessionModel.find({ status: { $in: ['ACTIVE', 'AUTHENTICATION_REQUIRED'] } });
  const counts = await inSequence(docs, pumpSession);
  return counts.reduce((total, count) => total + count, 0);
}

const STARTING_LIMIT_MS = 3 * 60_000;

/** A launch this server died in the middle of never finishes by itself. */
export async function failStuckLaunches(now = Date.now()): Promise<number> {
  const { modifiedCount } = await SimulatorSessionModel.updateMany(
    { status: 'STARTING', created_at: { $lt: new Date(now - STARTING_LIMIT_MS) } },
    { $set: { status: 'FAILED', error_code: 'LAUNCH_INTERRUPTED', ended_at: new Date(now) } }
  );
  return modifiedCount;
}
