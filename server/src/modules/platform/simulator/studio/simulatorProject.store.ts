import { auditActorName } from '@utils/audit-actor';
import { runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import { isSimulatorAdmin, type SimulatorActor } from '../access/simulatorAccess.service';
import { recordSimulatorEvent, type SimulatorEventInput } from '../events/simulatorEvent.recorder';
import { mediaUrl } from '../recordings/simulatorMedia';
import { SimulatorRecordingModel, type ISimulatorRecording } from '../recordings/simulatorRecording.model';
import { conflict, idOrNotFound, notFound } from '../simulator.errors';
import { SimulatorProjectModel, SimulatorProjectVersionModel, type ISimulatorProject, type ProjectAsset } from './simulatorProject.model';
import { cleanTimeline, timelineLength, type KnownMedia, type Timeline } from './simulatorTimeline';

/** Allowlists for the shared table engine (simulatorProjectsTable). */
export const PROJECT_TABLE: TableEntityConfig = {
  searchFields: ['name'],
  sortFields: { name: 'name', revision: 'revision', created_at: 'created_at', updated_at: 'updated_at' },
  filterFields: { name: { type: 'string' }, shared: { type: 'boolean' }, updated_at: { type: 'date' } },
  defaultSort: { updated_at: -1 },
};

const scope = (actor: SimulatorActor): Record<string, unknown> => (isSimulatorAdmin(actor) ? {} : { $or: [{ owner_id: actor.id }, { shared: true }] });

export async function visibleProject(id: string, actor: SimulatorActor): Promise<ISimulatorProject> {
  const doc = await SimulatorProjectModel.findOne({ _id: idOrNotFound(id, 'video project'), ...scope(actor) });
  if (!doc) throw notFound('video project');
  return doc;
}

/** Recordings the project uses that still have their file. */
export const projectRecordings = (doc: Pick<ISimulatorProject, 'recording_ids'>): Promise<ISimulatorRecording[]> =>
  SimulatorRecordingModel.find({ _id: { $in: doc.recording_ids }, status: 'READY' });

export function knownMedia(recordings: readonly ISimulatorRecording[], assets: readonly ProjectAsset[]): KnownMedia {
  return {
    recordings: new Map(recordings.map((entry) => [String(entry._id), entry.duration_ms])),
    assets: new Map(assets.map((entry) => [entry.id, entry.duration_ms])),
  };
}

export async function readTimeline(doc: ISimulatorProject): Promise<Timeline> {
  return cleanTimeline(doc.timeline, knownMedia(await projectRecordings(doc), doc.assets));
}

const VERSIONS_KEPT = 60;

/**
 * Writes the project only if nobody else has since it was read: an AI and a
 * person editing at once must not silently undo each other.
 */
export async function saveProject(doc: ISimulatorProject, change: Record<string, unknown>, actor: SimulatorActor, note: string): Promise<ISimulatorProject> {
  const updated = await SimulatorProjectModel.findOneAndUpdate(
    { _id: doc._id, revision: doc.revision },
    { $set: { ...change, updated_by_id: actor.id }, $inc: { revision: 1 } },
    { new: true }
  );
  if (!updated) throw conflict('This video was changed somewhere else. Reload it first.', 'STALE_REVISION');
  if ('timeline' in change) {
    const project_id = String(doc._id);
    await SimulatorProjectVersionModel.create({ project_id, revision: updated.revision, timeline: updated.timeline, note, saved_by_id: actor.id });
    await SimulatorProjectVersionModel.deleteMany({ project_id, revision: { $lte: updated.revision - VERSIONS_KEPT } });
  }
  return updated;
}

export async function toProjectPub(doc: ISimulatorProject) {
  const recordings = await projectRecordings(doc);
  const timeline = cleanTimeline(doc.timeline, knownMedia(recordings, doc.assets));
  return {
    id: String(doc._id),
    name: doc.name,
    owner_id: doc.owner_id,
    owner_name: await auditActorName(doc.owner_id),
    shared: doc.shared,
    scenario_id: doc.scenario_id,
    revision: doc.revision,
    duration_ms: timelineLength(timeline),
    timeline_json: JSON.stringify(timeline),
    recordings: await Promise.all(
      recordings.map(async (entry) => ({
        id: String(entry._id),
        title: entry.title,
        environment: entry.environment,
        duration_ms: entry.duration_ms,
        width: entry.width,
        height: entry.height,
        privacy_status: entry.privacy_status,
        url: await mediaUrl(entry.file_id),
        poster_url: await mediaUrl(entry.poster_file_id),
        interactions: entry.interactions.map(({ at_ms, type, x, y, label }) => ({ at_ms, type, x, y, label })),
        markers: entry.markers.map(({ at_ms, label }) => ({ at_ms, label })),
      }))
    ),
    assets: await Promise.all(
      doc.assets.map(async (asset) => ({
        id: asset.id,
        kind: asset.kind,
        source: asset.source,
        name: asset.name,
        duration_ms: asset.duration_ms,
        text: asset.text,
        language: asset.language,
        url: await mediaUrl(asset.file_id),
      }))
    ),
    script: {
      title: doc.script.title,
      description: doc.script.description,
      caption: doc.script.caption,
      language: doc.script.language,
      lines: doc.script.lines.map(({ at_ms, text }) => ({ at_ms, text })),
    },
    updated_at: doc.updated_at.toISOString(),
  };
}

export type ProjectPub = Awaited<ReturnType<typeof toProjectPub>>;

export async function projectsTable(query: TableQueryInput | null | undefined, actor: SimulatorActor) {
  const { docs, total, page, page_size } = await runTableQuery<ISimulatorProject>(SimulatorProjectModel, scope(actor), query, PROJECT_TABLE);
  const rows = await Promise.all(
    docs.map(async (doc) => ({
      id: String(doc._id),
      name: doc.name,
      owner_name: await auditActorName(doc.owner_id),
      shared: doc.shared,
      recordings: doc.recording_ids.length,
      revision: doc.revision,
      created_at: doc.created_at.toISOString(),
      updated_at: doc.updated_at.toISOString(),
    }))
  );
  return { rows, total, page, page_size };
}

export function logProject(doc: ISimulatorProject, event: Pick<SimulatorEventInput, 'type' | 'result'> & Partial<SimulatorEventInput>): Promise<void> {
  return recordSimulatorEvent({ category: 'VIDEO', project_id: String(doc._id), ...event });
}
