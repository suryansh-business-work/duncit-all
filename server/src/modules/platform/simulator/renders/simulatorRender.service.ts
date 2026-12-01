import { z } from 'zod';
import { auditActorName } from '@utils/audit-actor';
import { isDuplicateKeyError } from '@utils/mongo-error';
import { runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import { validate } from '@utils/validate';
import { isSimulatorAdmin, type SimulatorActor } from '../access/simulatorAccess.service';
import { recordSimulatorEvent } from '../events/simulatorEvent.recorder';
import { mediaUrl } from '../recordings/simulatorMedia';
import { VIDEO_PRESETS, VIDEO_ASPECTS, videoSize } from '../recordings/simulatorShape';
import { simulatorSettings } from '../settings/simulatorSettings.store';
import { RENDER_PENDING } from '../simulator.constants';
import { conflict, idOrNotFound, notFound } from '../simulator.errors';
import { TIMELINE_LIMITS, contentLength, timelineLength } from '../studio/simulatorTimeline';
import { readTimeline, visibleProject } from '../studio/simulatorProject.store';
import { workerJson } from '../worker/simulatorWorker.client';
import { SimulatorRenderModel, type ISimulatorRender } from './simulatorRender.model';

/** Allowlists for the shared table engine (simulatorRendersTable). */
export const RENDER_TABLE: TableEntityConfig = {
  searchFields: ['project_name', 'error_code'],
  sortFields: { project_name: 'project_name', status: 'status', progress: 'progress', duration_ms: 'duration_ms', size_bytes: 'size_bytes', created_at: 'created_at', finished_at: 'finished_at' },
  filterFields: { project_id: { type: 'string' }, project_name: { type: 'string' }, status: { type: 'enum' }, created_at: { type: 'date' } },
  defaultSort: { created_at: -1 },
};

const requestInput = z.object({
  preset: z.enum(VIDEO_PRESETS).nullish(),
  aspect: z.enum(VIDEO_ASPECTS).nullish(),
  fps: z.union([z.literal(24), z.literal(30), z.literal(60)]).nullish(),
  quality: z.enum(['STANDARD', 'HIGH']).default('STANDARD'),
});

const CRF = { STANDARD: 20, HIGH: 17 } as const;

export async function toRenderPub(doc: ISimulatorRender) {
  const [url, poster_url, subtitles_url, owner_name] = await Promise.all([mediaUrl(doc.file_id), mediaUrl(doc.poster_file_id), mediaUrl(doc.subtitles_file_id), auditActorName(doc.owner_id)]);
  return {
    id: String(doc._id),
    project_id: doc.project_id,
    project_name: doc.project_name,
    revision: doc.revision,
    owner_id: doc.owner_id,
    owner_name,
    status: doc.status,
    progress: doc.progress,
    width: doc.width,
    height: doc.height,
    fps: doc.fps,
    attempts: doc.attempts,
    duration_ms: doc.duration_ms,
    size_bytes: doc.size_bytes,
    codec: doc.codec,
    checksum_sha256: doc.checksum,
    url,
    poster_url,
    subtitles_url,
    error_code: doc.error_code,
    error_message: doc.error_message,
    created_at: doc.created_at.toISOString(),
    started_at: doc.started_at?.toISOString() ?? null,
    finished_at: doc.finished_at?.toISOString() ?? null,
  };
}

export type RenderPub = Awaited<ReturnType<typeof toRenderPub>>;

const scope = (actor: SimulatorActor): Record<string, unknown> => (isSimulatorAdmin(actor) ? {} : { owner_id: actor.id });

export async function visibleRender(id: string, actor: SimulatorActor): Promise<ISimulatorRender> {
  const doc = await SimulatorRenderModel.findOne({ _id: idOrNotFound(id, 'render'), ...scope(actor) });
  if (!doc) throw notFound('render');
  return doc;
}

const log = (doc: ISimulatorRender, type: string, result: 'OK' | 'FAILED', actor: SimulatorActor | null, message = '') =>
  recordSimulatorEvent({ category: 'VIDEO', type, result, actor, operation: 'render', project_id: doc.project_id, error_code: doc.error_code, message, data: { render: String(doc._id), attempts: doc.attempts } });

/** The job of this key that waits, runs or is done. A failed one with the same key is not it. */
const liveTwin = (idempotency_key: string) => SimulatorRenderModel.findOne({ idempotency_key, status: { $in: [...RENDER_PENDING, 'COMPLETED'] } });

export const simulatorRenderService = {
  /** Puts one revision of a video in the queue. Asked twice, it is the same job. */
  async request(projectId: string, raw: unknown, actor: SimulatorActor): Promise<RenderPub> {
    const input = await validate(requestInput, raw);
    const project = await visibleProject(projectId, actor);
    const timeline = await readTimeline(project);
    if (contentLength(timeline) === 0) throw conflict('Put a recording on the timeline first.', 'EMPTY_TIMELINE');
    if (timelineLength(timeline) > TIMELINE_LIMITS.totalMs) throw conflict(`A video may be at most ${TIMELINE_LIMITS.totalMs / 60_000} minutes long.`, 'TOO_LONG');
    const size = input.preset ? videoSize(input.preset, input.aspect ?? 'DEVICE', timeline) : { width: timeline.width, height: timeline.height };
    const fps = input.fps ?? timeline.fps;
    const idempotency_key = [projectId, project.revision, size.width, size.height, fps, input.quality].join(':');
    const existing = await liveTwin(idempotency_key);
    if (existing) return toRenderPub(existing);
    const { limits } = await simulatorSettings();
    const waiting = await SimulatorRenderModel.countDocuments({ owner_id: actor.id, status: { $in: RENDER_PENDING } });
    if (waiting >= limits.max_renders_per_user) throw conflict('You already have as many renders waiting as you may.', 'USER_LIMIT');
    try {
      const doc = await SimulatorRenderModel.create({
        project_id: projectId,
        project_name: project.name,
        revision: project.revision,
        owner_id: actor.id,
        ...size,
        fps,
        crf: CRF[input.quality],
        idempotency_key,
        run_after: new Date(),
        timeline: { ...timeline, ...size, fps },
        duration_ms: timelineLength(timeline),
      });
      await log(doc, 'RENDER_QUEUED', 'OK', actor);
      return toRenderPub(doc);
    } catch (error) {
      // Two clicks at once: the other one's job is this one.
      const twin = isDuplicateKeyError(error) ? await liveTwin(idempotency_key) : null;
      if (!twin) throw error;
      return toRenderPub(twin);
    }
  },

  get: async (id: string, actor: SimulatorActor) => toRenderPub(await visibleRender(id, actor)),

  async table(query: TableQueryInput | null | undefined, actor: SimulatorActor) {
    const { docs, total, page, page_size } = await runTableQuery<ISimulatorRender>(SimulatorRenderModel, scope(actor), query, RENDER_TABLE);
    return { rows: await Promise.all(docs.map(toRenderPub)), total, page, page_size };
  },

  async cancel(id: string, actor: SimulatorActor): Promise<RenderPub> {
    const doc = await visibleRender(id, actor);
    // First here, then on the worker: from now on the queue leaves the job alone, whatever the worker says about it.
    const cancelled = await SimulatorRenderModel.findOneAndUpdate(
      { _id: doc._id, status: { $in: RENDER_PENDING } },
      { $set: { status: 'CANCELLED', finished_at: new Date() } },
      { new: true }
    );
    if (!cancelled) throw conflict('This render is not running.', 'NOT_RUNNING');
    if (cancelled.started_at) await workerJson('render', `/renders/${id}/cancel`, { method: 'POST' }).catch(() => undefined);
    await log(cancelled, 'RENDER_CANCELLED', 'OK', actor);
    return toRenderPub(cancelled);
  },

  /** Puts a failed job back in the queue, with all of its tries. */
  async retry(id: string, actor: SimulatorActor): Promise<RenderPub> {
    const doc = await visibleRender(id, actor);
    if (!['FAILED', 'DEAD', 'CANCELLED'].includes(doc.status)) throw conflict('Only a render that failed or was cancelled can be tried again.', 'NOT_FAILED');
    doc.set({ status: 'QUEUED', attempts: 0, progress: 0, error_code: '', error_message: '', run_after: new Date(), started_at: null, finished_at: null });
    try {
      await doc.save();
    } catch (error) {
      if (isDuplicateKeyError(error)) throw conflict('This video was rendered again since. Open that render instead.', 'ALREADY_RENDERED');
      throw error;
    }
    await log(doc, 'RENDER_RETRIED', 'OK', actor);
    return toRenderPub(doc);
  },
};
