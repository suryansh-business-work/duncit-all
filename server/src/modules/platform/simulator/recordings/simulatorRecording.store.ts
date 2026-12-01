import { auditActorName } from '@utils/audit-actor';
import { runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import { isSimulatorAdmin, type SimulatorActor } from '../access/simulatorAccess.service';
import { recordSimulatorEvent, type SimulatorEventInput } from '../events/simulatorEvent.recorder';
import { idOrNotFound, notFound } from '../simulator.errors';
import { mediaUrl } from './simulatorMedia';
import { isUpscaled } from './simulatorShape';
import { SimulatorRecordingModel, type ISimulatorRecording } from './simulatorRecording.model';

/** Allowlists for the shared table engine (simulatorRecordingsTable). */
export const RECORDING_TABLE: TableEntityConfig = {
  searchFields: ['title', 'application_name', 'device_name'],
  sortFields: {
    title: 'title',
    application_name: 'application_name',
    environment: 'environment',
    device_name: 'device_name',
    status: 'status',
    duration_ms: 'duration_ms',
    size_bytes: 'size_bytes',
    privacy_status: 'privacy_status',
    created_at: 'created_at',
  },
  filterFields: {
    title: { type: 'string' },
    application_key: { type: 'string' },
    environment: { type: 'enum' },
    status: { type: 'enum' },
    privacy_status: { type: 'enum' },
    shared: { type: 'boolean' },
    session_id: { type: 'string' },
    duration_ms: { type: 'number' },
    created_at: { type: 'date' },
  },
  defaultSort: { created_at: -1 },
};

const plain = <T>(rows: T[]): T[] => JSON.parse(JSON.stringify(rows)) as T[];

/** The recording, with links that play it when the reader may see it. */
export async function toRecordingPub(doc: ISimulatorRecording) {
  const [url, poster_url, owner_name] = await Promise.all([mediaUrl(doc.file_id), mediaUrl(doc.poster_file_id), auditActorName(doc.owner_id)]);
  const native = { width: doc.native_width || doc.width, height: doc.native_height || doc.height };
  return {
    id: String(doc._id),
    title: doc.title,
    owner_id: doc.owner_id,
    owner_name,
    session_id: doc.session_id,
    correlation_id: doc.correlation_id,
    application_key: doc.application_key,
    application_name: doc.application_name,
    environment: doc.environment,
    device_name: doc.device_name,
    account_label: doc.account_label,
    status: doc.status,
    preset: doc.preset,
    aspect: doc.aspect,
    width: doc.width,
    height: doc.height,
    fps: doc.fps,
    native_width: doc.native_width,
    native_height: doc.native_height,
    upscaled: isUpscaled(doc, native),
    duration_ms: doc.duration_ms,
    size_bytes: doc.size_bytes,
    codec: doc.codec,
    checksum_sha256: doc.checksum,
    url,
    poster_url,
    markers: plain(doc.markers),
    interactions: plain(doc.interactions),
    idle: plain(doc.idle),
    voice_notes: doc.voice_notes.map((note) => ({ media_id: note.media_id, at_ms: note.at_ms, note: note.note, created_at: note.created_at.toISOString() })),
    pause_reason: doc.pause_reason,
    error_code: doc.error_code,
    error_message: doc.error_message,
    shared: doc.shared,
    privacy_status: doc.privacy_status,
    privacy_note: doc.privacy_note,
    privacy_reviewer_name: doc.privacy_reviewer_id ? await auditActorName(doc.privacy_reviewer_id) : '',
    privacy_reviewed_at: doc.privacy_reviewed_at?.toISOString() ?? null,
    retention_until: doc.retention_until.toISOString(),
    started_at: doc.started_at.toISOString(),
    finished_at: doc.finished_at?.toISOString() ?? null,
    created_at: doc.created_at.toISOString(),
  };
}

export type RecordingPub = Awaited<ReturnType<typeof toRecordingPub>>;

/** A person sees their own, what was shared, and — running the simulator — everything. */
export function recordingScope(actor: SimulatorActor): Record<string, unknown> {
  const live = { status: { $ne: 'DELETED' } };
  return isSimulatorAdmin(actor) ? live : { ...live, $or: [{ owner_id: actor.id }, { shared: true }] };
}

export async function visibleRecording(id: string, actor: SimulatorActor): Promise<ISimulatorRecording> {
  const doc = await SimulatorRecordingModel.findOne({ _id: idOrNotFound(id, 'recording'), ...recordingScope(actor) });
  if (!doc) throw notFound('recording');
  return doc;
}

/** A recording this actor may change: their own, or any when they run the simulator. */
export async function ownedRecording(id: string, actor: SimulatorActor): Promise<ISimulatorRecording> {
  const doc = await visibleRecording(id, actor);
  if (doc.owner_id !== actor.id && !isSimulatorAdmin(actor)) throw notFound('recording');
  return doc;
}

export async function recordingsTable(query: TableQueryInput | null | undefined, actor: SimulatorActor) {
  const { docs, total, page, page_size } = await runTableQuery<ISimulatorRecording>(SimulatorRecordingModel, recordingScope(actor), query, RECORDING_TABLE);
  return { rows: await Promise.all(docs.map(toRecordingPub)), total, page, page_size };
}

export function logRecording(doc: ISimulatorRecording, event: Pick<SimulatorEventInput, 'type' | 'result'> & Partial<SimulatorEventInput>): Promise<void> {
  return recordSimulatorEvent({
    category: 'RECORDING',
    recording_id: String(doc._id),
    session_id: doc.session_id,
    correlation_id: doc.correlation_id,
    application_key: doc.application_key,
    environment: doc.environment,
    device_name: doc.device_name,
    ...event,
  });
}
